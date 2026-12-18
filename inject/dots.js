(() => {
  'use strict';
  if (window.top !== window || window.__pakeDotsInstalled) return;
  window.__pakeDotsInstalled = true;

  const isAiPage = () => location.hostname === 'www.xiaohongshu.com'
    && /^\/ai_chat(?:_tab)?(?:\/|$)/.test(location.pathname);
  let pendingUntil = 0;
  let followNewChatRender = false;
  let retryTimer;
  let frame;
  let actionTimer;
  let activationTimer, translationFrame;
  let sidebarSelectionTimer;
  const translationRoots = new Set();
  const markedShells = new Set();
  const markedPortals = new Set();
  const loginShells = new Set();
  const loginRoots = new Set();
  const guardedLoginRoots = new WeakSet();
  let lastLoggedState;
  let loginIntent = false;
  let loginRedirectRequested = false;
  let headerFrame, headerContent, headerParent;
  let headerHoverRoot;
  const headerHoverObserver = typeof MutationObserver === 'function'
    ? new MutationObserver(() => ensureHeaderTitles(headerHoverRoot)) : null;

  function ensureHeaderTitles(root) {
    if (!root) return;
    const english = window.__pakeDotsSettings?.preferences().language === 'en';
    const sidebar = root.querySelector('svg.xhs-ai-history-icon-btn[role="button"]');
    const trigger = sidebar?.closest('.reds-tooltip__trigger');
    const newChat = root.querySelector('button.xhs-ai-history-icon-btn');
    for (const [element, label] of [
      [trigger ?? sidebar, english ? 'Show Sidebar' : '展开侧边栏'],
      [newChat, english ? 'New Conversation' : '新对话'],
    ]) {
      if (element && element.getAttribute('title') !== label) element.setAttribute('title', label);
    }
    // Use the existing HTML trigger, avoiding a second SVG hint or new wrapper.
    if (trigger && sidebar) {
      if (sidebar.hasAttribute('title')) sidebar.removeAttribute('title');
      sidebar.querySelectorAll(':scope > title').forEach(element => element.remove());
    } else if (sidebar) {
      // The site's noTooltip variant renders the SVG without an HTML trigger.
      const label = english ? 'Show Sidebar' : '展开侧边栏';
      let title = sidebar.querySelector(':scope > title');
      if (!title) { title = document.createElementNS(sidebar.namespaceURI, 'title'); sidebar.prepend(title); }
      if (title.textContent !== label) title.textContent = label;
    }
  }

  function syncHeaderHover() {
    const root = document.querySelector('.xhs-ai-history-collapsed');
    if (root !== headerHoverRoot) {
      headerHoverObserver?.disconnect(); headerHoverRoot = root;
      if (root) headerHoverObserver?.observe(root, {
        attributes: true, attributeFilter: ['title'], childList: true, subtree: true,
      });
    }
    ensureHeaderTitles(root);
  }
  function scheduleHeaderActions() {
    if (!headerFrame) headerFrame = requestAnimationFrame(() => { headerFrame = undefined; syncHeaderActions(); });
  }
  const headerObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(scheduleHeaderActions) : null;

  function scheduleTranslation(root) {
    if (window.__pakeDotsSettings?.preferences().language !== 'en') return;
    translationRoots.add(root);
    if (translationFrame) return;
    translationFrame = requestAnimationFrame(() => {
      translationFrame = undefined;
      const roots = new Set(translationRoots); translationRoots.clear();
      for (const root of roots) {
        if (!root.isConnected) continue;
        let parent = root.parentElement;
        while (parent && !roots.has(parent)) parent = parent.parentElement;
        if (!parent) window.__pakeDotsSettings?.translatePage(root);
      }
    });
  }

  function cancelPendingFocus() {
    pendingUntil = 0;
    followNewChatRender = false;
    clearTimeout(retryTimer); clearTimeout(activationTimer);
  }

  window.__pakeDotsOpenAi = async () => {
    try {
      const invoke = window.__PAKE_NATIVE__?.core?.invoke;
      if (invoke) { await invoke('dots_open_ai'); return; }
    } catch {}
    location.replace('https://www.xiaohongshu.com/ai_chat');
  };

  function syncLoginRetry() {
    if (location.hostname !== 'www.xiaohongshu.com') return;
    const logged = document.querySelector('#global')?.getAttribute('data-logged');
    const becameLoggedIn = lastLoggedState === '0' && logged === '1';
    if (logged !== null && logged !== undefined) lastLoggedState = logged;
    if (isAiPage()) {
      if (logged === '1' && !Array.from(document.querySelectorAll('.login-modal')).some(visible)
        && Array.from(document.querySelectorAll('.xhs-ai-chat-page-main textarea, .xhs-ai-chat-page-main [contenteditable="true"]')).some(visible)) {
        try {
          if (sessionStorage.getItem('pake-dots-login-retry')) {
            sessionStorage.removeItem('pake-dots-login-retry');
            sessionStorage.removeItem('pake-dots-login-intent');
            loginIntent = false;
          }
        } catch {}
      }
      return;
    }
    if (logged !== '1' || loginRedirectRequested
      || Array.from(document.querySelectorAll('.note-detail-mask, .xhs-ai-note-modal')).some(visible)) return;
    let intent = loginIntent;
    try { intent ||= sessionStorage.getItem('pake-dots-login-intent') === '1'; } catch {}
    if (!intent && !becameLoggedIn) return;
    try {
      if (sessionStorage.getItem('pake-dots-login-retry')) return;
      sessionStorage.setItem('pake-dots-login-retry', '1');
    } catch {}
    loginRedirectRequested = true;
    window.__pakeDotsOpenAi();
  }

  function scheduleSync() {
    if (frame) return;
    frame = requestAnimationFrame(() => { frame = undefined; sync(); });
  }

  function syncHeaderActions() {
    const actions = document.querySelector('.xhs-ai-history:not(.xhs-ai-history-expanded) > .xhs-ai-history-collapsed');
    const content = document.querySelector('.xhs-ai-chat-page-main .chat-container .scroll-container');
    if (!actions || !content || !visible(content)) {
      headerObserver?.disconnect(); headerContent = headerParent = undefined;
      return;
    }
    const parent = actions.offsetParent ?? actions.parentElement;
    if (!parent) return;
    if (content !== headerContent || parent !== headerParent) {
      headerObserver?.disconnect();
      headerObserver?.observe(content); headerObserver?.observe(parent);
      headerContent = content; headerParent = parent;
    }
    const edge = content.getBoundingClientRect().left + (parseFloat(getComputedStyle(content).paddingLeft) || 0);
    const left = `${Math.max(0, edge - parent.getBoundingClientRect().left - parent.clientLeft)}px`;
    if (actions.style.getPropertyValue('--pake-dots-header-actions-left') !== left) {
      actions.style.setProperty('--pake-dots-header-actions-left', left);
    }
  }

  function updateMarkers(previous, next, attribute) {
    for (const element of previous) {
      if (!next.has(element)) element.removeAttribute(attribute);
    }
    for (const element of next) {
      if (!element.hasAttribute(attribute)) element.setAttribute(attribute, '');
    }
    previous.clear(); next.forEach(element => previous.add(element));
  }

  function syncLogin() {
    const login = Array.from(document.querySelectorAll('.login-modal')).find(element => element.querySelector('.login-container') && visible(element));
    const shells = new Set();
    if (login) {
      for (let element = login.parentElement; element && element !== document.documentElement; element = element.parentElement) shells.add(element);
    }
    updateMarkers(loginShells, shells, 'data-pake-dots-login-shell');
    updateMarkers(loginRoots, new Set(login ? [login] : []), 'data-pake-dots-login-root');
    document.documentElement.classList.toggle('pake-dots-login', !!login);
    document.querySelector('#pake-dots-login-intro')?.remove();
    if (!login) return;
    if (login.getAttribute('role') !== 'main') login.setAttribute('role', 'main');
    if (login.getAttribute('aria-labelledby') === 'pake-dots-login-title') login.removeAttribute('aria-labelledby');
    const label = window.__pakeDotsSettings?.preferences().language === 'en' ? 'Dots Sign In' : 'Dots 登录';
    if (login.getAttribute('aria-label') !== label) login.setAttribute('aria-label', label);
    login.removeAttribute('aria-modal');
    login.querySelectorAll('[role="dialog"], [aria-modal]').forEach(element => {
      element.removeAttribute('role'); element.removeAttribute('aria-modal');
    });
    if (!guardedLoginRoots.has(login)) {
      loginIntent = true;
      try {
        sessionStorage.setItem('pake-dots-login-intent', '1');
        if (document.querySelector('#global')?.getAttribute('data-logged') !== '1') sessionStorage.removeItem('pake-dots-login-retry');
      } catch {};
      guardedLoginRoots.add(login);
    }
    for (const element of login.querySelectorAll('*')) {
      if (element.textContent.trim() !== '登录后推荐更懂你的笔记' || element.matches('.login-container')
        || element.querySelector('input, button, canvas, img, .qrcode, .code-area, [role="button"]')) continue;
      let banner = element;
      while (banner.parentElement && banner.parentElement !== login
        && !banner.parentElement.matches('.login-container')
        && banner.parentElement.textContent.trim() === '登录后推荐更懂你的笔记'
        && !banner.parentElement.querySelector('input, button, canvas, img, .qrcode, .code-area, [role="button"]')) {
        banner = banner.parentElement;
      }
      if (!banner.hasAttribute('data-pake-dots-login-promo')) banner.setAttribute('data-pake-dots-login-promo', '');
    }
  }

  function syncSettingsButton(ai) {
    const panels = ai ? Array.from(document.querySelectorAll('.xhs-ai-history-panel')) : [];
    document.querySelectorAll('.pake-dots-sidebar-settings').forEach(button => {
      if (!panels.includes(button.parentElement)) button.remove();
    });
    const label = window.__pakeDotsSettings?.preferences().language === 'en' ? 'Dots Settings' : 'Dots 设置';
    for (const panel of panels) {
      let button = panel.querySelector(':scope > .pake-dots-sidebar-settings');
      if (!button) {
        button = document.createElement('button'); button.type = 'button'; button.className = 'pake-dots-sidebar-settings';
        button.innerHTML = '<svg class="reds-icon information-icon" width="24" height="24" aria-hidden="true"><use href="#menu" xlink:href="#menu"></use></svg><span></span>';
        button.onclick = () => window.__pakeDotsSettings?.open({ anchor: button });
        panel.append(button);
      }
      if (button.querySelector('span').textContent !== label) button.querySelector('span').textContent = label;
      if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
    }
  }

  function preserveAiBranch(referenceOpen) {
    const shells = new Set(), portals = new Set();
    // Reference notes may change the route while the AI conversation stays mounted.
    const content = (isAiPage() || referenceOpen) && document.querySelector('.xhs-ai-chat-page');
    if (content) {
      if (!content.hasAttribute('data-pake-dots-content')) content.setAttribute('data-pake-dots-content', '');
      for (let element = content.parentElement; element && element !== document.body; element = element.parentElement) shells.add(element);
      document.querySelectorAll('[role="dialog"], [role="menu"], [role="listbox"], .login-modal, .login-container, .reds-modal, .reds-tooltip, .ai-image-viewer-container, .xhs-chat-search, .note-detail-mask, .xhs-ai-note-modal')
        .forEach(portal => {
          for (let element = portal; element && element !== document.body && !shells.has(element); element = element.parentElement) portals.add(element);
        });
    }
    updateMarkers(markedShells, shells, 'data-pake-dots-shell');
    updateMarkers(markedPortals, portals, 'data-pake-dots-portal');
    return !!content;
  }

  function visible(element) {
    const style = getComputedStyle(element);
    return element.getClientRects().length > 0
      && style.visibility !== 'hidden' && style.display !== 'none'
      && !element.closest('[inert], [aria-hidden="true"]');
  }

  function focusInput() {
    if (!isAiPage() || document.visibilityState === 'hidden') return false;
    if (window.__pakeDotsSettings?.isOpen()) return false;
    // Never redirect keyboard focus away from a login, upload or other dialog.
    if (Array.from(document.querySelectorAll('[role="dialog"], .login-container, .login-modal, .note-detail-mask, .xhs-ai-note-modal'))
      .some(visible)) return false;
    const main = document.querySelector('.xhs-ai-chat-page-main');
    if (!main) return false;
    const selectors = [
      'textarea[name="aiSearchTextarea"]',
      '.textarea-container textarea',
      '[role="textbox"][contenteditable="true"]',
      'textarea',
    ];
    for (const selector of selectors) {
      const input = Array.from(main.querySelectorAll(selector))
        .find(el => !el.disabled && !el.readOnly && visible(el));
      if (!input) continue;
      if (document.activeElement !== input) input.focus({ preventScroll: true });
      if (document.activeElement !== input) continue;
      // Preserve existing draft text and caret; focus must never clear a draft.
      return true;
    }
    return false;
  }

  function sync() {
    const referenceOpen = location.hostname === 'www.xiaohongshu.com'
      && Array.from(document.querySelectorAll('.note-detail-mask, .xhs-ai-note-modal')).some(visible);
    const ai = preserveAiBranch(referenceOpen);
    document.documentElement.classList.toggle('pake-dots-ai', ai);
    document.documentElement.classList.toggle('pake-dots-reference', referenceOpen);
    syncHeaderActions();
    syncHeaderHover();
    syncSettingsButton(ai);
    window.__pakeDotsSettings?.translatePage?.();
    syncLoginRetry();
    syncLogin();
    if (pendingUntil > Date.now() && focusInput() && !followNewChatRender) {
      pendingUntil = 0;
      clearTimeout(retryTimer);
    }
  }

  function retryFocus() {
    clearTimeout(retryTimer);
    if (pendingUntil > Date.now() && focusInput() && !followNewChatRender) { pendingUntil = 0; return; }
    if (pendingUntil > Date.now()) retryTimer = setTimeout(retryFocus, 150);
  }

  window.__pakeDotsFocus = (options = {}) => {
    if (!isAiPage()) return false;
    followNewChatRender = options.followNewChatRender === true;
    pendingUntil = Date.now() + 8000;
    retryFocus();
    return pendingUntil === 0;
  };

  function click(selector) {
    const element = Array.from(document.querySelectorAll(selector)).find(visible);
    if (!element) return false;
    element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
    return true;
  }

  function floatingSidebarOverlay(panel) {
    const overlay = Array.from(document.querySelectorAll('.xhs-ai-history-overlay')).find(visible);
    const panels = panel ? [panel] : Array.from(document.querySelectorAll('.xhs-ai-history-panel'));
    const floating = panels.some(element => visible(element) && ['fixed', 'absolute'].includes(getComputedStyle(element).position));
    return overlay && floating ? overlay : null;
  }

  function closeFloatingSidebar() {
    const overlay = floatingSidebarOverlay();
    if (!overlay) return;
    // Dismiss the actual drawer through its own mask; keep docked history untouched.
    overlay.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  }

  function finishSidebarSelection(newChat) {
    clearTimeout(sidebarSelectionTimer);
    // Let the original conversation handler finish before dismissing its drawer.
    sidebarSelectionTimer = setTimeout(() => {
      sidebarSelectionTimer = undefined;
      closeFloatingSidebar();
      if (newChat && document.hasFocus()) window.__pakeDotsFocus({ followNewChatRender: true });
    }, 0);
  }

  window.__pakeDotsAction = action => {
    cancelPendingFocus();
    if (action === 'settings') { window.__pakeDotsSettings?.open(); return; }
    if (action === 'activation') {
      window.__pakeDotsSettings?.close({ restoreFocus: false });
      if (Array.from(document.querySelectorAll('.login-container, .login-modal')).some(visible)) {
        return;
      }
      if (!isAiPage()) { window.__pakeDotsOpenAi(); return; }
      clearTimeout(actionTimer);
      pendingUntil = 0;
      // Ask the website to close its own UI so its internal state stays consistent.
      for (const selector of ['.xhs-chat-search [aria-label="关闭"]', '.ai-image-viewer-close', '.xhs-ai-chat-page-right [aria-label="关闭"]', '.note-detail-mask .close-box', '.xhs-ai-note-modal [aria-label="关闭"]']) click(selector);
      closeFloatingSidebar();
      activationTimer = setTimeout(() => { closeFloatingSidebar(); window.__pakeDotsFocus(); }, 80);
      return;
    }
    if (!isAiPage()) { window.__pakeDotsOpenAi(); return; }
    if (window.__pakeDotsSettings?.isOpen()) return;
    clearTimeout(actionTimer);
    if (action === 'sidebar') {
      click('.xhs-ai-history-overlay, .xhs-ai-fold-icon [role="button"], .xhs-ai-history [aria-label="收起侧边栏"], .xhs-ai-history [aria-label="展开侧边栏"], .xhs-ai-history [aria-label="Hide Sidebar"], .xhs-ai-history [aria-label="Show Sidebar"]');
      return;
    }
    if (action === 'newChat') {
      const selected = click('.xhs-ai-history [aria-label="新对话"], .xhs-ai-history [title="新对话"], .xhs-ai-history [aria-label="New Conversation"], .xhs-ai-history [title="New Conversation"], .xhs-ai-history-text-new');
      if (selected && floatingSidebarOverlay()) finishSidebarSelection(true);
      // The old composer may still exist while the site renders the new conversation.
      // Keep the bounded focus request alive across those replacements.
      window.__pakeDotsFocus({ followNewChatRender: true }); return;
    }
    if (action === 'search') {
      pendingUntil = 0;
      const existing = document.querySelector('.xhs-chat-search input');
      if (existing && visible(existing)) { existing.focus(); return; }
      if (click('.xhs-ai-history-search')) return;
      click('.xhs-ai-history [aria-label="展开侧边栏"], .xhs-ai-history [aria-label="Show Sidebar"]');
      const until = Date.now() + 2000;
      const retry = () => {
        if (click('.xhs-ai-history-search')) return;
        if (Date.now() < until) actionTimer = setTimeout(retry, 100);
      };
      actionTimer = setTimeout(retry, 50);
    }
  };

  function start() {
    new MutationObserver(records => {
      if (records.some(record => record.attributeName === 'data-logged' || (!isAiPage() && record.type === 'childList'))) syncLoginRetry();
      const relevant = records.some(record => {
        const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
        if (!target || target.closest('#pake-dots-settings, .pake-dots-sidebar-settings, .scroll-container')) return false;
        if (target.closest('.login-modal') && (record.type === 'childList' || record.type === 'characterData')) return true;
        if (record.type === 'attributes') {
          if (record.attributeName !== 'class') return true;
          // Hover and animation classes do not change the preserved page branches.
          return target.matches('.xhs-ai-chat-page, .xhs-ai-history, .login-modal, .login-container, .note-detail-mask, .xhs-ai-note-modal');
        }
        const nodes = [...record.addedNodes, ...record.removedNodes].filter(node => node.nodeType === 1 && node.localName !== 'title');
        const structural = '.xhs-ai-chat-page, .xhs-ai-history-panel, .xhs-ai-history-collapsed, .login-modal, .note-detail-mask, .xhs-ai-note-modal';
        if (!nodes.some(node => node.matches(structural) || node.querySelector(structural))
          && target.closest('[data-pake-dots-content], [data-pake-dots-portal]')) {
          // Existing AI and popup branches already retain all their descendants.
          // Translate just the changed controls, including text replaced in place.
          if (!target.closest('svg') && target.closest('.xhs-ai-history, .xhs-chat-search')) {
            if (nodes.length) nodes.forEach(scheduleTranslation);
            else scheduleTranslation(target);
          }
          return false;
        }
        return nodes.length > 0;
      });
      if (relevant) scheduleSync();
    }).observe(document.documentElement,
      { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class', 'dark', 'data-theme', 'data-logged'] });
    window.addEventListener('resize', scheduleHeaderActions);
    window.addEventListener('pake-dots-preferences', scheduleSync);
    window.addEventListener('focus', window.__pakeDotsFocus);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') window.__pakeDotsFocus();
      else cancelPendingFocus();
    });
    window.addEventListener('blur', cancelPendingFocus);
    document.addEventListener('click', event => {
      if (!isAiPage() || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const target = event.target instanceof Element ? event.target : null;
      const panel = target?.closest('.xhs-ai-history-panel');
      if (!panel || !floatingSidebarOverlay(panel)) return;
      if (target.closest('.xhs-ai-history-item-more, .xhs-ai-history-dropdown, .pake-dots-sidebar-settings, .xhs-ai-history-search, input, select, textarea, [contenteditable], [role="checkbox"], [role="menu"]')) return;
      const newChat = !!target.closest('.xhs-ai-history-new-chat, .xhs-ai-history-text-new, .xhs-ai-history-icon-btn[aria-label="新对话"], .xhs-ai-history-icon-btn[aria-label="New Conversation"]');
      if (newChat || target.closest('.xhs-ai-history-item, .xhs-ai-history-inner-chat')) finishSidebarSelection(newChat);
    }, true);
    // Keep one native hint per button instead of overlaying the site's popup.
    document.addEventListener('mouseenter', event => {
      const target = event.target instanceof Element ? event.target : null;
      const root = target?.closest('.xhs-ai-history-collapsed');
      if (!root) return;
      ensureHeaderTitles(root);
      event.stopImmediatePropagation();
    }, true);
    // Keep the native login widgets active while disabling the site's modal dismissal.
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && document.documentElement.classList.contains('pake-dots-login')) {
        event.preventDefault(); event.stopImmediatePropagation();
      }
    }, true);
    document.addEventListener('click', event => {
      if (!document.documentElement.classList.contains('pake-dots-login')) return;
      const login = document.querySelector('[data-pake-dots-login-root]');
      const target = event.target instanceof Element ? event.target : null;
      if (!login || !target || !login.contains(target)) return;
      if (!target.closest('.login-container') || target.closest('.close-button, .button.close, .reds-modal-close, [aria-label="关闭"], [aria-label="Close"]')) {
        event.preventDefault(); event.stopImmediatePropagation();
      }
    }, true);
    // A deliberate interaction cancels late autofocus while the page is loading.
    document.addEventListener('pointerdown', cancelPendingFocus, true);
    document.addEventListener('keydown', event => {
      if (event.isComposing || event.repeat || window.__pakeDotsSettings?.isOpen()) return;
      const value = window.__pakeDotsSettings?.fromEvent(event);
      const action = Object.entries(window.__pakeDotsSettings?.shortcuts() ?? {}).find(([, shortcut]) => shortcut === value)?.[0];
      if (action) {
        event.preventDefault(); event.stopImmediatePropagation(); window.__pakeDotsAction(action);
      } else cancelPendingFocus();
    }, true);
    window.addEventListener('popstate', sync);
    window.__pakeDotsFocus();
    sync();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();

(() => {
  'use strict';
  const defaults = Object.freeze({ activation: 'Alt+Space', sidebar: 'Super+B', newChat: 'Super+N', search: 'Super+K', settings: 'Super+Comma' });
  const strings = {
    zh: { title: 'Dots 设置', keyboard: '键盘快捷键', language: '语言', appearance: '深色模式', logout: '退出登录', loggingOut: '正在退出…', system: '跟随系统', light: '浅色模式', dark: '深色模式', activation: '快速唤起', sidebar: '显示 / 隐藏侧栏', newChat: '新建对话', search: '搜索对话', openSettings: '打开设置', hint: '点击快捷键，再按下新的组合键，立即生效', reset: '恢复默认', back: '返回', duplicate: '这个快捷键已用于其他功能', modifiers: '请使用修饰键搭配其他按键', nativeOnly: '设置需要在 Dots 应用中保存', space: '空格' },
    en: { title: 'Dots Settings', keyboard: 'Keyboard Shortcuts', language: 'Language', appearance: 'Appearance', logout: 'Sign Out', loggingOut: 'Signing out…', system: 'System', light: 'Light', dark: 'Dark', activation: 'Quick Activation', sidebar: 'Toggle Sidebar', newChat: 'New Conversation', search: 'Search Conversations', openSettings: 'Open Settings', hint: 'Click a shortcut and press a new combination to apply it immediately', reset: 'Restore Defaults', back: 'Back', duplicate: 'This shortcut is already in use', modifiers: 'Use a modifier together with another key', nativeOnly: 'Save settings in the Dots app', space: 'Space' },
  };
  let shortcuts = { ...defaults };
  let preferences = { language: 'zh', theme: 'system' };
  try { preferences = { ...preferences, ...JSON.parse(localStorage.getItem('pake-dots-preferences') || '{}') }; } catch {}
  let host, previousFocus, anchorElement, draft, page = 'main', pending = false, shortcutPending = false, message = '';
  const media = matchMedia('(prefers-color-scheme: dark)');
  const text = () => strings[preferences.language] ?? strings.zh;
  const invoke = (command, args) => window.__PAKE_NATIVE__?.core.invoke(command, args)
    ?? Promise.reject(new Error(text().nativeOnly));
  const originals = new WeakMap();
  const originalAttributes = new WeakMap();
  const translations = { '新对话': 'New Conversation', '展开侧边栏': 'Show Sidebar', '收起侧边栏': 'Hide Sidebar', '搜索对话内容': 'Search Conversations', '主会话': 'Main Conversation', '内容为空': 'No conversations', '今天': 'Today', '昨天': 'Yesterday', '问点什么': 'Ask anything', '发消息...': 'Message…', '请输入文字...': 'Type a message…', '搜索或输入任何问题': 'Search or ask anything' };
  function errorText(error) {
    let value = String(error.message ?? error);
    if (preferences.language !== 'en') return value;
    const errors = { '快捷键不能重复': 'Shortcuts must be unique', '需要包含修饰键': ' requires a modifier', '的快捷键无效': ' has an invalid shortcut', '与系统编辑或退出快捷键冲突': ' conflicts with an editing or quit shortcut', '无法注册唤起快捷键，可能已被其他应用占用：': 'Could not register the activation shortcut; it may be in use: ', '快捷键设置不可用': 'Shortcut settings are unavailable' };
    for (const [zh, en] of Object.entries(errors)) value = value.replaceAll(zh, en);
    for (const key of ['activation', 'sidebar', 'newChat', 'search']) value = value.replaceAll(strings.zh[key], strings.en[key]);
    return value;
  }

  let pageWasTranslated = false;
  const translationSelector = '.xhs-ai-history button, .xhs-ai-history [role="button"], .xhs-ai-history-text-new, .xhs-ai-history-date-label, .xhs-ai-history-empty-text, .xhs-ai-history-search span, .xhs-chat-search input, .xhs-ai-chat-page-main textarea';
  function translatePage(root = document) {
    // Chinese is the site's native language; restore once after switching back.
    if (preferences.language !== 'en' && !pageWasTranslated) return;
    pageWasTranslated = preferences.language === 'en';
    const elements = Array.from(root.querySelectorAll(translationSelector));
    if (root.nodeType === 1 && root.matches(translationSelector)) elements.unshift(root);
    elements.forEach(element => {
      for (const attribute of ['aria-label', 'title', 'placeholder']) {
        const current = element.getAttribute(attribute);
        let values = originalAttributes.get(element);
        if (!values) { values = {}; originalAttributes.set(element, values); }
        if (current && translations[current]) values[attribute] = current;
        const original = values[attribute];
        if (original) { const next = preferences.language === 'en' ? translations[original] : original; if (current !== next) element.setAttribute(attribute, next); }
      }
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (translations[node.textContent.trim()]) originals.set(node, node.textContent.trim());
        const original = originals.get(node);
        if (original) { const next = preferences.language === 'en' ? translations[original] : original; if (node.textContent !== next) node.textContent = next; }
      }
    });
  }

  let lastNativeDark;
  function applyPreferences() {
    const dark = preferences.theme === 'dark' || (preferences.theme === 'system' && media.matches);
    if (document.documentElement.hasAttribute('dark') !== dark) document.documentElement.toggleAttribute('dark', dark);
    if (host && host.hasAttribute('data-dark') !== dark) host.toggleAttribute('data-dark', dark);
    // The same key and dark attribute the website's own menu uses.
    try {
      const serialized = JSON.stringify(preferences);
      if (localStorage.getItem('xhs-pc-theme') !== preferences.theme) localStorage.setItem('xhs-pc-theme', preferences.theme);
      if (localStorage.getItem('pake-dots-preferences') !== serialized) localStorage.setItem('pake-dots-preferences', serialized);
    } catch {}
    const invokeTheme = window.__PAKE_NATIVE__?.core?.invoke;
    if (invokeTheme && lastNativeDark !== dark) {
      lastNativeDark = dark;
      Promise.resolve(invokeTheme('update_theme_mode', { mode: dark ? 'dark' : 'light' })).catch(() => {
        if (lastNativeDark === dark) lastNativeDark = undefined;
      });
    }
    translatePage();
    window.dispatchEvent(new Event('pake-dots-preferences'));
  }

  function display(value) {
    const keys = { Super: '⌘', Cmd: '⌘', CmdOrControl: '⌘', Control: '⌃', Ctrl: '⌃', Alt: '⌥', Option: '⌥', Shift: '⇧', Space: text().space, Comma: ',', Period: '.', Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Minus: '-', Equal: '=', Backquote: '`', Up: '↑', Down: '↓', Left: '←', Right: '→' };
    return value.split('+').map(key => keys[key] ?? key).join(' ');
  }

  function fromEvent(event) {
    if (['Meta', 'Control', 'Alt', 'Shift'].includes(event.key)) return null;
    const parts = [];
    if (event.metaKey) parts.push('Super'); if (event.ctrlKey) parts.push('Control'); if (event.altKey) parts.push('Alt'); if (event.shiftKey) parts.push('Shift');
    if (!parts.length) return null;
    let key = event.code.replace(/^Key|^Digit/, '');
    key = { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right' }[key] ?? key;
    if (!/^(?:[A-Z0-9]|F(?:[1-9]|1\d|2[0-4])|Space|Comma|Period|Slash|Backslash|BracketLeft|BracketRight|Semicolon|Quote|Minus|Equal|Backquote|Enter|Tab|Up|Down|Left|Right|Home|End|PageUp|PageDown|Backspace|Delete)$/.test(key)) return null;
    return [...parts, key].join('+');
  }

  function close(options = {}) {
    if (!host) return;
    host.remove(); host = undefined; anchorElement = undefined; draft = undefined; pending = false;
    if (options.restoreFocus === false) return;
    if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true }); else window.__pakeDotsFocus?.();
  }

  async function setPreference(key, value) {
    if (pending || preferences[key] === value) return;
    pending = true; message = '';
    try { preferences = await invoke('dots_set_preferences', { preferences: { ...preferences, [key]: value } }); applyPreferences(); }
    catch (error) { message = errorText(error); }
    pending = false; if (host) { render(); host.shadowRoot.querySelector(`[data-${key}="${value}"]`)?.focus(); }
  }

  async function setShortcuts(next) {
    if (shortcutPending || Object.keys(defaults).every(key => next[key] === shortcuts[key])) return;
    const editingHost = host;
    shortcutPending = true; message = '';
    editingHost?.shadowRoot.querySelectorAll('input,.reset').forEach(element => { element.disabled = true; });
    try { shortcuts = await invoke('dots_set_shortcuts', { shortcuts: next }); }
    catch (error) { if (host === editingHost) message = errorText(error); }
    finally {
      shortcutPending = false;
      if (host) {
        draft = { ...shortcuts };
        host.shadowRoot.querySelectorAll('input[data-action]').forEach(input => {
          input.value = display(draft[input.dataset.action]); input.disabled = false;
        });
        const reset = host.shadowRoot.querySelector('.reset'); if (reset) reset.disabled = false;
        if (host === editingHost) host.shadowRoot.querySelector('.status').textContent = message;
        if (page === 'main') render();
      }
    }
  }

  const style = `
    :host{position:fixed;inset:0;z-index:2147483647;font:14px -apple-system,BlinkMacSystemFont,sans-serif;color:var(--title,#272727);--dots-surface:var(--elevation-high-background,#fff);--dots-hover:var(--fill1,#f5f5f5);--dots-muted:var(--description,#888);--dots-separator:var(--separator,#e8e8e8)}
    :host([data-dark]){--dots-surface:var(--elevation-high-background,#202020);--dots-hover:var(--fill1,#303030);--dots-muted:var(--description,#aaa);--dots-separator:var(--separator,#393939);color:var(--title,#eee);color-scheme:dark}
    *{box-sizing:border-box}.backdrop{position:absolute;inset:0}.popover{position:absolute;right:12px;top:44px;width:300px;max-width:calc(100vw - 24px);max-height:calc(100dvh - 56px);overflow:auto;background:var(--dots-surface);border:1px solid var(--dots-separator);border-radius:20px;box-shadow:0 8px 40px #0002;padding:8px}
    .popover.keyboard{width:340px}header{display:flex;align-items:center;gap:8px;padding:8px 10px 12px}h1{font-size:16px;font-weight:600;margin:0;flex:1}
    button{font:inherit;color:inherit;cursor:pointer;border:0;background:transparent}button:focus-visible,input:focus-visible{outline:2px solid #42bca8;outline-offset:1px}button:disabled{opacity:.5;cursor:wait}.icon{font-size:19px;line-height:24px;padding:0 4px}.row{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:42px;padding:8px 12px;border-radius:12px;text-align:left;width:100%}.row:hover{background:var(--dots-hover)}.row .label{flex:1}.chevron{color:var(--dots-muted);font-size:20px}.segment{display:flex;background:var(--dots-hover);padding:3px;border-radius:20px;flex-shrink:0}.segment button{min-width:34px;height:28px;border-radius:16px;font-size:12px;padding:0 9px}.segment button[aria-pressed=true]{background:var(--dots-surface);box-shadow:0 1px 5px #0002}.theme button{font-size:16px;padding:0 6px}.hint{margin:0;padding:0 12px 8px;font-size:12px;color:var(--dots-muted);line-height:1.5}
    input{width:132px;flex-shrink:0;min-width:0;border:1px solid var(--dots-separator);border-radius:8px;padding:8px;font:12px -apple-system,sans-serif;text-align:center;background:var(--dots-hover);color:inherit;cursor:pointer}footer{display:flex;align-items:center;gap:8px;padding:8px 8px 2px}footer button{font-size:13px;padding:8px 12px;border-radius:8px;background:var(--dots-hover)}footer .reset{margin-right:auto;background:transparent;color:var(--dots-muted)}
    .logout{color:#c44848}
    .status{font-size:12px;line-height:1.5;color:#c44848;padding:0 12px}.status:empty{display:none}
    @media(max-width:640px){.popover.keyboard .row{gap:6px}.popover.keyboard input{width:132px}}
  `;

  function positionPopover() {
    const popover = host?.shadowRoot.querySelector('.popover');
    if (!popover) return;
    if (!anchorElement?.isConnected || !anchorElement.getClientRects().length) {
      popover.style.left = ''; popover.style.top = ''; popover.style.right = ''; return;
    }
    const anchor = anchorElement.getBoundingClientRect();
    const bounds = popover.getBoundingClientRect();
    popover.style.right = 'auto';
    popover.style.left = `${Math.max(12, Math.min(anchor.left, innerWidth - bounds.width - 12))}px`;
    popover.style.top = `${Math.max(44, anchor.top - bounds.height - 8)}px`;
  }

  function render() {
    const shadow = host.shadowRoot, t = text();
    shadow.innerHTML = `<style>${style}</style><div class="backdrop"><section class="popover ${page === 'keyboard' ? 'keyboard' : ''}" role="dialog" aria-modal="true" ${page === 'keyboard' ? 'aria-labelledby="title"' : `aria-label="${t.title}"`}>${page === 'keyboard' ? `<header><button class="icon back" aria-label="${t.back}">‹</button><h1 id="title">${t.keyboard}</h1></header>` : ''}<div class="content"></div><div class="status" role="status" aria-live="polite"></div></section></div>`;
    shadow.querySelector('.status').textContent = message;
    const content = shadow.querySelector('.content');
    if (page === 'main') {
      content.innerHTML = `<button class="row edit-shortcuts"><span class="label">${t.keyboard}</span><span class="chevron">›</span></button><div class="row"><span class="label">${t.language}</span><div class="segment language"><button data-language="zh" aria-pressed="${preferences.language === 'zh'}">中文</button><button data-language="en" aria-pressed="${preferences.language === 'en'}">EN</button></div></div><div class="row"><span class="label">${t.appearance}</span><div class="segment theme">${[['system', '⚙', t.system], ['light', '☼', t.light], ['dark', '☾', t.dark]].map(([value, icon, title]) => `<button data-theme="${value}" title="${title}" aria-label="${title}" aria-pressed="${preferences.theme === value}">${icon}</button>`).join('')}</div></div><button class="row logout"><span class="label">${pending ? t.loggingOut : t.logout}</span></button>`;
      const logout = shadow.querySelector('.logout'); logout.disabled = pending || shortcutPending;
      logout.onclick = async () => {
        if (pending || shortcutPending) return;
        const editingHost = host; pending = true; message = ''; render();
        try { await invoke('dots_logout'); if (host === editingHost) close({ restoreFocus: false }); }
        catch (error) { pending = false; if (host === editingHost) { message = errorText(error); render(); } }
      };
      shadow.querySelector('.edit-shortcuts').onclick = () => { page = 'keyboard'; message = ''; render(); shadow.querySelector('input').focus(); };
      shadow.querySelectorAll('[data-language]').forEach(button => { button.disabled = pending; button.onclick = () => setPreference('language', button.dataset.language); });
      shadow.querySelectorAll('[data-theme]').forEach(button => { button.disabled = pending; button.onclick = () => setPreference('theme', button.dataset.theme); });
    } else {
      const hint = document.createElement('p'); hint.className = 'hint'; hint.textContent = t.hint; content.append(hint);
      for (const id of Object.keys(defaults)) {
        const row = document.createElement('label'); row.className = 'row';
        const label = document.createElement('span'); label.className = 'label'; label.textContent = id === 'settings' ? t.openSettings : t[id];
        const input = document.createElement('input'); input.readOnly = true; input.dataset.action = id; input.setAttribute('aria-label', label.textContent); input.value = display(draft[id]); input.disabled = shortcutPending;
        input.addEventListener('keydown', event => {
          if (shortcutPending || event.key === 'Tab' || event.key === 'Escape') return;
          event.preventDefault(); event.stopPropagation();
          const value = fromEvent(event);
          if (!value) message = t.modifiers;
          else if (Object.entries(draft).some(([action, existing]) => action !== id && existing === value)) message = t.duplicate;
          else { message = ''; void setShortcuts({ ...shortcuts, [id]: value }); }
          shadow.querySelector('.status').textContent = message;
        });
        row.append(label, input); content.append(row);
      }
      const footer = document.createElement('footer'); footer.innerHTML = `<button class="reset">${t.reset}</button>`; content.append(footer);
      shadow.querySelector('.reset').disabled = shortcutPending;
      shadow.querySelector('.reset').onclick = () => { void setShortcuts({ ...defaults }); };
    }
    if (page === 'keyboard') shadow.querySelector('.back').onclick = () => { page = 'main'; message = ''; render(); };
    shadow.querySelector('.backdrop').onclick = event => { if (event.target === event.currentTarget) close(); };
    shadow.querySelector('.backdrop').onkeydown = event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); }
      if (event.key === 'Tab') {
        const items = Array.from(shadow.querySelectorAll('button,input')).filter(el => !el.disabled);
        if (event.shiftKey && shadow.activeElement === items[0]) { event.preventDefault(); items.at(-1).focus(); }
        if (!event.shiftKey && shadow.activeElement === items.at(-1)) { event.preventDefault(); items[0].focus(); }
      }
    };
    host.toggleAttribute('data-dark', preferences.theme === 'dark' || (preferences.theme === 'system' && media.matches));
    positionPopover();
  }

  function open(options = {}) {
    if (host) { if (options.anchor) { anchorElement = options.anchor; positionPopover(); } host.shadowRoot.querySelector('button')?.focus(); return; }
    if (!document.body) { document.addEventListener('DOMContentLoaded', () => open(options), { once: true }); return; }
    anchorElement = options.anchor;
    previousFocus = document.activeElement; draft = { ...shortcuts }; page = 'main'; message = ''; pending = false;
    host = document.createElement('div'); host.id = 'pake-dots-settings'; host.attachShadow({ mode: 'open' }); document.body.append(host); render(); host.shadowRoot.querySelector('button').focus();
  }

  window.__pakeDotsSettings = { open, close, isOpen: () => !!host, shortcuts: () => ({ ...shortcuts }), preferences: () => ({ ...preferences }), fromEvent, display, translatePage };
  media.addEventListener('change', () => {
    if (preferences.theme === 'system' && lastNativeDark !== media.matches) applyPreferences();
  });
  let positionFrame;
  window.addEventListener('resize', () => {
    if (!host || positionFrame) return;
    positionFrame = requestAnimationFrame(() => { positionFrame = undefined; positionPopover(); });
  });
  invoke('dots_get_shortcuts').then(value => { shortcuts = value; }).catch(() => {});
  invoke('dots_get_preferences').then(value => { preferences = value; applyPreferences(); }).catch(applyPreferences);
})();

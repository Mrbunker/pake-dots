(() => {
  'use strict';
  if (window.top !== window || window.__pakeDotsScreenshot) return;
  const actionSelector = '.xhs-ai-answer-actions-v3, .xhs-ai-copy-bar';
  const regenerateSelector = '.xhs-regenerate-button, button[aria-label="重新生成"], button[aria-label="Regenerate"]';
  const copySelector = 'button[aria-label="复制回答"], button[aria-label="Copy Answer"], .xhs-copy-button';
  const excluded = '.xhs-ai-answer-actions-v3, .xhs-ai-copy-bar, .xhs-user-message-actions, .xhs-regenerate-button, .pake-dots-screenshot, .round-anchor, .xhs-search-history-after, .xhs-ai-output-end, .xhs-delete-round__checkbox, [role="tooltip"]';
  const corner = 'M9.333 2.333H6.533C4.213 2.333 2.333 4.213 2.333 6.533V9.333a1.05 1.05 0 0 0 2.1 0v-2.8c0-1.16.94-2.1 2.1-2.1h2.8a1.05 1.05 0 0 0 0-2.1Z';
  const rotations = [0, 90, 180, 270];
  const icon = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 28 28" fill="currentColor">${rotations.map(angle => `<path d="${corner}" transform="rotate(${angle} 14 14)"/>`).join('')}</svg>`;
  const iconMask = `url("data:image/svg+xml,${encodeURIComponent(icon.replaceAll('currentColor', '#000'))}")`;
  const english = () => window.__pakeDotsSettings?.preferences().language === 'en';
  const label = () => english() ? 'Copy Q&A as Image' : '截图并复制问答';
  let frame, busy = false, toastTimer;
  const buttons = new Set();
  const iconSources = new WeakMap();
  const findCopy = group => [...group.querySelectorAll(copySelector)].find(element => !element.classList.contains('pake-dots-screenshot'));
  function matchCopyIcon(button, group) {
    const copy = findCopy(group); if (!copy) return;
    // Reuse the original component's scoped styles and rendering mechanism.
    // A color measured on the button alone misses SVG and mask-specific rules.
    const classes = [...copy.classList].filter(name => !name.endsWith('--copied')).concat('pake-dots-screenshot').join(' ');
    if (button.className !== classes) button.className = classes;
    for (const attribute of copy.attributes) {
      if (attribute.name.startsWith('data-v-') && button.getAttribute(attribute.name) !== attribute.value) button.setAttribute(attribute.name, attribute.value);
    }
    for (const property of [...button.style]) if (property !== '--xhs-answer-copy-icon' && !copy.style.getPropertyValue(property)) button.style.removeProperty(property);
    for (const property of copy.style) button.style.setProperty(property, copy.style.getPropertyValue(property), copy.style.getPropertyPriority(property));
    button.style.setProperty('--xhs-answer-copy-icon', iconMask);
    const sourceSvg = copy.querySelector('svg');
    const signature = sourceSvg?.outerHTML ?? '';
    if (iconSources.get(button) !== signature) {
      const svg = sourceSvg?.cloneNode(false) ?? document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 28 28');
      svg.setAttribute('fill', 'currentColor'); svg.removeAttribute('stroke');
      if (!sourceSvg) { svg.setAttribute('width', '18'); svg.setAttribute('height', '18'); svg.classList.add('xhs-copy-button-icon'); }
      svg.classList.remove('xhs-copy-button-icon--check'); svg.classList.add('xhs-copy-button-icon--copy');
      const originalPath = sourceSvg?.querySelector('path');
      for (const angle of rotations) {
        const path = originalPath?.cloneNode(false) ?? document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', corner); path.setAttribute('transform', `rotate(${angle} 14 14)`);
        path.setAttribute('fill', 'currentColor'); path.setAttribute('stroke', 'none');
        path.style.stroke = 'none'; svg.append(path);
      }
      button.replaceChildren(svg); iconSources.set(button, signature);
    }
  }
  function notify(message) {
    let toast = document.querySelector('#pake-dots-screenshot-status');
    if (!toast) {
      toast = document.createElement('div'); toast.id = 'pake-dots-screenshot-status';
      toast.setAttribute('role', 'status'); toast.setAttribute('data-pake-dots-portal', '');
      document.body.append(toast);
    }
    toast.textContent = message;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.remove(), 3500);
  }
  function cloneRound(round) {
    const clone = round.cloneNode(true);
    // Freeze the visible answer version and its styles, without changing the live chat.
    const originals = [round, ...round.querySelectorAll('*')];
    const copies = [clone, ...clone.querySelectorAll('*')];
    originals.forEach((node, index) => {
      const copy = copies[index], style = getComputedStyle(node);
      for (const property of style) copy.style.setProperty(property, style.getPropertyValue(property));
      copy.removeAttribute('id'); copy.removeAttribute('inert');
      for (const attribute of [...copy.attributes]) if (/^on/i.test(attribute.name)) copy.removeAttribute(attribute.name);
      copy.style.setProperty('animation', 'none', 'important');
      copy.style.setProperty('transition', 'none', 'important');
      if (node instanceof HTMLImageElement && node.currentSrc) {
        copy.src = node.currentSrc; copy.removeAttribute('srcset'); copy.loading = 'eager';
      }
      if (node instanceof HTMLCanvasElement) copy.getContext('2d')?.drawImage(node, 0, 0);
    });
    clone.querySelectorAll(`${excluded}, script, iframe, object, embed`).forEach(node => node.remove());
    for (const node of [clone, ...clone.querySelectorAll('.xhs-delete-round__content, .user-message-impression-wrapper, .xhs-ai-message-copy-wrapper, .ai-message')]) {
      for (const [property, value] of Object.entries({height: 'auto', minHeight: '0', maxHeight: 'none', overflow: 'visible', position: 'relative', transform: 'none'})) {
        node.style.setProperty(property.replace(/[A-Z]/g, x => `-${x.toLowerCase()}`), value, 'important');
      }
    }
    clone.style.setProperty('margin', '0', 'important');
    clone.style.setProperty('width', '100%', 'important');
    return clone;
  }
  async function render(round) {
    const content = cloneRound(round);
    // XHS varies the message wrapper classes across accounts and versions.
    // The answer action row already identifies a capturable round.
    if (!content.textContent.trim() && !content.querySelector('img, canvas, svg')) {
      throw new Error(english() ? 'There is no content to capture' : '这轮对话暂无可截图内容');
    }
    const host = document.createElement('div'); host.dataset.pakeDotsCapture = '';
    host.setAttribute('data-pake-dots-portal', '');
    const dark = document.documentElement.hasAttribute('dark');
    const width = Math.max(320, Math.ceil(round.getBoundingClientRect().width));
    host.style.cssText = `position:fixed;left:-10000px;top:0;width:${width + 48}px;padding:24px;box-sizing:border-box;background:${dark ? '#181818' : '#fff'};color:${dark ? '#eee' : '#222'};pointer-events:none;`;
    host.append(content); document.body.append(host);
    try {
      await document.fonts?.ready;
      const height = Math.ceil(host.getBoundingClientRect().height);
      // Stay within WebKit's canvas area limit while keeping the entire answer.
      const scale = Math.min(2, Math.sqrt(24_000_000 / ((width + 48) * height)), 16000 / height);
      if (!height || scale < 0.5) throw new Error(english() ? 'This answer is too long for one image' : '回答过长，无法生成一张完整图片');
      if (/Mac/.test(navigator.platform) && typeof window.__TAURI_INTERNALS__?.invoke === 'function') {
        // WebKit's native snapshot does not read a JavaScript canvas, so CDN
        // images and inline SVGs cannot taint the exported image.
        const snapshot = host.cloneNode(true);
        snapshot.style.position = 'relative'; snapshot.style.left = '0';
        const html = `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:${dark ? '#181818' : '#fff'};overflow:hidden}</style>${snapshot.outerHTML}`;
        return await window.__PAKE_NATIVE__.core.invoke('dots_render_screenshot', { html, width: width + 48, height, scale });
      }
      const canvas = await window.__pakeDotsHtml2Canvas(host, {
        backgroundColor: dark ? '#181818' : '#fff', scale, useCORS: true,
        logging: false, imageTimeout: 10000, width: width + 48, height,
      });
      const png = canvas.toDataURL('image/png');
      if (!png.startsWith('data:image/png;base64,')) throw new Error('Could not render screenshot');
      return png.slice('data:image/png;base64,'.length);
    } finally { host.remove(); }
  }
  async function capture(button) {
    if (busy) return;
    const round = button.closest('.round-item'); if (!round) return;
    busy = true;
    for (const entry of buttons) { entry.disabled = true; entry.setAttribute('aria-busy', 'true'); }
    notify(english() ? 'Creating image…' : '正在生成截图…');
    try {
      const png = await render(round);
      const invoke = window.__PAKE_NATIVE__?.core?.invoke;
      if (!invoke) throw new Error(english() ? 'Copy images in the Dots app' : '请在 Dots 应用中复制截图');
      await invoke('dots_copy_screenshot', { png });
      notify(english() ? 'Image copied to clipboard' : '截图已复制到剪贴板');
    } catch (error) {
      notify(english() ? `Could not copy image: ${error.message ?? error}` : `截图失败：${error.message ?? error}`);
    } finally {
      busy = false;
      for (const entry of buttons) { entry.disabled = false; entry.removeAttribute('aria-busy'); }
    }
  }
  function sync() {
    frame = undefined;
    for (const button of buttons) if (!button.isConnected) buttons.delete(button);
    if (!/^\/ai_chat(?:_tab)?\/?$/.test(location.pathname)) return;
    const groups = new Set(document.querySelectorAll(`.round-item ${actionSelector.split(', ').join(', .round-item ')}`));
    // Legacy answers place regenerate directly beside the copy button.
    document.querySelectorAll('.round-item .xhs-regenerate-button').forEach(button => groups.add(button.parentElement));
    for (const group of groups) {
      if (group.matches('.xhs-ai-copy-bar') && group.querySelector('.xhs-ai-answer-actions-v3')) continue;
      let button = group.querySelector('.pake-dots-screenshot');
      if (!button) {
        button = document.createElement('button'); button.type = 'button';
        button.className = 'pake-dots-screenshot'; button.innerHTML = icon;
        button.disabled = busy;
        button.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); capture(button); });
        buttons.add(button);
      }
      // Keep the site's tooltip wrapper intact; add our control next to it.
      let anchor = findCopy(group) ?? group.firstElementChild;
      while (anchor?.parentElement && anchor.parentElement !== group) anchor = anchor.parentElement;
      if (anchor?.parentElement === group) { if (anchor.nextElementSibling !== button) anchor.after(button); }
      else if (button.parentElement !== group) group.append(button);
      if (button.title !== label()) { button.title = label(); button.setAttribute('aria-label', label()); }
      matchCopyIcon(button, group);
    }
  }
  // WebKit suspends animation frames in hidden accessory windows. These updates
  // only touch controls, so a timer also keeps them ready before the next reveal.
  const schedule = () => { if (!frame) frame = setTimeout(sync, 0); };
  function start() {
    new MutationObserver(records => {
      // Streaming text does not require scanning the chat. Only react to action rows.
      if (records.some(record => !record.target.closest?.('[data-pake-dots-capture]') && (
        [...record.removedNodes].some(node => node.nodeType === 1 && node.matches('.pake-dots-screenshot'))
        || [...record.addedNodes].some(node => node.nodeType === 1 && !node.closest('[data-pake-dots-capture]')
          && (node.matches(`${actionSelector}, ${regenerateSelector}`) || node.querySelector(`${actionSelector}, ${regenerateSelector}`)))))) schedule();
    }).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('pake-dots-preferences', schedule);
    // Async XHS styles can finish after the action rows were inserted. Refresh
    // the measured appearance after stylesheet load and application activation.
    document.addEventListener('load', event => {
      if (event.target instanceof HTMLLinkElement && event.target.rel === 'stylesheet') schedule();
    }, true);
    window.addEventListener('load', schedule);
    window.addEventListener('focus', schedule);
    new MutationObserver(schedule).observe(document.documentElement, { attributes: true, attributeFilter: ['dark'] });
    sync();
  }
  window.__pakeDotsScreenshot = { render, sync };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})();

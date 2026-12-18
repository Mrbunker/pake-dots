async function activationSidebarScenarios(source, css, before) {
  const results = [];
  const check = (name, ok) => results.push({ name, ok: !!ok });
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function fixture(code, width, { expanded = true, popup = false, delayed = false, floating = width < 960, mask = floating } = {}) {
    const frame = document.createElement('iframe');
    frame.style.cssText = `width:${width}px;height:680px;border:0`;
    document.body.append(frame);
    const win = frame.contentWindow, doc = frame.contentDocument;
    doc.open();
    doc.write(`<html><head><style>
      body{margin:0}.xhs-ai-chat-page{display:flex;height:100vh}.xhs-ai-history{width:0}
      .xhs-ai-history-expanded{width:240px;flex-shrink:0}.xhs-ai-history-panel{position:relative;display:flex;flex-direction:column;height:100%;background:#f5f5f5}
      .xhs-ai-chat-page-main{flex:1;min-width:0}.xhs-ai-history-overlay{position:fixed;inset:0;background:rgba(0,0,0,.3);z-index:99}
      @media(max-width:959.98px){.xhs-ai-history-expanded{width:0}.xhs-ai-history-panel{position:fixed;top:0;left:0;width:280px;height:100vh;z-index:100}}
      </style><style>${css}</style></head><body><div id="global" data-logged="1"><div class="xhs-ai-chat-page"><aside class="xhs-ai-history ${expanded ? 'xhs-ai-history-expanded' : ''}">${expanded ? `<div class="xhs-ai-history-panel" style="position:${floating ? 'fixed' : 'relative'}"><button aria-label="收起侧边栏">Close history</button><div class="xhs-ai-history-list">History</div></div>` : ''}</aside><main class="xhs-ai-chat-page-main"><textarea name="aiSearchTextarea">draft text</textarea></main></div></div>${expanded && mask ? '<div class="xhs-ai-history-overlay"></div>' : ''}${popup ? '<div class="xhs-chat-search" role="dialog"><button aria-label="关闭">Close search</button></div>' : ''}</body></html>`);
    doc.close(); await wait(40);
    const panel = doc.querySelector('.xhs-ai-history-panel'), input = doc.querySelector('textarea');
    let closes = 0, escapes = 0, popupCloses = 0, closing = false;
    const close = () => {
      if (!panel?.isConnected || closing) return;
      closing = true; closes++;
      const remove = () => { panel.remove(); doc.querySelector('.xhs-ai-history-overlay')?.remove(); doc.querySelector('.xhs-ai-history').classList.remove('xhs-ai-history-expanded'); };
      if (delayed) win.setTimeout(remove, 180); else remove();
    };
    if (panel) panel.querySelector('button').onclick = close;
    const overlay = doc.querySelector('.xhs-ai-history-overlay'); if (overlay) overlay.onclick = close;
    const search = doc.querySelector('.xhs-chat-search'); if (search) search.querySelector('button').onclick = () => { popupCloses++; search.remove(); };
    win.__pakeDotsSettings = { close() {}, isOpen: () => false, preferences: () => ({language:'zh'}), translatePage() {}, shortcuts: () => ({}), fromEvent: () => null };
    const proxy = new Proxy(win, { get(target, key) { if (key === 'top') return proxy; const value = Reflect.get(target,key,target); return typeof value === 'function' ? value.bind(target) : value; } });
    const Mouse = function(type, options) { return new win.MouseEvent(type, {...options, view: win}); };
    win.Function('window','document','location','MouseEvent',code)(proxy,doc,{hostname:'www.xiaohongshu.com',pathname:'/ai_chat',replace() {}},Mouse);
    // The site's Escape handler would also close a fixed sidebar.
    doc.addEventListener('keydown', event => { if (event.key === 'Escape') { escapes++; close(); } });
    await wait(40);
    input.setSelectionRange(2,5); input.blur();
    win.__pakeDotsAction('activation'); await wait(360);
    return { frame, win, doc, panel, input, counts: () => ({closes, escapes, popupCloses}) };
  }
  let reproducedBeforeFix = null;
  if (before) { const f = await fixture(before,860,{floating:false}); reproducedBeforeFix = !f.panel.isConnected; f.frame.remove(); }
  for (const width of [400,860,959,960,1280]) {
    const f = await fixture(source,width), count = f.counts();
    check(`Activation ${width < 960 ? 'closes floating' : 'preserves fixed'} sidebar at ${width}px`, width < 960 ? !f.panel.isConnected && count.closes === 1 : f.panel.isConnected && count.closes === 0);
    check(`Activation does not send global Escape at ${width}px`,count.escapes === 0);
    check(`Activation focuses composer and preserves draft/caret at ${width}px`,f.doc.activeElement === f.input && f.input.value === 'draft text' && f.input.selectionStart === 2 && f.input.selectionEnd === 5);
    f.frame.remove();
  }
  const collapsed = await fixture(source,400,{expanded:false});
  check('Activation leaves a collapsed small-screen sidebar collapsed',!collapsed.doc.querySelector('.xhs-ai-history-panel')&&collapsed.counts().closes===0&&collapsed.doc.activeElement===collapsed.input);collapsed.frame.remove();
  const delayed = await fixture(source,860,{delayed:true});
  check('Delayed floating-sidebar dismissal finishes and composer receives focus',!delayed.panel.isConnected&&delayed.doc.activeElement===delayed.input&&delayed.counts().closes===1);delayed.frame.remove();
  const popup = await fixture(source,1280,{popup:true});
  check('Search closes without changing the fixed sidebar',popup.counts().popupCloses===1&&popup.panel.isConnected&&popup.doc.activeElement===popup.input);popup.frame.remove();
  const narrowFixed = await fixture(source,860,{floating:false});
  check('Narrow window keeps a docked sidebar without a mask',narrowFixed.panel.isConnected&&narrowFixed.counts().closes===0&&narrowFixed.doc.activeElement===narrowFixed.input);narrowFixed.frame.remove();
  const wideFloating = await fixture(source,1280,{floating:true});
  check('Wide window closes a real floating sidebar with a mask',!wideFloating.panel.isConnected&&wideFloating.counts().closes===1&&wideFloating.doc.activeElement===wideFloating.input);wideFloating.frame.remove();
  const noMask = await fixture(source,1280,{floating:true,mask:false});
  check('Out-of-flow sidebar without a mask is preserved',noMask.panel.isConnected&&noMask.counts().closes===0);noMask.frame.remove();
  const dockedMask = await fixture(source,860,{floating:false,mask:true});
  check('A mask alone does not close a docked sidebar',dockedMask.panel.isConnected&&dockedMask.counts().closes===0);dockedMask.frame.remove();
  return {passed:results.every(result=>result.ok)&&reproducedBeforeFix!==false,reproducedBeforeFix,results};
}

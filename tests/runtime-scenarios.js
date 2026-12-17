async function runtimeScenarios() {
  const results = [];
  const check = (name, ok, details) => results.push({ name, ok: !!ok, ...(details ? { details } : {}) });
  const pause = () => new Promise(resolve => setTimeout(resolve, 140));
  async function fixture(language = 'zh', theme = 'light') {
    const frame = document.createElement('iframe'); frame.style.cssText = 'width:860px;height:680px'; document.body.append(frame);
    const win = frame.contentWindow, doc = win.document;
    doc.open(); doc.write('<html><head></head><body><div id="global" data-logged="1"><div class="main-container"><div class="xhs-ai-chat-page"><div class="xhs-ai-history"><div class="xhs-ai-history-collapsed"><svg class="xhs-ai-history-icon-btn" role="button" aria-label="展开侧边栏" width="24" height="24"></svg><button class="xhs-ai-history-icon-btn" aria-label="新对话" title="新对话"></button></div><div class="xhs-ai-history-list">' + Array.from({length:300}, () => '<span class="xhs-ai-history-date-label">今天</span>').join('') + '</div></div><div class="xhs-ai-chat-page-main"><div class="chat-container"><div class="scroll-container"><p id="message">Draft</p></div><textarea name="aiSearchTextarea">draft text</textarea></div></div></div></div></div></body></html>'); doc.close();
    const style = doc.createElement('style'); style.textContent = CSS_SOURCE; doc.head.append(style);
    const media = { matches: false, handlers: [], addEventListener(_, handler) { this.handlers.push(handler); }, change(dark) { this.matches = dark; this.handlers.forEach(handler => handler({matches:dark})); } };
    win.matchMedia = () => media;
    let preferences = { language, theme };
    const defaults = {activation:'Alt+Space',sidebar:'Super+B',newChat:'Super+N',search:'Super+K',settings:'Super+Comma'};
    const calls = [];
    win.__PAKE_NATIVE__ = {core:{invoke:async (command,args) => { calls.push(command); if(command==='dots_get_preferences')return preferences; if(command==='dots_get_shortcuts')return defaults; if(command==='dots_set_preferences')return preferences={...args.preferences}; if(command==='dots_set_shortcuts')return args.shortcuts; }}};
    win.__runtimeCounts = {sync:0,header:0,fullTranslations:0,scopedTranslations:0};
    const proxy = new Proxy(win, {get(target,key) { if(key==='top')return proxy; const value=Reflect.get(target,key,target); return typeof value==='function'?value.bind(target):value; }});
    win.Function('window','document', SETTINGS_SOURCE)(proxy,doc);
    const source = DOTS_SOURCE.replace('  function sync() {','  function sync() { window.__runtimeCounts.sync++;').replace('  function syncHeaderActions() {','  function syncHeaderActions() { window.__runtimeCounts.header++;');
    win.Function('window','document','location',source)(proxy,doc,{hostname:'www.xiaohongshu.com',pathname:'/ai_chat',replace:()=>{}});
    const translate=win.__pakeDotsSettings.translatePage;
    win.__pakeDotsSettings.translatePage=(root=doc)=>{win.__runtimeCounts[root===doc?'fullTranslations':'scopedTranslations']++; return translate(root);};
    await pause(); await pause();
    const reset=()=>{Object.keys(win.__runtimeCounts).forEach(key=>win.__runtimeCounts[key]=0);calls.length=0;};
    const cleanup=()=>{win.dispatchEvent(new win.Event('blur'));frame.remove();};
    return {win,doc,media,calls,reset,cleanup,counts:win.__runtimeCounts};
  }
  const f=await fixture(); f.reset();
  check('Header controls keep original titles without injected SVG title',!f.doc.querySelector('.xhs-ai-history-collapsed svg title')&&!f.doc.querySelector('.xhs-ai-history-collapsed svg').hasAttribute('title')&&f.doc.querySelector('.xhs-ai-history-collapsed button').title==='新对话');
  let writes=0;
  const observer=new f.win.MutationObserver(records=>writes+=records.length);
  observer.observe(f.doc.body,{attributes:true,subtree:true,attributeFilter:['data-pake-dots-shell','data-pake-dots-content','data-pake-dots-portal']});
  for(let i=0;i<30;i++){f.doc.querySelector('.xhs-ai-history-icon-btn').classList.toggle('hover');f.win.dispatchEvent(new f.win.Event('resize'));f.doc.querySelector('#message').textContent='Message '+i;await new Promise(resolve=>f.win.requestAnimationFrame(resolve));}
  await pause(); observer.disconnect();
  check('Hover, resize and streaming cause no full synchronization',f.counts.sync===0,{...f.counts});
  check('Stable AI layout markers are not rewritten',writes===0,{writes});
  check('Resize still updates header alignment',f.counts.header>0);
  const portal=f.doc.createElement('div');portal.className='note-detail-mask';f.doc.body.append(portal);await pause();
  check('New reference popup is preserved',portal.hasAttribute('data-pake-dots-portal'));
  f.reset();for(let i=0;i<30;i++){const p=f.doc.createElement('p');p.textContent='Comment '+i;portal.append(p);await new Promise(resolve=>f.win.requestAnimationFrame(resolve));}await pause();
  check('Reference comments cause no full synchronization',f.counts.sync===0,{...f.counts});
  portal.remove();await pause();check('Closing reference popup clears reference state',!f.doc.documentElement.classList.contains('pake-dots-reference'));
  f.doc.querySelector('textarea').blur();f.win.__pakeDotsAction('activation');f.doc.dispatchEvent(new f.win.Event('pointerdown',{bubbles:true}));await pause();
  check('Pointer interaction cancels delayed activation focus',f.doc.activeElement!==f.doc.querySelector('textarea'));
  f.cleanup();

  const en=await fixture('en');check('Existing English labels translate',en.doc.querySelector('.xhs-ai-history-date-label').textContent==='Today');en.reset();
  const label=en.doc.createElement('span');label.className='xhs-ai-history-date-label';label.textContent='昨天';en.doc.querySelector('.xhs-ai-history-list').append(label);await pause();await pause();
  check('New English label translates without full scan',label.textContent==='Yesterday'&&en.counts.sync===0&&en.counts.fullTranslations===0,{...en.counts});
  label.textContent='今天';await pause();await pause();check('Replaced label text translates without full scan',label.textContent==='Today'&&en.counts.sync===0);
  en.win.__pakeDotsSettings.open();en.doc.querySelector('#pake-dots-settings').shadowRoot.querySelector('[data-language="zh"]').click();await pause();
  check('Switching back restores all labels',Array.from(en.doc.querySelectorAll('.xhs-ai-history-date-label')).every(element=>element.textContent==='今天'));
  en.cleanup();

  const t=await fixture('zh','light');t.reset();for(let i=0;i<20;i++)t.media.change(i%2===0);await pause();
  check('Fixed theme ignores system appearance changes',t.calls.length===0&&t.counts.sync===0,{calls:[...t.calls],...t.counts});
  t.win.__pakeDotsSettings.open();let shadow=t.doc.querySelector('#pake-dots-settings').shadowRoot;
  shadow.querySelector('[data-theme="light"]').click();await pause();check('Selecting current preference sends no IPC',t.calls.length===0);
  shadow.querySelector('[data-language="en"]').click();await pause();check('Language change sends no duplicate theme IPC',t.calls.filter(c=>c==='dots_set_preferences').length===1&&!t.calls.includes('update_theme_mode'));
  shadow=t.doc.querySelector('#pake-dots-settings').shadowRoot;t.reset();shadow.querySelector('[data-theme="dark"]').click();await pause();check('Theme change updates native appearance once',t.calls.filter(c=>c==='update_theme_mode').length===1&&t.doc.documentElement.hasAttribute('dark'));
  shadow=t.doc.querySelector('#pake-dots-settings').shadowRoot;t.media.matches=false;shadow.querySelector('[data-theme="system"]').click();await pause();t.reset();t.media.change(true);await pause();check('System theme still follows OS appearance',t.calls.filter(c=>c==='update_theme_mode').length===1&&t.doc.documentElement.hasAttribute('dark'));
  t.reset();t.media.change(true);await pause();check('Unchanged system theme sends no IPC or full synchronization',t.calls.length===0&&t.counts.sync===0);
  t.win.__pakeDotsSettings.close({restoreFocus:false});t.doc.querySelector('textarea').remove();await pause();
  let timerRuns=0;const set=t.win.setTimeout.bind(t.win);t.win.setTimeout=(fn,delay,...args)=>set(()=>{timerRuns++;fn(...args);},delay);
  t.win.__pakeDotsFocus();t.win.dispatchEvent(new t.win.Event('blur'));await new Promise(resolve=>setTimeout(resolve,220));check('Blur cancels outstanding focus retry',timerRuns===0);
  t.cleanup();
  return {passed:results.every(result=>result.ok),results};
}

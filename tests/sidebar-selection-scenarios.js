async function sidebarSelectionScenarios(source, before) {
  const results = [], check = (name, ok) => results.push({name,ok:!!ok});
  const pause = ms => new Promise(resolve => setTimeout(resolve,ms));
  async function fixture(code, floating, kind, {late=false,rebuild=false}={}) {
    const frame=document.createElement('iframe');frame.style.cssText=`width:${floating?1280:860}px;height:680px;border:0`;document.body.append(frame);
    const win=frame.contentWindow,doc=frame.contentDocument;
    const content='<button class="xhs-ai-history-inner-chat">Main</button><div class="xhs-ai-history-new-chat" role="button" aria-label="新对话"><span class="xhs-ai-history-text-new">New</span></div><div class="xhs-ai-history-list"><div class="xhs-ai-history-item"><span class="xhs-ai-history-item-title">Saved</span><button class="xhs-ai-history-item-more">More</button><input type="checkbox"></div></div><button class="xhs-ai-history-search">Search</button>';
    doc.open();doc.write(`<html><head><style>body{margin:0}.xhs-ai-chat-page{display:flex;height:100vh}.xhs-ai-history{flex-shrink:0}.xhs-ai-chat-page-main{flex:1;min-width:0}</style></head><body><div id="global" data-logged="1"><div class="xhs-ai-chat-page"><aside class="xhs-ai-history xhs-ai-history-expanded"><div class="xhs-ai-history-panel" style="position:${floating?'fixed':'relative'};left:0;top:0;width:280px;height:100vh;display:flex;flex-direction:column;z-index:100">${content}</div></aside><main class="xhs-ai-chat-page-main"><textarea name="aiSearchTextarea"></textarea><p id="selected"></p></main></div></div>${floating?'<div class="xhs-ai-history-overlay" style="position:fixed;inset:0;z-index:99;background:rgba(0,0,0,.3)"></div>':''}</body></html>`);doc.close();await pause(40);
    let panel=doc.querySelector('.xhs-ai-history-panel'),selected=0,closes=0,attached=true,settings=0,auxiliary=0;
    const close=()=>{if(!panel.isConnected)return;closes++;panel.remove();doc.querySelector('.xhs-ai-history-overlay')?.remove();doc.querySelector('.xhs-ai-history').classList.remove('xhs-ai-history-expanded')};
    const overlay=doc.querySelector('.xhs-ai-history-overlay');if(overlay)overlay.onclick=close;
    const choose=(event,newChat=false)=>{event.stopPropagation();selected++;attached&&=panel.isConnected;doc.querySelector('#selected').textContent=newChat?'New':'Saved';if(newChat)win.setTimeout(()=>{const next=doc.createElement('textarea');next.name='aiSearchTextarea';next.value='new draft';doc.querySelector('textarea').replaceWith(next)},70)};
    function bind(){panel.querySelector('.xhs-ai-history-item').onclick=event=>choose(event);panel.querySelector('.xhs-ai-history-inner-chat').onclick=event=>choose(event);panel.querySelector('.xhs-ai-history-new-chat').onclick=event=>choose(event,true);for(const el of panel.querySelectorAll('.xhs-ai-history-item-more,input,.xhs-ai-history-search'))el.onclick=event=>{event.stopPropagation();auxiliary++};}
    bind();
    let settingsOpen=false;
    win.__pakeDotsSettings={isOpen:()=>settingsOpen,open:()=>{settings++;settingsOpen=true},close:()=>{settingsOpen=false},preferences:()=>({language:'zh'}),translatePage(){},shortcuts:()=>({newChat:'Super+N'}),fromEvent:event=>event.metaKey&&event.code==='KeyN'?'Super+N':null};
    const proxy=new Proxy(win,{get(target,key){if(key==='top')return proxy;const value=Reflect.get(target,key,target);return typeof value==='function'?value.bind(target):value}});
    const Mouse=function(type,options){return new win.MouseEvent(type,{...options,view:win})};
    win.Function('window','document','location','MouseEvent',code)(proxy,doc,{hostname:'www.xiaohongshu.com',pathname:'/ai_chat',replace(){}},Mouse);await pause(50);
    if(rebuild){const next=doc.createElement('div');next.className='xhs-ai-history-panel';next.style.cssText=panel.style.cssText;next.innerHTML=content;panel.replaceWith(next);panel=next;bind();await pause(50)}
    let target;
    if(late){target=doc.createElement('div');target.className='xhs-ai-history-item';target.textContent='Late';target.onclick=event=>choose(event);panel.querySelector('.xhs-ai-history-list').append(target)}
    else target=panel.querySelector({'history':'.xhs-ai-history-item-title','main':'.xhs-ai-history-inner-chat','new':'.xhs-ai-history-text-new','keyboard':'.xhs-ai-history-text-new','more':'.xhs-ai-history-item-more','search':'.xhs-ai-history-search','settings':'.pake-dots-sidebar-settings','checkbox':'input','modified':'.xhs-ai-history-item-title'}[kind]);
    if(kind==='keyboard')doc.dispatchEvent(new win.KeyboardEvent('keydown',{key:'n',code:'KeyN',metaKey:true,bubbles:true}));
    else if(kind==='modified')target.dispatchEvent(new win.MouseEvent('click',{bubbles:true,button:0,metaKey:true}));
    else target.click();
    await pause(300);
    return {frame,doc,panel,counts:()=>({selected,closes,attached,settings,auxiliary})};
  }
  let reproducedBeforeFix=null;
  if(before){const f=await fixture(before,true,'history');reproducedBeforeFix=f.panel.isConnected&&f.counts().selected===1;f.frame.remove()}
  for(const floating of [true,false])for(const kind of ['history','main','new','keyboard']){
    const f=await fixture(source,floating,kind),c=f.counts(),label=`${kind} in ${floating?'floating':'docked'} sidebar`;
    check(`Native selection runs once before dismissal: ${label}`,c.selected===1&&c.attached);
    check(`Sidebar has the correct state: ${label}`,floating?!f.panel.isConnected&&c.closes===1:f.panel.isConnected&&c.closes===0);
    if((kind==='new'&&floating)||kind==='keyboard')check(`New conversation composer receives focus: ${label}`,f.doc.activeElement===f.doc.querySelector('textarea')&&f.doc.querySelector('textarea').value==='new draft');
    f.frame.remove();
  }
  for(const kind of ['more','search','settings','checkbox','modified']){
    const f=await fixture(source,true,kind);check(`Non-selection control keeps the floating sidebar: ${kind}`,f.panel.isConnected&&f.counts().closes===0);if(kind==='settings')check('Settings still opens from its sidebar button',f.counts().settings===1);f.frame.remove();
  }
  for(const mode of ['late','rebuild']){const f=await fixture(source,true,'history',{[mode]:true});check(`Delegation handles ${mode} conversation rows`,!f.panel.isConnected&&f.counts().selected===1&&f.counts().attached);f.frame.remove()}
  return {passed:results.every(r=>r.ok)&&reproducedBeforeFix!==false,reproducedBeforeFix,results};
}

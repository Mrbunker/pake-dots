import fs from 'node:fs';

// Generate a DevTools script using the current injection, with real DOM fixtures
// and a controlled location/IPC bridge so no account or network is required.
const source = fs.readFileSync('inject/dots.js', 'utf8');
const original = fs.readFileSync('artifacts/change-backup-20261217/dots.js', 'utf8');
const script = async (source, original) => {
  const results = [];
  const check = (name, ok) => results.push({ name, ok: !!ok });
  const pause = () => new Promise(resolve => setTimeout(resolve, 120));
  async function fixture({ code = source, path = '/explore', bridge = 'success', login = false, staleLogin = false } = {}) {
    const frame = document.createElement('iframe');
    frame.style.cssText = 'width:860px;height:680px';
    document.body.append(frame);
    const win = frame.contentWindow;
    const doc = frame.contentDocument;
    doc.open();
    doc.write(`<html><body><div id="global" data-logged="${login ? '0' : '1'}"></div>${path.startsWith('/ai_chat') ? '<div class="xhs-ai-chat-page"><div class="xhs-ai-chat-page-main"><textarea name="aiSearchTextarea">draft text</textarea></div></div>' : '<main>Home</main>'}${login ? '<div class="login-modal"><div class="login-container"><input></div></div>' : ''}</body></html>`);
    doc.close();
    await pause();
    const calls = [], navigations = [];
    const location = { hostname: 'www.xiaohongshu.com', pathname: path, replace: url => navigations.push(url) };
    let closed = 0;
    win.__pakeDotsSettings = { close: () => closed++, isOpen: () => false, preferences: () => ({ language: 'zh' }), fromEvent: () => null, shortcuts: () => ({}) };
    if (bridge !== 'missing') win.__PAKE_NATIVE__ = {
      core: { invoke: async name => { calls.push(name); if (bridge === 'reject') throw new Error('IPC denied'); } },
      window: { getCurrentWindow: () => ({ startDragging: async () => {} }) },
    };
    const pageWindow = new Proxy(win, { get(target, key) {
      if (key === 'top') return pageWindow;
      const value = Reflect.get(target, key, target);
      return typeof value === 'function' ? value.bind(target) : value;
    } });
    win.Function('window', 'document', 'location', code)(pageWindow, doc, location);
    if (staleLogin) doc.documentElement.classList.add('pake-dots-login');
    return { win, doc, calls, navigations, frame, closed: () => closed };
  }

  const before = await fixture({ code: original, bridge: 'missing' });
  before.win.__pakeDotsAction('activation');
  await pause();
  check('Original code reproduces stalled Home with missing IPC', before.navigations.length === 0 && before.calls.length === 0);
  before.frame.remove();

  for (const bridge of ['success', 'missing', 'reject']) {
    const f = await fixture({ bridge });
    check(`Home has no recovery popup (${bridge})`, !f.doc.querySelector('#pake-dots-recovery'));
    f.win.__pakeDotsAction('activation');
    await pause();
    check(`Activation navigates from Home (${bridge})`, bridge === 'success'
      ? f.calls.join() === 'dots_open_ai' && !f.navigations.length
      : f.navigations.join() === 'https://www.xiaohongshu.com/ai_chat');
    check(`Activation closes settings (${bridge})`, f.closed() === 1);
    f.frame.remove();
  }

  const stale = await fixture({ staleLogin: true });
  stale.win.__pakeDotsAction('activation');
  await pause();
  check('Stale login class does not block Home activation', stale.calls.join() === 'dots_open_ai');
  stale.frame.remove();

  const login = await fixture({ login: true });
  const loginInput = login.doc.querySelector('input'); loginInput.focus();
  login.win.__pakeDotsAction('activation');
  await pause();
  check('Visible login is preserved', !login.calls.length && !login.navigations.length && login.doc.activeElement === loginInput);
  login.frame.remove();

  for (const path of ['/ai_chat', '/ai_chat_tab', '/ai_chat/conversation']) {
    const ai = await fixture({ path });
    const input = ai.doc.querySelector('textarea'); input.setSelectionRange(2, 5); input.blur();
    ai.win.__pakeDotsAction('activation');
    await pause();
    check(`AI activation focuses and preserves draft/caret (${path})`, ai.doc.activeElement === input && input.value === 'draft text' && input.selectionStart === 2 && input.selectionEnd === 5 && !ai.calls.length && !ai.navigations.length);
    ai.frame.remove();
  }
  return { passed: results.every(result => result.ok), results };
};
fs.writeFileSync('artifacts/activation-regression-script.js', `async () => (${script.toString()})(${JSON.stringify(source)}, ${JSON.stringify(original)})\n`);

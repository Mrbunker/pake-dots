import fs from 'node:fs';

fs.mkdirSync('artifacts', { recursive: true });
const css = fs.readFileSync('inject/dots.css', 'utf8');
const vendor = fs.readFileSync('inject/vendor/html2canvas.js', 'utf8');
const source = fs.readFileSync('inject/screenshot.js', 'utf8');
const scenarios = fs.readFileSync('tests/screenshot-scenarios.js', 'utf8');
const fixture = `<style>
body { margin:0; font:16px/1.7 -apple-system,sans-serif; background:#fff; color:#222; }
.scroll-container { height:460px; overflow:auto; width:640px; padding:24px; }
.round-item { margin-bottom:30px; }
.user-message-impression-wrapper { padding:12px; border-radius:12px; background:#f2f2f2; margin-bottom:16px; }
.ai-message { min-height:360px; }
.xhs-ai-answer-actions-v3,.xhs-ai-copy-bar { display:flex; gap:8px; align-items:center; }
.reds-tooltip { display:inline-flex; }
button { width:28px; height:28px; border:0; background:transparent; }
pre { padding:12px; background:#f6f6f6; white-space:pre-wrap; } table { border-collapse:collapse; } td,th { border:1px solid #aaa;padding:6px; }
html[dark] body { background:#181818; color:#eee; } html[dark] .user-message-impression-wrapper,html[dark] pre { background:#303030; }
</style><div class="scroll-container">
<div class="round-item"><div class="user-message-impression-wrapper">问题一</div><div class="xhs-ai-message-copy-wrapper"><div class="ai-message">历史回答一</div><div class="xhs-ai-copy-bar xhs-ai-copy-bar--v3"><div class="xhs-ai-answer-actions-v3"><button aria-label="复制回答">⧉</button><button aria-label="更多">…</button></div></div></div></div>
<div class="round-item"><div class="user-message-impression-wrapper">问题二</div><div class="xhs-ai-message-copy-wrapper"><div class="ai-message"><p>历史回答二，中英文 Hello world。</p></div><div class="xhs-ai-copy-bar"><button aria-label="复制回答">⧉</button><button class="xhs-regenerate-button" aria-label="重新生成">↻</button></div></div></div>
<div class="round-item"><div class="user-message-impression-wrapper">问题三：如何把提问与长回答复制为截图？</div><div class="xhs-ai-message-copy-wrapper"><div class="ai-message"><h2>问答截图</h2><p>这是包含<strong>加粗</strong>、<em>斜体</em>和<a href="https://example.com">链接</a>的回答。</p><ul><li>一张完整截图</li><li>可以直接粘贴</li></ul><pre><code>const message = '你好，Dots';\nconsole.log(message);</code></pre><table><tr><th>功能</th><th>说明</th></tr><tr><td>截图</td><td>完整问答</td></tr></table>${Array.from({ length: 30 }, (_, index) => `<p>长回答第 ${index + 1} 行：保留中文、英文与段落排版。</p>`).join('')}<p>长回答最后一行</p></div><div class="xhs-ai-copy-bar xhs-ai-copy-bar--v3"><div class="xhs-ai-answer-actions-v3"><button aria-label="复制回答">⧉</button><span class="reds-tooltip"><button aria-label="重新生成">↻</button></span><button aria-label="更多">…</button></div></div></div></div>
</div><textarea></textarea>`;
fs.writeFileSync('artifacts/screenshot-regression-script.js', `async () => {
history.replaceState(null,'','/ai_chat'); document.body.innerHTML = ${JSON.stringify(fixture)};
const style = document.createElement('style');style.textContent = ${JSON.stringify(css)};document.head.append(style);
(0,eval)(${JSON.stringify(vendor)});(0,eval)(${JSON.stringify(source)});
${scenarios}
return screenshotScenarios();
}`);
fs.writeFileSync('artifacts/screenshot-webkit.html', `<!doctype html><meta charset="utf-8"><style>${css}</style>${fixture}<script>${vendor}</script><script>${source}</script><script>${scenarios}\nscreenshotScenarios().then(result => window.webkit.messageHandlers.result.postMessage(result)).catch(error => window.webkit.messageHandlers.result.postMessage({error:String(error)}));</script>`);

import fs from 'node:fs';
const source = fs.readFileSync('inject/dots.js', 'utf8');
const css = fs.readFileSync('inject/dots.css', 'utf8');
const scenarios = fs.readFileSync('tests/activation-sidebar-scenarios.js', 'utf8');
fs.mkdirSync('artifacts', { recursive: true });
fs.writeFileSync('artifacts/activation-sidebar-regression-script.js', `async () => { ${scenarios}\nreturn activationSidebarScenarios(${JSON.stringify(source)}, ${JSON.stringify(css)}); }\n`);

import fs from 'node:fs';

// Generate a DevTools scenario script using the current conversation controls.
const source = fs.readFileSync('inject/dots.js', 'utf8');
const scenarios = fs.readFileSync('tests/sidebar-selection-scenarios.js', 'utf8');
fs.mkdirSync('artifacts', { recursive: true });
fs.writeFileSync('artifacts/sidebar-selection-regression-script.js', `async () => { ${scenarios}\nreturn sidebarSelectionScenarios(${JSON.stringify(source)}); }\n`);

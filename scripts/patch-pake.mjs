import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('node_modules/pake-cli');
const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'))).version;
if (version !== '3.20.0') throw new Error(`Expected Pake 3.20.0, got ${version}`);
const src = path.join(root, 'src-tauri');
// Package the pinned renderer locally so screenshots also work offline.
fs.mkdirSync('inject/vendor', { recursive: true });
fs.writeFileSync('inject/vendor/html2canvas.js', '(function () { const module = { exports: {} }; const exports = module.exports;\n'
  + fs.readFileSync('node_modules/html2canvas/dist/html2canvas.min.js', 'utf8')
  + '\nwindow.__pakeDotsHtml2Canvas = module.exports; })();\n');
function edit(file, callback) {
  const location = path.join(src, file);
  fs.writeFileSync(location, callback(fs.readFileSync(location, 'utf8')));
}
function once(source, original, replacement, marker) {
  if (source.includes(marker)) return source;
  if (!source.includes(original)) throw new Error(`Pake source changed: ${marker}`);
  return source.replace(original, replacement);
}
fs.copyFileSync('native/dots.rs', path.join(src, 'src/app/dots.rs'));
fs.copyFileSync('native/screenshot.rs', path.join(src, 'src/app/screenshot.rs'));
edit('Cargo.toml', s => once(s, '[dependencies]', '[dependencies]\narboard = "=3.6.1"', 'arboard = "=3.6.1"'));
edit('Cargo.toml', s => once(s, '"NSDockTile",', '"NSDockTile", "NSImage",', '"NSDockTile", "NSImage",'));
edit('Cargo.toml', s => once(s, '"NSDockTile", "NSImage",', '"NSDockTile", "NSImage", "NSBitmapImageRep",', '"NSBitmapImageRep",'));
edit('Cargo.toml', s => once(s, '"WKWebViewConfiguration",', '"WKWebViewConfiguration", "WKSnapshotConfiguration",', '"WKSnapshotConfiguration",'));
// Remove the earlier Dots overlay customization from an already patched Pake.
edit('src/app/window.rs', s => s.replace('\n        if window_config.hide_title_bar { window_builder = window_builder.hidden_title(true); }', ''));
// Dots settings already own theme selection and native appearance updates.
// Skip Pake's second theme observer rather than dispatching duplicate IPC.
edit('src/app/window.rs', s => s.replace(
  '.initialization_script(include_str!("../inject/style.js"))\n        .initialization_script(include_str!("../inject/theme_refresh.js"));',
  '.initialization_script(include_str!("../inject/style.js"));',
));
edit('src/app/mod.rs', s => once(s, 'pub mod config;', 'pub mod config;\npub mod dots;', 'pub mod dots;'));
edit('src/app/mod.rs', s => once(s, 'pub mod dots;', 'pub mod dots;\n#[cfg(target_os = "macos")]\npub mod screenshot;', 'pub mod screenshot;'));
edit('src/app/setup.rs', s => {
  const start = s.indexOf('pub fn set_global_shortcut(');
  if (start < 0) throw new Error('Pake shortcut setup changed');
  return s.slice(0, start)
    .replace('use std::str::FromStr;\n', '')
    .replace('use std::sync::{atomic::AtomicBool, Arc, Mutex};', 'use std::sync::{atomic::AtomicBool, Arc};')
    .replace('use std::time::{Duration, Instant};\n', '')
    .replace('use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};\n', '') + `pub fn set_global_shortcut(
    app: &AppHandle,
    _shortcut: String,
    _init_fullscreen: bool,
    startup_revealed: Arc<AtomicBool>,
) -> tauri::Result<()> {
    crate::app::dots::install(app, startup_revealed)
}
`;
});
edit('src/lib.rs', s => once(s,
  '.invoke_handler(tauri::generate_handler![',
  '.invoke_handler(tauri::generate_handler![\n            app::dots::dots_get_shortcuts,\n            app::dots::dots_set_shortcuts,',
  'app::dots::dots_get_shortcuts,'));
edit('src/lib.rs', s => once(s, 'app::dots::dots_get_shortcuts,', 'app::dots::dots_get_shortcuts,\n            app::dots::dots_get_preferences,\n            app::dots::dots_set_preferences,', 'app::dots::dots_get_preferences,'));
edit('src/lib.rs', s => once(s, 'app::dots::dots_get_shortcuts,', 'app::dots::dots_get_shortcuts,\n            app::dots::dots_open_ai,', 'app::dots::dots_open_ai,'));
edit('src/lib.rs', s => once(s, 'app::dots::dots_get_shortcuts,', 'app::dots::dots_get_shortcuts,\n            app::dots::dots_logout,', 'app::dots::dots_logout,'));
edit('src/lib.rs', s => once(s, 'app::dots::dots_get_shortcuts,', 'app::dots::dots_get_shortcuts,\n            app::dots::dots_copy_screenshot,', 'app::dots::dots_copy_screenshot,'));
edit('src/lib.rs', s => once(s, 'app::dots::dots_get_shortcuts,', 'app::dots::dots_get_shortcuts,\n            app::dots::dots_render_screenshot,', 'app::dots::dots_render_screenshot,'));
edit('build.rs', s => once(s, '.commands(&[', '.commands(&[\n            "dots_get_shortcuts",\n            "dots_set_shortcuts",', '"dots_get_shortcuts",'));
edit('build.rs', s => once(s, '"dots_get_shortcuts",', '"dots_get_shortcuts",\n            "dots_get_preferences",\n            "dots_set_preferences",', '"dots_get_preferences",'));
edit('build.rs', s => once(s, '"dots_get_shortcuts",', '"dots_get_shortcuts",\n            "dots_open_ai",', '"dots_open_ai",'));
edit('build.rs', s => once(s, '"dots_get_shortcuts",', '"dots_get_shortcuts",\n            "dots_logout",', '"dots_logout",'));
edit('build.rs', s => once(s, '"dots_get_shortcuts",', '"dots_get_shortcuts",\n            "dots_copy_screenshot",', '"dots_copy_screenshot",'));
edit('build.rs', s => once(s, '"dots_get_shortcuts",', '"dots_get_shortcuts",\n            "dots_render_screenshot",', '"dots_render_screenshot",'));
// Give Dots' command manifest its own build script so cached Pake permissions
// cannot hide newly added native commands.
edit('Cargo.toml', s => once(s, '[package]', '[package]\nbuild = "dots-build.rs"', 'build = "dots-build.rs"'));
fs.copyFileSync(path.join(src, 'build.rs'), path.join(src, 'dots-build.rs'));
edit('capabilities/default.json', s => {
  const value = JSON.parse(s);
  for (const permission of ['allow-dots-get-shortcuts', 'allow-dots-set-shortcuts', 'allow-dots-get-preferences', 'allow-dots-set-preferences', 'allow-dots-open-ai', 'allow-dots-logout', 'allow-dots-copy-screenshot', 'allow-dots-render-screenshot']) {
    if (!value.permissions.includes(permission)) value.permissions.push(permission);
  }
  return JSON.stringify(value, null, 2) + '\n';
});
edit('src/app/menu.rs', s => {
  s = once(s, '&app_menu(app)?,', '&app_menu(app)?,\n            &crate::app::dots::conversation_menu(app)?,', '&crate::app::dots::conversation_menu(app)?,');
  s = once(s, 'let app_menu = Submenu::new(app, "Pake", true)?;', 'let app_menu = Submenu::new(app, "Dots", true)?;', 'Submenu::new(app, "Dots", true)?');
  s = s.replace('Some("Pake"),', 'Some("About Dots"),');
  s = once(s, `let about_metadata = AboutMetadata::default();
    app_menu.append(&PredefinedMenuItem::about(
        app,
        Some("About Dots"),
        Some(about_metadata),
    )?)?;`, `app_menu.append(&MenuItem::with_id(app, "dots_about", "关于 Dots", true, None::<&str>)?)?;`, '"dots_about"');
  s = s.replace('AboutMetadata, Menu,', 'Menu,');
  s = once(s, 'app_menu.append(&PredefinedMenuItem::services(app, None)?)?;', `let shortcuts = crate::app::dots::load(app);
    app_menu.append(&MenuItem::with_id(app, "dots_settings", "设置…", true, Some(shortcuts.settings.as_str()))?)?;
    app_menu.append(&PredefinedMenuItem::separator(app)?)?;
    app_menu.append(&PredefinedMenuItem::services(app, None)?)?;`, '"dots_settings", "设置…"');
  return once(s, 'match id {', `if let Some(action) = id.strip_prefix("dots_") {
        crate::app::dots::action(app_handle, action);
        return;
    }
    match id {`, 'id.strip_prefix("dots_")');
});
console.log('Dots native shortcuts, settings and macOS menus ready');

use serde::{Deserialize, Serialize};
use std::{collections::HashSet, fs, str::FromStr, sync::{atomic::AtomicBool, Arc, Mutex}};
use tauri::{AppHandle, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Shortcuts {
    pub activation: String,
    pub sidebar: String,
    pub new_chat: String,
    pub search: String,
    pub settings: String,
}

impl Default for Shortcuts {
    fn default() -> Self {
        Self { activation: "Alt+Space".into(), sidebar: "Super+B".into(),
            new_chat: "Super+N".into(), search: "Super+K".into(), settings: "Super+Comma".into() }
    }
}

impl Shortcuts {
    pub fn entries(&self) -> [(&str, &str, &str); 5] {
        [("activation", "唤起并聚焦输入框", &self.activation),
         ("sidebar", "显示 / 隐藏侧栏", &self.sidebar),
         ("newChat", "新建对话", &self.new_chat),
         ("search", "搜索对话", &self.search),
         ("settings", "设置…", &self.settings)]
    }

    fn validate(&self) -> Result<(), String> {
        let mut ids = HashSet::new();
        let reserved: HashSet<_> = ["Super+Q", "Super+W", "Super+C", "Super+V", "Super+X", "Super+Z", "Super+A"]
            .iter().map(|s| Shortcut::from_str(s).unwrap().id()).collect();
        for (_, title, value) in self.entries() {
            if value.len() > 100 || !value.contains('+') { return Err(format!("{title}需要包含修饰键")); }
            let shortcut = Shortcut::from_str(value).map_err(|_| format!("{title}的快捷键无效"))?;
            if reserved.contains(&shortcut.id()) { return Err(format!("{title}与系统编辑或退出快捷键冲突")); }
            if !ids.insert(shortcut.id()) { return Err("快捷键不能重复".into()); }
        }
        Ok(())
    }
}

pub fn load(app: &AppHandle) -> Shortcuts {
    app.path().app_data_dir().ok()
        .and_then(|p| fs::read(p.join("dots-shortcuts.json")).ok())
        .and_then(|s| serde_json::from_slice::<Shortcuts>(&s).ok())
        .filter(|s| s.validate().is_ok()).unwrap_or_default()
}

struct DotsState { shortcuts: Mutex<Shortcuts>, revealed: Arc<AtomicBool> }

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct Preferences { pub language: String, pub theme: String }

impl Default for Preferences {
    fn default() -> Self { Self { language: "zh".into(), theme: "system".into() } }
}

fn load_preferences(app: &AppHandle) -> Preferences {
    app.path().app_data_dir().ok()
        .and_then(|p| fs::read(p.join("dots-preferences.json")).ok())
        .and_then(|s| serde_json::from_slice::<Preferences>(&s).ok())
        .filter(|p| ["zh", "en"].contains(&p.language.as_str()) && ["system", "light", "dark"].contains(&p.theme.as_str()))
        .unwrap_or_default()
}

#[tauri::command]
pub fn dots_get_preferences(app: AppHandle) -> Preferences { load_preferences(&app) }

#[tauri::command]
pub async fn dots_set_preferences(app: AppHandle, preferences: Preferences) -> Result<Preferences, String> {
    if !["zh", "en"].contains(&preferences.language.as_str()) || !["system", "light", "dark"].contains(&preferences.theme.as_str()) {
        return Err("Invalid language or appearance".into());
    }
    let previous = load_preferences(&app);
    if previous == preferences { return Ok(preferences); }
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let pending = dir.join("dots-preferences.json.tmp");
    fs::write(&pending, serde_json::to_vec_pretty(&preferences).unwrap()).map_err(|e| e.to_string())?;
    fs::rename(pending, dir.join("dots-preferences.json")).map_err(|e| e.to_string())?;
    #[cfg(target_os = "macos")]
    if previous.language != preferences.language { localize_menu(&app, preferences.language == "en"); }
    Ok(preferences)
}

#[cfg(target_os = "macos")]
fn localize_menu(app: &AppHandle, english: bool) {
    use tauri::menu::MenuItemKind;
    const LABELS: &[(&str, &str)] = &[
        ("对话", "Conversation"), ("唤起并聚焦输入框", "Activate and Focus"),
        ("显示 / 隐藏侧栏", "Toggle Sidebar"), ("新建对话", "New Conversation"),
        ("搜索对话", "Search Conversations"), ("设置…", "Settings…"),
        ("文件", "File"), ("编辑", "Edit"), ("显示", "View"), ("导航", "Navigation"),
        ("窗口", "Window"), ("帮助", "Help"), ("刷新", "Reload"),
        ("返回", "Back"), ("前进", "Forward"), ("主页", "Home"),
        ("放大", "Zoom In"), ("缩小", "Zoom Out"), ("实际大小", "Actual Size"),
        ("清除缓存并重启", "Clear Cache & Restart"), ("始终置顶", "Always on Top"),
        ("复制页面地址", "Copy Page URL"), ("开发者工具", "Developer Tools"),
        ("撤销", "Undo"), ("重做", "Redo"), ("剪切", "Cut"), ("复制", "Copy"),
        ("粘贴", "Paste"), ("全选", "Select All"), ("关闭窗口", "Close Window"),
        ("最小化", "Minimize"), ("缩放", "Zoom"), ("全部置于顶层", "Bring All to Front"),
        ("关于 Dots", "About Dots"), ("隐藏 Dots", "Hide Dots"), ("隐藏其他", "Hide Others"),
        ("显示全部", "Show All"), ("退出 Dots", "Quit Dots"), ("服务", "Services"),
    ];
    fn label(text: &str, english: bool) -> String {
        LABELS.iter().find(|(zh, en)| text == *zh || text == *en)
            .map(|(zh, en)| if english { *en } else { *zh }).unwrap_or(text).into()
    }
    fn visit(items: Vec<MenuItemKind<tauri::Wry>>, english: bool) {
        for item in items {
            if let Some(menu) = item.as_submenu() {
                if let Ok(text) = menu.text() { let next = label(&text, english); if next != text { let _ = menu.set_text(next); } }
                if let Ok(children) = menu.items() { visit(children, english); }
            } else if let Some(item) = item.as_menuitem() {
                if let Ok(text) = item.text() { let next = label(&text, english); if next != text { let _ = item.set_text(next); } }
            } else if let Some(item) = item.as_predefined_menuitem() {
                if let Ok(text) = item.text() { let next = label(&text, english); if next != text { let _ = item.set_text(next); } }
            }
        }
    }
    if let Some(menu) = app.menu() { if let Ok(items) = menu.items() { visit(items, english); } }
}

#[cfg(target_os = "macos")]
fn show_about(app: &AppHandle) {
    let label = if load_preferences(app).language == "en" { "Source Code" } else { "开源地址" };
    let _ = app.run_on_main_thread(move || {
        use objc2::{AllocAnyThread, MainThreadMarker, runtime::AnyObject};
        use objc2_app_kit::{NSApplication, NSAboutPanelOptionCredits, NSLinkAttributeName};
        use objc2_foundation::{NSDictionary, NSMutableAttributedString, NSRange, NSString};
        let Some(mtm) = MainThreadMarker::new() else { return };
        let address = "https://github.com/mrbunker/pake-dots";
        let text = NSString::from_str(&format!("{label}\n{address}"));
        let credits = NSMutableAttributedString::initWithString(NSMutableAttributedString::alloc(), &text);
        let link = NSString::from_str(address);
        unsafe {
            credits.addAttribute_value_range(NSLinkAttributeName, &link,
                NSRange::new(label.encode_utf16().count() + 1, address.len()));
            let options = NSDictionary::<NSString, AnyObject>::from_slices(
                &[NSAboutPanelOptionCredits], &[&*credits]);
            NSApplication::sharedApplication(mtm).orderFrontStandardAboutPanelWithOptions(&options);
        }
    });
}

pub fn action(app: &AppHandle, action: &str) {
    if action == "about" {
        #[cfg(target_os = "macos")]
        show_about(app);
        return;
    }
    if action == "activation" {
        if let Some(state) = app.try_state::<DotsState>() { crate::cancel_startup_reveal(&state.revealed); }
        #[cfg(target_os = "macos")]
        let _ = app.show();
        crate::app::window::show_all_app_windows(app, false);
        #[cfg(target_os = "macos")]
        let _ = app.run_on_main_thread(|| {
            use objc2::MainThreadMarker;
            use objc2_app_kit::NSApplication;
            if let Some(mtm) = MainThreadMarker::new() {
                // Accessory applications need explicit activation after showing.
                #[allow(deprecated)]
                NSApplication::sharedApplication(mtm).activateIgnoringOtherApps(true);
            }
        });
        if let Some(window) = app.get_webview_window("pake") {
            if window.url().ok().is_some_and(|url| !matches!(url.path(), "/ai_chat" | "/ai_chat_tab")) {
                if window.eval("if (window.__pakeDotsAction) { window.__pakeDotsAction('activation'); } else { location.replace('https://www.xiaohongshu.com/ai_chat'); }").is_err() {
                    let _ = open_ai(app);
                }
                return;
            }
        }
    }
    if let Some(window) = app.get_webview_window("pake") {
        let name = serde_json::to_string(action).unwrap();
        let _ = window.eval(format!("window.__pakeDotsAction && window.__pakeDotsAction({name})"));
    }
}

fn open_ai(app: &AppHandle) -> Result<(), String> {
    let window = app.get_webview_window("pake").ok_or("Dots window is unavailable")?;
    let url = tauri::Url::parse("https://www.xiaohongshu.com/ai_chat").map_err(|e| e.to_string())?;
    window.navigate(url).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn dots_open_ai(app: AppHandle) -> Result<(), String> { open_ai(&app) }

#[tauri::command]
pub async fn dots_render_screenshot(app: AppHandle, window: tauri::WebviewWindow, html: String, width: f64, height: f64, scale: f64) -> Result<String, String> {
    let url = window.url().map_err(|e| e.to_string())?;
    if window.label() != "pake" || url.host_str() != Some("www.xiaohongshu.com") || !matches!(url.path(), "/ai_chat" | "/ai_chat_tab") {
        return Err("Screenshot is only available in an AI conversation".into());
    }
    #[cfg(target_os = "macos")]
    return super::screenshot::render(app, window, html, width, height, scale).await;
    #[cfg(not(target_os = "macos"))]
    { let _ = (app, html, width, height, scale); Err("Native snapshots require macOS".into()) }
}

#[tauri::command]
pub async fn dots_copy_screenshot(window: tauri::WebviewWindow, png: String) -> Result<(), String> {
    use base64::Engine;
    let url = window.url().map_err(|e| e.to_string())?;
    if window.label() != "pake" || url.host_str() != Some("www.xiaohongshu.com")
        || !matches!(url.path(), "/ai_chat" | "/ai_chat_tab") {
        return Err("Screenshot is only available in an AI conversation".into());
    }
    if png.len() > 24 * 1024 * 1024 { return Err("Screenshot is too large".into()); }
    let bytes = base64::engine::general_purpose::STANDARD.decode(png).map_err(|e| e.to_string())?;
    tauri::async_runtime::spawn_blocking(move || copy_screenshot_png(&bytes))
        .await.map_err(|e| e.to_string())?
}

fn copy_screenshot_png(bytes: &[u8]) -> Result<(), String> {
    if bytes.len() < 24 || &bytes[..8] != b"\x89PNG\r\n\x1a\n" { return Err("Invalid PNG image".into()); }
    let width = u32::from_be_bytes(bytes[16..20].try_into().unwrap());
    let height = u32::from_be_bytes(bytes[20..24].try_into().unwrap());
    if width == 0 || height == 0 || u64::from(width) * u64::from(height) > 24_000_000 {
        return Err("Screenshot is too large".into());
    }
    let image = tauri::image::Image::from_bytes(bytes).map_err(|e| e.to_string())?;
    arboard::Clipboard::new().map_err(|e| e.to_string())?.set_image(arboard::ImageData {
        width: image.width() as usize, height: image.height() as usize,
        bytes: std::borrow::Cow::Borrowed(image.rgba()),
    }).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn dots_logout(app: AppHandle) -> Result<(), String> {
    let window = app.get_webview_window("pake").ok_or("Dots window is unavailable")?;
    #[cfg(target_os = "macos")]
    {
        let (sender, completed) = tokio::sync::oneshot::channel();
        window.with_webview(move |webview| {
            use objc2::{msg_send, rc::Retained, runtime::AnyObject, MainThreadMarker};
            use objc2_foundation::NSDate;
            use objc2_web_kit::{WKWebsiteDataStore, WKWebViewConfiguration};
            let Some(mtm) = MainThreadMarker::new() else { return };
            // Use this window's data store, and wait for WebKit to finish before navigating.
            unsafe {
                let view = webview.inner() as *mut AnyObject;
                if view.is_null() { return; }
                let configuration: Retained<WKWebViewConfiguration> = msg_send![view, configuration];
                let store = configuration.websiteDataStore();
                let types = WKWebsiteDataStore::allWebsiteDataTypes(mtm);
                let sender = Mutex::new(Some(sender));
                let completion = block2::RcBlock::new(move || {
                    if let Some(sender) = sender.lock().unwrap().take() { let _ = sender.send(()); }
                });
                store.removeDataOfTypes_modifiedSince_completionHandler(&types,
                    &NSDate::dateWithTimeIntervalSince1970(0.0), &completion);
            }
        }).map_err(|e| e.to_string())?;
        tokio::time::timeout(std::time::Duration::from_secs(15), completed).await
            .map_err(|_| "Sign out timed out; please retry".to_string())?
            .map_err(|_| "Could not clear the website login session".to_string())?;
    }
    #[cfg(not(target_os = "macos"))]
    window.clear_all_browsing_data().map_err(|e| e.to_string())?;
    open_ai(&app)
}

fn register_activation(app: &AppHandle, value: &str) -> Result<(), String> {
    app.global_shortcut().on_shortcut(value, |app, _, event| {
        if event.state() == ShortcutState::Pressed { action(app, "activation"); }
    }).map_err(|e| format!("无法注册唤起快捷键，可能已被其他应用占用：{e}"))
}

pub fn install(app: &AppHandle, revealed: Arc<AtomicBool>) -> tauri::Result<()> {
    let shortcuts = load(app);
    app.manage(DotsState { shortcuts: Mutex::new(shortcuts.clone()), revealed });
    app.plugin(tauri_plugin_global_shortcut::Builder::new().build())?;
    if let Err(error) = register_activation(app, &shortcuts.activation) { eprintln!("[Dots] {error}"); }
    #[cfg(target_os = "macos")]
    {
        // An accessory app keeps windows and menus while staying out of the Dock.
        app.set_activation_policy(tauri::ActivationPolicy::Accessory)?;
        localize_menu(app, load_preferences(app).language == "en");
    }
    Ok(())
}

#[tauri::command]
pub fn dots_get_shortcuts(app: AppHandle) -> Shortcuts {
    app.try_state::<DotsState>().and_then(|s| s.shortcuts.lock().ok().map(|s| s.clone()))
        .unwrap_or_else(|| load(&app))
}

#[cfg(target_os = "macos")]
fn find_menu_item(items: Vec<tauri::menu::MenuItemKind<tauri::Wry>>, id: &str)
    -> Result<Option<tauri::menu::MenuItem<tauri::Wry>>, String> {
    for item in items {
        if let Some(entry) = item.as_menuitem() {
            if entry.id().as_ref() == id { return Ok(Some(entry.clone())); }
        } else if let Some(submenu) = item.as_submenu() {
            if let Some(entry) = find_menu_item(submenu.items().map_err(|e| e.to_string())?, id)? {
                return Ok(Some(entry));
            }
        }
    }
    Ok(None)
}

#[cfg(target_os = "macos")]
fn update_menu(app: &AppHandle, shortcuts: &Shortcuts) -> Result<(), String> {
    let menu = app.menu().ok_or("菜单尚未初始化")?;
    // Menu::get only searches direct children; shortcut items live in submenus.
    // Resolve every item before changing accelerators so a missing item changes none.
    let mut updates = Vec::new();
    for (id, _, value) in shortcuts.entries() {
        let key = format!("dots_{id}");
        let item = find_menu_item(menu.items().map_err(|e| e.to_string())?, &key)?
            .ok_or_else(|| format!("找不到快捷键菜单：{key}"))?;
        updates.push((item, value));
    }
    for (item, value) in updates {
        item.set_accelerator(Some(value)).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub async fn dots_set_shortcuts(app: AppHandle, shortcuts: Shortcuts) -> Result<Shortcuts, String> {
    shortcuts.validate()?;
    let state = app.state::<DotsState>();
    let mut current = state.shortcuts.lock().map_err(|_| "快捷键设置不可用")?;
    let old = current.clone();
    let changed = Shortcut::from_str(&old.activation).unwrap().id() != Shortcut::from_str(&shortcuts.activation).unwrap().id();
    let needs_register = changed || !app.global_shortcut().is_registered(shortcuts.activation.as_str());
    if needs_register { register_activation(&app, &shortcuts.activation)?; }
    let save = (|| -> Result<(), String> {
        #[cfg(target_os = "macos")]
        update_menu(&app, &shortcuts)?;
        let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let file = dir.join("dots-shortcuts.json");
        let pending = dir.join("dots-shortcuts.json.tmp");
        fs::write(&pending, serde_json::to_vec_pretty(&shortcuts).unwrap()).map_err(|e| e.to_string())?;
        fs::rename(pending, file).map_err(|e| e.to_string())?;
        Ok(())
    })();
    if let Err(error) = save {
        if needs_register { let _ = app.global_shortcut().unregister(shortcuts.activation.as_str()); }
        #[cfg(target_os = "macos")]
        let _ = update_menu(&app, &old);
        return Err(error);
    }
    if changed { let _ = app.global_shortcut().unregister(old.activation.as_str()); }
    *current = shortcuts.clone();
    Ok(shortcuts)
}

#[cfg(target_os = "macos")]
pub fn conversation_menu(app: &AppHandle) -> tauri::Result<tauri::menu::Submenu<tauri::Wry>> {
    use tauri::menu::{MenuItem, Submenu};
    let menu = Submenu::new(app, "对话", true)?;
    for (id, title, value) in load(app).entries() {
        if id == "settings" { continue; }
        menu.append(&MenuItem::with_id(app, format!("dots_{id}"), title, true, Some(value))?)?;
    }
    Ok(menu)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn defaults_are_valid() { assert!(Shortcuts::default().validate().is_ok()); }
    #[test]
    fn rejects_duplicates_and_reserved_keys() {
        let mut s = Shortcuts::default(); s.search = s.sidebar.clone(); assert!(s.validate().is_err());
        s.search = "Super+Q".into(); assert!(s.validate().is_err());
    }
    #[test]
    fn screenshot_rejects_invalid_and_oversized_png() {
        assert!(copy_screenshot_png(b"not a PNG").is_err());
        let mut header = vec![0; 24]; header[..8].copy_from_slice(b"\x89PNG\r\n\x1a\n");
        header[16..20].copy_from_slice(&10_000_u32.to_be_bytes());
        header[20..24].copy_from_slice(&10_000_u32.to_be_bytes());
        assert!(copy_screenshot_png(&header).is_err());
    }
    #[test]
    #[ignore = "Writes a generated screenshot to the system clipboard"]
    fn screenshot_system_clipboard_roundtrip() {
        let path = std::env::var("DOTS_SCREENSHOT_TEST_PNG").expect("Set DOTS_SCREENSHOT_TEST_PNG");
        let png = fs::read(path).unwrap();
        let expected = tauri::image::Image::from_bytes(&png).unwrap();
        copy_screenshot_png(&png).unwrap();
        let actual = arboard::Clipboard::new().unwrap().get_image().unwrap();
        assert_eq!((actual.width, actual.height), (expected.width() as usize, expected.height() as usize));
        assert_eq!(actual.bytes.as_ref(), expected.rgba());
    }
}

use std::{cell::RefCell, collections::HashMap, sync::atomic::{AtomicU64, Ordering}};
use objc2::{AnyThread, MainThreadOnly, MainThreadMarker, rc::Retained};
use objc2_app_kit::{NSWindow, NSWindowStyleMask, NSBackingStoreType, NSImage, NSBitmapImageRep, NSBitmapImageFileType};
use objc2_foundation::{NSRect, NSPoint, NSSize, NSString, NSURL, NSNumber, NSDictionary, NSError};
use objc2_web_kit::{WKWebView, WKWebViewConfiguration, WKSnapshotConfiguration};
use tauri::{AppHandle, WebviewWindow};

struct Capture { window: Retained<NSWindow>, view: Retained<WKWebView> }
thread_local! { static CAPTURES: RefCell<HashMap<u64, Capture>> = RefCell::new(HashMap::new()); }
static NEXT_ID: AtomicU64 = AtomicU64::new(1);

fn remove(id: u64) {
    CAPTURES.with(|captures| {
        if let Some(capture) = captures.borrow_mut().remove(&id) {
            unsafe { capture.view.stopLoading(); capture.window.close(); }
        }
    });
}

pub async fn render(app: AppHandle, source: WebviewWindow, html: String, width: f64, height: f64, scale: f64) -> Result<String, String> {
    if html.len() > 8 * 1024 * 1024 || !width.is_finite() || !height.is_finite() || !scale.is_finite()
        || !(1.0..=4096.0).contains(&width) || !(1.0..=32000.0).contains(&height)
        || !(0.5..=2.0).contains(&scale) || width * height * scale * scale > 24_000_000.0 {
        return Err("Screenshot is too large".into());
    }
    let id = NEXT_ID.fetch_add(1, Ordering::Relaxed);
    let (sender, ready) = tokio::sync::oneshot::channel();
    source.with_webview(move |webview| {
        let result = (|| -> Result<(), String> {
            use objc2::{msg_send, runtime::AnyObject};
            let mtm = MainThreadMarker::new().ok_or("Screenshot requires the main thread")?;
            unsafe {
                // Share only this application's website data store, preserving images
                // that require the already logged-in session.
                let configuration: Retained<WKWebViewConfiguration> = msg_send![webview.inner() as *mut AnyObject, configuration];
                let config = WKWebViewConfiguration::new(mtm);
                config.setWebsiteDataStore(&configuration.websiteDataStore());
                #[allow(deprecated)]
                config.preferences().setJavaScriptEnabled(false);
                let rect = NSRect::new(NSPoint::new(0.0, 0.0), NSSize::new(width, height));
                let view = WKWebView::initWithFrame_configuration(WKWebView::alloc(mtm), rect, &config);
                let offscreen = NSRect::new(NSPoint::new(-10000.0, -40000.0), NSSize::new(width, height));
                let window = NSWindow::initWithContentRect_styleMask_backing_defer(NSWindow::alloc(mtm),
                    offscreen, NSWindowStyleMask::Borderless, NSBackingStoreType::Buffered, false);
                window.setReleasedWhenClosed(false);
                window.setContentView(Some(&view));
                window.orderFront(None);
                view.loadHTMLString_baseURL(&NSString::from_str(&html), NSURL::URLWithString(&NSString::from_str("https://www.xiaohongshu.com/ai_chat")).as_deref());
                CAPTURES.with(|captures| captures.borrow_mut().insert(id, Capture { window, view }));
            }
            Ok(())
        })();
        let _ = sender.send(result);
    }).map_err(|e| e.to_string())?;
    ready.await.map_err(|e| e.to_string())??;
    let result = render_ready(&app, id, width, height, scale).await;
    let _ = app.run_on_main_thread(move || remove(id));
    result
}

async fn render_ready(app: &AppHandle, id: u64, width: f64, height: f64, scale: f64) -> Result<String, String> {
    let mut loaded = false;
    for _ in 0..100 {
        tokio::time::sleep(std::time::Duration::from_millis(100)).await;
        let (sender, ready) = tokio::sync::oneshot::channel();
        app.run_on_main_thread(move || {
            let loading = CAPTURES.with(|captures| captures.borrow().get(&id).map(|capture| unsafe { capture.view.isLoading() }));
            let _ = sender.send(loading);
        }).map_err(|e| e.to_string())?;
        if ready.await.map_err(|e| e.to_string())? == Some(false) { loaded = true; break; }
    }
    if !loaded { return Err("Screenshot resources took too long to load".into()); }
    // Let WebKit commit the loaded page before requesting its native snapshot.
    tokio::time::sleep(std::time::Duration::from_millis(200)).await;
    let (sender, completed) = tokio::sync::oneshot::channel();
    app.run_on_main_thread(move || {
        let view = CAPTURES.with(|captures| captures.borrow().get(&id).map(|capture| capture.view.clone()));
        let Some(view) = view else { let _ = sender.send(Err("Screenshot window is unavailable".to_string())); return; };
        let mtm = MainThreadMarker::new().unwrap();
        unsafe {
            let config = WKSnapshotConfiguration::new(mtm);
            config.setRect(NSRect::new(NSPoint::new(0.0, 0.0), NSSize::new(width, height)));
            // The macOS backing scale contributes the second factor of two.
            config.setSnapshotWidth(Some(&NSNumber::new_f64(width * scale / 2.0)));
            let sender = std::sync::Mutex::new(Some(sender));
            let completion = block2::RcBlock::new(move |image: *mut NSImage, error: *mut NSError| {
                let result = (|| -> Result<String, String> {
                    use base64::Engine;
                    if !error.is_null() { return Err((&*error).localizedDescription().to_string()); }
                    let image = image.as_ref().ok_or("WebKit returned an empty screenshot")?;
                    let tiff = image.TIFFRepresentation().ok_or("Could not encode screenshot")?;
                    let bitmap = NSBitmapImageRep::initWithData(NSBitmapImageRep::alloc(), &tiff).ok_or("Could not read screenshot pixels")?;
                    let png = bitmap.representationUsingType_properties(NSBitmapImageFileType::PNG, &NSDictionary::new()).ok_or("Could not encode screenshot PNG")?;
                    Ok(base64::engine::general_purpose::STANDARD.encode(png.to_vec()))
                })();
                if let Some(sender) = sender.lock().unwrap().take() { let _ = sender.send(result); }
            });
            view.takeSnapshotWithConfiguration_completionHandler(Some(&config), &completion);
        }
    }).map_err(|e| e.to_string())?;
    tokio::time::timeout(std::time::Duration::from_secs(15), completed).await
        .map_err(|_| "Screenshot timed out".to_string())?.map_err(|e| e.to_string())?
}

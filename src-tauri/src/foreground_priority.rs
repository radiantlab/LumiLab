//! Keeps the page at foreground speed while its window is covered or minimized.
//!
//! macOS slows the process that hosts a hidden page down twice, and either one
//! makes a run take several times longer. WebKit gives up the process's
//! foreground priority as soon as the page is hidden, unless a call from the app
//! into the page is unanswered, so one is left open for as long as the page
//! lives. About half a minute later the process naps by itself, call or no call,
//! unless a WebKit preference says not to.
//!
//! The app process, which reads the photos for a run, would nap within half a
//! minute as well, so it declares an activity that rules that out.
//!
//! The `backgroundThrottling` window setting prevents none of this, even when it is
//! `disabled`.

use objc2::{msg_send, runtime::NSObjectProtocol, sel, MainThreadMarker};
use objc2_foundation::{ns_string, NSActivityOptions, NSProcessInfo};
use objc2_web_kit::{WKContentWorld, WKWebView};
use tauri::{webview::PageLoadEvent, Webview};

/// Keeps the app process awake until it quits. The Mac may still go to sleep.
pub fn keep_app_awake() {
    // Apple reserves latency critical for work like recording. It is needed here
    // because without it macOS still lowers the priority, only less far.
    let activity = NSProcessInfo::processInfo().beginActivityWithOptions_reason(
        NSActivityOptions::UserInitiatedAllowingIdleSystemSleep
            | NSActivityOptions::LatencyCritical,
        ns_string!("Runs continue while the window is hidden"),
    );
    // The activity ends when this object is released.
    std::mem::forget(activity);
}

/// Keeps the page's process at full speed. A new page drops the previous one's
/// call, so this belongs in the page load hook.
pub fn keep_page_awake(webview: &Webview, event: PageLoadEvent) {
    // The call does not exist before macOS 11, and making it there would crash.
    if !matches!(event, PageLoadEvent::Finished) || !objc2::available!(macos = 11.0) {
        return;
    }
    let held = webview.with_webview(|platform| {
        let Some(main_thread) = MainThreadMarker::new() else {
            return;
        };
        // SAFETY: on macOS `inner` is this webview's WKWebView, alive for the
        // length of this closure, which Tauri runs on the main thread. The
        // setter takes a BOOL and is only sent where WebKit has it. The call and
        // its content world exist from macOS 11, checked above, and the script
        // takes no arguments whose types could be wrong.
        unsafe {
            let view: &WKWebView = &*platform.inner().cast();

            // Not public, like several preferences wry sets, so a macOS update
            // may remove it. Asking first makes that a slowdown, not a crash.
            let preferences = view.configuration().preferences();
            if preferences
                .respondsToSelector(sel!(_setPageVisibilityBasedProcessSuppressionEnabled:))
            {
                let () = msg_send![
                    &*preferences,
                    _setPageVisibilityBasedProcessSuppressionEnabled: false
                ];
            } else {
                eprintln!("WebKit no longer offers the setting that keeps hidden pages fast");
            }

            // The listener is what keeps the promise reachable. WebKit answers the
            // call as soon as nothing could settle it any more.
            view.callAsyncJavaScript_arguments_inFrame_inContentWorld_completionHandler(
                ns_string!(
                    "await new Promise((resolve) => addEventListener('pagehide', resolve));"
                ),
                None,
                None,
                &WKContentWorld::defaultClientWorld(main_thread),
                None,
            );
        }
    });
    if let Err(error) = held {
        eprintln!("could not keep the page at foreground priority: {error}");
    }
}

use std::path::Path;
use tauri::{
    AppHandle, Manager, Wry,
    plugin::{Builder, PluginHandle, TauriPlugin},
};

struct ApkInstaller(PluginHandle<Wry>);

pub(crate) fn plugin() -> TauriPlugin<Wry> {
    Builder::new("apk-installer")
        .setup(|app, api| {
            let handle = api.register_android_plugin("local.openmind.workbench", "ApkInstaller")?;
            app.manage(ApkInstaller(handle));
            Ok(())
        })
        .build()
}

pub(super) fn install(app: &AppHandle, path: &Path, target: &str) -> Result<(), &'static str> {
    if target != "android-arm64" {
        return Err("install");
    }
    let window = app.get_webview_window("main").ok_or("install")?;
    app.state::<ApkInstaller>()
        .0
        .run_mobile_plugin_with_webview::<()>(window.as_ref(), "install", path)
        .map_err(|_| "install")
}

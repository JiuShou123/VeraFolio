use std::{
    ffi::OsString,
    fs::{self, File},
    io,
    os::windows::{ffi::OsStringExt, process::CommandExt},
    path::{Path, PathBuf},
    process::Command,
};
use tauri::utils::platform::current_exe;
use uuid::Uuid;
use windows_sys::Win32::System::SystemInformation::GetSystemDirectoryW;
use winreg::{
    RegKey,
    enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE},
};

const MSI: &str = "windows-x64-msi";
const NSIS: &str = "windows-x64-nsis";
const PORTABLE: &str = "windows-x64-portable";

fn registered_exe(root: RegKey, key: &str, name: &str) -> io::Result<Option<PathBuf>> {
    let registered = root
        .open_subkey(key)
        .and_then(|key| key.get_value::<String, _>(name))
        .and_then(|value| {
            let dir = value.trim_matches('"');
            if !Path::new(dir).is_absolute() || dir.starts_with(r"\\") {
                return Err(io::ErrorKind::InvalidData.into());
            }
            Path::new(dir).join("verafolio.exe").canonicalize()
        });
    match registered {
        Ok(exe) => Ok(Some(exe)),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}

pub(super) fn target() -> Result<&'static str, &'static str> {
    if !cfg!(target_arch = "x86_64") {
        return Err("unsupported");
    }
    let exe = current_exe().map_err(|_| "install")?;
    let msi = registered_exe(
        RegKey::predef(HKEY_LOCAL_MACHINE),
        r"Software\Koa\VeraFolio",
        "InstallDir",
    )
    .map_err(|_| "install")?;
    if msi.as_ref() == Some(&exe) {
        return Ok(MSI);
    }
    let nsis = registered_exe(
        RegKey::predef(HKEY_CURRENT_USER),
        r"Software\Microsoft\Windows\CurrentVersion\Uninstall\VeraFolio",
        "InstallLocation",
    )
    .map_err(|_| "install")?;
    if nsis.as_ref() != Some(&exe) {
        return Ok(PORTABLE);
    }
    // Tauri's NSIS migration uninstalls a detected MSI even in update mode.
    if msi.is_some() {
        return Err("install");
    }
    Ok(NSIS)
}

fn msiexec() -> Result<PathBuf, &'static str> {
    // Resolve Windows Installer independently of PATH and the current working directory.
    let mut system = [0u16; 260];
    let len = unsafe { GetSystemDirectoryW(system.as_mut_ptr(), system.len() as u32) } as usize;
    if len == 0 || len >= system.len() {
        return Err("install");
    }
    Ok(PathBuf::from(OsString::from_wide(&system[..len])).join("msiexec.exe"))
}

fn replace_portable(exe: &Path, download: &Path) -> io::Result<()> {
    // The cache may be on another volume. Only rename files within the portable directory.
    let id = Uuid::new_v4();
    let staged = exe.with_added_extension(format!("{id}.new"));
    // A running image can be renamed but stays locked until exit. Keep it for recovery.
    let backup = exe.with_added_extension(format!("{}.{id}.bak", env!("CARGO_PKG_VERSION")));
    let mut source = File::open(download)?;
    let mut output = File::create_new(&staged)?;
    let result = io::copy(&mut source, &mut output).and_then(|_| output.sync_all());
    drop(output);
    if let Err(error) = result.and_then(|_| fs::rename(exe, &backup)) {
        fs::remove_file(staged)?;
        return Err(error);
    }
    if let Err(error) = fs::rename(&staged, exe) {
        fs::rename(backup, exe)?;
        fs::remove_file(staged)?;
        return Err(error);
    }
    if let Err(error) = Command::new(exe).spawn() {
        fs::rename(backup, exe)?;
        return Err(error);
    }
    Ok(())
}

pub(super) fn install(
    app: &tauri::AppHandle,
    path: &Path,
    target: &str,
) -> Result<(), &'static str> {
    let exe = current_exe().map_err(|_| "install")?;
    let dir = exe
        .parent()
        .and_then(Path::to_str)
        .ok_or("install")?
        .trim_start_matches(r"\\?\");
    if !Path::new(dir).is_absolute() || dir.contains('"') {
        return Err("install");
    }
    match target {
        NSIS => {
            // NSIS requires /D= to be last and unquoted, including paths with spaces.
            Command::new(path)
                .args(["/P", "/UPDATE", "/R"])
                .raw_arg(format!("/D={dir}"))
                .spawn()
                .map_err(|_| "install")?;
        }
        MSI => {
            Command::new(msiexec()?)
                .arg("/i")
                .arg(path)
                .args(["/qb", "/norestart", "AUTOLAUNCHAPP=1"])
                .raw_arg(format!(r#"INSTALLDIR="{dir}""#))
                .spawn()
                .map_err(|_| "install")?;
        }
        PORTABLE => replace_portable(&exe, path).map_err(|_| "install")?,
        _ => return Err("unsupported"),
    }
    app.exit(0);
    Ok(())
}

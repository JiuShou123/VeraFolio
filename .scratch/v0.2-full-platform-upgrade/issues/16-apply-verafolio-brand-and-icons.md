# 16: Apply VeraFolio · 知隅 Brand Identity, Pure-Vector Art-Wordmark & Multi-Platform Icon Suite

**What to build:** Rebrand all user-facing OpenMind product surfaces, Web favicons/headers, Tauri Windows desktop installer/app metadata, Android launcher icons/labels, and `README.md` hero banner to **`VeraFolio`（中文名：`知隅`）**, installing the pre-rendered pure-Bezier SVG, transparent 2x PNG, multi-frame Windows `.ico`, and Android adaptive `mipmap-*` assets from `%TEMP%\verafolio-brand-assets\`. Keep internal Python package imports (`openmind`), environment variable prefixes (`OPENMIND_*`), and existing IndexedDB / SQLite / `.openmind.zip` backward-compatible storage keys intact so zero completed `v0.2.0` tickets regress.

**Blocked by:** 01 through 14 (execute immediately before or inside Ticket 15 packaging & release build)

**Status:** resolved

**Later decision:** The namespace freeze below applied to this branding milestone. [#22](22-verafolio-project-migration.md) supersedes it for packages, commands, configuration, new storage and archives. Preserve upgrade compatibility and the approved artwork.

## Pre-Rendered Approved Asset Bundle (`%TEMP%\verafolio-brand-assets\`)

Do NOT redraw or approximate the logo or wordmark. Copy the approved studio assets verbatim:

1. **Repository & Web Public Brand Assets** (`brand/*` -> `docs/assets/brand/` and `web/public/brand/`):
   - `color-full.svg` & `color-full.png` (`1336x308` transparent 2x hero lockup for light theme & `README.md`)
   - `dark-full.svg` & `dark-full.png` (`1336x308` transparent 2x hero lockup for GitHub dark-mode `<picture>` & dark UI surfaces)
   - `black-full.svg` & `black-full.png` (monochrome academic print lockup)
   - `color-logo.svg` & `color-logo.png` (standalone transparent open-folio + jade fountain-nib symbol)
   - `color-word.svg`, `dark-word.svg`, `topbar-word.svg` (100% pure-Bezier `<path>` custom art-wordmarks with zero external font dependency)
   - `favicon.svg` (optical bold small-scale icon) & `apple-touch-icon.png` (`180x180`)
2. **Tauri v2 Desktop & Bundle Icons** (`tauri-icons/*` -> `web/src-tauri/icons/`):
   - `verafolio.svg` (replaces `openmind.svg`), `icon.png` (`512x512`), `128x128@2x.png` (`256x256`), `128x128.png` (`128x128`), `32x32.png` (`32x32` optical small variant), and `icon.ico` (7-frame multi-resolution Windows `.ico` pairing optical-small `16/24/32px` with full-detail `48/64/128/256px`).
3. **Android Native Launcher Icons** (`android-res/*` -> `web/src-tauri/gen/android/app/src/main/res/`):
   - `mipmap-mdpi`, `mipmap-hdpi`, `mipmap-xhdpi`, `mipmap-xxhdpi`, `mipmap-xxxhdpi` (`ic_launcher.png`, `ic_launcher_round.png`, `ic_launcher_foreground.png`) + `values/ic_launcher_background.xml` (`#131C2E`).

## Acceptance Criteria

- [x] **Web Workbench Header, About Drawer & HTML Metadata**:
  - `web/index.html` links `/brand/favicon.svg` and `/brand/apple-touch-icon.png`, and sets `<title>VeraFolio · 知隅</title>`.
  - Top Bar (`52px`) renders the compact `VeraFolio` mark + `topbar-word.svg` art-wordmark (paired with `知隅` in `zh-CN` UI mode and `VeraFolio` accessible label), while the Profile/Settings `About` panel renders the full `VeraFolio · 知隅` lockup and motto (*"举一隅而以三隅反 · Evidence-grounded adaptive study workbench"*).
  - Existing Playwright selectors/assertions updated cleanly where exact brand title text was asserted, without weakening any behavioral check.
- [x] **Tauri Windows & Android Packaging Metadata**:
  - `web/src-tauri/tauri.conf.json` sets `"productName": "VeraFolio"` (and window title `"VeraFolio · 知隅"`), installs the new `web/src-tauri/icons/*` and Android `mipmap-*` resources, and keeps Android signing / upgrade compatibility intact with `%USERPROFILE%\.openmind-release.jks`.
  - Ticket `15` Release binaries output cleanly branded artifacts (`VeraFolio_0.2.0_x64-setup.exe`, `verafolio.exe` or `VeraFolio.exe`, and `VeraFolio_0.2.0_android-arm64.apk`).
- [x] **GitHub `README.md` Hero Banner & Documentation**:
  - Top of `README.md` renders a centered `<picture>` block switching automatically between `docs/assets/brand/dark-full.png` (`prefers-color-scheme: dark`) and `docs/assets/brand/color-full.png` (`width="480"`), followed by `VeraFolio · 知隅` positioning, platform badges, and updated `v0.2.0` documentation (zero em-dashes, zero banned AI hype words).
- [x] **Zero Regression on Internal Contracts**:
  - Internal Python module `openmind`, CLI entrypoints, `OPENMIND_*` environment variables, IndexedDB database name, and `.openmind.zip` archive import compatibility remain intact so all backend tests, cross-language parity checks, and dual-viewport Playwright E2E suites pass 100% green.

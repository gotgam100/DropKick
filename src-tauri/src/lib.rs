mod cloud;

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use std::sync::Mutex;

// 메뉴·보조 창은 맥(데스크톱)에만 있다. 아이패드·아이폰(모바일)에서는 빠진다.
#[cfg(desktop)]
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
#[cfg(desktop)]
use tauri::{Runtime, WebviewUrl, WebviewWindowBuilder};
use tauri::{AppHandle, Emitter, Manager};

/// Finder에서 더블클릭해 연 프로젝트 경로. 화면이 준비되기 전에 들어오면 여기 모아 둔다.
#[derive(Default)]
struct PendingOpens(Mutex<Vec<String>>);

/// 짧은 진동(햅틱): 아이폰에서 3막 구조 비트를 꾹 눌러 들어 올릴 때. 맥·아이패드(진동 장치 없음)에서는 아무 일도 없다.
#[tauri::command]
fn haptic_tap(app: AppHandle) {
    #[cfg(target_os = "ios")]
    {
        let _ = app.run_on_main_thread(|| {
            use objc2::MainThreadMarker;
            use objc2_ui_kit::{UIImpactFeedbackGenerator, UIImpactFeedbackStyle};
            let Some(mtm) = MainThreadMarker::new() else { return };
            // iOS 17.5부터 보기(view)를 함께 주는 방식을 권하지만, 이 앱은 최소 버전이 더 낮아 예전 방식을 쓴다
            #[allow(deprecated)]
            let generator = UIImpactFeedbackGenerator::initWithStyle(mtm.alloc(), UIImpactFeedbackStyle::Medium);
            generator.impactOccurred();
        });
    }
    #[cfg(not(target_os = "ios"))]
    let _ = app;
}

/// 웹 주소나 다른 앱 주소(파일 앱 shareddocuments:// 등)를 연다.
/// 아이폰·아이패드: tauri-plugin-opener는 화면 담당(main) 스레드가 아닌 곳에서 UIApplication을 불러
/// Xcode가 "must be used from main thread only"를 띄운다. 그래서 iOS에서는 직접 main 스레드에서 연다.
fn open_external_url(app: &AppHandle, url: String) -> Result<(), String> {
    #[cfg(target_os = "ios")]
    {
        app.run_on_main_thread(move || {
            use objc2::MainThreadMarker;
            use objc2_foundation::{NSDictionary, NSString, NSURL};
            use objc2_ui_kit::UIApplication;
            let Some(mtm) = MainThreadMarker::new() else { return };
            let Some(nsurl) = NSURL::URLWithString(&NSString::from_str(&url)) else { return };
            let application = UIApplication::sharedApplication(mtm);
            // SAFETY: 옵션은 빈 사전이라 키·값 타입이 어긋날 일이 없다
            unsafe { application.openURL_options_completionHandler(&nsurl, &NSDictionary::new(), None) };
        })
        .map_err(|e| format!("주소를 열 수 없습니다: {e}"))
    }
    #[cfg(not(target_os = "ios"))]
    {
        use tauri_plugin_opener::OpenerExt;
        app.opener().open_url(url, None::<&str>).map_err(|e| format!("주소를 열 수 없습니다: {e}"))
    }
}

/// 화면에서 링크(이용약관, 개발자의 다른 앱 등)를 열 때
#[tauri::command]
fn open_external(app: AppHandle, url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("웹 주소만 열 수 있습니다.".into());
    }
    open_external_url(&app, url)
}

/// 화면이 시작할 때 아직 열지 않은 프로젝트 경로를 가져간다.
#[tauri::command]
fn take_pending_opens(state: tauri::State<PendingOpens>) -> Vec<String> {
    std::mem::take(&mut *state.0.lock().unwrap())
}

/// 원고 파일을 UTF-8 텍스트로 읽는다.
#[tauri::command]
fn read_script(path: String) -> Result<String, String> {
    fs::read_to_string(&path).map_err(|e| format!("파일을 열 수 없습니다: {e}"))
}

/// PDF·Word 같은 바이너리 파일을 그대로 읽어 화면에 넘긴다.
#[tauri::command]
fn read_binary(path: String) -> Result<tauri::ipc::Response, String> {
    let lower = path.to_lowercase();
    if !(lower.ends_with(".pdf") || lower.ends_with(".docx") || lower.ends_with(".hwpx")) {
        return Err("PDF, Word, hwpx 파일만 읽을 수 있습니다.".to_string());
    }
    let data = fs::read(&path).map_err(|e| format!("파일을 열 수 없습니다: {e}"))?;
    Ok(tauri::ipc::Response::new(data))
}

/// 원고 파일을 저장한다. 임시 파일에 먼저 쓰고 바꿔치기해서,
/// 저장 중에 문제가 생겨도 원래 파일이 깨지지 않게 한다.
#[tauri::command]
fn write_script(path: String, contents: String) -> Result<(), String> {
    let target = PathBuf::from(&path);
    let dir = target.parent().unwrap_or(Path::new("."));
    let name = target
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "script.fountain".into());
    let temp = dir.join(format!(".{name}.dropkick-tmp"));

    let result = (|| -> std::io::Result<()> {
        let mut file = fs::File::create(&temp)?;
        file.write_all(contents.as_bytes())?;
        file.sync_all()?;
        fs::rename(&temp, &target)
    })();

    if result.is_err() {
        let _ = fs::remove_file(&temp);
    }
    result.map_err(|e| format!("파일을 저장할 수 없습니다: {e}"))
}

/// PDF 같은 바이너리 파일을 저장한다. 내용은 요청 본문(raw), 경로는 "path" 헤더로 받는다.
#[tauri::command]
fn write_binary(request: tauri::ipc::Request) -> Result<(), String> {
    let tauri::ipc::InvokeBody::Raw(data) = request.body() else {
        return Err("잘못된 요청입니다.".into());
    };
    let path = request
        .headers()
        .get("path")
        .and_then(|v| v.to_str().ok())
        .map(percent_decode)
        .ok_or("저장할 위치가 없습니다.")?;
    let target = PathBuf::from(&path);
    let dir = target.parent().unwrap_or(Path::new("."));
    let temp = dir.join(".dropkick-export.tmp");
    let result = (|| -> std::io::Result<()> {
        let mut file = fs::File::create(&temp)?;
        file.write_all(data)?;
        file.sync_all()?;
        fs::rename(&temp, &target)
    })();
    if result.is_err() {
        let _ = fs::remove_file(&temp);
    }
    result.map_err(|e| format!("파일을 저장할 수 없습니다: {e}"))
}

/// encodeURIComponent로 인코딩된 경로를 되돌린다. (한글 경로를 헤더로 보내기 위해)
fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            let hi = (bytes[i + 1] as char).to_digit(16);
            let lo = (bytes[i + 2] as char).to_digit(16);
            if let (Some(hi), Some(lo)) = (hi, lo) {
                out.push((hi * 16 + lo) as u8);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// 폴더를 만든다. (이미 있으면 그대로)
#[tauri::command]
fn ensure_dir(path: String) -> Result<(), String> {
    fs::create_dir_all(&path).map_err(|e| format!("폴더를 만들 수 없습니다: {e}"))
}

/// 경로가 파일인지, 폴더인지, 없는지
#[tauri::command]
fn path_kind(path: String) -> &'static str {
    match fs::metadata(&path) {
        Ok(meta) if meta.is_dir() => "dir",
        Ok(_) => "file",
        Err(_) => "none",
    }
}

const MAX_LISTED_FILES: usize = 5000;
const MAX_DEPTH: usize = 6;

/// 폴더 안 모든 파일의 상대 경로 ("인물/민재.md"). 숨김 파일과 심볼릭 링크는 건너뛴다.
#[tauri::command]
fn list_files(root: String) -> Result<Vec<String>, String> {
    fn walk(base: &Path, dir: &Path, depth: usize, out: &mut Vec<String>) -> std::io::Result<()> {
        if depth > MAX_DEPTH || out.len() >= MAX_LISTED_FILES {
            return Ok(());
        }
        for entry in fs::read_dir(dir)? {
            let entry = entry?;
            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with('.') {
                continue;
            }
            let file_type = entry.file_type()?;
            let path = entry.path();
            if file_type.is_dir() {
                walk(base, &path, depth + 1, out)?;
            } else if file_type.is_file()
                && let Ok(rel) = path.strip_prefix(base)
            {
                let parts: Vec<String> = rel
                    .components()
                    .map(|c| c.as_os_str().to_string_lossy().to_string())
                    .collect();
                out.push(parts.join("/"));
            }
            if out.len() >= MAX_LISTED_FILES {
                break;
            }
        }
        Ok(())
    }
    let base = PathBuf::from(&root);
    let mut out = Vec::new();
    walk(&base, &base, 0, &mut out).map_err(|e| format!("폴더를 읽을 수 없습니다: {e}"))?;
    out.sort();
    Ok(out)
}

/// 파일이나 폴더의 이름을 바꾸거나 옮긴다. 받는 쪽에 이미 무언가 있으면 바꾸지 않는다.
#[tauri::command]
fn rename_path(from: String, to: String) -> Result<(), String> {
    let target = PathBuf::from(&to);
    if target.exists() {
        return Err(format!("이미 같은 이름이 있습니다: {to}"));
    }
    if let Some(dir) = target.parent() {
        fs::create_dir_all(dir).map_err(|e| format!("폴더를 만들 수 없습니다: {e}"))?;
    }
    fs::rename(&from, &target).map_err(|e| format!("이름을 바꿀 수 없습니다: {e}"))
}

/// 파일이나 폴더를 맥 휴지통으로 옮긴다. (Finder에서 되살릴 수 있다)
#[tauri::command]
fn trash_path(path: String) -> Result<(), String> {
    if !Path::new(&path).exists() {
        return Ok(());
    }
    #[cfg(desktop)]
    return trash::delete(&path).map_err(|e| format!("휴지통으로 옮길 수 없습니다: {e}"));
    // 아이패드·아이폰: 파일 앱의 "최근 삭제된 항목"으로 (cloud.rs)
    #[cfg(target_os = "ios")]
    return cloud::trash_mobile(&path);
    #[cfg(target_os = "android")]
    Err("휴지통으로 옮길 수 없습니다.".into())
}

/// 비어 있는 폴더만 지운다. 안에 무언가 있으면 그대로 둔다. (.DS_Store만 있으면 빈 폴더로 본다)
#[tauri::command]
fn remove_dir_if_empty(path: String) -> Result<bool, String> {
    let dir = Path::new(&path);
    let Ok(entries) = fs::read_dir(dir) else {
        return Ok(false);
    };
    let mut names = Vec::new();
    for entry in entries.flatten() {
        names.push(entry.file_name().to_string_lossy().to_string());
    }
    if names.iter().any(|n| n != ".DS_Store") {
        return Ok(false);
    }
    let _ = fs::remove_file(dir.join(".DS_Store"));
    fs::remove_dir(dir)
        .map(|_| true)
        .map_err(|e| format!("폴더를 정리할 수 없습니다: {e}"))
}

const BACKUP_ROOT: &str = ".dropkick-backups";

/// 프로젝트의 백업 폴더(.dropkick-backups) 안에서 가장 최근 keep개만 남기고 오래된 백업을 지운다.
/// 백업 폴더 밖은 건드리지 않는다.
#[tauri::command]
fn prune_backups(project: String, keep: usize) -> Result<usize, String> {
    let root = Path::new(&project).join(BACKUP_ROOT);
    let Ok(entries) = fs::read_dir(&root) else {
        return Ok(0);
    };
    let mut snapshots: Vec<PathBuf> = entries
        .flatten()
        .filter(|e| e.file_type().map(|t| t.is_dir()).unwrap_or(false))
        .map(|e| e.path())
        .collect();
    // 이름이 "2026-10-25 14-03-22" 형식이라 이름순 = 시간순
    snapshots.sort();
    let remove = snapshots.len().saturating_sub(keep);
    for dir in snapshots.iter().take(remove) {
        if dir.parent() == Some(root.as_path()) {
            fs::remove_dir_all(dir)
                .map_err(|e| format!("오래된 백업을 정리할 수 없습니다: {e}"))?;
        }
    }
    Ok(remove)
}

/// 폴더를 Finder에서 연다. (백업 보기)
#[tauri::command]
fn open_in_finder(path: String) -> Result<(), String> {
    if !Path::new(&path).is_dir() {
        return Err("폴더가 아직 없습니다. 한 번 저장하면 백업이 만들어집니다.".into());
    }
    #[cfg(mobile)]
    return Err("아이패드·아이폰에는 Finder가 없습니다.".into());
    #[cfg(desktop)]
    std::process::Command::new("open")
        .arg(&path)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Finder를 열 수 없습니다: {e}"))
}

/// 프로젝트 파일(.dropkick)이 위치한 로컬 폴더를 Finder에서 열고 프로젝트를 표시한다.
#[tauri::command]
#[cfg_attr(desktop, allow(unused_variables))]
fn reveal_in_finder(app: AppHandle, path: String) -> Result<(), String> {
    let target = Path::new(&path);
    if !target.exists() {
        return Err("프로젝트 파일을 찾을 수 없습니다.".into());
    }
    // 아이패드·아이폰: Finder 대신 파일 앱에서 프로젝트가 있는 폴더를 연다
    #[cfg(mobile)]
    {
        let folder = target.parent().unwrap_or(target).to_string_lossy().to_string();
        let encoded: String = folder
            .bytes()
            .map(|b| match b {
                b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'/' | b'-' | b'_' | b'.' | b'~' => (b as char).to_string(),
                _ => format!("%{b:02X}"),
            })
            .collect();
        open_external_url(&app, format!("shareddocuments://{encoded}"))
            .map_err(|e| format!("파일 앱을 열 수 없습니다: {e}"))
    }
    #[cfg(desktop)]
    std::process::Command::new("open")
        .arg("-R")
        .arg(&path)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Finder를 열 수 없습니다: {e}"))
}

/// 파일 메뉴의 "최근 프로젝트 열기" 목록을 새로 채운다.
#[cfg(desktop)]
#[tauri::command]
fn set_recent_projects(app: AppHandle, paths: Vec<String>) -> Result<(), String> {
    let Some(menu) = app.menu() else { return Ok(()) };
    // menu.get은 맨 위 메뉴만 찾으므로, 파일 메뉴를 먼저 찾고 그 안에서 최근 프로젝트를 찾는다.
    let Some(tauri::menu::MenuItemKind::Submenu(file)) = menu.get("file_menu") else {
        return Ok(());
    };
    let Some(tauri::menu::MenuItemKind::Submenu(sub)) = file.get("recent_projects") else {
        return Ok(());
    };
    let err = |e: tauri::Error| e.to_string();
    for existing in sub.items().map_err(err)? {
        sub.remove(&existing).map_err(err)?;
    }
    if paths.is_empty() {
        let none = MenuItem::with_id(&app, "recent_none", "최근 프로젝트 없음", false, None::<&str>)
            .map_err(err)?;
        sub.append(&none).map_err(err)?;
        return Ok(());
    }
    for path in &paths {
        let name = path.rsplit('/').next().unwrap_or(path);
        let name = name.strip_suffix(".dropkick").unwrap_or(name);
        let item = MenuItem::with_id(&app, format!("recent:{path}"), name, true, None::<&str>)
            .map_err(err)?;
        sub.append(&item).map_err(err)?;
    }
    sub.append(&PredefinedMenuItem::separator(&app).map_err(err)?).map_err(err)?;
    let clear = MenuItem::with_id(&app, "recent_clear", "목록 지우기", true, None::<&str>).map_err(err)?;
    sub.append(&clear).map_err(err)?;
    Ok(())
}

/// 모바일에는 메뉴 막대가 없어서 아무것도 하지 않는다.
#[cfg(mobile)]
#[tauri::command]
fn set_recent_projects(paths: Vec<String>) {
    let _ = paths;
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

/// 스타일 메뉴에 단축키를 다른 메뉴처럼 보여 준다. (단축키는 설정에서 바꿀 수 있어서 화면이 알려 준다)
/// shortcuts: (스타일 id, ⌘와 함께 누르는 글쇠)
#[cfg(desktop)]
#[tauri::command]
fn set_style_menu_shortcuts(app: AppHandle, shortcuts: Vec<(String, String)>) -> Result<(), String> {
    let Some(menu) = app.menu() else { return Ok(()) };
    let Some(tauri::menu::MenuItemKind::Submenu(sub)) = menu.get("style_menu") else {
        return Ok(());
    };
    for (style, key) in shortcuts {
        if let Some(tauri::menu::MenuItemKind::MenuItem(item)) = sub.get(&format!("style:{style}")) {
            let accel = format!("CmdOrCtrl+{}", key.trim().to_uppercase());
            // 메뉴가 못 읽는 글쇠면 단축키 표시만 뺀다. (화면의 단축키 처리는 그대로 동작한다)
            if item.set_accelerator(Some(accel)).is_err() {
                let _ = item.set_accelerator(None::<&str>);
            }
        }
    }
    Ok(())
}

/// 보기 메뉴의 ✓ 표시를 지금 화면 상태에 맞춘다. (사이드바를 보이는지, 통계를 보이는지)
#[cfg(desktop)]
#[tauri::command]
fn set_view_menu_checks(app: AppHandle, sidebar: bool, stats: bool) -> Result<(), String> {
    let Some(menu) = app.menu() else { return Ok(()) };
    let Some(tauri::menu::MenuItemKind::Submenu(sub)) = menu.get("view_menu") else {
        return Ok(());
    };
    for (id, checked) in [("toggle_scenes", sidebar), ("toggle_stats", stats)] {
        if let Some(tauri::menu::MenuItemKind::Check(item)) = sub.get(id) {
            let _ = item.set_checked(checked);
        }
    }
    Ok(())
}

/// 아이패드·아이폰: 내보낸 파일(PDF·Word)을 앱의 문서 폴더에 저장한다.
/// 파일 앱에서 "나의 iPad(나의 iPhone) › DropKick"으로 보인다(Info.plist의 UIFileSharingEnabled).
/// 같은 이름이 있으면 뒤에 " 2", " 3"…을 붙인다. 저장한 파일 이름을 돌려준다.
#[cfg(mobile)]
#[tauri::command]
fn save_export(request: tauri::ipc::Request) -> Result<String, String> {
    let tauri::ipc::InvokeBody::Raw(data) = request.body() else {
        return Err("잘못된 요청입니다.".into());
    };
    let name = request
        .headers()
        .get("name")
        .and_then(|v| v.to_str().ok())
        .map(percent_decode)
        .ok_or("파일 이름이 없습니다.")?;
    // 경로 기호가 섞이지 않게 이름만 쓴다
    let name: String = name.chars().map(|c| if c == '/' || c == ':' { '-' } else { c }).collect();
    let home = std::env::var("HOME").map_err(|_| "앱 폴더를 찾을 수 없습니다.".to_string())?;
    let dir = PathBuf::from(home).join("Documents");
    fs::create_dir_all(&dir).map_err(|e| format!("파일을 저장할 수 없습니다: {e}"))?;
    let (stem, ext) = match name.rfind('.') {
        Some(i) if i > 0 => (name[..i].to_string(), name[i..].to_string()),
        _ => (name.clone(), String::new()),
    };
    let mut target = dir.join(&name);
    let mut n = 2;
    while target.exists() {
        target = dir.join(format!("{stem} {n}{ext}"));
        n += 1;
    }
    let mut file = fs::File::create(&target).map_err(|e| format!("파일을 저장할 수 없습니다: {e}"))?;
    file.write_all(data).map_err(|e| format!("파일을 저장할 수 없습니다: {e}"))?;
    Ok(target.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or(name))
}

#[cfg(not(mobile))]
#[tauri::command]
fn save_export() -> Result<String, String> {
    Err("맥에서는 쓰지 않습니다.".into())
}

#[cfg(mobile)]
#[tauri::command]
fn set_style_menu_shortcuts(shortcuts: Vec<(String, String)>) {
    let _ = shortcuts;
}

#[cfg(mobile)]
#[tauri::command]
fn set_view_menu_checks(sidebar: bool, stats: bool) {
    let _ = (sidebar, stats);
}

/// 창 안쪽 크기(width, height)가 지금 화면의 쓸 수 있는 곳(메뉴 막대·Dock 제외)에 들어가도록 줄인다.
/// 제목 막대 높이와 화면 가장자리 여유를 뺀다. 화면 정보를 못 읽으면 그대로 둔다.
#[cfg(desktop)]
fn fit_to_screen(app: &AppHandle, width: f64, height: f64) -> (f64, f64) {
    const TITLE_BAR: f64 = 32.0;
    const MARGIN: f64 = 16.0;
    let monitor = app
        .get_webview_window("main")
        .and_then(|w| w.current_monitor().ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten());
    let Some(monitor) = monitor else {
        return (width, height);
    };
    let scale = monitor.scale_factor();
    let area = monitor.work_area().size;
    let max_w = area.width as f64 / scale - MARGIN * 2.0;
    let max_h = area.height as f64 / scale - TITLE_BAR - MARGIN;
    (width.min(max_w).max(400.0), height.min(max_h).max(300.0))
}

#[cfg(desktop)]
#[tauri::command]
fn open_auxiliary_window(app: AppHandle, window_type: String) -> Result<(), String> {
    if let Some(win) = app.get_webview_window(&window_type) {
        let _ = win.set_focus();
        let _ = win.unminimize();
        return Ok(());
    }

    let (title, url, width, height, min_w, min_h): (&str, &str, f64, f64, f64, f64) = match window_type.as_str() {
        "settings" => ("설정", "index.html?aux=settings", 780.0, 760.0, 640.0, 480.0),
        "guide" => ("시나리오 작성 가이드", "index.html?aux=guide", 1120.0, 890.0, 1120.0, 890.0),
        _ => return Err(format!("알 수 없는 창 종류입니다: {window_type}")),
    };

    // 화면이 작아서(13인치 맥북 등) 창이 다 들어가지 않으면, 화면에 들어가는 크기로 줄여서 연다.
    // (가이드 창은 크기를 바꿀 수 없어서, 줄이지 않으면 아래 버튼이 화면 밖에 남는다)
    let (width, height) = fit_to_screen(&app, width, height);
    let (min_w, min_h) = (min_w.min(width), min_h.min(height));

    let builder = WebviewWindowBuilder::new(&app, &window_type, WebviewUrl::App(url.into()))
        .title(title)
        .inner_size(width, height)
        .min_inner_size(min_w, min_h)
        // 가이드 창은 크기를 바꿀 수 없다 (쪽을 넘겨도 같은 크기)
        .resizable(window_type != "guide");

    builder
        .build()
        .map_err(|e| format!("창을 열 수 없습니다: {e}"))?;

    Ok(())
}

/// 모바일은 창을 하나만 쓴다. 설정·가이드 창은 아직 열 수 없다.
#[cfg(mobile)]
#[tauri::command]
fn open_auxiliary_window(window_type: String) -> Result<(), String> {
    Err(format!("아이패드·아이폰에서는 아직 이 창을 열 수 없습니다: {window_type}"))
}

#[cfg(desktop)]
const FEEDBACK_URL: &str = "https://forms.gle/wvM2BMZYv3guuYWx7";

#[cfg(desktop)]
fn build_menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let item =
        |id: &str, label: &str, accel: Option<&str>| MenuItem::with_id(app, id, label, true, accel);

    let app_menu = Submenu::with_items(
        app,
        "DropKick",
        true,
        &[
            &item("about_dropkick", "DropKick 정보", None)?,
            &item("open_settings", "설정…", Some("CmdOrCtrl+,"))?,
            &item("check_update", "업데이트 확인…", None)?,
            &item("feedback", "버그 제보 및 의견", None)?,
            &PredefinedMenuItem::separator(app)?,
            &item("quit", "DropKick 종료", Some("CmdOrCtrl+Q"))?,
        ],
    )?;

    let export_menu = Submenu::with_items(
        app,
        "내보내기",
        true,
        &[
            &item("export_pdf", "PDF…", Some("CmdOrCtrl+P"))?,
            &item("export_docx", "Word…", None)?,
        ],
    )?;

    let recent_menu = Submenu::with_id_and_items(
        app,
        "recent_projects",
        "최근 프로젝트 열기",
        true,
        &[&MenuItem::with_id(app, "recent_none", "최근 프로젝트 없음", false, None::<&str>)?],
    )?;

    let file_menu = Submenu::with_id_and_items(
        app,
        "file_menu",
        "파일",
        true,
        &[
            &item("new_project", "새 프로젝트", Some("CmdOrCtrl+N"))?,
            &item("open", "프로젝트 열기…", Some("CmdOrCtrl+O"))?,
            &recent_menu,
            &PredefinedMenuItem::separator(app)?,
            &item("import_document", "외부 시나리오 가져오기…", None)?,
            &item("import_fountain", "Fountain 가져오기…", None)?,
            &PredefinedMenuItem::separator(app)?,
            &item("save", "저장", Some("CmdOrCtrl+S"))?,
            &item("save_as", "다른 이름으로 저장…", Some("CmdOrCtrl+Shift+S"))?,
            &PredefinedMenuItem::separator(app)?,
            &item("open_project_location", "Finder에서 보기", None)?,
            &item("open_backups", "백업 보기", None)?,
            &PredefinedMenuItem::separator(app)?,
            &export_menu,
            &PredefinedMenuItem::separator(app)?,
            &item("close", "창 닫기", Some("CmdOrCtrl+W"))?,
        ],
    )?;

    // 되돌리기/다시 실행은 에디터의 기록을 쓰도록 화면 쪽으로 전달한다.
    let edit_menu = Submenu::with_items(
        app,
        "편집",
        true,
        &[
            &item("undo", "실행 취소", Some("CmdOrCtrl+Z"))?,
            &item("redo", "다시 실행", Some("CmdOrCtrl+Shift+Z"))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::cut(app, Some("잘라내기"))?,
            &PredefinedMenuItem::copy(app, Some("복사"))?,
            &PredefinedMenuItem::paste(app, Some("붙이기"))?,
            &PredefinedMenuItem::select_all(app, Some("전체 선택"))?,
            &PredefinedMenuItem::separator(app)?,
            &item("find", "찾기 · 바꾸기…", Some("CmdOrCtrl+F"))?,
        ],
    )?;

    // 스타일·보기·가이드 단축키는 설정에서 바꿀 수 있어서, 메뉴가 아니라 화면(JS)에서 처리한다.
    let style_menu = Submenu::with_id_and_items(
        app,
        "style_menu",
        "요소",
        true,
        &[
            &item("style:scene", "씬헤딩", None)?,
            &item("style:action", "액션", None)?,
            &item("style:character", "인물", None)?,
            &item("style:dialogue", "대사", None)?,
            &item("style:parenthetical", "괄호지문", None)?,
            &item("style:subheader", "서브 헤더", None)?,
            &item("style:transition", "전환", None)?,
            &PredefinedMenuItem::separator(app)?,
            // Tab은 메뉴 단축키로 걸면 다른 입력칸의 Tab까지 가로채서, 이름에만 적어 안내한다.
            &item("style:next", "다음 요소 (Tab)", None)?,
        ],
    )?;

    let zoom_menu = Submenu::with_items(
        app,
        "화면 비율",
        true,
        &[
            &item("zoom:in", "확대", Some("CmdOrCtrl+="))?,
            &item("zoom:out", "축소", Some("CmdOrCtrl+-"))?,
            &item("zoom:100", "기본 크기", Some("CmdOrCtrl+0"))?,
        ],
    )?;

    // 사이드바와 통계는 켜져 있으면 ✓가 보인다. 켜짐 여부는 화면이 set_view_menu_checks로 알려 준다.
    let view_menu = Submenu::with_id_and_items(
        app,
        "view_menu",
        "보기",
        true,
        &[
            &CheckMenuItem::with_id(app, "toggle_scenes", "사이드바", true, true, None::<&str>)?,
            &CheckMenuItem::with_id(app, "toggle_stats", "통계", true, false, None::<&str>)?,
            &PredefinedMenuItem::separator(app)?,
            &item("toggle_focus", "집중 모드", None)?,
            &PredefinedMenuItem::separator(app)?,
            &zoom_menu,
        ],
    )?;

    let window_menu = Submenu::with_items(
        app,
        "윈도우",
        true,
        &[
            &PredefinedMenuItem::minimize(app, Some("최소화"))?,
            &PredefinedMenuItem::maximize(app, Some("확대/축소"))?,
            &PredefinedMenuItem::fullscreen(app, Some("전체 화면"))?,
        ],
    )?;

    let help_menu = Submenu::with_items(
        app,
        "도움말",
        true,
        &[
            &item("open_guide", "시나리오 작성 가이드", None)?,
        ],
    )?;

    Menu::with_items(
        app,
        &[
            &app_menu,
            &file_menu,
            &edit_menu,
            &style_menu,
            &view_menu,
            &window_menu,
            &help_menu,
        ],
    )
}

/// 맥이 편집 메뉴에 자동으로 붙이는 항목(받아쓰기, 이모지, 자동 완성, 글쓰기 도구)을 끈다.
/// 앱이 시작될 때(메뉴가 만들어지기 전에) 설정값으로 알려 줘야 한다.
#[cfg(target_os = "macos")]
fn disable_system_edit_menu_extras() {
    use objc2_foundation::{ns_string, NSUserDefaults};
    let defaults = NSUserDefaults::standardUserDefaults();
    for key in [
        ns_string!("NSDisabledDictationMenuItem"),
        ns_string!("NSDisabledCharacterPaletteMenuItem"),
    ] {
        defaults.setBool_forKey(true, key);
    }
    defaults.setBool_forKey(false, ns_string!("NSAutoFillHeuristicControllerEnabled"));
}

#[cfg(not(target_os = "macos"))]
fn disable_system_edit_menu_extras() {}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    disable_system_edit_menu_extras();
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .manage(PendingOpens::default())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init());
    // 자동 업데이트와 메뉴 막대는 맥에서만. (아이패드·아이폰은 앱스토어로 업데이트한다)
    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        .menu(build_menu)
        // 메뉴를 고르면 화면(프론트엔드)에 "menu" 이벤트로 알린다.
        .on_menu_event(|app, event| {
            let id = event.id().0.as_str();
            if id == "open_settings" {
                let _ = open_auxiliary_window(app.clone(), "settings".into());
                return;
            }
            if id == "feedback" {
                // 버그 제보와 의견은 구글 폼으로 받는다 (깃허브 계정이 없어도 쓸 수 있게).
                use tauri_plugin_opener::OpenerExt;
                let _ = app.opener().open_url(FEEDBACK_URL, None::<&str>);
                return;
            }
            if id == "open_guide" {
                let _ = open_auxiliary_window(app.clone(), "guide".into());
                return;
            }
            let _ = app.emit("menu", event.id().0.clone());
        });
    builder
        .invoke_handler(tauri::generate_handler![
            haptic_tap,
            read_script,
            read_binary,
            write_script,
            write_binary,
            save_export,
            ensure_dir,
            path_kind,
            list_files,
            rename_path,
            trash_path,
            remove_dir_if_empty,
            cloud::cloud_folder,
            cloud::device_folder,
            cloud::list_projects,
            cloud::file_stamp,
            cloud::download_cloud_items,
            prune_backups,
            open_in_finder,
            reveal_in_finder,
            open_external,
            take_pending_opens,
            quit_app,
            set_recent_projects,
            set_style_menu_shortcuts,
            set_view_menu_checks,
            open_auxiliary_window
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            // 아이패드·아이폰: 다른 앱에서 돌아오면 화면에 알린다. 다른 기기(iCloud)에서 프로젝트가 바뀌었는지 본다.
            // (iOS 웹뷰는 앱 전환 때 visibilitychange를 늘 보내지는 않는다)
            #[cfg(mobile)]
            if let tauri::RunEvent::WindowEvent { event: tauri::WindowEvent::Resumed, .. } = &event {
                let _ = app.emit("app-resumed", ());
            }
            // Finder에서 .dropkick 프로젝트를 더블클릭하거나 앱 아이콘에 끌어다 놓은 경우
            // (iOS에서는 파일 앱에서 다른 앱으로 열 때 같은 이벤트가 온다)
            #[cfg(any(target_os = "macos", target_os = "ios"))]
            if let tauri::RunEvent::Opened { urls } = event {
                let paths: Vec<String> = urls
                    .iter()
                    .filter_map(|url| url.to_file_path().ok())
                    .map(|p| p.to_string_lossy().to_string())
                    .collect();
                if paths.is_empty() {
                    return;
                }
                app.state::<PendingOpens>()
                    .0
                    .lock()
                    .unwrap()
                    .extend(paths.clone());
                let _ = app.emit("open-paths", paths);
            }
            #[cfg(not(any(target_os = "macos", target_os = "ios")))]
            let _ = (app, event);
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_and_reads_korean_script() {
        let dir = std::env::temp_dir().join(format!("dropkick-test-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("테스트 원고.fountain");
        let path_str = path.to_string_lossy().to_string();

        let text = ".내부. 체육관 - 밤 #1#\n\n@민재\n딱 한 번만 더.\n";
        write_script(path_str.clone(), text.into()).unwrap();
        assert_eq!(read_script(path_str.clone()).unwrap(), text);

        // 덮어쓰기 후 임시 파일이 남지 않아야 한다.
        write_script(path_str.clone(), "두 번째".into()).unwrap();
        assert_eq!(read_script(path_str).unwrap(), "두 번째");
        let leftovers: Vec<_> = fs::read_dir(&dir).unwrap().collect();
        assert_eq!(leftovers.len(), 1);

        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn decodes_korean_path() {
        assert_eq!(
            percent_decode("%2FUsers%2F%EB%A7%A5%2F%EB%93%9C%EB%A1%AD%ED%82%A5.pdf"),
            "/Users/맥/드롭킥.pdf"
        );
        assert_eq!(percent_decode("a%20b%"), "a b%");
    }

    #[test]
    fn creates_and_lists_project_folder() {
        let root = std::env::temp_dir().join(format!("dropkick-project-{}", std::process::id()));
        let root_str = root.to_string_lossy().to_string();
        let _ = fs::remove_dir_all(&root);

        assert_eq!(path_kind(root_str.clone()), "none");
        ensure_dir(root.join("인물").to_string_lossy().to_string()).unwrap();
        ensure_dir(root.join("메모").to_string_lossy().to_string()).unwrap();
        assert_eq!(path_kind(root_str.clone()), "dir");

        write_script(
            root.join("시나리오.fountain").to_string_lossy().to_string(),
            "원고".into(),
        )
        .unwrap();
        write_script(
            root.join("인물/민재.md").to_string_lossy().to_string(),
            "# 민재".into(),
        )
        .unwrap();
        fs::write(root.join(".DS_Store"), "x").unwrap();
        assert_eq!(
            path_kind(root.join("시나리오.fountain").to_string_lossy().to_string()),
            "file"
        );

        let files = list_files(root_str).unwrap();
        assert_eq!(
            files,
            vec!["시나리오.fountain".to_string(), "인물/민재.md".to_string()]
        );

        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn renames_and_cleans_up() {
        let root = std::env::temp_dir().join(format!("dropkick-rename-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(root.join("메모")).unwrap();
        fs::write(root.join("메모/새 메모.md"), "x").unwrap();
        fs::write(root.join("다른.md"), "y").unwrap();
        let p = |s: &str| root.join(s).to_string_lossy().to_string();

        rename_path(p("메모/새 메모.md"), p("아이디어/첫 메모.md")).unwrap();
        assert_eq!(
            fs::read_to_string(root.join("아이디어/첫 메모.md")).unwrap(),
            "x"
        );
        // 받는 쪽에 이미 파일이 있으면 바꾸지 않는다
        assert!(rename_path(p("다른.md"), p("아이디어/첫 메모.md")).is_err());

        // 빈 폴더만 지운다
        fs::write(root.join("메모/.DS_Store"), "").unwrap();
        assert!(remove_dir_if_empty(p("메모")).unwrap());
        assert!(!remove_dir_if_empty(p("아이디어")).unwrap());
        assert!(root.join("아이디어").exists());

        // 없는 파일을 휴지통으로 보내는 건 문제 없다
        trash_path(p("없는 파일.md")).unwrap();

        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn prunes_only_old_backups() {
        let root = std::env::temp_dir().join(format!("dropkick-backup-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let backups = root.join(BACKUP_ROOT);
        for name in [
            "2026-10-25 10-00-00",
            "2026-10-25 11-00-00",
            "2026-10-25 12-00-00",
        ] {
            fs::create_dir_all(backups.join(name)).unwrap();
            fs::write(backups.join(name).join("a.md"), "x").unwrap();
        }
        fs::write(root.join("원고.fountain"), "keep").unwrap();

        assert_eq!(
            prune_backups(root.to_string_lossy().to_string(), 2).unwrap(),
            1
        );
        assert!(!backups.join("2026-10-25 10-00-00").exists());
        assert!(backups.join("2026-10-25 12-00-00").exists());
        assert!(root.join("원고.fountain").exists());
        // 백업 폴더가 없어도 문제없다
        assert_eq!(
            prune_backups(backups.join("없음").to_string_lossy().to_string(), 2).unwrap(),
            0
        );

        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn reports_missing_file() {
        let err = read_script("/no/such/dropkick.fountain".into()).unwrap_err();
        assert!(err.contains("파일을 열 수 없습니다"));
    }
}

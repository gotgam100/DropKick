//! 맥 ↔ 아이패드·아이폰 이어 쓰기: iCloud Drive의 DropKick 폴더.
//!
//! - iOS: 앱의 iCloud 보관함(iCloud.com.baekmac.dropkick)의 Documents. 파일 앱에서 "iCloud Drive › DropKick"으로 보인다.
//! - 맥: 같은 보관함이 ~/Library/Mobile Documents/iCloud~com~baekmac~dropkick/Documents에 있다(Finder의 iCloud Drive › DropKick).
//!   맥 앱은 샌드박스가 아니라서 이 폴더에 바로 쓰면 iCloud가 옮겨 준다.
//! - iCloud를 안 쓰면 빈 글을 돌려주고, 화면은 이 기기 폴더를 쓴다.
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, UNIX_EPOCH};

#[cfg(target_os = "macos")]
const MAC_CONTAINER: &str = "iCloud~com~baekmac~dropkick";

/// iCloud Drive의 DropKick 폴더 (없으면 만든다). iCloud를 못 쓰면 빈 글.
/// iOS에서 보관함을 처음 찾을 때는 시간이 걸릴 수 있어서 async(화면 스레드 밖)로 부른다.
#[tauri::command]
pub async fn cloud_folder() -> String {
    cloud_documents().map(|p| p.to_string_lossy().to_string()).unwrap_or_default()
}

#[cfg(target_os = "ios")]
fn cloud_documents() -> Option<PathBuf> {
    use objc2_foundation::NSFileManager;
    let manager = NSFileManager::defaultManager();
    let url = manager.URLForUbiquityContainerIdentifier(None)?;
    let root = PathBuf::from(url.path()?.to_string());
    let docs = root.join("Documents");
    fs::create_dir_all(&docs).ok()?;
    Some(docs)
}

#[cfg(target_os = "macos")]
fn cloud_documents() -> Option<PathBuf> {
    let home = std::env::var_os("HOME")?;
    let mobile = Path::new(&home).join("Library/Mobile Documents");
    // iCloud Drive를 켜지 않은 맥에는 이 폴더가 없다
    if !mobile.join("com~apple~CloudDocs").is_dir() {
        return None;
    }
    let docs = mobile.join(MAC_CONTAINER).join("Documents");
    fs::create_dir_all(&docs).ok()?;
    Some(docs)
}

#[cfg(not(any(target_os = "ios", target_os = "macos")))]
fn cloud_documents() -> Option<PathBuf> {
    None
}

/// 이 기기에만 저장하는 폴더 (iOS: 파일 앱 "나의 iPad › DropKick"). 맥에서는 빈 글(화면이 문서 폴더를 쓴다).
#[tauri::command]
pub fn device_folder() -> String {
    #[cfg(mobile)]
    {
        if let Some(home) = std::env::var_os("HOME") {
            let docs = Path::new(&home).join("Documents");
            let _ = fs::create_dir_all(&docs);
            return docs.to_string_lossy().to_string();
        }
    }
    String::new()
}

#[derive(serde::Serialize)]
pub struct ProjectEntry {
    name: String,
    path: String,
    /// project.json(없으면 폴더)을 마지막으로 고친 시각 (ms)
    modified: u64,
}

fn modified_ms(path: &Path) -> u64 {
    fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// iCloud에 아직 내려받지 않은 파일은 ".이름.icloud"로 보인다. 원래 이름을 돌려준다.
fn placeholder_target(name: &str) -> Option<&str> {
    name.strip_prefix('.')?.strip_suffix(".icloud").filter(|n| !n.is_empty())
}

/// 폴더 바로 안의 프로젝트(제목.dropkick) 목록. 최근에 고친 것이 먼저.
#[tauri::command]
pub fn list_projects(folder: String) -> Vec<ProjectEntry> {
    let Ok(entries) = fs::read_dir(&folder) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with('.') || !name.ends_with(".dropkick") || !entry.path().is_dir() {
            continue;
        }
        let path = entry.path();
        let manifest = path.join("project.json");
        let modified = if manifest.exists() { modified_ms(&manifest) } else { modified_ms(&path) };
        out.push(ProjectEntry {
            name: name.trim_end_matches(".dropkick").to_string(),
            path: path.to_string_lossy().to_string(),
            modified,
        });
    }
    out.sort_by_key(|e| std::cmp::Reverse(e.modified));
    out
}

/// 파일을 마지막으로 고친 시각(ms). 없으면 0. 다른 기기에서 고쳤는지 알아볼 때 쓴다.
#[tauri::command]
pub fn file_stamp(path: String) -> u64 {
    modified_ms(Path::new(&path))
}

fn collect_placeholders(dir: &Path, depth: usize, out: &mut Vec<PathBuf>) {
    if depth > 12 {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        let path = entry.path();
        if let Some(target) = placeholder_target(&name) {
            out.push(dir.join(target));
        } else if path.is_dir() {
            collect_placeholders(&path, depth + 1, out);
        }
    }
}

/// 프로젝트를 열기 전에, iCloud에만 있고 이 기기에 아직 없는 파일을 모두 받아 온다.
/// (맥은 파일을 읽을 때 시스템이 알아서 받아 오므로 할 일이 없다)
/// 다 받으면 받은 파일 수, 시간 안에 못 받으면 오류.
#[tauri::command]
pub async fn download_cloud_items(root: String) -> Result<usize, String> {
    let mut waiting = Vec::new();
    collect_placeholders(Path::new(&root), 0, &mut waiting);
    if waiting.is_empty() {
        return Ok(0);
    }
    start_downloads(&waiting);
    let total = waiting.len();
    let started = Instant::now();
    loop {
        waiting.retain(|p| !p.exists());
        if waiting.is_empty() {
            return Ok(total);
        }
        if started.elapsed() > Duration::from_secs(90) {
            return Err(format!(
                "iCloud에서 파일을 아직 받아 오지 못했습니다({}개 남음). 인터넷 연결을 확인하고 잠시 뒤 다시 열어 주세요.",
                waiting.len()
            ));
        }
        std::thread::sleep(Duration::from_millis(300));
    }
}

#[cfg(target_os = "ios")]
fn start_downloads(paths: &[PathBuf]) {
    use objc2_foundation::{NSFileManager, NSString, NSURL};
    let manager = NSFileManager::defaultManager();
    for path in paths {
        let url = NSURL::fileURLWithPath(&NSString::from_str(&path.to_string_lossy()));
        let _ = manager.startDownloadingUbiquitousItemAtURL_error(&url);
    }
}

#[cfg(not(target_os = "ios"))]
fn start_downloads(_paths: &[PathBuf]) {}

/// iOS 휴지통: 파일 앱의 "최근 삭제된 항목"으로 옮긴다. 안 되는 곳이면 지운다
/// (프로젝트 안에서 지운 문서는 내용이 project.json의 휴지통에 남아 있다).
#[cfg(target_os = "ios")]
pub fn trash_mobile(path: &str) -> Result<(), String> {
    use objc2_foundation::{NSFileManager, NSString, NSURL};
    let url = NSURL::fileURLWithPath(&NSString::from_str(path));
    if NSFileManager::defaultManager().trashItemAtURL_resultingItemURL_error(&url, None).is_ok() {
        return Ok(());
    }
    let p = Path::new(path);
    let result = if p.is_dir() { fs::remove_dir_all(p) } else { fs::remove_file(p) };
    result.map_err(|e| format!("지울 수 없습니다: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn placeholder_names() {
        assert_eq!(placeholder_target(".스크립트.fountain.icloud"), Some("스크립트.fountain"));
        assert_eq!(placeholder_target("스크립트.fountain"), None);
        assert_eq!(placeholder_target(".icloud"), None);
        assert_eq!(placeholder_target(".DS_Store"), None);
    }
}

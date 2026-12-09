//! nekostage.exe — the engine behind NEKOSTAGE.
//!
//! Runs a small web server on this computer and opens the app in the browser.
//! The look of the app lives in the `web/` folder next to the exe and can be edited
//! without recompiling. This program only does what a browser can't do well:
//!   * keep the audio files you load (`media/`)
//!   * analyse them for beats (kick / snare / hi-hat / crash, tempo, activity)
//!   * save and load projects (`projects/`)
//!   * turn rendered frames + audio into an MP4 with ffmpeg (`exports/`)

mod audio;

use serde::Deserialize;
use std::fs;
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::Mutex;
use tiny_http::{Header, Method, Request, Response, Server, StatusCode};

const VERSION: &str = env!("CARGO_PKG_VERSION");

struct Dirs {
    root: PathBuf,
    web: PathBuf,
    media: PathBuf,
    projects: PathBuf,
    exports: PathBuf,
}

struct Export {
    child: Child,
    stdin: Option<ChildStdin>,
    out: PathBuf,
    frames: u64,
    frame_bytes: usize,
}

static EXPORT: Mutex<Option<Export>> = Mutex::new(None);

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let no_browser = args.iter().any(|a| a == "--no-browser");
    let dirs = find_dirs();
    for d in [&dirs.media, &dirs.projects, &dirs.exports] {
        let _ = fs::create_dir_all(d);
    }
    let (server, port) = (7777..7800)
        .find_map(|p| Server::http(("127.0.0.1", p)).ok().map(|s| (s, p)))
        .expect("no free port between 7777 and 7799");
    let url = format!("http://127.0.0.1:{port}/");
    println!("NEKOSTAGE {VERSION}");
    println!("  app      : {url}");
    println!("  web      : {}", dirs.web.display());
    println!("  ffmpeg   : {}", ffmpeg_path(&dirs).display());
    println!("Close this window to quit.");
    if !no_browser {
        open_browser(&url);
    }
    // one thread per request, so a big audio download never blocks the app
    let dirs = std::sync::Arc::new(dirs);
    for req in server.incoming_requests() {
        let d = dirs.clone();
        std::thread::spawn(move || {
            if let Err(e) = handle(req, &d) {
                eprintln!("request error: {e}");
            }
        });
    }
}

/// web/ next to the exe; when running from the source tree, ../web works too.
fn find_dirs() -> Dirs {
    let exe_dir = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(Path::to_path_buf))
        .unwrap_or_else(|| PathBuf::from("."));
    let candidates = [
        exe_dir.clone(),
        exe_dir.join(".."),
        exe_dir.join("../.."),
        exe_dir.join("../../.."),
        std::env::current_dir().unwrap_or_default(),
        std::env::current_dir().unwrap_or_default().join(".."),
    ];
    let root = candidates
        .iter()
        .find(|c| c.join("web").join("index.html").exists())
        .cloned()
        .unwrap_or(exe_dir);
    let root = root.canonicalize().unwrap_or(root);
    Dirs {
        web: root.join("web"),
        media: root.join("media"),
        projects: root.join("projects"),
        exports: root.join("exports"),
        root,
    }
}

fn ffmpeg_path(d: &Dirs) -> PathBuf {
    for name in ["ffmpeg.exe", "ffmpeg"] {
        for dir in [d.root.clone(), d.root.join("ffmpeg"), d.root.join("ffmpeg").join("bin")] {
            let p = dir.join(name);
            if p.exists() {
                return p;
            }
        }
    }
    PathBuf::from("ffmpeg")
}

fn open_browser(url: &str) {
    #[cfg(windows)]
    let r = Command::new("cmd").args(["/C", "start", "", url]).spawn();
    #[cfg(target_os = "macos")]
    let r = Command::new("open").arg(url).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let r = Command::new("xdg-open").arg(url).stdout(Stdio::null()).stderr(Stdio::null()).spawn();
    if r.is_err() {
        println!("Open {url} in your browser.");
    }
}

// ---------------------------------------------------------------- helpers

fn header(k: &str, v: &str) -> Header {
    Header::from_bytes(k.as_bytes(), v.as_bytes()).unwrap()
}

fn json(req: Request, status: u16, body: String) -> std::io::Result<()> {
    req.respond(
        Response::from_string(body)
            .with_status_code(StatusCode(status))
            .with_header(header("Content-Type", "application/json; charset=utf-8"))
            .with_header(header("Cache-Control", "no-store")),
    )
}

fn err(req: Request, status: u16, msg: &str) -> std::io::Result<()> {
    json(req, status, serde_json::json!({ "error": msg }).to_string())
}

fn query(url: &str, key: &str) -> Option<String> {
    let q = url.split_once('?')?.1;
    q.split('&').find_map(|kv| {
        let (k, v) = kv.split_once('=').unwrap_or((kv, ""));
        (k == key).then(|| percent_decode(v))
    })
}

fn percent_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        match b[i] {
            b'%' if i + 2 < b.len() => {
                if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                    out.push(v);
                    i += 3;
                    continue;
                }
                out.push(b'%');
            }
            b'+' => out.push(b' '),
            c => out.push(c),
        }
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Keep only a plain file name: letters, digits, space, dot, dash, underscore.
fn safe_name(s: &str) -> Option<String> {
    let base = s.rsplit(['/', '\\']).next().unwrap_or("");
    let clean: String = base
        .chars()
        .filter(|c| c.is_alphanumeric() || matches!(c, ' ' | '.' | '-' | '_' | '(' | ')'))
        .collect();
    let clean = clean.trim().trim_start_matches('.').to_string();
    (!clean.is_empty()).then_some(clean)
}

/// A project name that also works as a file name on Windows: no trailing dots,
/// not a reserved device name (CON, NUL, COM1, ...), at most 80 characters.
fn project_name(s: &str) -> Option<String> {
    let n: String = safe_name(s)?.chars().take(80).collect();
    let n = n.trim_end_matches(['.', ' ']).to_string();
    if n.is_empty() {
        return None;
    }
    let stem = n.split('.').next().unwrap_or("").trim().to_ascii_uppercase();
    let reserved = matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || ((stem.starts_with("COM") || stem.starts_with("LPT"))
            && stem.len() == 4
            && stem.as_bytes()[3].is_ascii_digit());
    Some(if reserved { format!("{n}_") } else { n })
}

fn proj_json(d: &Dirs, name: &str) -> PathBuf {
    d.projects.join(format!("{name}.json"))
}

fn proj_thumb(d: &Dirs, name: &str) -> PathBuf {
    d.projects.join(format!("{name}.jpg"))
}

fn mtime_ms(p: &Path) -> Option<u64> {
    let t = fs::metadata(p).ok()?.modified().ok()?;
    Some(t.duration_since(std::time::UNIX_EPOCH).ok()?.as_millis() as u64)
}

/// What the projects screen shows for one project, read from its JSON.
fn project_info(d: &Dirs, name: &str) -> Option<serde_json::Value> {
    let path = proj_json(d, name);
    let size = fs::metadata(&path).ok()?.len();
    let v: serde_json::Value = fs::read(&path)
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or(serde_json::Value::Null);
    let tl = &v["timeline"];
    Some(serde_json::json!({
        "name": name,
        "modified": mtime_ms(&path).unwrap_or(0),
        "size": size,
        "thumb": mtime_ms(&proj_thumb(d, name)),
        "readable": !v.is_null(),
        "mode": v["mode"].as_str().unwrap_or("auto"),
        "stage": v["stage"].as_str().unwrap_or("festival"),
        "aspect": v["aspect"].as_str().unwrap_or("16:9"),
        "bpm": tl["bpm"].as_f64(),
        "dur": tl["dur"].as_f64(),
        "tracks": v["tracks"].as_object().map(|o| o.len()).unwrap_or(0),
        "audio": tl["fromAudio"].as_bool().unwrap_or(false),
    }))
}

/// Rename a project and its thumbnail. A change of letter case only is allowed
/// (on Windows and macOS that is the same file).
fn rename_project(d: &Dirs, from: &str, to: &str) -> Result<String, (u16, String)> {
    let src = proj_json(d, from);
    let mut v: serde_json::Value = fs::read(&src)
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .ok_or((404, "no such project".to_string()))?;
    if from == to {
        return Ok(to.to_string());
    }
    let case_only = from.to_lowercase() == to.to_lowercase();
    if !case_only && proj_json(d, to).exists() {
        return Err((409, "a project with this name already exists".into()));
    }
    // rewrite in place first, then move: safe even when old and new are the same file
    v["name"] = serde_json::Value::String(to.to_string());
    let io = |e: std::io::Error| (500, e.to_string());
    fs::write(&src, serde_json::to_vec(&v).unwrap_or_default()).map_err(io)?;
    fs::rename(&src, proj_json(d, to)).map_err(io)?;
    if proj_thumb(d, from).exists() {
        let _ = fs::rename(proj_thumb(d, from), proj_thumb(d, to));
    }
    Ok(to.to_string())
}

/// Open a folder in Explorer / Finder / the file manager.
fn reveal(dir: &Path) {
    #[cfg(windows)]
    let _ = Command::new("explorer").arg(dir).spawn();
    #[cfg(target_os = "macos")]
    let _ = Command::new("open").arg(dir).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let _ = Command::new("xdg-open").arg(dir).stdout(Stdio::null()).stderr(Stdio::null()).spawn();
}

fn mime(p: &Path) -> &'static str {
    match p.extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase().as_str() {
        "html" => "text/html; charset=utf-8",
        "js" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "flac" => "audio/flac",
        "ogg" => "audio/ogg",
        "m4a" | "mp4" => "audio/mp4",
        _ => "application/octet-stream",
    }
}

/// Serve a file, honouring a single `Range: bytes=a-b` so audio seeking works.
fn serve_file(req: Request, path: &Path) -> std::io::Result<()> {
    let mut f = match fs::File::open(path) {
        Ok(f) => f,
        Err(_) => return err(req, 404, "not found"),
    };
    let len = f.metadata()?.len();
    let range = req
        .headers()
        .iter()
        .find(|h| h.field.equiv("Range"))
        .and_then(|h| h.value.as_str().strip_prefix("bytes=").map(str::to_string));
    let ct = header("Content-Type", mime(path));
    if let Some(r) = range {
        let (a, b) = r.split_once('-').unwrap_or((&r, ""));
        let start: u64 = a.parse().unwrap_or(0).min(len.saturating_sub(1));
        let end: u64 = b.parse().unwrap_or(len - 1).min(len - 1).max(start);
        f.seek(SeekFrom::Start(start))?;
        let n = end - start + 1;
        let resp = Response::new(
            StatusCode(206),
            vec![
                ct,
                header("Accept-Ranges", "bytes"),
                header("Content-Range", &format!("bytes {start}-{end}/{len}")),
            ],
            f.take(n),
            Some(n as usize),
            None,
        );
        return req.respond(resp);
    }
    let resp = Response::new(
        StatusCode(200),
        vec![ct, header("Accept-Ranges", "bytes"), header("Cache-Control", "no-cache")],
        f,
        Some(len as usize),
        None,
    );
    req.respond(resp)
}

fn read_body(req: &mut Request, limit: usize) -> Result<Vec<u8>, String> {
    let mut v = Vec::new();
    req.as_reader()
        .take(limit as u64 + 1)
        .read_to_end(&mut v)
        .map_err(|e| e.to_string())?;
    if v.len() > limit {
        return Err("body too large".into());
    }
    Ok(v)
}

// ---------------------------------------------------------------- routes

fn handle(mut req: Request, d: &Dirs) -> std::io::Result<()> {
    let url = req.url().to_string();
    let path = url.split('?').next().unwrap_or("/").to_string();
    let method = req.method().clone();

    match (&method, path.as_str()) {
        (Method::Get, "/api/ping") => {
            let ff = Command::new(ffmpeg_path(d)).arg("-version").stdout(Stdio::null()).stderr(Stdio::null()).status().is_ok();
            json(req, 200, serde_json::json!({ "ok": true, "version": VERSION, "ffmpeg": ff }).to_string())
        }

        // raw file bytes in the body, ?name=song.mp3
        (Method::Post, "/api/upload") => {
            let Some(name) = query(&url, "name").and_then(|n| safe_name(&n)) else {
                return err(req, 400, "missing name");
            };
            let body = match read_body(&mut req, 1 << 30) {
                Ok(b) => b,
                Err(e) => return err(req, 400, &e),
            };
            fs::write(d.media.join(&name), &body)?;
            let _ = fs::remove_file(d.media.join(format!("{name}.analysis.json")));
            json(req, 200, serde_json::json!({ "file": name, "bytes": body.len() }).to_string())
        }

        (Method::Get, "/api/analyze") => {
            let Some(name) = query(&url, "file").and_then(|n| safe_name(&n)) else {
                return err(req, 400, "missing file");
            };
            let src = d.media.join(&name);
            let cache = d.media.join(format!("{name}.analysis.json"));
            if let Ok(s) = fs::read_to_string(&cache) {
                return json(req, 200, s);
            }
            let t0 = std::time::Instant::now();
            match audio::decode(&src) {
                Ok(dec) => {
                    let a = audio::analyze(&dec);
                    let s = serde_json::to_string(&a).unwrap_or_default();
                    let _ = fs::write(&cache, &s);
                    println!(
                        "analysed {name}: {:.1}s, {} BPM, {} kicks, {} snares, {} hats, {} crashes ({} ms)",
                        a.duration, a.bpm, a.kick.len(), a.snare.len(), a.hat.len(), a.crash.len(),
                        t0.elapsed().as_millis()
                    );
                    json(req, 200, s)
                }
                Err(e) => err(req, 422, &e),
            }
        }

        (Method::Get, p) if p.starts_with("/media/") => {
            let Some(name) = safe_name(&percent_decode(&p["/media/".len()..])) else {
                return err(req, 404, "not found");
            };
            serve_file(req, &d.media.join(name))
        }

        // custom pictures cut in the app: ?path=custom/... inside web/assets
        (Method::Post, "/api/asset") => {
            let Some(rel) = query(&url, "path") else { return err(req, 400, "missing path"); };
            let ok = rel.starts_with("custom/")
                && !rel.contains("..")
                && rel.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '/' | '_' | '-' | '.'))
                && (rel.ends_with(".png") || rel.ends_with(".json"));
            if !ok {
                return err(req, 400, "path must be custom/<name>.png or .json");
            }
            let body = match read_body(&mut req, 64 << 20) {
                Ok(b) => b,
                Err(e) => return err(req, 400, &e),
            };
            let dest = d.web.join("assets").join(&rel);
            if let Some(dir) = dest.parent() {
                fs::create_dir_all(dir)?;
            }
            fs::write(&dest, body)?;
            json(req, 200, serde_json::json!({ "saved": rel }).to_string())
        }

        // ---------------- projects: projects/<name>.json, thumbnail projects/<name>.jpg
        (Method::Get, "/api/project/list") => {
            let mut list: Vec<serde_json::Value> = fs::read_dir(&d.projects)
                .map(|it| {
                    it.filter_map(|e| e.ok())
                        .filter(|e| e.path().is_file())
                        .filter_map(|e| e.file_name().to_str().map(str::to_string))
                        .filter(|n| n.ends_with(".json") && !n.starts_with('.'))
                        .filter_map(|n| project_info(d, n.trim_end_matches(".json")))
                        .collect()
                })
                .unwrap_or_default();
            list.sort_by_key(|p| std::cmp::Reverse(p["modified"].as_u64().unwrap_or(0)));
            json(req, 200, serde_json::Value::Array(list).to_string())
        }
        // ?name=  (&create=1 refuses to overwrite a project that already exists)
        (Method::Post, "/api/project/save") => {
            let Some(name) = query(&url, "name").and_then(|n| project_name(&n)) else {
                return err(req, 400, "missing name");
            };
            if query(&url, "create").is_some() && proj_json(d, &name).exists() {
                return err(req, 409, "a project with this name already exists");
            }
            let body = match read_body(&mut req, 64 << 20) {
                Ok(b) => b,
                Err(e) => return err(req, 400, &e),
            };
            if serde_json::from_slice::<serde_json::Value>(&body).is_err() {
                return err(req, 400, "not JSON");
            }
            fs::write(proj_json(d, &name), body)?;
            json(req, 200, serde_json::json!({ "saved": name, "modified": mtime_ms(&proj_json(d, &name)) }).to_string())
        }
        (Method::Get, "/api/project/load") => {
            let Some(name) = query(&url, "name").and_then(|n| project_name(&n)) else {
                return err(req, 400, "missing name");
            };
            match fs::read_to_string(proj_json(d, &name)) {
                Ok(s) => json(req, 200, s),
                Err(_) => err(req, 404, "no such project"),
            }
        }
        // a small JPEG of the stage, shown on the projects screen
        (Method::Post, "/api/project/thumb") => {
            let Some(name) = query(&url, "name").and_then(|n| project_name(&n)) else {
                return err(req, 400, "missing name");
            };
            if !proj_json(d, &name).exists() {
                return err(req, 404, "no such project");
            }
            let body = match read_body(&mut req, 4 << 20) {
                Ok(b) => b,
                Err(e) => return err(req, 400, &e),
            };
            if !body.starts_with(&[0xFF, 0xD8]) {
                return err(req, 400, "thumbnail must be a JPEG");
            }
            fs::write(proj_thumb(d, &name), body)?;
            json(req, 200, serde_json::json!({ "thumb": name }).to_string())
        }
        (Method::Get, "/api/project/thumb") => {
            let Some(name) = query(&url, "name").and_then(|n| project_name(&n)) else {
                return err(req, 400, "missing name");
            };
            serve_file(req, &proj_thumb(d, &name))
        }
        // ?name=old&to=new
        (Method::Post, "/api/project/rename") => {
            let (Some(from), Some(to)) = (
                query(&url, "name").and_then(|n| project_name(&n)),
                query(&url, "to").and_then(|n| project_name(&n)),
            ) else {
                return err(req, 400, "missing name or new name");
            };
            match rename_project(d, &from, &to) {
                Ok(n) => json(req, 200, serde_json::json!({ "name": n }).to_string()),
                Err((code, msg)) => err(req, code, &msg),
            }
        }
        // ?name=  -> a copy named "<name> (copy)", "<name> (copy 2)", ...
        (Method::Post, "/api/project/duplicate") => {
            let Some(name) = query(&url, "name").and_then(|n| project_name(&n)) else {
                return err(req, 400, "missing name");
            };
            let Ok(mut v) = fs::read(proj_json(d, &name))
                .map_err(|_| ())
                .and_then(|b| serde_json::from_slice::<serde_json::Value>(&b).map_err(|_| ()))
            else {
                return err(req, 404, "no such project");
            };
            let copy = (1..)
                .map(|i| if i == 1 { format!("{name} (copy)") } else { format!("{name} (copy {i})") })
                .filter_map(|n| project_name(&n))
                .find(|n| !proj_json(d, n).exists())
                .unwrap();
            v["name"] = serde_json::Value::String(copy.clone());
            fs::write(proj_json(d, &copy), serde_json::to_vec(&v).unwrap_or_default())?;
            let _ = fs::copy(proj_thumb(d, &name), proj_thumb(d, &copy));
            json(req, 200, serde_json::json!({ "name": copy }).to_string())
        }
        // not erased: moved to projects/trash/ so it can be brought back by hand
        (Method::Post, "/api/project/delete") => {
            let Some(name) = query(&url, "name").and_then(|n| project_name(&n)) else {
                return err(req, 400, "missing name");
            };
            if !proj_json(d, &name).exists() {
                return err(req, 404, "no such project");
            }
            let trash = d.projects.join("trash");
            fs::create_dir_all(&trash)?;
            let mut base = name.clone();
            if trash.join(format!("{base}.json")).exists() {
                let secs = std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .map(|t| t.as_secs())
                    .unwrap_or(0);
                base = format!("{name} {secs}");
            }
            fs::rename(proj_json(d, &name), trash.join(format!("{base}.json")))?;
            let _ = fs::rename(proj_thumb(d, &name), trash.join(format!("{base}.jpg")));
            json(req, 200, serde_json::json!({ "trashed": format!("trash/{base}.json") }).to_string())
        }
        (Method::Post, "/api/open-projects") => {
            reveal(&d.projects);
            json(req, 200, "{}".into())
        }

        // ---------------- export
        (Method::Post, "/api/export/start") => {
            let body = match read_body(&mut req, 1 << 20) {
                Ok(b) => b,
                Err(e) => return err(req, 400, &e),
            };
            match export_start(d, &body) {
                Ok(out) => json(req, 200, serde_json::json!({ "out": out }).to_string()),
                Err(e) => err(req, 500, &e),
            }
        }
        (Method::Post, "/api/export/frame") => {
            let mut g = EXPORT.lock().unwrap();
            let Some(job) = g.as_mut() else {
                drop(g);
                return err(req, 409, "no export running");
            };
            let mut buf = vec![0u8; job.frame_bytes];
            let ok = req.as_reader().read_exact(&mut buf).is_ok();
            let wrote = ok && job.stdin.as_mut().map(|s| s.write_all(&buf).is_ok()).unwrap_or(false);
            if wrote {
                job.frames += 1;
            }
            let frames = job.frames;
            drop(g);
            if wrote {
                json(req, 200, format!("{{\"frames\":{frames}}}"))
            } else {
                err(req, 500, "ffmpeg stopped taking frames (see the console window)")
            }
        }
        (Method::Post, "/api/export/finish") => {
            let job = EXPORT.lock().unwrap().take();
            let Some(mut job) = job else {
                return err(req, 409, "no export running");
            };
            drop(job.stdin.take());
            let status = job.child.wait();
            match status {
                Ok(s) if s.success() => json(
                    req,
                    200,
                    serde_json::json!({ "out": job.out.display().to_string(), "frames": job.frames }).to_string(),
                ),
                _ => err(req, 500, "ffmpeg failed (see the console window)"),
            }
        }
        (Method::Post, "/api/export/cancel") => {
            if let Some(mut job) = EXPORT.lock().unwrap().take() {
                drop(job.stdin.take());
                let _ = job.child.kill();
                let _ = fs::remove_file(&job.out);
            }
            json(req, 200, "{}".into())
        }
        (Method::Post, "/api/open-exports") => {
            reveal(&d.exports);
            json(req, 200, "{}".into())
        }

        // ---------------- static files from web/
        (Method::Get, p) => {
            let rel = percent_decode(p.trim_start_matches('/'));
            let rel = if rel.is_empty() { "index.html".to_string() } else { rel };
            if rel.split(['/', '\\']).any(|seg| seg == "..") {
                return err(req, 403, "forbidden");
            }
            serve_file(req, &d.web.join(rel))
        }
        _ => err(req, 405, "method not allowed"),
    }
}

#[derive(Deserialize)]
struct ExportReq {
    w: u32,
    h: u32,
    fps: u32,
    /// media file names to mix as the soundtrack (one mix, or several stems)
    audio: Vec<String>,
    name: String,
    #[serde(default)]
    crf: Option<u32>,
    /// length of the video in seconds (cuts the soundtrack to match)
    #[serde(default)]
    dur: Option<f64>,
    /// where in the song the video starts (seconds); the soundtrack is cut from here
    #[serde(default)]
    start: Option<f64>,
}

fn export_start(d: &Dirs, body: &[u8]) -> Result<String, String> {
    let r: ExportReq = serde_json::from_slice(body).map_err(|e| format!("bad request: {e}"))?;
    if r.w == 0 || r.h == 0 || r.w > 7680 || r.h > 7680 || r.fps == 0 || r.fps > 120 {
        return Err("bad size or fps".into());
    }
    let mut g = EXPORT.lock().unwrap();
    if let Some(mut old) = g.take() {
        drop(old.stdin.take());
        let _ = old.child.kill();
    }
    let name = safe_name(&r.name).unwrap_or_else(|| "nekostage".into());
    let name = name.trim_end_matches(".mp4").to_string();
    let out = d.exports.join(format!("{name}.mp4"));
    let mut cmd = Command::new(ffmpeg_path(d));
    cmd.args(["-y", "-hide_banner", "-loglevel", "warning", "-stats"]);
    cmd.args(["-f", "rawvideo", "-pix_fmt", "rgba", "-s", &format!("{}x{}", r.w, r.h), "-framerate", &r.fps.to_string(), "-i", "-"]);
    let audio: Vec<PathBuf> = r
        .audio
        .iter()
        .filter_map(|a| safe_name(a))
        .map(|a| d.media.join(a))
        .filter(|p| p.exists())
        .collect();
    let start = r.start.filter(|s| *s > 0.0);
    for a in &audio {
        if let Some(s) = start {
            cmd.args(["-ss", &format!("{s:.3}")]);
        }
        cmd.arg("-i").arg(a);
    }
    // WebGL frames arrive bottom-up: flip them
    let mut filter = String::from("[0:v]vflip[v]");
    if audio.len() > 1 {
        filter.push(';');
        for i in 0..audio.len() {
            filter.push_str(&format!("[{}:a]", i + 1));
        }
        filter.push_str(&format!("amix=inputs={}:normalize=0[a]", audio.len()));
    }
    cmd.args(["-filter_complex", &filter, "-map", "[v]"]);
    if audio.len() == 1 {
        cmd.args(["-map", "1:a"]);
    } else if audio.len() > 1 {
        cmd.args(["-map", "[a]"]);
    }
    let crf = r.crf.unwrap_or(18).to_string();
    cmd.args(["-c:v", "libx264", "-preset", "veryfast", "-crf", &crf, "-pix_fmt", "yuv420p", "-movflags", "+faststart"]);
    if !audio.is_empty() {
        cmd.args(["-c:a", "aac", "-b:a", "256k", "-shortest"]);
    }
    if let Some(t) = r.dur.filter(|t| *t > 0.0) {
        cmd.args(["-t", &format!("{t:.3}")]);
    }
    cmd.arg(&out);
    cmd.stdin(Stdio::piped()).stdout(Stdio::null()).stderr(Stdio::inherit());
    let mut child = cmd.spawn().map_err(|e| {
        format!("could not start ffmpeg ({e}). Put ffmpeg.exe next to nekostage.exe or install it on PATH.")
    })?;
    let stdin = child.stdin.take();
    println!("export: {}x{} @ {} fps, {} audio file(s) -> {}", r.w, r.h, r.fps, audio.len(), out.display());
    *g = Some(Export { child, stdin, out: out.clone(), frames: 0, frame_bytes: (r.w * r.h * 4) as usize });
    Ok(out.display().to_string())
}

"""Launch Mog1 AI as a standalone Windows Desktop App (Antigravity-style window)."""

import argparse
import functools
import http.server
import os
import shutil
import socket
import subprocess
import sys
import threading
import time
from pathlib import Path

from launch_web import QuietHandler, ensure_ollama_cors, find_available_port

DESKTOP_PROFILE_DIR = Path(os.environ.get("LOCALAPPDATA", Path.home())) / "Mog1DesktopProfile"


def find_app_browser() -> str | None:
    """Locate Chrome or Edge executable for standalone --app desktop window mode."""
    candidates = [
        shutil.which("chrome"),
        shutil.which("msedge"),
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    ]
    for c in candidates:
        if c and Path(c).exists():
            return str(c)
    return None


def ensure_ico(root: Path) -> Path | None:
    """Convert mog1_icon_512.png to mog1_icon.ico if Pillow is installed."""
    ico_path = root / "mog1_icon.ico"
    png_path = root / "mog1_icon_512.png"
    if ico_path.exists():
        return ico_path
    if not png_path.exists():
        return None
    try:
        from PIL import Image
        img = Image.open(png_path)
        img.save(ico_path, format="ICO", sizes=[(256, 256), (128, 128), (64, 64), (32, 32), (16, 16)])
        return ico_path
    except Exception:
        return None


def create_desktop_shortcut(root: Path) -> None:
    """Create a 'Mog1 AI.lnk' shortcut on the Windows Desktop."""
    desktop = Path.home() / "Desktop"
    one_drive_desktop = Path.home() / "OneDrive" / "Desktop"
    target_desktop = one_drive_desktop if one_drive_desktop.exists() else desktop

    bat_path = root / "Mog1_Desktop.bat"
    ico_path = ensure_ico(root)
    lnk_path = target_desktop / "Mog1 AI.lnk"

    ps_script = (
        "$ws = New-Object -ComObject WScript.Shell; "
        f"$sc = $ws.CreateShortcut('{str(lnk_path)}'); "
        f"$sc.TargetPath = '{str(bat_path)}'; "
        f"$sc.WorkingDirectory = '{str(root)}'; "
        "$sc.WindowStyle = 7; "
        "$sc.Description = 'Mog1 AI Desktop App'; "
    )
    if ico_path and ico_path.exists():
        ps_script += f"$sc.IconLocation = '{str(ico_path)}'; "
    ps_script += "$sc.Save()"

    res = subprocess.run(["powershell", "-NoProfile", "-Command", ps_script], capture_output=True, text=True)
    if res.returncode == 0:
        print(f"[Mog1 Desktop] Created desktop shortcut: {lnk_path}")
    else:
        print(f"[Mog1 Desktop] Shortcut creation error: {res.stderr.strip()}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Launch Mog1 AI as a standalone Windows Desktop App.")
    parser.add_argument("--port", type=int, default=8080, help="Local server port (default: 8080)")
    parser.add_argument("--no-ollama", action="store_true", help="Do not auto-start Ollama")
    parser.add_argument("--shortcut", action="store_true", help="Create Windows Desktop shortcut and exit")
    parser.add_argument("--dry-run", action="store_true", help="Start server briefly, verify app URL, and exit")
    args = parser.parse_args()

    root = Path(__file__).resolve().parent
    ensure_ico(root)

    if args.shortcut:
        create_desktop_shortcut(root)
        return

    if not args.no_ollama:
        ensure_ollama_cors(start_if_offline=True)

    port = find_available_port(args.port)
    handler = functools.partial(QuietHandler, directory=str(root))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    app_url = f"http://127.0.0.1:{port}/index.html?desktop=1"

    server_thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    server_thread.start()
    print(f"[Mog1 Desktop] Local server ready at {app_url}")

    if args.dry_run:
        time.sleep(0.3)
        httpd.shutdown()
        httpd.server_close()
        return

    browser_exe = find_app_browser()
    if not browser_exe:
        import webbrowser
        print("[Mog1 Desktop] Chrome/Edge not found; opening default browser.")
        webbrowser.open(app_url)
        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            pass
        finally:
            httpd.shutdown()
        return

    DESKTOP_PROFILE_DIR.mkdir(parents=True, exist_ok=True)
    cmd = [
        browser_exe,
        f"--app={app_url}",
        f"--user-data-dir={DESKTOP_PROFILE_DIR}",
        "--window-size=1280,840",
        "--no-first-run",
        "--no-default-browser-check",
    ]
    print(f"[Mog1 Desktop] Launching standalone window via {Path(browser_exe).name}...")
    proc = subprocess.Popen(cmd)

    try:
        proc.wait()
    except KeyboardInterrupt:
        proc.terminate()
    finally:
        httpd.shutdown()
        httpd.server_close()
        print("[Mog1 Desktop] Closed.")


if __name__ == "__main__":
    main()

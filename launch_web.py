"""Launch the Mog1 AI & Mini1 web interface with local Ollama CORS enabled."""

import argparse
import functools
import http.client
import http.server
import json
import os
import shutil
import socket
import subprocess
import sys
import urllib.error
import urllib.request
import webbrowser
from pathlib import Path

OLLAMA_TAGS_URL = "http://localhost:11434/api/tags"
STARTUP_VBS_NAME = "Mog1_Ollama_AutoStart.vbs"


def get_startup_vbs_path() -> Path:
    """Return the Windows Startup folder path for Mog1_Ollama_AutoStart.vbs."""
    appdata = os.environ.get("APPDATA")
    if appdata:
        return Path(appdata) / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Startup" / STARTUP_VBS_NAME
    return Path.home() / "AppData" / "Roaming" / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Startup" / STARTUP_VBS_NAME


def install_windows_startup(web_dir: Path) -> None:
    """Persist OLLAMA_ORIGINS=* and register silent Windows Startup auto-launch."""
    if sys.platform != "win32":
        print("[Mog1 Web] --install-startup is only supported on Windows.")
        return

    subprocess.run(["setx", "OLLAMA_ORIGINS", "*"], check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    vbs_path = get_startup_vbs_path()
    vbs_path.parent.mkdir(parents=True, exist_ok=True)

    py_exe = sys.executable.replace('"', '""')
    script_path = str(web_dir / "launch_web.py").replace('"', '""')

    vbs_content = (
        'Set WshShell = CreateObject("WScript.Shell")\n'
        'Set Env = WshShell.Environment("USER")\n'
        'Env("OLLAMA_ORIGINS") = "*"\n'
        'WshShell.Run "cmd /c set OLLAMA_ORIGINS=* && ollama serve", 0, False\n'
        f'WshShell.Run """{py_exe}"" ""{script_path}"" --no-browser", 0, False\n'
    )
    vbs_path.write_text(vbs_content, encoding="utf-8")
    print(f"[Mog1 Web] Persisted user env: OLLAMA_ORIGINS=*")
    print(f"[Mog1 Web] Installed Windows Startup script: {vbs_path}")


def uninstall_windows_startup() -> None:
    """Remove Mog1_Ollama_AutoStart.vbs from the Windows Startup folder."""
    if sys.platform != "win32":
        print("[Mog1 Web] --uninstall-startup is only supported on Windows.")
        return
    vbs_path = get_startup_vbs_path()
    if vbs_path.exists():
        vbs_path.unlink()
        print(f"[Mog1 Web] Removed Windows Startup script: {vbs_path}")
    else:
        print(f"[Mog1 Web] Startup script not found: {vbs_path}")


def is_ollama_running() -> bool:
    """Return True if local Ollama responds on port 11434."""
    try:
        with urllib.request.urlopen(OLLAMA_TAGS_URL, timeout=1.5) as resp:
            return resp.status == 200
    except (urllib.error.URLError, TimeoutError, OSError):
        return False


def ensure_ollama_cors(start_if_offline: bool = True) -> None:
    """Set OLLAMA_ORIGINS=* and optionally launch `ollama serve` if offline."""
    os.environ["OLLAMA_ORIGINS"] = "*"
    if is_ollama_running():
        print("[Mog1 Web] Ollama is already running at http://localhost:11434")
        return

    if not start_if_offline:
        print("[Mog1 Web] Ollama is offline. Start it with: OLLAMA_ORIGINS=* ollama serve")
        return

    ollama_bin = shutil.which("ollama")
    if not ollama_bin:
        print("[Mog1 Web] `ollama` binary not found in PATH. Install Ollama or start it manually with OLLAMA_ORIGINS=*.")
        return

    print("[Mog1 Web] Starting `ollama serve` with OLLAMA_ORIGINS=* ...")
    env = os.environ.copy()
    env["OLLAMA_ORIGINS"] = "*"
    creationflags = subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0
    try:
        subprocess.Popen(
            [ollama_bin, "serve"],
            env=env,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            creationflags=creationflags,
        )
    except OSError as exc:
        print(f"[Mog1 Web] Could not launch ollama serve: {exc}")


def find_available_port(preferred: int = 8080) -> int:
    """Return `preferred` if free, otherwise scan 8081-8099 or fall back to an ephemeral port."""
    for port in [preferred] + list(range(8081, 8100)):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            if sock.connect_ex(("127.0.0.1", port)) != 0:
                return port
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    """Serve static files and proxy /ollama/* to local Ollama (127.0.0.1:11434) with streaming."""

    def _send_cors_headers(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _proxy_ollama(self, method: str) -> None:
        target_path = self.path[len("/ollama"):] or "/"
        length = int(self.headers.get("Content-Length", "0") or "0")
        body = self.rfile.read(length) if length > 0 else None
        headers = {}
        if self.headers.get("Content-Type"):
            headers["Content-Type"] = self.headers["Content-Type"]

        conn = http.client.HTTPConnection("127.0.0.1", 11434, timeout=120)
        try:
            conn.request(method, target_path, body=body, headers=headers)
            resp = conn.getresponse()
            self.send_response(resp.status)
            self.send_header("Content-Type", resp.getheader("Content-Type", "application/json"))
            self.send_header("Cache-Control", "no-cache")
            self._send_cors_headers()
            self.end_headers()

            while True:
                chunk = resp.read1(4096) if hasattr(resp, "read1") else resp.read(4096)
                if not chunk:
                    break
                self.wfile.write(chunk)
                self.wfile.flush()
        except (OSError, http.client.HTTPException) as exc:
            err_body = json.dumps({"error": f"Ollama proxy error: {exc}"}).encode("utf-8")
            self.send_response(502)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(err_body)))
            self._send_cors_headers()
            self.end_headers()
            self.wfile.write(err_body)
        finally:
            conn.close()

    def do_OPTIONS(self) -> None:
        if self.path.startswith("/ollama/"):
            self.send_response(204)
            self._send_cors_headers()
            self.end_headers()
            return
        self.send_response(204)
        self.end_headers()

    def do_GET(self) -> None:
        if self.path.startswith("/ollama/"):
            self._proxy_ollama("GET")
            return
        super().do_GET()

    def do_POST(self) -> None:
        if self.path.startswith("/ollama/"):
            self._proxy_ollama("POST")
            return
        self.send_error(405, "Method Not Allowed")


def main() -> None:
    parser = argparse.ArgumentParser(description="Serve Mog1 AI & Mini1 web UI")
    parser.add_argument("--port", type=int, default=8080, help="Preferred HTTP port (default: 8080)")
    parser.add_argument("--no-browser", action="store_true", help="Do not open browser automatically")
    parser.add_argument("--no-ollama", action="store_true", help="Do not attempt to start ollama serve")
    parser.add_argument("--install-startup", action="store_true", help="Install Windows Startup auto-launch + persist OLLAMA_ORIGINS=*")
    parser.add_argument("--uninstall-startup", action="store_true", help="Remove Windows Startup auto-launch script")
    args = parser.parse_args()

    web_dir = Path(__file__).resolve().parent
    if args.install_startup:
        install_windows_startup(web_dir)
        return
    if args.uninstall_startup:
        uninstall_windows_startup()
        return

    ensure_ollama_cors(start_if_offline=not args.no_ollama)

    port = find_available_port(args.port)
    handler = functools.partial(QuietHandler, directory=str(web_dir))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)

    url = f"http://localhost:{port}/index.html"
    mini_url = f"http://localhost:{port}/mini.html"
    print(f"[Mog1 Web] Serving {web_dir}")
    print(f"[Mog1 Web] Full Website : {url}")
    print(f"[Mog1 Web] Mini1 App    : {mini_url}")
    print("[Mog1 Web] Press Ctrl+C to stop.")

    if not args.no_browser:
        webbrowser.open(url)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[Mog1 Web] Shutting down server.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()

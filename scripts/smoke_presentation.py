"""Exercise the built local dashboard and OCR API with an isolated database."""
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[1]


def request(url, data=None, content_type="application/json"):
    req = urllib.request.Request(url, data=data, headers={"Content-Type": content_type})
    with urllib.request.urlopen(req, timeout=30) as response:
        return response.read()


def wait_for(url, process, log):
    for _ in range(90):
        if process.poll() is not None:
            raise RuntimeError(f"Process exited: {log.read_text(errors='replace')}")
        try:
            request(url)
            return
        except (OSError, urllib.error.URLError):
            time.sleep(1)
    raise TimeoutError(f"Startup timed out: {log.read_text(errors='replace')}")


def main():
    # The production Next.js build points its rewrites to port 8000.
    for port in (8000, 13000):
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", port))
    with tempfile.TemporaryDirectory() as tmp:
        temp = Path(tmp)
        env = {**os.environ, "PLATE_DB_PATH": str(temp / "demo.sqlite3"),
               "PLATE_LAST_IMAGE_PATH": str(temp / "last.jpg"), "NEXT_TELEMETRY_DISABLED": "1"}
        processes = []
        try:
            for name, command, cwd, url in [
                ("api", [sys.executable, "-m", "uvicorn", "backend.fastapi_app:app",
                         "--host", "127.0.0.1", "--port", "8000"], ROOT, "http://127.0.0.1:8000/api/health"),
                ("web", [str(ROOT / "web/node_modules/.bin/next"), "start", "--hostname", "127.0.0.1",
                         "--port", "13000"], ROOT / "web", "http://127.0.0.1:13000/api/health"),
            ]:
                log = temp / f"{name}.log"
                with log.open("w") as output:
                    process = subprocess.Popen(command, cwd=cwd, env=env, stdout=output, stderr=subprocess.STDOUT)
                processes.append(process)
                wait_for(url, process, log)
            base = "http://127.0.0.1:13000"
            image = (ROOT / "docs/demo-plates/82-ABC-123.jpg").read_bytes()

            def scan():
                return json.loads(request(base + "/api/demo/plate-image", image, "image/jpeg"))

            first = scan()
            assert (first["plate"], first["plate_classification"]["plate_type"], first["decision"]) == (
                "82ABC123", "NON_TR", "deny"), first
            body = json.dumps({"plate": "82ABC123", "plate_type": "NON_TR"}).encode()
            request(base + "/api/plates/add", body)
            assert scan()["decision"] == "allow"
            request(base + "/api/plates/remove", body)
            assert scan()["decision"] == "deny"
            print("Dashboard proxy + OCR: NON_TR, deny → allow → deny (3/3).")
        finally:
            for process in reversed(processes):
                process.terminate()
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()


if __name__ == "__main__":
    main()

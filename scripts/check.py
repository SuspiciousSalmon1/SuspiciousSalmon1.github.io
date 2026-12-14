# SPDX-License-Identifier: MIT

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build import ROOT, served_sources

API_HOSTS = {"api.open-meteo.com"}
LINK_HOSTS = {"open-meteo.com", "creativecommons.org", "github.com"}
NAMESPACE_HOSTS = {"www.w3.org"}
TEXT_EXT = {".html", ".css", ".js", ".json", ".md", ".svg", ".txt"}
CODE_EXT = {".html", ".css", ".js"}

STORAGE_RE = re.compile(r"\b(localStorage|sessionStorage|indexedDB|IDBFactory|document\s*\.\s*cookie|cookieStore|openDatabase|caches\s*\.\s*open|serviceWorker|sendBeacon)\b")
TRACKER_RE = re.compile(r"google-analytics|googletagmanager|gtag\(|plausible\.io|doubleclick|facebook\.net|hotjar|segment\.(io|com)|mixpanel|fonts\.googleapis\.com|fonts\.gstatic\.com", re.I)
URL_RE = re.compile(r"(?:https?:|wss?:)?//([a-z0-9.-]+\.[a-z]{2,})(?::\d+)?[^\s\"'`)<>]*", re.I)
HTML_LOAD_RE = re.compile(r"<(script|img|iframe|source|video|audio|embed|object|link|track|form|input)\b[^>]*>", re.I)
JS_LOAD_RE = re.compile(r"(fetch\s*\(|import\s*\(|from\s*|new\s+(WebSocket|EventSource|Worker|SharedWorker)\s*\(|XMLHttpRequest|\.src\s*=|src\s*:|importScripts\s*\()\s*[\"'`]?\s*$")
CSS_LOAD_RE = re.compile(r"(url\s*\(|@import)\s*[\"']?\s*$", re.I)
SPDX_GLOBS = ["index.html", "css/*.css", "js/*.js", "scripts/*.py", ".github/workflows/*.yml"]

errors = []


def fail(path, msg):
    errors.append(f"{path}: {msg}")


def line_of(text, pos):
    return text.count("\n", 0, pos) + 1


def check_text(rel, text, vendored):
    for m in STORAGE_RE.finditer(text):
        fail(rel, f"line {line_of(text, m.start())}: storage or tracking API '{m.group(0)}'")
    for m in TRACKER_RE.finditer(text):
        fail(rel, f"line {line_of(text, m.start())}: forbidden host '{m.group(0)}'")
    ext = Path(rel).suffix.lower()
    if vendored or ext not in CODE_EXT:
        return
    if ext == ".html":
        for tag in HTML_LOAD_RE.finditer(text):
            for u in URL_RE.finditer(tag.group(0)):
                if u.group(1).lower() not in API_HOSTS and u.group(1).lower() not in NAMESPACE_HOSTS:
                    fail(rel, f"line {line_of(text, tag.start())}: <{tag.group(1)}> loads from external host {u.group(1)}")
    for u in URL_RE.finditer(text):
        host = u.group(1).lower()
        if host in API_HOSTS or host in NAMESPACE_HOSTS:
            continue
        before = text[max(0, u.start() - 80):u.start()]
        loads = (ext == ".css" and CSS_LOAD_RE.search(before)) or (ext == ".js" and JS_LOAD_RE.search(before))
        if loads:
            fail(rel, f"line {line_of(text, u.start())}: loads from external host {host}")
        elif host not in LINK_HOSTS:
            fail(rel, f"line {line_of(text, u.start())}: external host {host} is not on the link allowlist")


def main():
    config = json.loads((ROOT / "site.config.json").read_text(encoding="utf-8"))
    emails = [f"{c['user']}@{c['domain']}".lower() for c in config["contact"].values()]

    for path, rel in served_sources():
        if path.suffix.lower() not in TEXT_EXT and path.name not in ("LICENSE",):
            continue
        text = path.read_text(encoding="utf-8", errors="replace")
        check_text(rel, text, rel.startswith("vendor/") or rel.startswith("licenses/"))
        lower = text.lower()
        for e in emails:
            if e in lower:
                fail(rel, f"contains the address {e}; addresses live only in site.config.json")

    for pattern in SPDX_GLOBS:
        for p in ROOT.glob(pattern):
            head = "\n".join(p.read_text(encoding="utf-8").splitlines()[:3])
            if "SPDX-License-Identifier: MIT" not in head:
                fail(p.relative_to(ROOT).as_posix(), "missing 'SPDX-License-Identifier: MIT' header")

    notices = (ROOT / "THIRD_PARTY_NOTICES.md").read_text(encoding="utf-8")
    for d in ("vendor", "fonts"):
        for p in (ROOT / d).iterdir():
            if p.name not in notices:
                fail("THIRD_PARTY_NOTICES.md", f"does not list {d}/{p.name}")
    for p in (ROOT / "licenses").iterdir():
        if p.name not in notices:
            fail("THIRD_PARTY_NOTICES.md", f"does not link licenses/{p.name}")

    if errors:
        print("Check failed:")
        for e in errors:
            print("  " + e)
        sys.exit(1)
    print("Check passed: no storage APIs, trackers or external loads; only api.open-meteo.com is contacted.")


if __name__ == "__main__":
    main()

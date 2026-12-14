# SPDX-License-Identifier: MIT

import json
import os
import re
import shutil
import struct
import sys
import urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "_site"
SERVED_FILES = ["index.html", "favicon.svg", "site.config.json"]
SERVED_DIRS = ["css", "js", "vendor", "fonts", "posts", "licenses"]
RENAMED = {"LICENSE": "LICENSE.txt", "THIRD_PARTY_NOTICES.md": "THIRD_PARTY_NOTICES.txt"}
EXCLUDED = {"posts/LICENSE.md"}
CATEGORIES = ["ai", "non-ai", "blog"]
IMAGE_RE = re.compile(r"!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+\"[^\"]*\")?\s*\)")


def served_sources():
    for name in SERVED_FILES:
        yield ROOT / name, name
    for d in SERVED_DIRS:
        for p in sorted((ROOT / d).rglob("*")):
            rel = p.relative_to(ROOT).as_posix()
            if p.is_file() and rel not in EXCLUDED and not p.name.startswith("."):
                yield p, rel
    for src, dest in RENAMED.items():
        yield ROOT / src, dest


def iso_date(value):
    m = re.fullmatch(r"(\d{1,2})/(\d{1,2})/(\d{4})", value) or re.fullmatch(r"(\d{4})-(\d{2})-(\d{2})", value)
    if not m:
        return None
    a, b, c = (int(x) for x in m.groups())
    y, mo, d = (c, b, a) if "/" in value else (a, b, c)
    try:
        return date(y, mo, d).isoformat()
    except ValueError:
        return None


def front_matter(text):
    m = re.match(r"﻿?---\r?\n(.*?)\r?\n---\r?\n?", text, re.S)
    if not m:
        return {}
    data = {}
    for line in m.group(1).splitlines():
        if ":" not in line or line.lstrip().startswith("#"):
            continue
        key, value = line.split(":", 1)
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        data[key.strip()] = value
    return data


def image_size(path):
    data = path.read_bytes()
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", data[16:24])
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return struct.unpack("<HH", data[6:10])
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        chunk = data[12:16]
        if chunk == b"VP8X":
            return 1 + int.from_bytes(data[24:27], "little"), 1 + int.from_bytes(data[27:30], "little")
        if chunk == b"VP8L":
            b = int.from_bytes(data[21:25], "little")
            return (b & 0x3FFF) + 1, ((b >> 14) & 0x3FFF) + 1
        if chunk == b"VP8 ":
            w, h = struct.unpack("<HH", data[26:30])
            return w & 0x3FFF, h & 0x3FFF
    if data[:2] == b"\xff\xd8":
        i = 2
        while i < len(data) - 9:
            if data[i] != 0xFF:
                i += 1
                continue
            marker = data[i + 1]
            if marker in (0xD8, 0x01) or 0xD0 <= marker <= 0xD7:
                i += 2
                continue
            length = struct.unpack(">H", data[i + 2:i + 4])[0]
            if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                h, w = struct.unpack(">HH", data[i + 5:i + 9])
                return w, h
            i += 2 + length
    if path.suffix.lower() == ".svg":
        head = data[:2000].decode("utf-8", "ignore")
        w = re.search(r'<svg[^>]*\swidth="([\d.]+)(?:px)?"', head)
        h = re.search(r'<svg[^>]*\sheight="([\d.]+)(?:px)?"', head)
        if w and h:
            return round(float(w.group(1))), round(float(h.group(1)))
        vb = re.search(r'viewBox="[\d.\-]+[\s,]+[\d.\-]+[\s,]+([\d.]+)[\s,]+([\d.]+)"', head)
        if vb:
            return round(float(vb.group(1))), round(float(vb.group(2)))
    return None


def build_index():
    posts = []
    for cat in CATEGORIES:
        for md in sorted((ROOT / "posts" / cat).glob("*.md")):
            text = md.read_text(encoding="utf-8")
            meta = front_matter(text)
            slug = md.stem
            if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", slug):
                sys.exit(f"Post file names must be lowercase letters, digits and hyphens: {md.relative_to(ROOT)}")
            missing = [k for k in ("title", "date", "summary") if not meta.get(k)]
            if missing:
                sys.exit(f"{md.relative_to(ROOT)} is missing front-matter: {', '.join(missing)}")
            when = iso_date(meta["date"])
            if not when:
                sys.exit(f"{md.relative_to(ROOT)} has an invalid date '{meta['date']}': use dd/mm/yyyy")
            images = {}
            for alt, src in IMAGE_RE.findall(text):
                words = len(alt.split())
                if not 1 <= words <= 3:
                    print(f"warning: alt text should be 1-3 words in {md.relative_to(ROOT)}: '{alt}' ({src})")
                if re.match(r"^([a-z][a-z0-9+.-]*:|//)", src, re.I):
                    print(f"warning: external image is not shown in {md.relative_to(ROOT)}: {src}")
                    continue
                path = (md.parent / src).resolve()
                if path.is_file():
                    size = image_size(path)
                    if size:
                        images[src] = {"width": size[0], "height": size[1]}
                else:
                    print(f"warning: missing image in {md.relative_to(ROOT)}: {src}")
            entry = {"category": cat, "slug": slug, "title": meta["title"], "date": when, "summary": meta["summary"], "images": images}
            if meta.get("repo"):
                entry["repo"] = meta["repo"]
            posts.append(entry)
    posts.sort(key=lambda p: p["date"], reverse=True)
    return {"posts": posts}


def build_repos(user):
    if not os.environ.get("GITHUB_ACTIONS"):
        print("Not running in GitHub Actions: writing an empty repos.json")
        return []
    url = f"https://api.github.com/users/{user}/repos?per_page=100&type=owner&sort=pushed"
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "site-build"}
    token = os.environ.get("GITHUB_TOKEN")
    if token:
        headers["Authorization"] = f"Bearer {token}"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=20) as r:
            data = json.load(r)
    except Exception as e:
        print(f"warning: could not fetch repositories: {e}")
        return []
    repos = []
    for r in data:
        if r.get("fork") or r.get("private") or r.get("archived"):
            continue
        lic = r.get("license") or {}
        spdx = lic.get("spdx_id")
        repos.append({
            "name": r["name"],
            "description": r.get("description") or "",
            "language": r.get("language") or "",
            "url": r["html_url"],
            "license": spdx if spdx and spdx != "NOASSERTION" else (lic.get("name") or ""),
        })
    return repos


def main():
    config = json.loads((ROOT / "site.config.json").read_text(encoding="utf-8"))
    if OUT.exists():
        shutil.rmtree(OUT)
    for src, rel in served_sources():
        dest = OUT / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dest)
    index = build_index()
    (OUT / "posts" / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=1), encoding="utf-8")
    (OUT / "repos.json").write_text(json.dumps(build_repos(config["githubUser"]), ensure_ascii=False, indent=1), encoding="utf-8")
    (OUT / ".nojekyll").write_text("", encoding="utf-8")
    print(f"Built {len(index['posts'])} posts into {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()

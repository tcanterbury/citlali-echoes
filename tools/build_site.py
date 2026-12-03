#!/usr/bin/env python3
"""Build the static website (the browser version of Citlali) into ./site.

    python tools/build_site.py            # writes site/
    python tools/build_site.py --serve    # builds, then serves http://localhost:8000/

What goes in site/:
  index.html, play/, cards/   hand-written pages from web/
  assets/images/, assets/audio/   copied from source/ (the same art the Playdate game uses)
  data.json                   the game data, parsed from the game's own Lua files
                              (source/rooms/*.lua, data/items.lua, data/strings.lua, core/config.lua,
                              data/loteria.lua), so the web build never drifts from the real game
  spec/                       docs/GAME_SPEC.html with its image paths rewritten

site/ is generated: it is in .gitignore and the GitHub Pages workflow rebuilds it on every push.
Pure standard library; works on any Python 3.
"""
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "source"
WEB = ROOT / "web"
DOCS = ROOT / "docs"
OUT = ROOT / "site"


# ---- a tiny parser for the Lua data tables the game uses -------------------------------
class LuaParser:
    """Parses `{ key = value, ["key"] = value, value, ... }` (no code, no expressions)."""

    def __init__(self, text):
        self.s = text
        self.i = 0

    def ws(self):
        s = self.s
        while self.i < len(s):
            c = s[self.i]
            if c in " \t\r\n":
                self.i += 1
            elif s.startswith("--", self.i):
                j = s.find("\n", self.i)
                self.i = len(s) if j < 0 else j
            else:
                break

    def value(self):
        self.ws()
        s, c = self.s, self.s[self.i]
        if c == "{":
            return self.table()
        if c in "\"'":
            return self.string()
        m = re.compile(r"-?\d+(\.\d+)?").match(s, self.i)
        if m:
            self.i = m.end()
            return float(m.group()) if m.group(1) else int(m.group())
        for word, val in (("true", True), ("false", False), ("nil", None)):
            if s.startswith(word, self.i):
                self.i += len(word)
                return val
        raise ValueError("unexpected %r at %d" % (s[self.i:self.i + 20], self.i))

    def string(self):
        q = self.s[self.i]
        self.i += 1
        out = []
        while self.s[self.i] != q:
            c = self.s[self.i]
            if c == "\\":
                self.i += 1
                c = {"n": "\n", "t": "\t"}.get(self.s[self.i], self.s[self.i])
            out.append(c)
            self.i += 1
        self.i += 1
        return "".join(out)

    def table(self):
        self.i += 1  # {
        items, arr, named = [], [], {}
        while True:
            self.ws()
            if self.s[self.i] == "}":
                self.i += 1
                break
            key = None
            m = re.compile(r"([A-Za-z_]\w*)\s*=(?!=)").match(self.s, self.i)
            if m:
                key, self.i = m.group(1), m.end()
            elif self.s.startswith("[", self.i):
                self.i += 1
                key = self.value()
                self.ws()
                assert self.s[self.i] == "]"
                self.i += 1
                self.ws()
                assert self.s[self.i] == "="
                self.i += 1
            val = self.value()
            if key is None:
                arr.append(val)
            else:
                named[key] = val
            self.ws()
            if self.s[self.i] in ",;":
                self.i += 1
        return named if named else arr


def lua_table(path, name):
    """The table assigned to `name` (e.g. 'Rooms.room_a' or 'Strings') in a Lua file."""
    text = path.read_text(encoding="utf-8")
    m = re.search(r"^" + re.escape(name) + r"\s*=\s*\{", text, re.M)
    if not m:
        raise SystemExit("%s: no table called %s" % (path, name))
    p = LuaParser(text)
    p.i = m.end() - 1
    return p.table()


def build_data():
    rooms = {}
    for f in sorted((SRC / "rooms").glob("*.lua")):
        if f.name == "index.lua":
            continue
        name = f.stem
        rooms[name] = lua_table(f, "Rooms." + name)
    idx = (SRC / "rooms" / "index.lua").read_text(encoding="utf-8")
    start = re.search(r'RoomStart\s*=\s*\{\s*room\s*=\s*"([^"]+)",\s*spawn\s*=\s*"([^"]+)"', idx)
    return {
        "config": lua_table(SRC / "core" / "config.lua", "Config"),
        "strings": lua_table(SRC / "data" / "strings.lua", "Strings"),
        "items": lua_table(SRC / "data" / "items.lua", "Items"),
        "timing": lua_table(SRC / "data" / "intro_timing.lua", "IntroTiming"),
        "loteria": lua_table(SRC / "data" / "loteria.lua", "Loteria"),
        "rooms": rooms,
        "start": {"room": start.group(1), "spawn": start.group(2)},
    }


def copy_tree(src, dst):
    if dst.exists():
        shutil.rmtree(dst)
    shutil.copytree(src, dst)


def main():
    OUT.mkdir(exist_ok=True)
    for old in OUT.iterdir():  # empty it, but keep the folder (a dev server may be sitting in it)
        shutil.rmtree(old) if old.is_dir() else old.unlink()

    # pages
    for item in WEB.iterdir():
        if item.is_dir():
            shutil.copytree(item, OUT / item.name)
        else:
            shutil.copy2(item, OUT / item.name)

    # art and sound (the very files the Playdate game loads)
    copy_tree(SRC / "images", OUT / "assets" / "images")
    (OUT / "assets" / "audio").mkdir(parents=True)
    for wav in (SRC / "audio" / "sfx").glob("*.wav"):
        shutil.copy2(wav, OUT / "assets" / "audio" / wav.name)

    # game data, straight from the Lua
    data = build_data()
    (OUT / "data.json").write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")

    # the spec page, with its image paths pointed at the copied assets
    spec = OUT / "spec"
    spec.mkdir()
    html = (DOCS / "GAME_SPEC.html").read_text(encoding="utf-8")
    html = html.replace("../source/images/", "../assets/images/")
    # the spec also shows a few third-party colour images from art/: copy just the ones it uses
    for rel in sorted(set(re.findall(r"\.\./art/([^\"'\s)]+)", html))):
        src = ROOT / "art" / rel
        if src.is_file():
            dst = OUT / "assets" / "art" / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)
    html = html.replace("../art/", "../assets/art/")
    (spec / "index.html").write_text(html, encoding="utf-8")
    for png in DOCS.glob("*.png"):
        shutil.copy2(png, spec / png.name)
    if (DOCS / "m3").is_dir():
        shutil.copytree(DOCS / "m3", spec / "m3")

    (OUT / ".nojekyll").write_text("", encoding="utf-8")  # serve every file as-is

    n_rooms = len(data["rooms"])
    size = sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file())
    print("site/ built: %d rooms, %d files, %.1f MB" % (n_rooms, sum(1 for f in OUT.rglob('*') if f.is_file()), size / 1e6))


if __name__ == "__main__":
    main()
    if "--serve" in sys.argv:
        import functools
        import http.server
        handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(OUT))
        print("http://localhost:8000/   (Ctrl+C to stop)")
        http.server.ThreadingHTTPServer(("127.0.0.1", 8000), handler).serve_forever()

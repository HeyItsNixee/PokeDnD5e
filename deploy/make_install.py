"""Собирает pokednd-install.zip из собранных страниц (build/) и файлов установки.

  python3 -I build.py <путь к poke5e>
  python3 -I deploy/make_install.py
"""
import pathlib
import zipfile

root = pathlib.Path(__file__).resolve().parent.parent
build = root / "build"
files = {
    "install.sh": root / "deploy" / "install.sh",
    "fetch-mega.py": root / "deploy" / "fetch-mega.py",
    "fetch-gmax.py": root / "deploy" / "fetch-gmax.py",
    "README.txt": root / "deploy" / "README.txt",
    "pokednd-sync.service": root / "sheet" / "deploy" / "pokednd-sync.service",
    "sheet.conf": root / "sheet" / "deploy" / "sheet.conf",
    "pokednd-sync.js": root / "sheet" / "server" / "pokednd-sync.js",
    "pokednd-table.service": root / "table" / "deploy" / "pokednd-table.service",
    "poketable.conf": root / "table" / "deploy" / "poketable.conf",
    "pokednd-table.js": root / "table" / "server" / "pokednd-table.js",
    "site/index.html": build / "server" / "split" / "index.html",
    "site-table/index.html": build / "server" / "split" / "table.html",
    "site/favicon.ico": root / "shared" / "icons" / "favicon.ico",
    "site/apple-touch-icon.png": root / "shared" / "icons" / "apple-touch-icon.png",
    "site/img/sprites.js": build / "dist" / "img" / "sprites.js",
}
files |= {f"site/img/art/{f.name}": f for f in sorted((build / "dist" / "img" / "art").glob("*.js"))}
out = build / "pokednd-install.zip"
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
    for name, path in files.items():
        zf.write(path, "pokednd/" + name)
print(out, len(files), "файлов", round(out.stat().st_size / 1e6, 1), "МБ")

"""Скачивает картинки Gigantamax-форм с serebii.net в папку img/gmax листа PokéDnD.

    sudo python3 -I fetch-gmax.py /srv/pokednd/img/gmax

Повторный запуск докачивает только недостающее. Без картинки фишка Gigantamax-покемона
показывается обычной картинкой с красной подсветкой, пустой она не бывает.
Картинки © Nintendo, источник: Serebii.net.
"""
import os
import pathlib
import sys
import time
import urllib.error
import urllib.request

FILES = """
    003-gi 006-gi 009-gi 012-gi 025-gi 052-gi 068-gi 094-gi
    099-gi 131-gi 133-gi 143-gi 569-gi 809-gi 812-gi 815-gi
    818-gi 823-gi 826-gi 834-gi 839-gi 841-gi 842-gi 844-gi
    849-gi 851-gi 858-gi 861-gi 869-gi 879-gi 884-gi 892-gi
    892-rgi
""".split()
BASE = "https://www.serebii.net/swordshield/pokemon/"
LIMIT = 5 * 1024 * 1024


def download(url):
    request = urllib.request.Request(url, headers={"User-Agent": "PokeDnD-sheet/1.0 (one-time personal download)"})
    with urllib.request.urlopen(request, timeout=20) as answer:
        data = answer.read(LIMIT + 1)
    if not data.startswith(b"\x89PNG\r\n\x1a\n") or len(data) > LIMIT:
        raise ValueError("это не картинка PNG")
    return data


def keep(path, data):
    part = path.with_suffix(".part")
    part.write_bytes(data)
    os.chmod(part, 0o644)
    part.replace(path)


def main():
    if len(sys.argv) != 2:
        sys.exit("укажите папку: python3 -I fetch-gmax.py /srv/pokednd/img/gmax")
    target = pathlib.Path(sys.argv[1])
    target.mkdir(parents=True, exist_ok=True)
    os.chmod(target, 0o755)
    saved, present, failed, size, errors_in_row = 0, 0, [], 0, 0
    for number, name in enumerate(FILES, 1):
        path = target / f"{name}.png"
        if path.exists():
            present += 1
            continue
        reason = ""
        try:
            data = download(BASE + f"{name}.png")
            keep(path, data)
            saved, size = saved + 1, size + len(data)
        except (urllib.error.URLError, OSError, ValueError) as error:
            reason = str(error)
        print(f"  {number:2}/{len(FILES)} {name}: {'ошибка: ' + reason if reason else 'есть'}", flush=True)
        errors_in_row = errors_in_row + 1 if reason else 0
        if reason:
            failed.append(name)
        if errors_in_row >= 5:
            print("Пять ошибок подряд, останавливаюсь: похоже, сайт недоступен с этой машины.")
            break
        time.sleep(0.7)  # не нагружаем чужой сайт
    print(f"Скачано {saved} ({size / 1048576:.1f} МБ), уже было {present}, не вышло {len(failed)}.")
    if failed:
        print("Без картинки:", " ".join(failed))
        sys.exit(1)


if __name__ == "__main__":
    main()

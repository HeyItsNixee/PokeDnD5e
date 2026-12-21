"""Скачивает картинки мега-форм с serebii.net и значок мега-эволюции с play.pokemonshowdown.com
в папку img/mega листа PokéDnD.

    sudo python3 -I fetch-mega.py /srv/pokednd/img/mega

Повторный запуск докачивает только недостающее. Картинки © Nintendo, источники: Serebii.net и Pokémon Showdown.
"""
import os
import pathlib
import sys
import time
import urllib.error
import urllib.request

FILES = """
    003-m 006-mx 006-my 009-m 015-m 018-m 026-mx 026-my
    036-m 065-m 071-m 080-m 094-m 115-m 121-m 127-m
    130-m 142-m 149-m 150-mx 150-my 154-m 160-m 181-m
    208-m 212-m 214-m 227-m 229-m 248-m 254-m 257-m
    260-m 282-m 302-m 303-m 306-m 308-m 310-m 319-m
    323-m 334-m 354-m 358-m 359-m 359-mz 362-m 373-m
    376-m 380-m 381-m 384-m 398-m 428-m 445-m 445-mz
    448-m 448-mz 460-m 475-m 478-m 485-m 491-m 500-m
    530-m 531-m 545-m 560-m 604-m 609-m 623-m 652-m
    655-m 658-m 668-m 670-m 678-m 687-m 689-m 691-m
    701-m 718-m 719-m 740-m 768-m 780-m 801-m 801-mo
    807-m 870-m 952-m 970-m 978-m 978-md 978-ms 998-m
""".split()
# у этих трёх форм картинка лежит в другом разделе сайта
OTHER = {"445-mz", "978-m", "978-md"}
BASE = "https://www.serebii.net/"
LIMIT = 5 * 1024 * 1024
SYMBOL = "https://play.pokemonshowdown.com/sprites/misc/mega.png"


def addresses(name):
    """Сначала крупная картинка, затем та, что показана в общем списке мега-форм."""
    listed = f"legendsz-a/pokemon/{name}.png" if name in OTHER else f"pokemon/art/small/{name}.png"
    return [BASE + f"pokemon/art/{name}.png", BASE + listed]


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


def symbol(target):
    """Значок мега-эволюции рядом с именем. Без него лист показывает Key Stone."""
    path = target / "symbol.png"
    if path.exists():
        print("  значок мега-эволюции: уже есть")
        return True
    try:
        keep(path, download(SYMBOL))
    except (urllib.error.URLError, OSError, ValueError) as error:
        print(f"  значок мега-эволюции: ошибка: {error}")
        return False
    print("  значок мега-эволюции: скачан")
    return True


def main():
    if len(sys.argv) != 2:
        sys.exit("укажите папку: python3 -I fetch-mega.py /srv/pokednd/img/mega")
    target = pathlib.Path(sys.argv[1])
    target.mkdir(parents=True, exist_ok=True)
    os.chmod(target, 0o755)
    saved, present, failed, size, errors_in_row = 0, 0, [], 0, 0
    got_symbol = symbol(target)
    for number, name in enumerate(FILES, 1):
        path = target / f"{name}.png"
        if path.exists():
            present += 1
            continue
        reason = ""
        for url in addresses(name):
            try:
                data = download(url)
            except (urllib.error.URLError, OSError, ValueError) as error:
                reason = str(error)
                time.sleep(0.5)
                continue
            keep(path, data)
            saved, size, reason = saved + 1, size + len(data), ""
            break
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
    if failed or not got_symbol:
        sys.exit(1)


if __name__ == "__main__":
    main()

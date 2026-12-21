"""PNG-значки из того же SVG, что стоит в shell.html (значок мяча из poke5e): телефоны не всегда берут SVG."""
import base64, io, pathlib, re, urllib.parse
from PIL import Image
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
href = re.search(r'type="image/svg\+xml" href="data:image/svg\+xml,([^"]+)"', (here.parent / "shell.html").read_text(encoding="utf-8")).group(1)
svg = urllib.parse.unquote(href)
with sync_playwright() as p:
    b = p.chromium.launch()
    def shot(size, scale, background):
        pg = b.new_page(viewport={"width": size, "height": size})
        inner = round(size * scale)
        data = base64.b64encode(svg.encode()).decode()
        pg.set_content(f'<body style="margin:0;width:{size}px;height:{size}px;display:grid;place-items:center;background:{background}">'
                       f'<img width="{inner}" height="{inner}" src="data:image/svg+xml;base64,{data}">')
        pg.wait_for_function("document.images[0].complete")
        png = pg.screenshot(omit_background=background == "transparent")
        pg.close()
        return png
    (here / "favicon-32.png").write_bytes(shot(32, 1, "transparent"))
    # экран «Домой» на iPhone не умеет прозрачность, поэтому здесь белый фон и поля
    (here / "apple-touch-icon.png").write_bytes(shot(180, .84, "#fff"))
    Image.open(io.BytesIO(shot(48, 1, "transparent"))).save(here / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    b.close()

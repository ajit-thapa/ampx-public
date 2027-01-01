"""Repaint the dog's layers: python tools/dog/paint.py (needs playwright, Chrome and Pillow)."""
import base64, io, pathlib
from PIL import Image
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).parent
OUT = HERE.parent.parent / "custom_components/hearth/frontend/dog"
OUT.mkdir(exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    pg = b.new_page()
    pg.goto((HERE / "fur.html").as_uri())
    for k in pg.evaluate("names"):
        im = Image.open(io.BytesIO(base64.b64decode(pg.evaluate("paint", k).split(",")[1])))
        im.resize((im.width * 3 // 5, im.height * 3 // 5), Image.LANCZOS).save(OUT / f"{k}.webp", quality=82, method=6)
    b.close()

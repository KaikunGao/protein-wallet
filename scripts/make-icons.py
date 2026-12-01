"""Draws the 蛋白钱包 app icon: the hero's gauge (an arc and a point) on graphite.
Writes public/icons/*.png and app/favicon.ico. Needs Pillow.
Usage (from the repo root): python3 scripts/make-icons.py .
"""
import sys
from PIL import Image, ImageDraw, ImageFilter

ROOT = sys.argv[1]
SS = 4  # supersampling


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def art(size: int, radius_frac: float, scale: float = 1.0) -> Image.Image:
    """size: output px. radius_frac: corner radius / size (0 = full bleed). scale: mark size (maskable uses < 1)."""
    n = size * SS
    # background: graphite, lighter at the top
    bg = Image.new("RGB", (n, n))
    px = bg.load()
    top, bottom = (44, 48, 42), (9, 10, 9)
    for y in range(n):
        c = lerp(top, bottom, min(1, (y / n) ** 0.85))
        for x in range(n):
            px[x, y] = c
    # a soft bloom from the top left
    bloom = Image.new("L", (n, n), 0)
    ImageDraw.Draw(bloom).ellipse((-n * 0.35, -n * 0.55, n * 0.75, n * 0.45), fill=70)
    bloom = bloom.filter(ImageFilter.GaussianBlur(n * 0.12))
    bg = Image.composite(Image.new("RGB", (n, n), (255, 255, 255)), bg, bloom)

    # the mark: half-circle arc, white running to the accent, and a point under its centre
    cx, cy = n / 2, n * 0.60
    r = n * 0.255 * scale
    w = n * 0.082 * scale
    mask = Image.new("L", (n, n), 0)
    d = ImageDraw.Draw(mask)
    box = (cx - r, cy - r, cx + r, cy + r)
    d.arc(box, 180, 360, fill=255, width=round(w))
    for ex in (cx - r + w / 2, cx + r - w / 2):  # round caps
        d.ellipse((ex - w / 2, cy - w / 2, ex + w / 2, cy + w / 2), fill=255)
    dot = w * 0.62
    d.ellipse((cx - dot, cy - dot, cx + dot, cy + dot), fill=255)

    grad = Image.new("RGB", (n, n))
    gp = grad.load()
    white, lume = (255, 255, 255), (200, 245, 126)
    x0, x1 = cx - r, cx + r
    for x in range(n):
        t = min(1, max(0, (x - x0) / (x1 - x0)))
        c = lerp(white, lume, t ** 1.15)
        for y in range(n):
            gp[x, y] = c
    # glow under the mark
    glow = mask.filter(ImageFilter.GaussianBlur(n * 0.03)).point(lambda v: round(v * 0.35))
    bg = Image.composite(grad, bg, glow)
    bg = Image.composite(grad, bg, mask)

    out = bg.convert("RGBA")
    if radius_frac > 0:
        m = Image.new("L", (n, n), 0)
        ImageDraw.Draw(m).rounded_rectangle((0, 0, n - 1, n - 1), radius=round(n * radius_frac), fill=255)
        out.putalpha(m)
    return out.resize((size, size), Image.LANCZOS)


art(512, 0.225).save(f"{ROOT}/public/icons/icon-512.png", optimize=True)
art(192, 0.225).save(f"{ROOT}/public/icons/icon-192.png", optimize=True)
art(512, 0, 0.8).convert("RGB").save(f"{ROOT}/public/icons/icon-512-maskable.png", optimize=True)
art(180, 0).convert("RGB").save(f"{ROOT}/public/icons/apple-touch-icon.png", optimize=True)
fav = art(256, 0.225, 1.12)
fav.save(f"{ROOT}/app/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
print("icons written")

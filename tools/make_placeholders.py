"""Draws simple placeholder art so the kit runs out of the box: one character ("hero", 20 sprites in the standard
order) and three backgrounds. Replace them with your own art (see README, "Bring your own art").
usage: python tools/make_placeholders.py
"""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "engine", "public", "assets")
NAVY = (27, 42, 74, 255)


def head(d, cx, cy, r, mood):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(246, 205, 160, 255), outline=NAVY, width=6)
    d.pieslice([cx - r, cy - r - 4, cx + r, cy + r - 10], 180, 360, fill=(40, 30, 30, 255), outline=NAVY, width=4)
    for ex in (-r * 0.38, r * 0.38):
        d.ellipse([cx + ex - 8, cy - 10, cx + ex + 8, cy + 14], fill=NAVY)
    if mood == "happy":
        d.arc([cx - r * 0.5, cy + 6, cx + r * 0.5, cy + r * 0.7], 10, 170, fill=NAVY, width=6)
    elif mood == "sad":
        d.arc([cx - r * 0.4, cy + r * 0.35, cx + r * 0.4, cy + r * 0.8], 190, 350, fill=NAVY, width=6)
    elif mood == "shock":
        d.ellipse([cx - 14, cy + r * 0.35, cx + 14, cy + r * 0.7], fill=NAVY)
    elif mood == "angry":
        d.line([cx - r * 0.6, cy - 34, cx - 8, cy - 18], fill=NAVY, width=7)
        d.line([cx + r * 0.6, cy - 34, cx + 8, cy - 18], fill=NAVY, width=7)
        d.line([cx - r * 0.3, cy + r * 0.5, cx + r * 0.3, cy + r * 0.5], fill=NAVY, width=6)
    else:
        d.line([cx - r * 0.3, cy + r * 0.5, cx + r * 0.3, cy + r * 0.5], fill=NAVY, width=6)


def body(pose, mood="neutral"):
    im = Image.new("RGBA", (260, 460), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cx = 130
    head(d, cx, 80, 62, mood)
    d.rounded_rectangle([cx - 56, 150, cx + 56, 320], 28, fill=(59, 91, 219, 255), outline=NAVY, width=6)
    for lx in (-26, 26):
        d.rounded_rectangle([cx + lx - 22, 310, cx + lx + 22, 440], 14, fill=(90, 100, 120, 255), outline=NAVY, width=6)
    arms = {"up": [(-56, 170, -110, 90), (56, 170, 110, 90)], "point": [(56, 175, 130, 170), (-56, 175, -80, 280)],
            "wide": [(-56, 175, -125, 230), (56, 175, 125, 230)], "head": [(-56, 170, -50, 70), (56, 170, 50, 70)]}.get(pose, [(-56, 175, -78, 290), (56, 175, 78, 290)])
    for x0, y0, x1, y1 in arms:
        d.line([cx + x0, y0, cx + x1, y1], fill=NAVY, width=34)
        d.line([cx + x0, y0, cx + x1, y1], fill=(59, 91, 219, 255), width=24)
        d.ellipse([cx + x1 - 17, y1 - 17, cx + x1 + 17, y1 + 17], fill=(246, 205, 160, 255), outline=NAVY, width=5)
    return im


def head_only(mood):
    im = Image.new("RGBA", (240, 240), (0, 0, 0, 0))
    head(ImageDraw.Draw(im), 120, 120, 100, mood)
    return im


def bg(name, top, bottom, accent):
    im = Image.new("RGB", (756, 1344), top)
    d = ImageDraw.Draw(im)
    for y in range(1344):
        t = y / 1344
        d.line([0, y, 756, y], fill=tuple(int(top[i] * (1 - t) + bottom[i] * t) for i in range(3)))
    d.rectangle([0, 900, 756, 1344], fill=accent)
    d.rectangle([90, 250, 330, 520], fill=(235, 240, 250), outline=NAVY, width=8)
    d.rectangle([420, 380, 660, 900], fill=tuple(max(0, c - 30) for c in accent), outline=NAVY, width=8)
    im.save(os.path.join(OUT, "loc", name))


def main():
    os.makedirs(os.path.join(OUT, "loc"), exist_ok=True)
    cdir = os.path.join(OUT, "cutouts", "hero")
    os.makedirs(cdir, exist_ok=True)
    sprites = [body("idle") for _ in range(4)]
    sprites += [head_only(m) for m in ("neutral", "happy", "sad", "shock", "angry", "sad", "neutral", "neutral")]
    sprites += [body("idle"), body("up"), body("idle", "sad"), body("point", "happy"), body("idle"), body("head", "shock"), body("wide"), body("up", "happy")]
    for i, im in enumerate(sprites):
        im.save(os.path.join(cdir, "%02d.png" % i))
    bg("room-day.jpeg", (255, 236, 200), (240, 190, 140), (200, 150, 110))
    bg("room-night.jpeg", (30, 40, 90), (60, 50, 110), (50, 55, 100))
    bg("street.jpeg", (170, 210, 255), (230, 240, 255), (130, 140, 150))
    print("placeholders written to", OUT)


if __name__ == "__main__":
    main()

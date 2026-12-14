"""Draws the app icons and the link-preview image with Pillow.

Run from the repo root: python3 tools/make-images.py
Writes icons/icon-192.png, icons/icon-512.png and og-image.png.
The shapes match icons/icon.svg.
"""
import sys
from PIL import Image, ImageDraw, ImageFont

BG = (11, 13, 18)
ORANGE = (255, 106, 43)
GOLD = (255, 176, 46)
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"


def gradient(size, c1, c2):
    """Diagonal gradient image from c1 (top left) to c2 (bottom right)."""
    w, h = size
    img = Image.new("RGB", size)
    px = img.load()
    for y in range(h):
        for x in range(w):
            t = (x + y) / (w + h - 2)
            px[x, y] = tuple(round(a + (b - a) * t) for a, b in zip(c1, c2))
    return img


def quad(p0, p1, p2, steps=40):
    pts = []
    for i in range(steps + 1):
        t = i / steps
        x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t ** 2 * p2[0]
        y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t ** 2 * p2[1]
        pts.append((x, y))
    return pts


def thick_polyline(d, pts, color, width):
    d.line(pts, fill=color, width=width, joint="curve")
    r = width / 2
    for x, y in (pts[0], pts[-1]):
        d.ellipse((x - r, y - r, x + r, y + r), fill=color)


def draw_mark(size, background=True):
    """The ball-and-check mark on a 512 grid, drawn 4x then scaled down for smooth edges."""
    s = 4
    big = 512 * s
    img = Image.new("RGBA", (big, big), BG + (255,) if background else (0, 0, 0, 0))
    k = lambda v: v * s
    # ball
    ball = gradient((k(336), k(336)), ORANGE, GOLD).convert("RGBA")
    mask = Image.new("L", ball.size, 0)
    ImageDraw.Draw(mask).ellipse((0, 0, ball.size[0] - 1, ball.size[1] - 1), fill=255)
    img.paste(ball, (k(88), k(88)), mask)
    # seams
    seams = Image.new("RGBA", img.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(seams)
    seam = (20, 8, 0, 90)
    w = k(12)
    thick_polyline(sd, [(k(88), k(256)), (k(424), k(256))], seam, w)
    thick_polyline(sd, [(k(256), k(88)), (k(256), k(424))], seam, w)
    thick_polyline(sd, [(k(x), k(y)) for x, y in quad((150, 125), (215, 256), (150, 387))], seam, w)
    thick_polyline(sd, [(k(x), k(y)) for x, y in quad((362, 125), (297, 256), (362, 387))], seam, w)
    # keep the seams inside the ball
    clip = _circle_mask(img.size, k(88), k(424))
    seams.putalpha(Image.composite(seams.getchannel("A"), Image.new("L", img.size, 0), clip))
    img = Image.alpha_composite(img, seams)
    # check mark
    d = ImageDraw.Draw(img)
    check = [(k(172), k(262)), (k(232), k(322)), (k(348), k(194))]
    thick_polyline(d, check, BG + (255,), k(64))
    thick_polyline(d, check, (255, 255, 255, 255), k(36))
    return img


def _circle_mask(size, a, b):
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).ellipse((a, a, b, b), fill=255)
    return m


def save_icons():
    mark = draw_mark(512)
    for n in (192, 512):
        mark.resize((n, n), Image.LANCZOS).convert("RGB").save(f"icons/icon-{n}.png", optimize=True)


def save_og():
    W, H = 1200, 630
    img = gradient((W, H), BG, (25, 28, 38)).convert("RGBA")
    d = ImageDraw.Draw(img)
    d.rectangle((0, 0, W, 14), fill=ORANGE)
    # faint court arcs (drawn on their own layer so the alpha blends)
    arcs = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ad = ImageDraw.Draw(arcs)
    for r in (660, 360):
        ad.arc((W - r, H - r, W + r, H + r), 180, 270, fill=(255, 255, 255, 14), width=6)
    img.alpha_composite(arcs)
    d = ImageDraw.Draw(img)
    mark = draw_mark(512, background=False).resize((300, 300), Image.LANCZOS)
    img.alpha_composite(mark, (60, 165))
    title = ImageFont.truetype(FONT_BOLD, 92)
    sub = ImageFont.truetype(FONT, 36)
    small = ImageFont.truetype(FONT_BOLD, 28)
    x = 400
    d.text((x, 170), "HOT TAKE", font=title, fill=(241, 243, 248))
    d.text((x, 270), "CHECK", font=title, fill=ORANGE)
    d.text((x, 395), "Paste a hot take. Get the verdict,", font=sub, fill=(200, 206, 218))
    d.text((x, 440), "the heat score and the real numbers.", font=sub, fill=(200, 206, 218))
    d.text((x, 520), "FREE  ·  RUNS IN YOUR BROWSER", font=small, fill=(154, 163, 181))
    img.convert("RGB").save("og-image.png", optimize=True)


if __name__ == "__main__":
    save_icons()
    save_og()
    sys.stdout.write("wrote icons/icon-192.png, icons/icon-512.png, og-image.png\n")

#!/usr/bin/env python3
"""Make the Google Play images.

Needs Python 3 with Pillow (pip install pillow). Run from the repo root:
    python3 tools/make-play-images.py
Writes play/icon-512.png (512x512, full square: Play rounds the corners itself)
and play/feature-graphic.png (1024x500). Uses the app icon in icons/.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
NAME = 'Hot Take Check'
LINE = 'Type a basketball take. Get a verdict and real stats.'
SOURCE_ICON = 'icons/icon-512.png'  # a full-square icon, no transparent corners
BG = (21, 24, 33)
BG_DARK = (11, 13, 18)
ACCENT = (255, 106, 43)
TEXT = (255, 255, 255)
SOFT_TEXT = (200, 206, 220)


def font(bold, size):
    names = ['DejaVuSans-Bold.ttf', 'Arial Bold.ttf', 'arialbd.ttf'] if bold else ['DejaVuSans.ttf', 'Arial.ttf', 'arial.ttf']
    for base in ('/usr/share/fonts/truetype/dejavu/', '/Library/Fonts/', 'C:/Windows/Fonts/'):
        for name in names:
            try:
                return ImageFont.truetype(base + name, size)
            except OSError:
                pass
    return ImageFont.load_default()


def fit(d, text, bold, size, max_w):
    """Largest font size (down from size) that fits text on one line in max_w pixels."""
    while size > 20:
        f = font(bold, size)
        if d.textlength(text, font=f) <= max_w:
            return f
        size -= 2
    return font(bold, size)


def wrap(d, text, f, max_w):
    lines, cur = [], ''
    for word in text.split():
        trial = (cur + ' ' + word).strip()
        if d.textlength(trial, font=f) <= max_w or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines


def play_icon():
    img = Image.open(ROOT / SOURCE_ICON).convert('RGBA')
    if img.size != (512, 512):
        img = img.resize((512, 512), Image.LANCZOS)
    return img


def feature_graphic(icon):
    w, h = 1024, 500
    img = Image.new('RGB', (w, h), BG)
    # Soft vertical gradient from BG to BG_DARK.
    grad = Image.new('RGB', (1, h))
    for y in range(h):
        t = y / (h - 1)
        grad.putpixel((0, y), tuple(round(BG[i] + (BG_DARK[i] - BG[i]) * t) for i in range(3)))
    img.paste(grad.resize((w, h)))
    d = ImageDraw.Draw(img)

    # Icon on the left, with rounded corners.
    size = 300
    small = icon.resize((size, size), Image.LANCZOS)
    mask = Image.new('L', (size * 4, size * 4), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size * 4 - 1, size * 4 - 1], radius=size * 4 * 7 // 32, fill=255)
    mask = mask.resize((size, size), Image.LANCZOS)
    x0, y0 = 70, (h - size) // 2
    img.paste(small, (x0, y0), mask)
    d.rounded_rectangle([x0 - 1, y0 - 1, x0 + size, y0 + size], radius=size * 7 // 32, outline=SOFT_TEXT, width=2)

    # Name and one short line on the right.
    tx = x0 + size + 60
    max_w = w - tx - 60
    title = fit(d, NAME, True, 76, max_w)
    sub = font(False, 36)
    sub_lines = wrap(d, LINE, sub, max_w)
    title_h = title.getbbox(NAME)[3]
    block = title_h + 28 + 12 + len(sub_lines) * 48
    y = (h - block) // 2
    d.text((tx, y), NAME, font=title, fill=TEXT)
    y += title_h + 20
    d.rounded_rectangle([tx, y, tx + 90, y + 8], radius=4, fill=ACCENT)
    y += 28
    for ln in sub_lines:
        d.text((tx, y), ln, font=sub, fill=SOFT_TEXT)
        y += 48
    return img


def main():
    out = ROOT / 'play'
    out.mkdir(exist_ok=True)
    icon = play_icon()
    icon.save(out / 'icon-512.png', optimize=True)
    feature_graphic(icon).save(out / 'feature-graphic.png', optimize=True)
    print('Wrote play/icon-512.png and play/feature-graphic.png')


if __name__ == '__main__':
    main()

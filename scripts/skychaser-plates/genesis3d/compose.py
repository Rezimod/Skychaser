"""
Places each clean cut-out (render.py --cutout) on the Genesis card backdrop:
near-black, a soft glow in the item's own colour behind it, faint star dust,
the item centred in the part of the card above the caption, and a faint mirror
reflection under it. Writes public/cards/art/<D>.webp, art/sm/<D>.webp and photo/<D>.webp.
  python3 compose.py <cutout dir> <D> [...]
  python3 compose.py --photo <photo dir> <D> [...]   (models rendered with render.py --photo)
"""
import os
import random
import re
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
W, H = 880, 1168


def glows():
    out = {}
    for f in ('genesis-items.ts', 'fleet.ts'):
        src = open(os.path.join(ROOT, 'src', 'lib', 'sets', 'first-light', f)).read()
        for m in re.finditer(r"designation: '([A-Z0-9-]+)'.*?glow: '(#[0-9a-fA-F]{6})'", src, re.S):
            out[m.group(1)] = m.group(2)
    return out


def hex_rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def radial(size, center, radius, color, alpha):
    """A soft round glow, as an RGBA layer."""
    w, h = size
    layer = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(layer)
    cx, cy = center
    d.ellipse((cx - radius, cy - radius * 0.86, cx + radius, cy + radius * 0.86), fill=int(255 * alpha))
    layer = layer.filter(ImageFilter.GaussianBlur(radius * 0.42))
    out = Image.new('RGBA', (w, h), color + (0,))
    out.putalpha(layer)
    return out


def backdrop(glow, seed, cy):
    bg = Image.new('RGBA', (W, H), (6, 6, 8, 255))
    # A cool sky-to-floor wash, so the black is not flat.
    wash = Image.new('L', (1, H))
    for y in range(H):
        t = y / H
        wash.putpixel((0, y), int(14 * (1 - abs(t - 0.45) * 1.6) if abs(t - 0.45) < 0.62 else 0))
    wash = wash.resize((W, H))
    bg = Image.composite(Image.new('RGBA', (W, H), (16, 18, 26, 255)), bg, wash)
    g = hex_rgb(glow)
    bg.alpha_composite(radial((W, H), (W // 2, cy), 400, g, 0.30))
    bg.alpha_composite(radial((W, H), (W // 2, cy), 190, tuple(min(255, int(c * 0.6 + 110)) for c in g), 0.16))
    # Star dust, sparse and faint, kept away from the middle.
    rnd = random.Random(seed)
    stars = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(stars)
    for _ in range(140):
        x, y = rnd.uniform(0, W), rnd.uniform(0, H * 0.78)
        dist = ((x - W / 2) ** 2 + (y - cy) ** 2) ** 0.5
        if dist < 230:
            continue
        r = rnd.choice((0.6, 0.8, 1.0, 1.0, 1.4, 1.9))
        a = int(rnd.uniform(40, 150) * (1.3 if r > 1.3 else 1.0))
        d.ellipse((x - r, y - r, x + r, y + r), fill=(235, 238, 255, min(a, 220)))
    stars = stars.filter(ImageFilter.GaussianBlur(0.4))
    bg.alpha_composite(stars)
    return bg


def place(item):
    """Trim the cut-out to its pixels, size it to the space above the caption and say where it goes."""
    a = item.getchannel('A')
    box = a.point(lambda v: 255 if v > 24 else 0).getbbox()
    item = item.crop(box)
    iw, ih = item.size
    k = min(W * 0.80 / iw, H * 0.58 / ih)
    # Wide, low items (stones) get a little more room, tall ones keep a margin above.
    if iw / ih > 1.15:
        k = min(W * 0.68 / iw, H * 0.46 / ih)
    elif iw / ih > 0.7:
        k = min(W * 0.64 / iw, H * 0.5 / ih)
    item = item.resize((max(1, int(iw * k)), max(1, int(ih * k))), Image.LANCZOS)
    iw, ih = item.size
    cy = int(H * 0.40)
    top = cy - ih // 2
    bottom = top + ih
    if bottom > H * 0.72:
        top -= int(bottom - H * 0.72)
    top = max(int(H * 0.06), top)
    return item, (W - iw) // 2, top


def contact(item):
    """A soft shadow where the item meets the floor."""
    iw, ih = item.size
    layer = Image.new('RGBA', (int(iw * 1.3) + 40, 120), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    lw = layer.size[0]
    d.ellipse((lw * 0.14, 46, lw * 0.86, 74), fill=(0, 0, 0, 190))
    return layer.filter(ImageFilter.GaussianBlur(14))


def reflection(item, strength=0.16):
    r = item.transpose(Image.FLIP_TOP_BOTTOM)
    iw, ih = r.size
    fade = Image.new('L', (1, ih))
    for y in range(ih):
        t = y / max(1, ih * 0.32)
        fade.putpixel((0, y), int(255 * strength * max(0.0, 1 - t)))
    fade = fade.resize((iw, ih))
    a = ImageChops.multiply(r.getchannel('A'), fade)
    r.putalpha(a)
    return r.filter(ImageFilter.GaussianBlur(1.2))


def compose(src, d, glow):
    item = Image.open(os.path.join(src, f'{d}.png')).convert('RGBA')
    item, x, y = place(item)
    cy = y + item.size[1] // 2
    card = backdrop(glow, hash(d) & 0xffff, cy)
    sh = contact(item)
    card.alpha_composite(sh, (x + item.size[0] // 2 - sh.size[0] // 2, y + item.size[1] - 60))
    card.alpha_composite(reflection(item), (x, y + item.size[1] - 2))
    card.alpha_composite(item, (x, y))
    return card.convert('RGB')


def main():
    src, names = sys.argv[1], sys.argv[2:]
    gl = glows()
    for d in names:
        im = compose(src, d, gl.get(d, '#8fa6d8'))
        im.save(os.path.join(ROOT, 'public/cards/art', f'{d}.webp'), quality=90, method=6)
        im.save(os.path.join(ROOT, 'public/cards/photo', f'{d}.webp'), quality=88, method=6)
        im.resize((440, 584), Image.LANCZOS).save(os.path.join(ROOT, 'public/cards/art/sm', f'{d}.webp'), quality=76, method=6)
        print('composed', d)




def finish_photo(src, d):
    """A studio photograph of a model (render.py --photo): sized to the card, the corners and the floor
    near the lens taken down, so the eye goes to the lit model and the caption has dark ground."""
    im = Image.open(os.path.join(src, f'{d}.png')).convert('RGB')
    if d.startswith('MODEL-'):
        # A globe on its stand: closer in, and its painted colours given back from the softbox glare.
        from PIL import ImageEnhance
        sw, sh = im.size
        cw, ch = sw / 1.16, sh / 1.16
        cx, cy = sw * 0.5, sh * 0.44
        im = im.crop((int(cx - cw / 2), int(cy - ch / 2), int(cx + cw / 2), int(cy + ch / 2)))
        im = ImageEnhance.Color(im).enhance(1.4)
        im = ImageEnhance.Contrast(im).enhance(1.08)
    im = im.resize((W, H), Image.LANCZOS)
    shade = Image.new('L', (W, H), 0)
    px = shade.load()
    for y in range(H):
        ty = y / H
        bottom = max(0.0, (ty - 0.70) / 0.30)
        for x in range(0, W, 4):
            tx = (x / W - 0.5) * 2
            r = (tx * tx * 0.9 + ((ty - 0.42) * 2) ** 2 * 0.6) ** 0.5
            v = min(1.0, max(0.0, (r - 0.55) * 0.9) + bottom * 0.75)
            for k in range(4):
                if x + k < W:
                    px[x + k, y] = int(255 * v)
    shade = shade.filter(ImageFilter.GaussianBlur(18))
    black = Image.new('RGB', (W, H), (5, 5, 7))
    return Image.composite(black, im, shade)


def main_photo():
    src, names = sys.argv[2], sys.argv[3:]
    for d in names:
        im = finish_photo(src, d)
        im.save(os.path.join(ROOT, 'public/cards/art', f'{d}.webp'), quality=90, method=6)
        im.save(os.path.join(ROOT, 'public/cards/photo', f'{d}.webp'), quality=88, method=6)
        im.resize((440, 584), Image.LANCZOS).save(os.path.join(ROOT, 'public/cards/art/sm', f'{d}.webp'), quality=76, method=6)
        print('finished', d)


if __name__ == '__main__':
    if sys.argv[1:2] == ['--photo']:
        main_photo()
    else:
        main()

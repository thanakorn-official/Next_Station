# The Next Station logo, built from the layers in assets/next-station-animation-assets/ (transparent PNGs, one shape each).
# usage: python -X utf8 tools/make_logo.py
#   -> app/img/logo/*.webp   the layers the opening animation (#splash in index.html / app.css) puts together
#   -> app/img/icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png   the same picture, flattened
# LAYOUT is where each layer sits on a 512 x 512 tile; app.css (.lg-*) uses the same numbers as percentages of 512.
import os
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..')
SRC = os.path.join(ROOT, 'assets', 'next-station-animation-assets', '1024')
OUT = os.path.join(ROOT, 'app', 'img')
os.makedirs(os.path.join(OUT, 'logo'), exist_ok=True)

#          layer           x    y    size   (a layer is a square picture, drawn size x size with its top left at x, y)
LAYOUT = [('app-tile',      0,   0,  512),
          ('map-network',   0,   0,  512),
          ('route-blue',   97, 164,  317),   # the trip: from the station (bottom left) up to the pin (top right)
          ('station-blue', 79, 339,   82),
          ('pin-shadow',  314, 172,  154),
          ('pin',         286,  30,  210)]
# the other lines, used only by the animation, drawn large behind the logo
EXTRA = ['route-green', 'route-pink', 'route-yellow', 'route-purple']
TILE = (247, 249, 255, 255)   # the tile's own colour, for icons that may not be see-through


def layer(name, size):
    return Image.open(os.path.join(SRC, name + '.png')).convert('RGBA').resize((size, size), Image.LANCZOS)


def logo(px, tile=True):
    """the logo at px x px; the network is kept inside the tile's rounded shape"""
    k = px / 512
    img = Image.new('RGBA', (px, px), (0, 0, 0, 0))
    mask = layer('app-tile', px).getchannel('A')
    for name, x, y, s in LAYOUT:
        if name == 'app-tile' and not tile:
            continue
        im = layer(name, max(1, round(s * k)))
        part = Image.new('RGBA', (px, px), (0, 0, 0, 0)); part.paste(im, (round(x * k), round(y * k)))
        if name == 'map-network':
            a = part.getchannel('A'); part.putalpha(Image.composite(a, Image.new('L', (px, px), 0), mask))
        img = Image.alpha_composite(img, part)
    return img


def full_bleed(px, inner):
    """a square icon with no transparency: the tile colour all over, the logo drawn at inner of the size"""
    bg = Image.new('RGBA', (px, px), TILE)
    s = round(px * inner); lg = logo(s, tile=False)
    bg.alpha_composite(lg, ((px - s) // 2, (px - s) // 2))
    return bg.convert('RGB')


if __name__ == '__main__':
    for name in [n for n, *_ in LAYOUT] + EXTRA:
        layer(name, 512).save(os.path.join(OUT, 'logo', name + '.webp'), 'WEBP', quality=90, method=6)
    logo(192).save(os.path.join(OUT, 'icon-192.png'), optimize=True)
    logo(512).save(os.path.join(OUT, 'icon-512.png'), optimize=True)
    full_bleed(512, 0.82).save(os.path.join(OUT, 'icon-maskable-512.png'), optimize=True)   # Android crops to a circle: keep inside the safe zone
    full_bleed(180, 0.96).save(os.path.join(OUT, 'apple-touch-icon.png'), optimize=True)     # iOS rounds the corners itself
    print('logo layers and icons written to app/img')

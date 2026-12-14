"""Render the station map from the BTS PDF into the web app, in light and dark.

  app/map/light.webp, app/map/dark.webp      2048 px base image, always loaded (works offline)
  app/map/tiles/{light,dark}/{1,2}/R-C.webp  512 px tiles for zoomed-in views: level 1 is the map
                                             at 4096 px (8 x 8), level 2 at 8192 px (16 x 16)
  app/js/tiles.js                            which tiles exist (blank paper is skipped)

CROP maps the PDF onto the 1932 x 1932 map space of app/js/coords.js. It was fitted to the
115 station codes printed in the PDF (mean error 0.6 px), so station positions line up exactly.
Dark mode: neutral pixels (paper, text) have their lightness inverted onto night navy, coloured
pixels (the rail lines) keep their hue and stay bright. Station circles and interchange capsules
are left exactly as in the light map, so each station looks the same in both themes.

Run: python -X utf8 tools/map_tiles.py
"""
import os
import shutil
import numpy as np
import pymupdf
from PIL import Image

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PDF = os.path.join(R, 'data', 'map', 'theskytrain_map.pdf')
OUT = os.path.join(R, 'app', 'map')
CROP = (0.686, 115.696, 503.382)      # x0, y0, side of the map square, in PDF points
BASE, TILE, BLEED, LEVELS = 2048, 512, 2, (8, 16)
NAVY = (0x10, 0x18, 0x2B)             # --map-bg of the dark theme in app/index.html


# ---------- rendering ----------
def open_page():
    return pymupdf.open(PDF)[0]


def render(page, n, i, j, px, bleed=0, paper=(255, 255, 255)):
    """Tile (i, j) of an n x n grid, px pixels square (+bleed on the right and bottom)."""
    x0, y0, side = CROP
    zoom = px * n / side
    m = pymupdf.Matrix(zoom, 0, 0, zoom, -x0 * zoom, -y0 * zoom)   # map origin -> pixel (0, 0)
    t = side / n
    clip = pymupdf.Rect(x0 + t * i, y0 + t * j, x0 + t * (i + 1) + bleed / zoom, y0 + t * (j + 1) + bleed / zoom)
    pix = page.get_pixmap(matrix=m, clip=clip, alpha=False)
    out = Image.new('RGB', (px + bleed, px + bleed), paper)   # the map square overhangs the page edge
    out.paste(Image.frombytes('RGB', (pix.width, pix.height), pix.samples), (pix.x - px * i, pix.y - px * j))
    return out


# ---------- dark mode ----------
def station_mask(page):
    """A page the size of the map with only the station markers on it, white on black."""
    doc = pymupdf.open()
    m = doc.new_page(width=page.rect.width, height=page.rect.height)
    m.draw_rect(m.rect, color=None, fill=(0, 0, 0))
    white, grey = (1.0, 1.0, 1.0), (0.74, 0.74, 0.74)
    for d in page.get_drawings():
        r, kinds = d['rect'], {i[0] for i in d['items']}
        col = d.get('color') and tuple(round(v, 2) for v in d['color'])
        fill = d.get('fill') and tuple(round(v, 2) for v in d['fill'])
        if d['type'] == 'fs' and fill == white and kinds == {'c'} and r.width < 14 and abs(r.width - r.height) < 0.5:
            m.draw_circle((r.tl + r.br) / 2, (r.width + d['width']) / 2, color=None, fill=white)        # a station circle
        elif d['type'] == 's' and col in (white, grey) and d['width'] >= 6 and kinds == {'l'} and r.width < 30 and r.height < 30:
            for item in d['items']:                                                                     # an interchange capsule
                m.draw_line(item[1], item[2] + (0.01, 0), color=white, width=d['width'], lineCap=1)
    return m


def _lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def _srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


_M1 = np.array([[0.4122214708, 0.2119034982, 0.0883024619], [0.5363325363, 0.6806995451, 0.2817188376], [0.0514459929, 0.1073969566, 0.6299787005]])
_M2 = np.array([[0.2104542553, 1.9779984951, 0.0259040371], [0.7936177850, -2.4285922050, 0.7827717662], [-0.0040720468, 0.4505937099, -0.8086757660]])
_I2 = np.array([[1.0, 1.0, 1.0], [0.3963377774, -0.1055613458, -0.0894841775], [0.2158037573, -0.0638541728, -1.2914855480]])
_I1 = np.array([[4.0767416621, -1.2684380046, -0.0041960863], [-3.3077115913, 2.6097574011, -0.7034186147], [0.2309699292, -0.3413193965, 1.7076147010]])


def _oklab(rgb):
    return np.cbrt(_lin(rgb) @ _M1) @ _M2


def _rgb(lab):
    return _srgb(((lab @ _I2) ** 3) @ _I1)


def _smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


NAVY_LAB = _oklab(np.array(NAVY, dtype=np.float32) / 255.0)


def to_dark(img, keep):
    lab = _oklab(np.asarray(img, dtype=np.float32) / 255.0)
    L, a, b = lab[..., 0], lab[..., 1], lab[..., 2]
    w = _smooth(0.035, 0.11, np.hypot(a, b))          # 0 = paper / ink, 1 = line colour
    lbg = NAVY_LAB[0]
    L2 = (1 - w) * (lbg + (0.95 - lbg) * (1.0 - L)) + w * np.maximum(L, 0.62)
    tint = (1 - w) * np.clip(1.0 - (L2 - lbg) / (0.95 - lbg), 0, 1)
    a2 = a * w + (1 - w) * a * 0.6 + tint * NAVY_LAB[1]
    b2 = b * w + (1 - w) * b * 0.6 + tint * NAVY_LAB[2]
    dark = Image.fromarray((_rgb(np.stack([L2, a2, b2], -1)) * 255 + 0.5).astype(np.uint8))
    return Image.composite(img, dark, keep.convert('L'))


# ---------- output ----------
def save(img, path, **kw):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, 'WEBP', method=6, **kw)


def main():
    page = open_page()
    mask = station_mask(page)
    shutil.rmtree(os.path.join(OUT, 'tiles'), ignore_errors=True)
    base = render(page, 1, 0, 0, BASE)
    save(base, os.path.join(OUT, 'light.webp'), quality=90)
    save(to_dark(base, render(mask, 1, 0, 0, BASE, paper=(0, 0, 0))), os.path.join(OUT, 'dark.webp'), quality=90)
    levels, count = [], 0
    for z, n in enumerate(LEVELS, 1):
        have = []
        for j in range(n):
            for i in range(n):
                t = render(page, n, i, j, TILE, BLEED)
                if np.asarray(t).min() >= 250:              # blank paper: the base image is enough
                    have.append('0')
                    continue
                have.append('1')
                count += 1
                save(t, os.path.join(OUT, 'tiles', 'light', str(z), f'{j}-{i}.webp'), lossless=True)
                save(to_dark(t, render(mask, n, i, j, TILE, BLEED, paper=(0, 0, 0))), os.path.join(OUT, 'tiles', 'dark', str(z), f'{j}-{i}.webp'), lossless=True)
        levels.append('{n:%d,have:"%s"}' % (n, ''.join(have)))
        print(f'level {z}: {n}x{n} grid, {have.count("1")} tiles')
    with open(os.path.join(R, 'app', 'js', 'tiles.js'), 'w', encoding='utf8') as f:
        f.write('// Generated by tools/map_tiles.py: map tiles that exist (1) or are blank paper (0), row by row.\n')
        f.write('window.TILES={base:%d,size:%d,bleed:%d,levels:[%s]};\n' % (BASE, TILE, BLEED, ','.join(levels)))
    size = sum(os.path.getsize(os.path.join(d, x)) for d, _, fs in os.walk(OUT) for x in fs)
    print(f'{count} tiles x 2 themes, app/map is {size / 1e6:.1f} MB')


if __name__ == '__main__':
    main()

"""Render the station map from the BTS PDF into the web app, in light and dark.

  app/map/{light,dark}-{th,en}.webp          2048 px base image, always loaded (works offline)
  app/map/tiles/{light,dark}-{th,en}/{1,2}/R-C.webp
                                             512 px tiles for zoomed-in views: level 1 is the map
                                             at 4096 px (8 x 8), level 2 at 8192 px (16 x 16)
The map carries each station name twice (Thai and English). The th and en pictures keep one of the two:
the other language's text is taken out of the PDF page itself, so the lines, symbols and codes stay.
  app/js/tiles.js                            which tiles exist (blank paper is skipped)

CROP maps the PDF onto the 1932 x 1932 map space of app/js/coords.js. It was fitted to the
115 station codes printed in the PDF (mean error 0.6 px), so station positions line up exactly.
Dark mode: neutral pixels (paper, text) have their lightness inverted onto night navy, coloured
pixels (the rail lines) keep their hue and stay bright. Station circles and interchange capsules
are left exactly as in the light map, so each station looks the same in both themes.

Run: python -X utf8 tools/map_tiles.py
"""
import os
import re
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
def open_page(lang=None):
    """The map page; with lang 'th' or 'en', only that language's names are left on it."""
    page = pymupdf.open(PDF)[0]
    if lang:
        strip_language(page, lang)
    return page


def tokens(b):
    """(start, end, kind, text) for each token of a PDF content stream; strings and arrays are single tokens."""
    i, n = 0, len(b)
    ws = b' \t\r\n\x0c\x00'
    delim = b'()<>[]{}/%'
    while i < n:
        c = b[i:i + 1]
        if c in (b' ', b'\t', b'\r', b'\n', b'\x0c', b'\x00'):
            i += 1
            continue
        s = i
        if c == b'%':
            while i < n and b[i:i + 1] not in (b'\n', b'\r'):
                i += 1
            continue
        if c == b'(':
            depth = 1
            i += 1
            while i < n and depth:
                ch = b[i:i + 1]
                if ch == b'\\':
                    i += 2
                    continue
                if ch == b'(':
                    depth += 1
                elif ch == b')':
                    depth -= 1
                i += 1
            yield s, i, 'str', b[s:i]
        elif c == b'<' and b[i + 1:i + 2] != b'<':
            i = b.index(b'>', i) + 1
            yield s, i, 'str', b[s:i]
        elif c == b'[':
            depth = 1
            i += 1
            while i < n and depth:
                ch = b[i:i + 1]
                if ch == b'(':
                    d2 = 1
                    i += 1
                    while i < n and d2:
                        ch2 = b[i:i + 1]
                        if ch2 == b'\\':
                            i += 2
                            continue
                        if ch2 == b'(':
                            d2 += 1
                        elif ch2 == b')':
                            d2 -= 1
                        i += 1
                    continue
                if ch == b'[':
                    depth += 1
                elif ch == b']':
                    depth -= 1
                i += 1
            yield s, i, 'arr', b[s:i]
        elif c in (b'<', b'>'):
            i += 2
            yield s, i, 'op', b[s:i]
        elif c == b'/':
            i += 1
            while i < n and b[i:i + 1] not in ws and b[i:i + 1] not in delim:
                i += 1
            yield s, i, 'name', b[s:i]
        else:
            while i < n and b[i:i + 1] not in ws and b[i:i + 1] not in delim:
                i += 1
            if i == s:
                i += 1
            yield s, i, 'op', b[s:i]



# Each piece of text on the map is decoded and sorted by what it says: Thai (including the private-use glyphs the
# map's Thai font uses for stacked vowels), English (has a lowercase letter), or a code or sign (N8, P, 71), which both
# maps keep. Text that mixes Thai and English (a river's name) stays on both.
THAI_CH = re.compile('[\u0E00-\u0E7F\uF700-\uF7FF]')
LOWER = re.compile('[a-z]')


def cmap(doc, xref):
    """code -> text from a font's ToUnicode stream, or None for a font with no such map (plain one-byte text)."""
    kind, ref = doc.xref_get_key(xref, 'ToUnicode')
    if kind != 'xref':
        return None
    data = doc.xref_stream(int(ref.split()[0])).decode('latin1')
    m = {}
    for blk in re.findall(r'beginbfchar(.*?)endbfchar', data, re.S):
        for src, dst in re.findall(r'<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>', blk):
            m[int(src, 16)] = bytes.fromhex(dst).decode('utf-16-be', 'replace')
    for blk in re.findall(r'beginbfrange(.*?)endbfrange', data, re.S):
        for lo, hi, dst in re.findall(r'<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>', blk):
            base = bytes.fromhex(dst).decode('utf-16-be', 'replace')
            for k in range(int(lo, 16), int(hi, 16) + 1):
                m[k] = base[:-1] + chr(ord(base[-1]) + k - int(lo, 16))
    return m


def pieces(operand):
    """The bytes of every string in a Tj/TJ operand."""
    out = []
    for _, _, k, t in tokens(operand[1:-1] if operand[:1] == b'[' else operand):
        if k != 'str':
            continue
        if t[:1] == b'<':
            h = re.sub(rb'\s', b'', t[1:-1])
            out.append(bytes.fromhex((h + b'0' * (len(h) % 2)).decode()))
        else:
            body, r, i = t[1:-1], bytearray(), 0
            esc = {b'n': 10, b'r': 13, b't': 9, b'b': 8, b'f': 12}
            while i < len(body):
                c = body[i:i + 1]
                if c == b'\\':
                    d = body[i + 1:i + 4]
                    m = re.match(rb'[0-7]{1,3}', d)
                    if m:
                        r.append(int(m.group(), 8) & 255)
                        i += 1 + len(m.group())
                        continue
                    r += esc.get(body[i + 1:i + 2], int.from_bytes(body[i + 1:i + 2] or b'\0', 'big')).to_bytes(1, 'big') if body[i + 1:i + 2] in esc else body[i + 1:i + 2]
                    i += 2
                    continue
                r += c
                i += 1
            out.append(bytes(r))
    return out


def say(operand, cm):
    text = ''
    for p in pieces(operand):
        if cm is None:
            text += p.decode('latin1')
        else:
            text += ''.join(cm.get(int.from_bytes(p[i:i + 2], 'big'), '') for i in range(0, len(p) - 1, 2))
    return text


def hide(raw, cmaps, drop):
    """Make the names of one language invisible (text render mode 3), so every advance and every code stays."""
    out, last, font, prev = [], 0, None, []
    for s, e, k, t in tokens(raw):
        if k == 'op' and t == b'Tf' and len(prev) >= 2:
            font = prev[-2][3].decode()
        if k == 'op' and t in (b'Tj', b'TJ', b"'", b'"') and prev:
            operand = raw[prev[-1][0]:e - len(t)].strip()
            text = say(operand, cmaps.get(font))
            thai, eng = bool(THAI_CH.search(text)), bool(LOWER.search(text))
            if (drop == 'th' and thai and not eng) or (drop == 'en' and not thai and (eng or re.fullmatch(r'\s*[A-LN-OQ-Z]\s*', text))):   # a lone capital is the start of an English name; P and M are signs
                out.append(raw[last:prev[-1][0]])
                out.append(b' 3 Tr ' + raw[prev[-1][0]:e] + b' 0 Tr ')
                last = e
        prev.append((s, e, k, t))
        prev = prev[-4:]
    out.append(raw[last:])
    return b''.join(out)


def strip_language(page, keep):
    """Leave only `keep` ('th' or 'en') names on the page: the other language's text is switched off in its content stream."""
    doc = page.parent
    cmaps = {'/' + name: cmap(doc, xref) for xref, _, _, _, name, _, _ in [(x[0], 0, 0, 0, x[4], 0, 0) for x in page.get_fonts(full=True)]}
    page.clean_contents()
    doc.update_stream(page.get_contents()[0], hide(page.read_contents(), cmaps, 'en' if keep == 'th' else 'th'))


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
    ink = np.clip(1.0 - L, 0, 1) ** 0.62                 # lifts thin and grey text without touching the paper
    L2 = (1 - w) * (lbg + (0.985 - lbg) * ink) + w * np.maximum(L, 0.62)
    tint = (1 - w) * np.clip(1.0 - (L2 - lbg) / (0.985 - lbg), 0, 1)
    a2 = a * w + (1 - w) * a * 0.6 + tint * NAVY_LAB[1]
    b2 = b * w + (1 - w) * b * 0.6 + tint * NAVY_LAB[2]
    dark = Image.fromarray((_rgb(np.stack([L2, a2, b2], -1)) * 255 + 0.5).astype(np.uint8))
    return Image.composite(img, dark, keep.convert('L'))


# ---------- output ----------
def save(img, path, **kw):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, 'WEBP', method=6, **kw)


def main():
    pages = {lang: open_page(lang) for lang in ('th', 'en')}
    masks = {lang: station_mask(open_page()) for lang in ('th',)}   # the station markers are the same in both
    mask = masks['th']
    whole = open_page()                                             # blank tiles are judged on the full map
    shutil.rmtree(os.path.join(OUT, 'tiles'), ignore_errors=True)
    for old in ('light.webp', 'dark.webp'):
        if os.path.exists(os.path.join(OUT, old)):
            os.remove(os.path.join(OUT, old))
    for lang, page in pages.items():
        base = render(page, 1, 0, 0, BASE)
        save(base, os.path.join(OUT, f'light-{lang}.webp'), quality=90)
        save(to_dark(base, render(mask, 1, 0, 0, BASE, paper=(0, 0, 0))), os.path.join(OUT, f'dark-{lang}.webp'), quality=90)
    levels, count = [], 0
    for z, n in enumerate(LEVELS, 1):
        have = []
        for j in range(n):
            for i in range(n):
                if np.asarray(render(whole, n, i, j, TILE, BLEED)).min() >= 250:   # blank paper: the base image is enough
                    have.append('0')
                    continue
                have.append('1')
                count += 1
                for lang, page in pages.items():
                    t = render(page, n, i, j, TILE, BLEED)
                    save(t, os.path.join(OUT, 'tiles', f'light-{lang}', str(z), f'{j}-{i}.webp'), lossless=True)
                    save(to_dark(t, render(mask, n, i, j, TILE, BLEED, paper=(0, 0, 0))), os.path.join(OUT, 'tiles', f'dark-{lang}', str(z), f'{j}-{i}.webp'), lossless=True)
        levels.append('{n:%d,have:"%s"}' % (n, ''.join(have)))
        print(f'level {z}: {n}x{n} grid, {have.count("1")} tiles')
    with open(os.path.join(R, 'app', 'js', 'tiles.js'), 'w', encoding='utf8') as f:
        f.write('// Generated by tools/map_tiles.py: map tiles that exist (1) or are blank paper (0), row by row.\n')
        f.write('window.TILES={base:%d,size:%d,bleed:%d,levels:[%s]};\n' % (BASE, TILE, BLEED, ','.join(levels)))
    size = sum(os.path.getsize(os.path.join(d, x)) for d, _, fs in os.walk(OUT) for x in fs)
    print(f'{count} tiles x 2 themes x 2 languages, app/map is {size / 1e6:.1f} MB')


if __name__ == '__main__':
    main()

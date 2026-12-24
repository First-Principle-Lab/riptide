"""Writes src/ui/logo.ts: the word set in Archivo Expanded Black and cut by a passing wave.
Run:  uv run --with fonttools tools/assets/logo.py   (needs .tools/fonts/Archivo-VF.ttf, SIL Open Font Licence)"""
import os
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
f = instantiateVariableFont(TTFont(ROOT + '/.tools/fonts/Archivo-VF.ttf'), {'wdth': 125, 'wght': 860}); gs = f.getGlyphSet(); cm = f.getBestCmap(); cap = f['OS/2'].sCapHeight
H = 150; k = H / cap; x = 0; d = []
for c in 'RIPTIDE':
    p = SVGPathPen(gs, lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')); gs[cm[ord(c)]].draw(TransformPen(p, (k, 0, 0, -k, x, H))); d.append(p.getCommands()); x += gs[cm[ord(c)]].width * k - 9
W = round(x + 5); d = ''.join(d)
wave = lambda y: f'M-20 {y + 6} C{W * .10:.0f} {y - 22} {W * .20:.0f} {y - 24} {W * .33:.0f} {y - 2} S{W * .56:.0f} {y + 24} {W * .70:.0f} {y} S{W * .90:.0f} {y - 22} {W + 20} {y - 6}'
top = wave(98) + f' V-20 H-20Z'; low = wave(106) + f' V{H + 20} H-20Z'
open(ROOT + '/src/ui/logo.ts', 'w').write(f'''// Made by tools/assets/logo.py.
/** The word, standing in the water: a wave passes through the letters and carries the lower part on with it. */
export const LOGO = `<svg viewBox="-4 -4 {W + 22} {H + 12}" role="img" aria-label="Riptide"><defs><clipPath id="lgT"><path d="{top}"/></clipPath><clipPath id="lgL"><path d="{low}"/></clipPath><path id="lgW" d="{d}"/></defs><g fill="currentColor"><g clip-path="url(#lgT)"><use href="#lgW"/></g><g clip-path="url(#lgL)" opacity=".82"><use href="#lgW" x="10"/></g></g></svg>`;
''')
print('logo', W, len(d))

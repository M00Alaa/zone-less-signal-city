"""Builds the responsive WebP screenshots and portrait used by the site.
Usage: python3 scripts/make-shots.py [source_dir]   (default: ../zone-less-assets)
Screenshots: <name>.png (1920x1072) -> public/images/work/<name>-{640,1280,1920}.webp
Portrait:    photo-original.png (square) -> public/images/mohamed-alaa-{480,960}.webp (4:5 crop)
"""
import sys
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent.parent
src = Path(sys.argv[1]) if len(sys.argv) > 1 else root.parent / 'zone-less-assets'
SHOTS = ['vult-system-1', 'vult-site-1', 'vult-site-2', 'mawhoob-1', 'mawhoob-2', 'pure-consulting-1',
         'zamalek-academy-1', 'be-cake-1', 'discoveryast-1', 'amasi-1']
out = root / 'public/images/work'
out.mkdir(parents=True, exist_ok=True)
for name in SHOTS:
    im = Image.open(src / f'{name}.png').convert('RGB')
    for w in (640, 1280, 1920):
        h = round(im.height * w / im.width)
        im.resize((w, h), Image.LANCZOS).save(out / f'{name}-{w}.webp', 'WEBP', quality=78 if w < 1920 else 72, method=6)

photo = Image.open(src / 'photo-original.png').convert('RGB')
side = photo.height
cw = round(side * 4 / 5)
left = (photo.width - cw) // 2
crop = photo.crop((left, 0, left + cw, side))
for w in (480, 960):
    crop.resize((w, round(w * 5 / 4)), Image.LANCZOS).save(root / f'public/images/mohamed-alaa-{w}.webp', 'WEBP', quality=80, method=6)
print('done')

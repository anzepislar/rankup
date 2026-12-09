"""Renders the RankUp shield logo (components/icons.tsx ShieldIcon) into every icon the app needs."""
import os
from PIL import Image, ImageDraw

# Usage: python3 scripts/make-icons.py   (needs Pillow: pip3 install pillow)
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
NAVY = (0x1a, 0x1f, 0x2e, 255)       # colors.background
PRIMARY = (0x5b, 0x6e, 0xf5, 255)    # colors.primary
WHITE = (255, 255, 255, 255)
SS = 4  # supersampling factor for smooth edges

def cubic(p0, p1, p2, p3, n=40):
    return [tuple((1-t)**3*a + 3*(1-t)**2*t*b + 3*(1-t)*t**2*c + t**3*d for a, b, c, d in zip(p0, p1, p2, p3))
            for t in (i / n for i in range(1, n + 1))]

# SHIELD_PATH = 'M12 2L4 5v6c0 5.55 3.84 10.74 8 12 4.16-1.26 8-6.45 8-12V5l-8-3z' (24x24 viewBox)
SHIELD = [(12, 2), (4, 5), (4, 11)]
SHIELD += cubic((4, 11), (4, 16.55), (7.84, 21.74), (12, 23))
SHIELD += cubic((12, 23), (16.16, 21.74), (20, 16.55), (20, 11))
SHIELD += [(20, 5)]
ARROW = [[(12, 15), (12, 8)], [(8, 11), (12, 7), (16, 11)]]  # 'M12 15V8M8 11l4-4 4 4', stroke 1.8, round

def render(size, logo_frac, bg=None, shield=PRIMARY, arrow=WHITE, cut_arrow=False):
    """logo_frac: logo height as a fraction of the icon (the 24-unit viewBox spans 2..23 vertically)."""
    S = size * SS
    img = Image.new('RGBA', (S, S), bg or (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    scale = S * logo_frac / 21          # shield is 21 units tall
    ox = S / 2 - 12 * scale             # centre x = 12
    oy = S / 2 - 12.5 * scale           # centre y = (2 + 23) / 2
    pt = lambda p: (ox + p[0] * scale, oy + p[1] * scale)
    d.polygon([pt(p) for p in SHIELD], fill=shield)
    width = 1.8 * scale
    colour = (0, 0, 0, 0) if cut_arrow else arrow
    for line in ARROW:
        pts = [pt(p) for p in line]
        d.line(pts, fill=colour, width=round(width), joint='curve')
        for x, y in pts:  # round caps
            r = width / 2
            d.ellipse((x - r, y - r, x + r, y + r), fill=colour)
    return img.resize((size, size), Image.LANCZOS)

out = {
    'assets/icon.png':                     render(1024, 0.62, bg=NAVY),            # iOS + default
    'assets/android-icon-foreground.png':  render(512, 0.46),                      # inside the adaptive safe zone
    'assets/android-icon-background.png':  Image.new('RGBA', (512, 512), NAVY),
    'assets/android-icon-monochrome.png':  render(432, 0.46, shield=WHITE, cut_arrow=True),
    'assets/favicon.png':                  render(48, 0.92),
    'public/icons/icon-192.png':           render(192, 0.62, bg=NAVY),
    'public/icons/icon-512.png':           render(512, 0.62, bg=NAVY),
    'public/icons/maskable-512.png':       render(512, 0.50, bg=NAVY),             # inside the 80% maskable safe zone
    'public/icons/apple-touch-icon.png':   render(180, 0.62, bg=NAVY).convert('RGB'),
}
import os
for path, img in out.items():
    full = os.path.join(ROOT, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    if path == 'assets/icon.png':
        img = img.convert('RGB')  # App Store icons must not have transparency
    img.save(full)
    print(path, img.size)

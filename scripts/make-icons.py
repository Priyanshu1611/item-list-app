# Draws the MyDukanBook app icons: an ink tile with a white M over a haldi rule.
# Run: python3 scripts/make-icons.py   (needs Pillow; writes assets/ and web/landing/icons/)
from PIL import Image, ImageDraw, ImageFont
import os
INK, HALDI, PAPER = (22, 32, 43), (242, 183, 5), (244, 245, 242)
FONT = 'node_modules/@expo-google-fonts/mukta/700Bold/Mukta_700Bold.ttf'

def glyph(size, scale, color=(255, 255, 255)):
    """A white M over a haldi rule, like a total underlined in the bill book, centred in a transparent square."""
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    h = size * scale
    font = ImageFont.truetype(FONT, int(h * 1.25))
    bbox = d.textbbox((0, 0), 'M', font=font, anchor='ls')
    tw, th = bbox[2] - bbox[0], -bbox[1]
    rule_h, gap = h * 0.16, h * 0.14
    total_h = th + gap + rule_h
    top = (size - total_h) / 2; base = top + th; x0 = (size - tw) / 2
    d.text((x0 - bbox[0], base), 'M', font=font, fill=color, anchor='ls')
    d.rounded_rectangle([x0, base + gap, x0 + tw, base + gap + rule_h], radius=rule_h * 0.35, fill=HALDI)
    return im

def tile(size, scale, rounded=False):
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    if rounded: d.rounded_rectangle([0, 0, size - 1, size - 1], radius=size * 0.22, fill=INK)
    else: d.rectangle([0, 0, size, size], fill=INK)
    im.alpha_composite(glyph(size, scale))
    return im

os.makedirs('web/landing/icons', exist_ok=True)
tile(1024, 0.42).convert('RGB').save('assets/icon.png')                 # iOS/Android store icon, full bleed
glyph(1024, 0.30).save('assets/adaptive-icon.png')                     # Android foreground, inside the safe zone
tile(1024, 0.42, rounded=True).resize((512, 512), Image.LANCZOS).save('assets/splash-icon.png')
tile(1024, 0.46, rounded=True).resize((48, 48), Image.LANCZOS).save('assets/favicon.png')
for s in (192, 512): tile(1024, 0.42).resize((s, s), Image.LANCZOS).convert('RGB').save(f'web/landing/icons/icon-{s}.png')
tile(1024, 0.32).resize((512, 512), Image.LANCZOS).convert('RGB').save('web/landing/icons/maskable-512.png')
tile(1024, 0.42).resize((180, 180), Image.LANCZOS).convert('RGB').save('web/landing/icons/apple-touch-icon.png')
tile(1024, 0.46, rounded=True).resize((32, 32), Image.LANCZOS).save('web/landing/icons/favicon-32.png')
print('icons written')

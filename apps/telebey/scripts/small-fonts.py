"""Makes the small font files in static/fonts from the full ones. Run it again after changing a font
or the letters below, and keep the unicode-range lines in src/app.css the same as those letters.

    pip install fonttools brotli
    python3 scripts/small-fonts.py
"""
import os
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

FONTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'static', 'fonts')
LATIN = list(range(0x20, 0x7F)) + [ord(c) for c in '\u00a0©«·»×Üãçèéíôü–—‘’“”•…−']
ARABIC = [0x60C, 0x61B, 0x61F, 0x670, *range(0x621, 0x63B), *range(0x640, 0x653), *range(0x660, 0x66D)]
FEATURES = ['calt', 'ccmp', 'curs', 'fina', 'init', 'isol', 'kern', 'liga', 'locl', 'mark', 'medi', 'mkmk', 'rclt', 'rlig', 'rvrn']


def make(full, small, letters, weights=None, name=None):
    font = TTFont(os.path.join(FONTS, full + '.woff2'))
    if weights:
        font = instancer.instantiateVariableFont(font, {'wght': weights})
    options = subset.Options(layout_features=FEATURES, notdef_outline=True, hinting=True)
    cut = subset.Subsetter(options)
    cut.populate(unicodes=letters)
    # nbsp has no variations of its own in some of these fonts, so give the subsetter a freshly read copy
    font.save(tmp := os.path.join(FONTS, 'tmp.ttf'))
    font = TTFont(tmp)
    cut.subset(font)
    if name:  # the licence of Plex asks for another name on a changed copy
        for record in font['name'].names:
            if record.nameID in (1, 3, 4, 6, 16):
                record.string = name.replace(' ', '') if record.nameID == 6 else name
    font.flavor = 'woff2'
    font.save(os.path.join(FONTS, small + '.woff2'))
    os.remove(tmp)
    print(f"{small}: {os.path.getsize(os.path.join(FONTS, small + '.woff2')) / 1000:.0f} KB")


make('Gabarito-latin', 'Gabarito-basic', LATIN)
make('HankenGrotesk-latin', 'HankenGrotesk-basic', LATIN, (400, 900))
make('DMSans-latin', 'DMSans-basic', LATIN, (400, 700))
make('Outfit-latin', 'Outfit-basic', LATIN, 700)
for weight in ('400', '600'):
    make('IBMPlexSansArabic-' + weight, 'TelebeyArabic-' + weight, ARABIC, name='Telebey Arabic')

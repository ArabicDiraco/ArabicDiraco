"""Writes the texts that only the app has to the site, so Admin can change them. Run after changing lib/texts.dart."""
import json
import pathlib
import re

root = pathlib.Path(__file__).resolve().parents[2]
line = re.compile(r"""^\s+(?:(['"])(.+?)\1|(\w+)):\s*(['"])(.*?)\4,?\s*$""", re.M)


def pairs(text):
    # A long text can be on the line after its key.
    text = re.sub(r":\n\s+(['\"])", r": \1", text)
    return {(k or bare).replace("\\'", "'"): v.replace("\\'", "'") for _, k, bare, _, v in line.findall(text)}


dart = (root / "mobile/lib/texts.dart").read_text()
start = dart.index("const arabicTexts = {")
own = pairs(dart[start : dart.index("\n};", start)])
site = {}
for file in [root / "src/lib/i18n/ar.ts", *(root / "src/lib/i18n/ar").glob("*.ts")]:
    site |= pairs(file.read_text())
only = {k: v for k, v in sorted(own.items()) if k not in site}
(root / "src/lib/server/appTexts.json").write_text(json.dumps(only, ensure_ascii=False, indent=2) + "\n")
print(len(own), "texts in the app,", len(only), "only there")

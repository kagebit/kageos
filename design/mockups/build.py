#!/usr/bin/env python3
"""Builds the three static mockups from _body.html, _base.css and each variant's CSS and wallpaper.
Run: python3 build.py   (writes a-consola.html, b-papel.html, c-kagebosi.html next to it)"""
from pathlib import Path

here = Path(__file__).parent
body = (here / "_body.html").read_text(encoding="utf-8")
base = (here / "_base.css").read_text(encoding="utf-8")

KAGE_MARK = '<svg aria-hidden="true"><use href="#kage"/></svg>'
SEAL_MARK = '<span class="seal" lang="ja">影</span>'

HILLS = """<svg class="hills" viewBox="0 0 1440 560" preserveAspectRatio="none" aria-hidden="true">
  <path d="M0 260C180 190 330 170 520 220C700 268 820 190 1010 170C1180 152 1320 210 1440 240V560H0Z" fill="#1A2149"/>
  <path d="M0 360C220 300 420 250 640 300C820 342 980 290 1160 300C1300 308 1380 330 1440 340V560H0Z" fill="#10163A"/>
  <path d="M0 450C260 420 520 400 760 430C1000 460 1220 420 1440 430V560H0Z" fill="#0B0B10"/>
</svg>"""

VARIANTS = {
    "a-consola": {
        "title": "kageOS mockup A · Consola nocturna",
        "mark": KAGE_MARK,
        "wall": f'<div class="wall" aria-hidden="true"><span class="moon"></span>{HILLS}'
                '<svg class="tiny-kage"><use href="#kage"/></svg></div>',
        "phonewall": f'<div class="ph-wall" aria-hidden="true">{HILLS}</div>',
    },
    "b-papel": {
        "title": "kageOS mockup B · Papel y tinta",
        "mark": KAGE_MARK,
        "wall": '<div class="wall" aria-hidden="true"><span class="sun"></span><span class="ground"></span>'
                '<span class="stripe" style="top:76%"></span><span class="stripe" style="top:84%"></span>'
                '<span class="stripe" style="top:93%"></span><svg class="tiny-kage"><use href="#kage"/></svg></div>',
        "phonewall": '<div class="ph-wall" aria-hidden="true"><span class="sun"></span><span class="ground"></span></div>',
    },
    "c-kagebosi": {
        "title": "kageOS mockup C · Kagebōshi",
        "mark": SEAL_MARK,
        "wall": '<div class="wall" aria-hidden="true"><span class="kanji" lang="ja">影</span>'
                '<svg class="kage-shadow"><use href="#kage"/></svg></div>',
        "phonewall": '<div class="ph-wall" aria-hidden="true"><span class="kanji" lang="ja">影</span></div>',
    },
}

for name, v in VARIANTS.items():
    css = (here / f"{name}.css").read_text(encoding="utf-8")
    html_body = (body.replace("{{WALL}}", v["wall"]).replace("{{PHONEWALL}}", v["phonewall"])
                 .replace("{{SYSMARK}}", v["mark"]))
    page = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{v['title']}</title>
<!-- Static mockup, no product code. Fonts: OFL, self-hosted in fonts/ (see FONTS.md). No network requests. -->
<style>
{base}
{css}
</style>
</head>
<body>
{html_body}
</body>
</html>
"""
    (here / f"{name}.html").write_text(page, encoding="utf-8")
    print("wrote", name + ".html")

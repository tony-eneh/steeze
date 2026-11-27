"""Build every Steeze brand asset from source and copy it into the apps.

Outputs:
  brand/logo/*.svg                   master logo files (mark, wordmark, lockups)
  brand/png/*.png                    raster exports for press and app stores
  apps/landing/src/...               favicon, touch icons, manifest icons, og-cover
  apps/admin/src/...                 favicon and logos
  apps/mobile/src/assets/brand/...   favicon and logos for the web build
  apps/mobile/android/.../res/...    launcher icons and splash screens

Requirements: Python 3.10+, Pillow, fontTools, and Google Chrome (or set the
CHROME environment variable to a Chromium-based browser). The wordmark is drawn
from Fraunces and the social card uses Fraunces and Inter; both are downloaded
from the google/fonts repository into brand/.fonts on first run.

Run from anywhere:  python brand/scripts/build_assets.py
"""

from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
import urllib.request
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
BRAND = ROOT / "brand"
FONTS = BRAND / ".fonts"
APPS = ROOT / "apps"

# Brand palette (see brand/BRAND.md).
INDIGO = "#22306B"
INDIGO_DEEP = "#141B3D"
MARIGOLD = "#F2A93B"
LINEN = "#FBF8F3"

FONT_URLS = {
    "Fraunces.ttf": "https://github.com/google/fonts/raw/main/ofl/fraunces/Fraunces%5BSOFT,WONK,opsz,wght%5D.ttf",
    "Inter.ttf": "https://github.com/google/fonts/raw/main/ofl/inter/Inter%5Bopsz,wght%5D.ttf",
}

# The mark: an S drawn as a seam, on a rounded indigo tile. 512 x 512 space.
S_PATH = (
    "M344 170c-12-34-48-52-92-52-52 0-90 26-90 68 0 96 190 54 190 146 "
    "0 44-40 72-96 72-46 0-82-18-96-54"
)
S_STROKE = 58


# --------------------------------------------------------------------------
# Fonts and wordmark


def ensure_fonts() -> None:
    FONTS.mkdir(parents=True, exist_ok=True)
    for name, url in FONT_URLS.items():
        target = FONTS / name
        if not target.exists():
            print(f"downloading {name}")
            urllib.request.urlretrieve(url, target)


def wordmark() -> tuple[str, tuple[float, float, float, float]]:
    """Return the 'steeze' wordmark as SVG path data and its bounds (x, y, w, h)."""
    font = instantiateVariableFont(
        TTFont(FONTS / "Fraunces.ttf"),
        {"wght": 620, "opsz": 144, "SOFT": 50, "WONK": 0},
    )
    cmap = font.getBestCmap()
    glyphs = font.getGlyphSet()
    hmtx = font["hmtx"]
    pen = SVGPathPen(glyphs)
    bounds = BoundsPen(glyphs)
    x = 0
    for ch in "steeze":
        name = cmap[ord(ch)]
        for target in (pen, bounds):
            glyphs[name].draw(TransformPen(target, (1, 0, 0, -1, x, 0)))
        x += hmtx[name][0] - 10  # slight negative tracking
    x0, y0, x1, y1 = bounds.bounds
    return pen.getCommands(), (x0, y0, x1 - x0, y1 - y0)


# --------------------------------------------------------------------------
# SVG builders


def svg(view_box: str, body: str, title: str = "Steeze") -> str:
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view_box}" '
        f'role="img" aria-label="{title}"><title>{title}</title>{body}</svg>\n'
    )


def s_glyph(color: str, stitch: str | None, transform: str = "") -> str:
    t = f' transform="{transform}"' if transform else ""
    body = (
        f'<path d="{S_PATH}" fill="none" stroke="{color}" '
        f'stroke-width="{S_STROKE}" stroke-linecap="round"/>'
    )
    if stitch:
        body += (
            f'<path d="{S_PATH}" fill="none" stroke="{stitch}" stroke-width="6" '
            'stroke-dasharray="18 14" stroke-linecap="round"/>'
        )
    return f"<g{t}>{body}</g>"


def mark_body(tile: str = INDIGO, ink: str = MARIGOLD, stitch: bool = True, shape: str = "tile") -> str:
    if shape == "circle":
        bg = f'<circle cx="256" cy="256" r="256" fill="{tile}"/>'
        glyph = s_glyph(ink, tile if stitch else None, "translate(256 259) scale(.86) translate(-256 -259)")
    else:
        bg = f'<rect width="512" height="512" rx="120" fill="{tile}"/>'
        glyph = s_glyph(ink, tile if stitch else None)
    return bg + glyph


def lockup_body(text_fill: str, wm: str, box: tuple[float, float, float, float]) -> tuple[str, float]:
    wx, wy, ww, wh = box
    scale = 0.6 * 512 / wh
    gap = 120
    tx = 512 + gap - wx * scale
    ty = 256 + (wh * scale) / 2 - (wy + wh) * scale
    body = mark_body() + (
        f'<path fill="{text_fill}" transform="translate({tx:.1f} {ty:.1f}) '
        f'scale({scale:.5f})" d="{wm}"/>'
    )
    return body, 512 + gap + ww * scale


def build_svgs() -> dict[str, str]:
    wm, box = wordmark()
    wx, wy, ww, wh = box
    out: dict[str, str] = {
        "steeze-mark.svg": svg("0 0 512 512", mark_body()),
        "steeze-mark-simple.svg": svg("0 0 512 512", mark_body(stitch=False)),
        "steeze-mark-inverse.svg": svg("0 0 512 512", mark_body(MARIGOLD, INDIGO)),
        "steeze-wordmark.svg": svg(f"{wx:.0f} {wy:.0f} {ww:.0f} {wh:.0f}", f'<path fill="{INDIGO}" d="{wm}"/>'),
        "steeze-wordmark-light.svg": svg(f"{wx:.0f} {wy:.0f} {ww:.0f} {wh:.0f}", f'<path fill="{LINEN}" d="{wm}"/>'),
    }
    for name, fill in (("steeze-logo.svg", INDIGO), ("steeze-logo-light.svg", LINEN)):
        body, width = lockup_body(fill, wm, box)
        out[name] = svg(f"0 0 {width:.0f} 512", body)
    # Small-size favicon: no stitching, which turns to noise below ~32px.
    out["favicon.svg"] = out["steeze-mark-simple.svg"]
    logo_dir = BRAND / "logo"
    logo_dir.mkdir(parents=True, exist_ok=True)
    for name, text in out.items():
        if name != "favicon.svg":
            (logo_dir / name).write_text(text, encoding="utf-8")
    return out


# --------------------------------------------------------------------------
# Rendering through headless Chrome


def chrome() -> str:
    candidates = [
        os.environ.get("CHROME", ""),
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        shutil.which("google-chrome") or "",
        shutil.which("chromium") or "",
    ]
    for c in candidates:
        if c and Path(c).exists():
            return c
    raise SystemExit("Chrome not found; set CHROME to a Chromium-based browser")


def render_html(html: str, out: Path, width: int, height: int) -> None:
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        page = Path(tmp) / "page.html"
        page.write_text(html, encoding="utf-8")
        shot = Path(tmp) / "shot.png"
        subprocess.run(
            [
                chrome(),
                "--headless=new",
                "--disable-gpu",
                "--hide-scrollbars",
                "--default-background-color=00000000",
                "--force-device-scale-factor=1",
                f"--window-size={max(width, 800)},{max(height, 600)}",
                f"--screenshot={shot}",
                page.as_uri(),
            ],
            check=True,
            capture_output=True,
        )
        img = Image.open(shot)
        if img.size != (width, height):
            img = img.crop((0, 0, width, height))
        img.save(out, optimize=True)


def render_svg(svg_text: str, out: Path, width: int, height: int | None = None, background: str = "transparent", padding: float = 0) -> None:
    height = height or width
    pad_x = round(width * padding)
    pad_y = round(height * padding)
    # Chrome enforces a minimum window width, so draw into a fixed box at the
    # top-left instead of centring in the viewport, then crop to the box.
    html = (
        "<!doctype html><html><head><style>html,body{margin:0;background:transparent}"
        f".box{{width:{width}px;height:{height}px;background:{background};"
        "display:flex;align-items:center;justify-content:center}"
        f"svg{{width:{width - 2 * pad_x}px;height:{height - 2 * pad_y}px;display:block}}"
        f"</style></head><body><div class='box'>{svg_text}</div></body></html>"
    )
    render_html(html, out, width, height)


# --------------------------------------------------------------------------
# Asset sets


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def favicon_ico(svgs: dict[str, str], out: Path) -> None:
    with tempfile.TemporaryDirectory() as tmp:
        big = Path(tmp) / "fav.png"
        render_svg(svgs["favicon.svg"], big, 256)
        Image.open(big).save(out, sizes=[(16, 16), (32, 32), (48, 48)])


def web_icons(svgs: dict[str, str], src: Path, assets: Path, ico: bool = True) -> None:
    """Favicon set shared by the three web builds."""
    if ico:
        favicon_ico(svgs, src / "favicon.ico")
    for name in ("favicon.svg", "steeze-mark.svg", "steeze-logo.svg", "steeze-logo-light.svg", "steeze-wordmark.svg"):
        write(assets / name, svgs[name])
    # Touch icon: full-bleed square, iOS rounds the corners itself.
    square = svg("0 0 512 512", f'<rect width="512" height="512" fill="{INDIGO}"/>' + s_glyph(MARIGOLD, INDIGO))
    render_svg(square, assets / "apple-touch-icon.png", 180)
    render_svg(svgs["steeze-mark.svg"], assets / "icon-192.png", 192)
    render_svg(svgs["steeze-mark.svg"], assets / "icon-512.png", 512)
    # Maskable icon: glyph inside the 80% safe zone.
    maskable = svg(
        "0 0 512 512",
        f'<rect width="512" height="512" fill="{INDIGO}"/>'
        + s_glyph(MARIGOLD, INDIGO, "translate(256 259) scale(.72) translate(-256 -259)"),
    )
    render_svg(maskable, assets / "icon-maskable-512.png", 512)


def og_cover(out: Path) -> None:
    hero = (APPS / "landing/src/assets/img/hero-print-duo.webp").as_uri()
    logo = (BRAND / "logo/steeze-logo.svg").as_uri()
    html = f"""<!doctype html><html><head><style>
@font-face{{font-family:Fraunces;src:url('{(FONTS / "Fraunces.ttf").as_uri()}')}}
@font-face{{font-family:Inter;src:url('{(FONTS / "Inter.ttf").as_uri()}')}}
html,body{{margin:0;width:1200px;height:630px;background:{LINEN};overflow:hidden}}
.wrap{{display:grid;grid-template-columns:620px 1fr;height:100%}}
.copy{{padding:64px 0 64px 72px;display:flex;flex-direction:column;justify-content:space-between}}
h1{{font-family:Fraunces;font-variation-settings:'opsz' 144,'SOFT' 50,'wght' 600;font-size:68px;line-height:1.02;color:{INDIGO_DEEP};margin:0;letter-spacing:-.01em}}
h1 em{{font-style:normal;color:{INDIGO};background:linear-gradient(transparent 62%,{MARIGOLD}88 62%)}}
p{{font-family:Inter;font-size:24px;line-height:1.4;color:#4A4A57;margin:20px 0 0;max-width:500px}}
.tags{{font-family:Inter;font-size:18px;font-weight:600;color:{INDIGO};letter-spacing:.02em}}
.art{{position:relative}}
.art .block{{position:absolute;right:0;top:0;width:470px;height:630px;background:{INDIGO}}}
.art .stitch{{position:absolute;left:30px;top:40px;bottom:40px;border-left:4px dashed {MARIGOLD}}}
.art img{{position:absolute;left:70px;top:70px;width:470px;height:490px;object-fit:cover;object-position:50% 40%;border-radius:28px;box-shadow:0 30px 60px rgba(20,27,61,.35)}}
</style></head><body><div class="wrap">
<div class="copy"><img src="{logo}" style="height:56px;align-self:flex-start">
<div><h1>Bespoke fashion, <em>without the gamble.</em></h1>
<p>Order made-to-measure clothing from verified designers. Your payment stays in escrow until you confirm delivery.</p></div>
<div class="tags">Escrow protection &nbsp;·&nbsp; 2-day returns &nbsp;·&nbsp; Verified designers</div></div>
<div class="art"><div class="block"></div><div class="stitch"></div><img src="{hero}"></div>
</div></body></html>"""
    render_html(html, out, 1200, 630)


def android(svgs: dict[str, str]) -> None:
    res = APPS / "mobile/android/app/src/main/res"
    densities = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
    legacy = svg("0 0 512 512", f'<g transform="translate(24 24) scale(.90625)">{mark_body()}</g>')
    round_icon = svg("0 0 512 512", mark_body(shape="circle"))
    # Adaptive foreground: glyph sized to sit inside the 66dp safe circle of the 108dp canvas.
    foreground = svg("0 0 512 512", s_glyph(MARIGOLD, INDIGO, "translate(256 259) scale(.58) translate(-256 -259)"))
    for name, d in densities.items():
        render_svg(legacy, res / f"mipmap-{name}/ic_launcher.png", round(48 * d))
        render_svg(round_icon, res / f"mipmap-{name}/ic_launcher_round.png", round(48 * d))
        render_svg(foreground, res / f"mipmap-{name}/ic_launcher_foreground.png", round(108 * d))
    write(
        res / "values/ic_launcher_background.xml",
        '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
        f'    <color name="ic_launcher_background">{INDIGO}</color>\n</resources>\n',
    )
    # The default Capacitor vector foreground would win on API 24-25; point it at the brand glyph instead.
    v24 = res / "drawable-v24/ic_launcher_foreground.xml"
    if v24.exists():
        v24.unlink()
    write(
        res / "drawable/ic_launcher_background.xml",
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">\n'
        f'    <solid android:color="{INDIGO}" />\n</shape>\n',
    )
    # Splash screens: linen field, centred mark over the wordmark.
    wm = svgs["steeze-wordmark.svg"]
    for f in sorted(res.glob("drawable*/splash.png")):
        w, h = Image.open(f).size
        short = min(w, h)
        html = (
            "<!doctype html><html><head><style>html,body{margin:0}"
            f"body{{width:{w}px;height:{h}px;background:{LINEN};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:{short * 0.06:.0f}px}}"
            f".m svg{{width:{short * 0.26:.0f}px;height:{short * 0.26:.0f}px;display:block}}"
            f".w svg{{height:{short * 0.075:.0f}px;width:auto;display:block}}"
            f"</style></head><body><div class='m'>{svgs['steeze-mark.svg']}</div><div class='w'>{wm}</div></body></html>"
        )
        render_html(html, f, w, h)


MATERIAL_SWAPS = {
    # deeppurple-amber: primary (deep purple) -> indigo
    "deeppurple-amber.css": {
        "#673ab7": "#22306b", "#9575cd": "#a2acd9", "#5e35b1": "#2e3f87", "#311b92": "#141b3d",
        "rgba(103, 58, 183,": "rgba(34, 48, 107,",
        # accent (amber) -> marigold
        "#ffd740": "#f2a93b", "#ffd54f": "#f5bb5e", "#ffb300": "#d88b16", "#ff6f00": "#b06e0f",
        "rgba(255, 215, 64,": "rgba(242, 169, 59,",
    },
    # indigo-pink: primary (indigo) -> indigo, accent (pink) -> marigold
    "indigo-pink.css": {
        "#3f51b5": "#22306b", "#7986cb": "#a2acd9", "#3949ab": "#2e3f87", "#1a237e": "#141b3d",
        "rgba(63, 81, 181,": "rgba(34, 48, 107,",
        "#ff4081": "#f2a93b", "#f06292": "#f5bb5e", "#d81b60": "#d88b16", "#880e4f": "#8a5612",
        "rgba(255, 64, 129,": "rgba(242, 169, 59,",
    },
}
WARN_SWAPS = {
    "#f44336": "#a8432b", "#e57373": "#e39c86", "#e53935": "#a8432b", "#b71c1c": "#8a3624",
    "rgba(244, 67, 54,": "rgba(168, 67, 43,",
    "#fafafa": "#fbf8f3",  # app background -> linen
}


def material_theme(prebuilt: str, out: Path) -> None:
    """Recolour an Angular Material prebuilt theme with the brand palette.

    The SCSS theming API (mat.define-palette) cannot resolve @material/* from
    pnpm's store layout, so the prebuilt CSS is recoloured instead.
    """
    matches = sorted(ROOT.glob(f"node_modules/.pnpm/@angular+material@*/node_modules/@angular/material/prebuilt-themes/{prebuilt}"))
    if not matches:
        print(f"skipping {out.name}: @angular/material not installed")
        return
    css = matches[-1].read_text(encoding="utf-8")
    for old, new in {**MATERIAL_SWAPS[prebuilt], **WARN_SWAPS}.items():
        css = css.replace(old, new).replace(old.upper(), new)
    header = (
        f"/* Generated by brand/scripts/build_assets.py from @angular/material's {prebuilt}\n"
        "   with Steeze colours (indigo primary, marigold accent, clay warn). Do not edit. */\n"
    )
    write(out, header + css)


def main() -> None:
    ensure_fonts()
    svgs = build_svgs()

    png = BRAND / "png"
    render_svg(svgs["steeze-mark.svg"], png / "steeze-mark-1024.png", 1024)
    render_svg(svgs["steeze-logo.svg"], png / "steeze-logo-1600.png", 1600, 384, background=LINEN, padding=0.08)
    render_svg(svgs["steeze-logo-light.svg"], png / "steeze-logo-light-1600.png", 1600, 384, background=INDIGO_DEEP, padding=0.08)

    web_icons(svgs, APPS / "landing/src", APPS / "landing/src/assets/brand")
    web_icons(svgs, APPS / "admin/src", APPS / "admin/src/assets/brand")
    web_icons(svgs, APPS / "mobile/src", APPS / "mobile/src/assets/brand", ico=False)
    og_cover(APPS / "landing/src/assets/og-cover.png")
    android(svgs)
    material_theme("deeppurple-amber.css", APPS / "admin/src/theme/steeze-material.css")
    material_theme("indigo-pink.css", APPS / "mobile/src/theme/steeze-material.css")
    print("brand assets written")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Check and package the Soluma Sunrise theme for Bulwark Webmail.

    python3 scripts/soluma-sunrise.py            # check, then write dist/soluma-sunrise.zip
    python3 scripts/soluma-sunrise.py --check    # check only

The images (preview.svg, banner.png, icon.png) are committed. A full run redraws them from Soluma's brand folder
(the mark and the app icon), read from a sibling checkout at ../design-kit/dist/soluma/ or --brand DIR; without one
it keeps the committed images, and writes an image only when its content changes. --check never writes them.

The ZIP is byte-reproducible: two builds of the same files give the same sha256 (write_zip), which
themes/soluma-sunrise/release.json records as zip.sha256 and CI checks (scripts/test_soluma_sunrise.py and
.github/workflows/soluma-sunrise.yml).

The checks mirror what Bulwark 1.21 does to a theme at install time (lib/extension-package.ts,
lib/theme-compiler.ts, lib/theme-loader.ts), so a clean run here means nothing is stripped there:

- manifest.json has the required fields and valid Theme API v2 fields;
- every token key and value passes the compiler's safety test;
- neither stylesheet contains a pattern Bulwark removes (@import, url(), image-set(), ...);
- theme.css holds only :root and .dark rules (plus @keyframes, @font-face, @media, @supports);
- skin.css stays under 256 KB and theme + skin fit the 200 000 character pre-paint cache;
- the colour pairs the theme sets meet WCAG 2 (4.5 : 1 for text, 3 : 1 for marks and edges).

It also writes:

- preview.svg, the picture on the theme's card in Settings > Appearance (Bulwark reads the
  manifest's "preview" from the ZIP), and banner.png, the extension directory's 16:9 banner: one
  drawing (draw()) of the webmail as Sunrise draws it, from the manifest's own tokens, light on the
  left and dark on the right of a soft-edged diagonal, with the mark taken from the design kit's logo/soluma-mark-color.svg.
  The preview shows a 1120x700 window at 640x400, the banner the same window 630 tall at 1280x720,
  edge to edge. banner.png is build/banner.svg rendered by resvg (0.45.1 drew 1.12.8's), which only
  the extension directory reads;
- icon.png (the brand folder's app icon), which only the extension directory reads;
- build/compiled.css: the stylesheet Bulwark compiles from the manifest, with theme.css
  appended. For reading and for previews; not part of the ZIP.
"""
from __future__ import annotations

import json
import math
import re
import shutil
import struct
import subprocess
import sys
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent  # the repo root
SRC = HERE / "themes" / "soluma-sunrise"
OUT_ZIP = HERE / "dist" / "soluma-sunrise.zip"
BUILD = SRC / "build"

# lib/plugin-types.ts: DISALLOWED_CSS_PATTERNS
DISALLOWED = [
    r"@import\b",
    r"url\s*\(\s*(?!['\"]?\s*#)",
    r"image-set\s*\(",
    r"\bimage\s*\(",
    r"\bsrc\s*\(",
    r"expression\s*\(",
    r"javascript\s*:",
    r"-moz-binding",
    r"behavior\s*:",
]
MAX_THEME_ZIP = 2 * 1024 * 1024
MAX_SKIN_BYTES = 256 * 1024
THEME_CACHE_MAX = 200_000
BANNER_SIZE = (1280, 720)  # the extension directory's listing banner, 16:9
ZIP_FILES = ["manifest.json", "theme.css", "skin.css", "preview.svg"]
def _brand() -> Path:
    """The design kit's built Soluma folder: --brand DIR, else a sibling design-kit checkout."""
    if "--brand" in sys.argv:
        return Path(sys.argv[sys.argv.index("--brand") + 1]).expanduser().resolve()
    return HERE.parent / "design-kit" / "dist" / "soluma"


BRAND = _brand()

errors: list[str] = []
notes: list[str] = []


def strip_comments(css: str) -> str:
    return re.sub(r"/\*.*?\*/", "", css, flags=re.S)


# ---------- manifest -> CSS, as lib/theme-compiler.ts does it ----------

SAFE_KEY = re.compile(r"^(--)?[a-z][a-z0-9-]*$")
NAMESPACES = ("color-", "font-", "radius-", "density-")
DENSITY = {
    "compact": {"row-height": "28px", "control-height": "28px", "spacing-1": "2px", "spacing-2": "4px", "spacing-3": "6px"},
    "normal": {"row-height": "36px", "control-height": "32px", "spacing-1": "4px", "spacing-2": "8px", "spacing-3": "12px"},
    "touch": {"row-height": "44px", "control-height": "40px", "spacing-1": "6px", "spacing-2": "12px", "spacing-3": "18px"},
}
PRINT_VARS = {
    "fontFamily": "--print-font-family", "headingFontFamily": "--print-heading-font-family",
    "textColor": "--print-text-color", "headingColor": "--print-heading-color",
    "ruleColor": "--print-rule-color", "pageMargin": "--print-page-margin",
}
TYPO_VARS = {"fontSans": "--font-sans", "fontMono": "--font-mono", "fontDisplay": "--font-display", "baseFontSize": "--font-size-base"}


def token_name(key: str) -> str:
    if key.startswith("--"):
        return key
    if key.startswith(NAMESPACES):
        return f"--{key}"
    return f"--color-{key}"


def safe_value(value: str) -> bool:
    if re.search(r"[{}<>;\\]", value):
        return False
    return not re.search(r"url\s*\(|image-set\s*\(|expression\s*\(|-moz-binding|javascript\s*:", value, re.I)


def emit_tokens(tokens: dict[str, str], where: str) -> list[str]:
    lines = []
    for key, value in tokens.items():
        if not SAFE_KEY.match(key):
            errors.append(f"manifest tokens.{where}.{key}: key must match [a-z0-9-]")
        elif not isinstance(value, str) or not safe_value(value):
            errors.append(f"manifest tokens.{where}.{key}: value would be dropped as unsafe")
        else:
            lines.append(f"  {token_name(key)}: {value.strip()};")
    return lines


def compile_manifest(m: dict) -> str:
    tokens = m.get("tokens", {})
    root = emit_tokens(tokens.get("common", {}), "common") + emit_tokens(tokens.get("light", {}), "light")
    for k, v in m.get("radii", {}).items():
        root.append(f"  --radius-{k}: {v};")
    for k, name in TYPO_VARS.items():
        if k in m.get("typography", {}):
            value = m["typography"][k]
            if not safe_value(value):
                errors.append(f"manifest typography.{k}: value would be dropped as unsafe")
            root.append(f"  {name}: {value};")
    for k, name in PRINT_VARS.items():
        if k in m.get("print", {}):
            root.append(f"  {name}: {m['print'][k]};")
    for k, v in DENSITY.get(m.get("density", ""), {}).items():
        root.append(f"  --density-{k}: {v};")
    dark = emit_tokens(tokens.get("common", {}), "common") + emit_tokens(tokens.get("dark", {}), "dark")
    return ":root {\n" + "\n".join(root) + "\n}\n\n.dark {\n" + "\n".join(dark) + "\n}\n"


def check_manifest(m: dict) -> None:
    for key in ("id", "name", "version", "author", "description", "type"):
        if not isinstance(m.get(key), str) or not m[key].strip():
            errors.append(f'manifest: missing or invalid "{key}"')
    if not re.match(r"^[a-z0-9][a-z0-9-]*[a-z0-9]$", m.get("id", "")):
        errors.append("manifest: id must be lowercase letters, digits and hyphens")
    if m.get("type") != "theme":
        errors.append('manifest: type must be "theme"')
    if not re.match(r"^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$", m.get("version", "")):
        errors.append("manifest: version must be semver")
    if "minAppVersion" in m and not re.match(r"^\d+\.\d+\.\d+", m["minAppVersion"]):
        errors.append("manifest: minAppVersion must look like 1.2.3")
    variants = m.get("variants")
    if not variants or any(v not in ("light", "dark") for v in variants):
        errors.append('manifest: variants must be "light" and/or "dark"')
    if m.get("apiVersion") not in (None, 1, 2):
        errors.append("manifest: apiVersion must be 1 or 2")
    if m.get("density") not in (None, "compact", "normal", "touch"):
        errors.append("manifest: density must be compact, normal or touch")


# ---------- stylesheets ----------

def check_patterns(css: str, label: str) -> None:
    text = strip_comments(css)
    for pattern in DISALLOWED:
        for match in re.finditer(pattern, text, re.I):
            line = text.count("\n", 0, match.start()) + 1
            errors.append(f"{label}: Bulwark removes /{pattern}/ (near line {line} of the comment-free text: {text[match.start():match.start() + 40]!r})")
    if "\\" in text:
        notes.append(f"{label}: contains CSS escapes; Bulwark resolves them before checking")
    if text.count("{") != text.count("}") or text.count("(") != text.count(")"):
        errors.append(f"{label}: unbalanced brackets, Bulwark would drop the whole sheet")


def top_level_rules(css: str) -> list[tuple[str, str]]:
    """(prelude, body) for each rule at the top level of a comment-free sheet."""
    rules, depth, start, prelude = [], 0, 0, ""
    for i, ch in enumerate(css):
        if ch == "{":
            if depth == 0:
                prelude, start = css[start:i].strip(), i + 1
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                rules.append((prelude, css[start:i]))
                start = i + 1
    return rules


def check_theme_selectors(css: str, label: str = "theme.css") -> None:
    for prelude, body in top_level_rules(strip_comments(css)):
        if re.match(r"^@(-webkit-)?keyframes\b|^@font-face\b", prelude, re.I):
            continue
        if re.match(r"^@(media|supports)\b", prelude, re.I):
            check_theme_selectors(body, f"{label} {prelude}")
            continue
        selectors = [s.strip() for s in prelude.split(",")]
        if not all(s in (":root", ".dark") for s in selectors) or "{" in body:
            errors.append(f'{label}: Bulwark removes the rule for "{prelude[:60]}" (only :root and .dark are kept)')


# ---------- contrast ----------

def luminance(hex_colour: str) -> float:
    h = hex_colour.lstrip("#")
    channels = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels]
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]


def contrast(a: str, b: str) -> float:
    la, lb = sorted((luminance(a), luminance(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


TEXT, MARK = 4.5, 3.0
# (foreground token, background token, needs)
PAIRS = [
    ("foreground", "background", TEXT), ("foreground", "secondary", TEXT), ("foreground", "muted", TEXT),
    ("foreground", "card", TEXT), ("muted-foreground", "background", TEXT), ("muted-foreground", "secondary", TEXT),
    ("muted-foreground", "muted", TEXT), ("muted-foreground", "card", TEXT), ("muted-foreground", "popover", TEXT),
    ("muted-foreground", "accent", TEXT),
    ("primary-foreground", "primary", TEXT), ("secondary-foreground", "secondary", TEXT),
    ("accent-foreground", "accent", TEXT), ("popover-foreground", "popover", TEXT),
    ("destructive-foreground", "destructive", TEXT), ("success-foreground", "success", TEXT),
    ("warning-foreground", "warning", TEXT), ("info-foreground", "info", TEXT),
    ("note-foreground", "note", TEXT), ("selection-foreground", "selection", TEXT),
    ("muted-foreground", "selection", TEXT), ("sidebar-foreground", "sidebar", TEXT),
    ("sidebar-accent-foreground", "sidebar-accent", TEXT),
    ("primary", "background", TEXT), ("destructive", "background", TEXT), ("success", "background", TEXT),
    ("warning", "background", TEXT), ("info", "background", TEXT),
    ("ring", "background", MARK), ("ring", "secondary", MARK), ("input", "background", MARK), ("input", "card", MARK),
    ("unread", "background", MARK), ("unread", "selection", MARK),
]


def check_contrast(m: dict) -> None:
    for variant in m["variants"]:
        t = m["tokens"][variant]
        worst = None
        for fg, bg, needs in PAIRS:
            if not (t.get(fg, "").startswith("#") and t.get(bg, "").startswith("#")):
                continue
            ratio = contrast(t[fg], t[bg])
            if ratio < needs:
                errors.append(f"contrast {variant}: {fg} {t[fg]} on {bg} {t[bg]} is {ratio:.2f} : 1, needs {needs}")
            if worst is None or ratio / needs < worst[0]:
                worst = (ratio / needs, f"{fg} on {bg} {ratio:.2f} : 1 (needs {needs})")
        if worst:
            notes.append(f"contrast {variant}: tightest pair is {worst[1]}")


# ---------- the card Bulwark paints ----------

def card_colours(css: str, selector: str) -> dict[str, str]:
    """What Settings > Appearance reads for the theme's card (components/settings/themes-settings.tsx):
    the first block for the selector, and in it the first value of each token."""
    block = re.search(selector + r"\s*\{([\s\S]*?)\}", css)
    out = {}
    for name in ("background", "sidebar", "card", "primary", "primary-foreground", "foreground", "muted-foreground", "border"):
        found = re.search(rf"--color-{name}\s*:\s*([^;]+);", block.group(1)) if block else None
        out[name] = found.group(1).strip() if found else "(default)"
    return out


# ---------- preview ----------

def mark_paths() -> str:
    """The three steps and their gradients, as drawn in the brand kit's own file."""
    svg = (BRAND / "logo" / "soluma-mark-color.svg").read_text()
    defs = re.search(r"<defs>(.*?)</defs>", svg, re.S).group(1)
    paths = "".join(re.findall(r"<path[^>]*/>", svg))
    return defs, paths


# The app as the theme draws it, at a window of WINDOW_W x h app pixels. Columns, colours and parts follow the live
# Sunrise webmail (Mail, nothing open: soluma.20, 2026-12-12): the dark rail with its apps and Mail's count, the folder
# pane (Folders, Shared, Tags), the message list with its unread dots and Compose, the empty reading pane and its dawn
# glow. An abstract mock: bars, dots and line glyphs, no words. Light on the left, dark on the right of a soft-edged diagonal.
WINDOW_W = 1120
PREVIEW_H, BANNER_H = 700, 630  # 640x400 (16:10) and 1280x720 (16:9): the same window, shorter for the banner
RAIL, PANE, LIST = 56, 312, 696  # where the folder pane, the message list and the reading pane start
BLEND = 40  # app pixels over which the diagonal's edge fades: tight, so it reads as a soft edge, never a grey wash
TAGS = ["#EF4444", "#F97316", "#EAB308", "#22C55E", "#3B82F6", "#A855F7", "#EC4899"]  # Bulwark's tag colours

# Line glyphs on a 20 px box, drawn here (not an icon set's paths).
GLYPHS = {
    "mail": '<rect x="2" y="4" width="16" height="12" rx="2"/><path d="M2.5 5.5 10 11l7.5-5.5"/>',
    "calendar": '<rect x="2.5" y="3.5" width="15" height="14" rx="2"/><path d="M2.5 8h15M7 2v3M13 2v3"/>',
    "people": '<circle cx="8" cy="7" r="3"/><path d="M2.5 17c0-3 2.5-5 5.5-5s5.5 2 5.5 5M13.5 4.2a3 3 0 0 1 0 5.6M15.5 12.4c1.3.7 2 2.3 2 4.6"/>',
    "folder": '<path d="M2.5 6V15a1.5 1.5 0 0 0 1.5 1.5h12A1.5 1.5 0 0 0 17.5 15V7.5A1.5 1.5 0 0 0 16 6H9.5L8 4H4A1.5 1.5 0 0 0 2.5 5.5Z"/>',
    "pen": '<path d="M12.5 4.5l3 3L7 16H4v-3ZM3 18.5h14"/>',
    "search": '<circle cx="9" cy="9" r="5.5"/><path d="M13 13l4.5 4.5"/>',
    "chat": '<path d="M3 4.5A1.5 1.5 0 0 1 4.5 3h11A1.5 1.5 0 0 1 17 4.5v8a1.5 1.5 0 0 1-1.5 1.5H8l-4 3.5V14.5Z"/>',
    "video": '<rect x="2" y="5" width="11" height="10" rx="2"/><path d="M13 9l5-3v8l-5-3"/>',
    "link": '<rect x="2" y="6.5" width="9" height="7" rx="3.5"/><rect x="9" y="6.5" width="9" height="7" rx="3.5"/>',
    "hash": '<path d="M4 7.5h12M4 12.5h12M8.5 3 7 17M13 3l-1.5 14"/>',
    "bell": '<path d="M5 13.5V9a5 5 0 0 1 10 0v4.5l1.5 1.5h-13ZM8.5 17.5h3"/>',
    "gear": '<circle cx="10" cy="10" r="2.5"/><circle cx="10" cy="10" r="6.5" stroke-dasharray="3 2.1"/>',
    "keys": '<rect x="2" y="4.5" width="16" height="11" rx="2"/><path d="M5.5 8h1M9.5 8h1M13.5 8h1M6.5 12h7"/>',
    "inbox": '<path d="M2.5 11.5 5 4h10l2.5 7.5V16H2.5ZM2.5 11.5h4l1 2h5l1-2h4"/>',
    "file": '<path d="M5 2.5h6.5L15 6v11.5H5ZM11.5 2.5V6H15"/>',
    "clock": '<rect x="2.5" y="3.5" width="15" height="14" rx="2"/><path d="M2.5 8h15M10 10.5V13h2"/>',
    "send": '<path d="M17.5 2.5 2.5 9l6 2.5 2.5 6Z"/>',
    "ban": '<circle cx="10" cy="10" r="7"/><path d="M5 5l10 10"/>',
    "trash": '<path d="M3 5.5h14M8 5.5V3.5h4v2M5 5.5l1 11.5h8l1-11.5"/>',
    "filter": '<path d="M3 4h14l-5.5 6.5V16l-3-1.5v-4Z"/>',
    "chevrons": '<path d="M10 5 5 10l5 5M15 5l-5 5 5 5"/>',
    "down": '<path d="M5.5 8 10 12.5 14.5 8"/>',
}


def glyph(name: str, x: float, y: float, colour: str, size: float = 20, width: float = 1.6) -> str:
    s = size / 20
    return (f'<g transform="translate({x} {y}) scale({s:g})" fill="none" stroke="{colour}" stroke-width="{width / s:g}"'
            f' stroke-linecap="round" stroke-linejoin="round">{GLYPHS[name]}</g>')


def bar(x: float, y: float, w: float, h: float, fill: str, opacity: float = 1) -> str:
    op = "" if opacity == 1 else f' opacity="{opacity:g}"'
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{h / 2:g}" fill="{fill}"{op}/>'


def mock(t: dict[str, str], v: str, h: int, rail: str, lit: str, read: str) -> str:
    """One variant (v: light or dark) of the app, WINDOW_W x h, drawn from the theme's tokens."""
    W = WINDOW_W
    bg, fg, muted, border, card = t["background"], t["foreground"], t["muted-foreground"], t["border"], t["card"]
    out = [f'<rect width="{W}" height="{h}" fill="{bg}"/>']

    # Reading pane: nothing open, the dawn glow at its foot (skin.css: 120% 60% at 50% 118%)
    cx = (LIST + W) / 2
    out.append(f'<g id="{v}-reading">')
    out.append(f'<rect id="{v}-glow" x="{LIST}" width="{W - LIST}" height="{h}" fill="url(#dawn-{v})"/>')
    cy = round(h * .34)
    if v == "light":
        out.append(f'<circle cx="{cx}" cy="{cy + 3}" r="41" fill="#202125" opacity=".06"/>')
    out.append(f'<circle cx="{cx}" cy="{cy}" r="40" fill="{card}"/>')
    out.append(glyph("mail", cx - 16, cy - 16, muted, size=32, width=2))
    out.append(bar(cx - 108, cy + 66, 216, 14, fg))
    out.append(bar(cx - 128, cy + 96, 256, 7, muted, .9) + bar(cx - 24, cy + 112, 48, 7, muted, .9))
    out.append('</g>')

    # Message list
    out.append(f'<g id="{v}-list">')
    out.append(f'<rect x="{PANE + 16}" y="16" width="16" height="16" rx="3.5" fill="none" stroke="{muted}" stroke-width="1.5"/>')
    out.append(f'<rect x="{PANE + 40.5}" y="8.5" width="303" height="31" rx="8" fill="{card}" stroke="{t["input"]}"/>')
    out.append(glyph("search", PANE + 50, 16, fg, size=16) + bar(PANE + 72, 21, 80, 6, muted, .8))
    out.append(f'<rect x="{PANE + 288.5}" y="16.5" width="18" height="15" rx="3" fill="none" stroke="{border}"/>')
    out.append(glyph("filter", PANE + 318, 16, fg, size=16))
    out.append("".join(f'<circle cx="{PANE + 359}" cy="{18 + i * 6}" r="1.5" fill="{fg}"/>' for i in range(3)))
    out.append(f'<rect x="{PANE}" y="47.5" width="{LIST - PANE}" height="1" fill="{border}"/>')
    avatars = [t["chart-1"], t["chart-5"], t["chart-3"], t["chart-2"], t["chart-4"], t["chart-5"], t["chart-1"], t["chart-3"]]
    senders, subjects = [112, 92, 128, 84, 104, 120, 96, 110], [262, 228, 250, 274, 236, 258, 244, 230]
    y, i = 48, 0
    while y < h:
        unread = i in (0, 2, 3, 5)
        if not unread:
            out.append(f'<rect x="{PANE}" y="{y}" width="{LIST - PANE}" height="88" fill="{read}"/>')
        else:
            out.append(f'<circle cx="{PANE + 6}" cy="{y + 26}" r="3" fill="{t["unread"]}"/>')
        out.append(f'<circle cx="{PANE + 27}" cy="{y + 26}" r="14" fill="{avatars[i % 8]}"/>')
        out.append(bar(PANE + 52, y + 13, senders[i % 8], 8, fg, 1 if unread else .78))
        out.append(bar(LIST - 13 - 34, y + 14, 34, 6, fg if unread else muted, .85))
        out.append(bar(PANE + 52, y + 32, subjects[i % 8], 7, fg, .95 if unread else .7))
        out.append(bar(PANE + 52, y + 49, 300 - 14 * (i % 3), 6, muted, .85) + bar(PANE + 52, y + 64, 212 + 22 * (i % 4), 6, muted, .85))
        out.append(f'<rect x="{PANE}" y="{y + 87.5}" width="{LIST - PANE}" height="1" fill="{border}"/>')
        y, i = y + 88, i + 1
    out.append('</g>')
    out.append(f'<g id="{v}-compose"><rect x="{LIST - 140}" y="{h - 64}" width="124" height="48" rx="24" fill="url(#step2)"/>'
               + glyph("pen", LIST - 122, h - 50, "#202125", size=20, width=1.8) + bar(LIST - 94, h - 43, 58, 7, "#202125") + '</g>')
    out.append(f'<rect x="{LIST - .5}" width="1" height="{h}" fill="{border}"/>')

    # Folder pane: Folders, Shared, Tags
    out.append(f'<rect x="{RAIL}" width="{PANE - RAIL}" height="{h}" fill="{t["secondary"]}"/>')
    out.append(f'<rect x="{PANE - .5}" width="1" height="{h}" fill="{t["sidebar-border"]}"/>')
    out.append(glyph("chevrons", RAIL + 12, 16, muted, size=16))
    out.append(f'<circle cx="{RAIL + 56}" cy="24" r="12" fill="{t["chart-5"]}"/>')
    out.append(bar(RAIL + 76, 15, 124, 8, fg) + bar(RAIL + 76, 29, 92, 5, muted, .9))
    out.append(glyph("down", RAIL + 224, 16, muted, size=16))
    out.append(f'<rect x="{RAIL}" y="47.5" width="{PANE - RAIL}" height="1" fill="{t["sidebar-border"]}"/>')
    y = 56

    def section(name: str, rows: list) -> None:
        nonlocal y
        out.append(f'<g id="{v}-{name}">')
        out.append(bar(RAIL + 12, y + 9, [40, 38, 26][["folders", "shared", "tags"].index(name)], 5, muted))
        y += 22
        for icon, colour, w, count, on in rows:
            if on:
                out.append(f'<rect x="{RAIL}" y="{y}" width="{PANE - RAIL}" height="28" fill="{lit}"/>'
                           f'<rect x="{RAIL}" y="{y}" width="3" height="28" fill="url(#rise)"/>')
            if icon == "tag":
                out.append(f'<path d="M{RAIL + 14} {y + 9.5}a1.5 1.5 0 0 1 1.5-1.5h6.5l5 6-5 6h-6.5a1.5 1.5 0 0 1-1.5-1.5Z"'
                           f' transform="rotate(45 {RAIL + 20} {y + 14})" fill="{colour}"/>')
            else:
                out.append(glyph(icon, RAIL + 13, y + 6, colour, size=16))
            out.append(bar(RAIL + 36, y + 11, w, 6, fg, 1 if on else .82))
            if count:  # Inbox's "unread / all", Sent's one number
                out.append(bar(PANE - 12 - count, y + 11, count, 6, muted, .9))
                if on:
                    out.append(bar(PANE - 12 - count - 26, y + 11, 18, 6, fg))
            y += 28
        y += 8
        out.append('</g>')

    blue = t["info"]
    section("folders", [("inbox", t["chart-1"], 36, 16, True), ("file", blue, 34, 0, False), ("clock", blue, 52, 0, False),
                        ("send", blue, 26, 8, False), ("ban", t["destructive"], 28, 0, False), ("trash", blue, 32, 0, False)])
    section("shared", [("people", blue, 58, 0, False), ("folder", blue, 44, 0, False)])
    section("tags", [("tag", c, w, 0, False) for c, w in zip(TAGS, [22, 40, 36, 34, 26, 40, 26])])

    # Rail: dark in both variants, Mail's count on its icon
    out.append(f'<g id="{v}-rail"><rect width="{RAIL}" height="{h}" fill="{rail}"/>')
    out.append(f'<svg x="12" y="12" width="32" height="24.06" viewBox="0 0 500 376">{MARK[1]}</svg>')
    apps = ["mail", "calendar", "people", "folder", "pen", "search", "chat", "video", "link", "hash"]
    for i, name in enumerate(apps):
        y = 78 + i * 44
        if y > h - 240:  # the apps stop clear of the bell
            break
        out.append(glyph(name, 18, y, "#F6F0E6" if i == 0 else "#A8A39A", size=20, width=1.7))
    out.append(f'<g id="{v}-rail-badge"><rect x="{RAIL - 25}" y="68" width="19" height="15" rx="7.5" fill="url(#step2)"/>'
               + bar(RAIL - 20, 73.5, 9, 4, "#202125") + '</g>')
    for name, y in (("bell", h - 196), ("gear", h - 148)):
        out.append(glyph(name, 18, y, "#A8A39A", size=20, width=1.7))
    out.append(f'<rect x="12" y="{h - 108.5}" width="32" height="1" fill="#F6F0E6" opacity=".14"/>')
    out.append(glyph("keys", 18, h - 90, "#A8A39A", size=20, width=1.7))
    out.append(f'<circle cx="28" cy="{h - 32}" r="16" fill="#3B6FE0"/></g>')
    return "".join(out)


MARK = ("", "")


def draw(m: dict, h: int, width: int) -> str:
    """The theme's picture: the app at WINDOW_W x h, light and dark, shown `width` px wide."""
    global MARK
    MARK = mark_paths()
    light, dark = m["tokens"]["light"], m["tokens"]["dark"]
    # Light meets dark on a diagonal through the message list with a soft edge: a mask on the dark app, eased (smoothstep)
    # over BLEND app pixels across the diagonal (top at 58 % of the width, leaning 1 in 5), its middle on the line.
    # White with a rising opacity, so the mask is the same in any renderer's colour space.
    cx, cy, lean = WINDOW_W * .58 - h * .1, h / 2, math.atan(.2)
    dx, dy = BLEND / 2 * math.cos(lean), BLEND / 2 * math.sin(lean)
    ease = "".join(f'<stop offset="{i / 8:g}" stop-color="#FFFFFF" stop-opacity="{(i / 8) ** 2 * (3 - i / 4):.3g}"/>'
                   for i in range(9))
    fade = (f'<linearGradient id="fade" gradientUnits="userSpaceOnUse" x1="{cx - dx:.1f}" y1="{cy - dy:.1f}"'
            f' x2="{cx + dx:.1f}" y2="{cy + dy:.1f}">{ease}</linearGradient>')
    glow = ('<radialGradient id="dawn-{v}" cx=".5" cy="1.18" r=".6" gradientTransform="translate(.5 1.18) scale(2 1) translate(-.5 -1.18)">'
            '<stop offset="0" stop-color="{a}" stop-opacity="{ao}"/><stop offset=".34" stop-color="{b}" stop-opacity="{bo}"/>'
            '<stop offset=".58" stop-color="#F03D6E" stop-opacity="{co}"/><stop offset=".78" stop-color="#F03D6E" stop-opacity="0"/></radialGradient>')
    defs = (
        MARK[0]
        + '<linearGradient id="rise" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#F03D6E"/><stop offset=".36" stop-color="#FF6A45"/><stop offset=".7" stop-color="#FFA640"/><stop offset="1" stop-color="#FFD873"/></linearGradient>'
        + '<linearGradient id="step2" x1="0" x2="1"><stop offset="0" stop-color="#FF6A45"/><stop offset="1" stop-color="#FFA640"/></linearGradient>'
        + glow.format(v="light", a="#FFD873", ao=".3", b="#FFA640", bo=".14", co=".09")  # skin.css --sol-dawn-*, light
        + glow.format(v="dark", a="#FFA640", ao=".12", b="#FF6A45", bo=".11", co=".13")  # and dark
        + fade
        + f'<mask id="night" maskUnits="userSpaceOnUse" x="0" y="0" width="{WINDOW_W}" height="{h}">'
        + f'<rect width="{WINDOW_W}" height="{h}" fill="url(#fade)"/></mask>'
    )
    height = round(width * h / WINDOW_W)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {WINDOW_W} {h}" width="{width}" height="{height}" role="img" aria-label="Soluma Sunrise, light and dark">'
        f"<defs>{defs}</defs>"
        + mock(light, "light", h, rail="#202125", lit="#FFFFFF", read="#FBF7F0")
        + '<g mask="url(#night)">' + mock(dark, "dark", h, rail="#131416", lit="#2A2B30", read="#1C1D21") + "</g>"
        + "</svg>\n"
    )


def write_preview(m: dict) -> str:
    """preview.svg: the theme card in Settings > Appearance, 640x400."""
    return draw(m, PREVIEW_H, 640)


def write_banner_svg(m: dict) -> str:
    """banner.png's drawing: the extension directory's 16:9 banner, 1280x720, filled edge to edge."""
    return draw(m, BANNER_H, 1280)

def write_if_changed(path: Path, data: bytes) -> bool:
    """Write only new content, so a rebuild leaves a committed file (and its mtime) alone."""
    if path.exists() and path.read_bytes() == data:
        return False
    path.write_bytes(data)
    notes.append(f"{path.name} redrawn")
    return True


def write_images(m: dict) -> None:
    write_if_changed(SRC / "preview.svg", write_preview(m).encode())
    icon = BRAND / "icon" / "favicon" / "icon-512.png"
    if icon.exists():
        write_if_changed(SRC / "icon.png", icon.read_bytes())
    banner_svg = BUILD / "banner.svg"  # banner.png's drawing, also for reading where there is no resvg
    banner_svg.write_text(write_banner_svg(m))
    resvg = shutil.which("resvg")
    if not resvg:
        notes.append(f"resvg not found: banner.png was not rebuilt (its drawing is {banner_svg.relative_to(HERE)})")
        return
    subprocess.run([resvg, "--width", "1280", str(banner_svg), str(BUILD / "banner.png")], check=True)
    write_if_changed(SRC / "banner.png", (BUILD / "banner.png").read_bytes())


# ---------- ZIP ----------

def write_zip(dest: Path, src: Path = SRC) -> None:
    """The theme's ZIP, byte for byte the same for the same files on any machine and checkout: a fixed order (ZIP_FILES),
    date, mode, host system and compression level; nothing read from the file system but the files' bytes."""
    with zipfile.ZipFile(dest, "w") as z:
        for name in ZIP_FILES:
            info = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            info.create_system = 3  # unix, also when built on Windows
            info.external_attr = 0o644 << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, (src / name).read_bytes(), compresslevel=6)


# ---------- run ----------

def main() -> int:
    manifest_text = (SRC / "manifest.json").read_text()
    theme = (SRC / "theme.css").read_text()
    skin = (SRC / "skin.css").read_text()
    try:
        m = json.loads(manifest_text)
    except json.JSONDecodeError as exc:
        print(f"manifest.json is not valid JSON: {exc}")
        return 1

    check_manifest(m)
    compiled = compile_manifest(m)
    full_theme = compiled + "\n/* user overrides */\n" + theme
    check_patterns(full_theme, "theme.css")
    check_patterns(skin, "skin.css")
    check_theme_selectors(full_theme)
    if "--color-" not in full_theme:
        errors.append("theme: sets no --color-* variable")
    skin_scope = f'body[data-theme-skin="{m.get("id")}"]'
    if skin_scope not in skin:
        errors.append(f"skin.css: never uses its scope {skin_scope}")
    if re.search(r"\.dark\s+body\[data-theme-skin", skin):
        errors.append('skin.css: ".dark body[data-theme-skin…]" does not match in Bulwark\'s pre-paint copy; read a token instead')
    if len(skin.encode()) > MAX_SKIN_BYTES:
        errors.append(f"skin.css is {len(skin.encode())} bytes; Bulwark drops a skin over {MAX_SKIN_BYTES}")
    cached = len(strip_comments(full_theme)) + len(strip_comments(skin))
    if cached > THEME_CACHE_MAX:
        errors.append(f"theme + skin are {cached} characters; over {THEME_CACHE_MAX} the page paints the default palette first")
    check_contrast(m)
    for variant, selector in (("light", r":root"), ("dark", r"\.dark")):
        notes.append(f"theme card, {variant}: " + ", ".join(f"{k} {v}" for k, v in card_colours(full_theme, selector).items()))

    BUILD.mkdir(exist_ok=True)
    (BUILD / "compiled.css").write_text(full_theme)
    if not errors and "--check" not in sys.argv:
        if (BRAND / "logo" / "soluma-mark-color.svg").exists():
            write_images(m)
        else:
            notes.append(f"no brand folder at {BRAND}: the committed preview.svg, banner.png and icon.png are kept")
    for key, limit in (("preview", 512), ("icon", 256), ("banner", 512)):
        path = SRC / m.get(key, "-")
        if key in m and not path.exists():
            (errors if key == "preview" else notes).append(f'manifest "{key}" names {m[key]}, which is not in the folder')
        elif key in m and path.stat().st_size > limit * 1024:
            errors.append(f"{m[key]} is over {limit} KB")
        elif key == "banner" and key in m:
            head = path.read_bytes()[:24]
            png = len(head) == 24 and head[:8] == b"\x89PNG\r\n\x1a\n" and head[12:16] == b"IHDR"
            size = struct.unpack(">II", head[16:24]) if png else None
            if size != BANNER_SIZE:
                errors.append(f"{m[key]} is {'x'.join(map(str, size)) if size else 'not a PNG'}; the banner is {BANNER_SIZE[0]}x{BANNER_SIZE[1]} (16:9)")

    for line in notes:
        print(f"  note  {line}")
    for line in errors:
        print(f"  FAIL  {line}")
    print(f"  size  theme {len(full_theme):,} chars compiled, skin {len(skin):,} chars, pre-paint cache {cached:,} / {THEME_CACHE_MAX:,}")
    if errors:
        print(f"{len(errors)} problem(s). No ZIP written.")
        return 1
    if "--check" in sys.argv:
        print("OK")
        return 0

    OUT_ZIP.parent.mkdir(exist_ok=True)
    write_zip(OUT_ZIP)
    size = OUT_ZIP.stat().st_size
    if size > MAX_THEME_ZIP:
        print(f"  FAIL  {OUT_ZIP.name} is {size:,} bytes; Bulwark's limit is {MAX_THEME_ZIP:,}")
        return 1
    print(f"OK  {OUT_ZIP.relative_to(HERE)} ({size:,} bytes: {', '.join(ZIP_FILES)})")
    return 0


if __name__ == "__main__":
    sys.exit(main())

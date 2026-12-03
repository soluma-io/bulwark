#!/usr/bin/env python3
"""The app marks of Soluma Sunrise's panel headers, as CSS.

    python3 scripts/sunrise-panel-marks.py            # write them into themes/soluma-sunrise/skin.css
    python3 scripts/sunrise-panel-marks.py --print    # print the block only

Since 1.7.0 the theme puts each built-in app's icon, in the Sunrise, before the title of its side panel
(Calendar, Tasks, Contacts, Files), as a plugin's panel has its mark there. A Bulwark theme may not carry
an image: url(), image() and image-set() are removed at install (lib/plugin-types.ts DISALLOWED_CSS_PATTERNS),
and a skin cannot add an element. So the icon is a ::before box filled with the Sunrise and cut to the
icon's outline with clip-path: path(). This script makes those outlines from the same Tabler icons the app
rail shows (components/layout/navigation-rail.tsx:355-359; Tabler Icons, MIT): every stroke is walked,
curves in short steps, and each step becomes a capsule (a line as thick as the stroke with round ends).
All capsules turn the same way, so under the nonzero rule they add up to the stroke with its round caps
and joins. The block goes between the panel-marks markers in skin.css.

Since 1.8.0 Files is Soluma Files: its mark is the design kit's line folder (soluma-io/design-kit,
brands/soluma/brand/suite/files/production/files-mark.svg), not Tabler's folder. The same outline, at 18 px
and at 20 px, also replaces the folder in the app rail (wide screens draw the rail icon at 18 px, the phone's
bottom bar at 20 px), and the Tasks mark also shows when Tasks is open without a rail entry of its own.
"""
from __future__ import annotations

import math
import re
import sys
from pathlib import Path

SKIN = Path(__file__).resolve().parent.parent / "themes" / "soluma-sunrise" / "skin.css"
SIZE = 20.0          # px, the mark's box (a plugin panel's mark is 20 px too: the side panel kit's .sp-head-mark)
VIEWBOX = 24.0       # Tabler's
STROKE = 2.0         # Tabler's, in its own units
STEP_DEG = 20.0      # a curve is walked in steps of at most this many degrees

# name -> (the rail entry whose page shows it, the icon's paths)
ICONS = {
    "calendar": ("nav-calendar", [  # calendar-event
        "M4 7a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2l0 -12",
        "M16 3l0 4", "M8 3l0 4", "M4 11l16 0", "M8 15h2v2h-2l0 -2"]),
    "tasks": ("nav-tasks", [  # checklist
        "M9.615 20h-2.615a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v8",
        "M14 19l2 2l4 -4", "M9 8h4", "M9 12h2"]),
    "contacts": ("nav-contacts", [  # users
        "M5 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0", "M3 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2",
        "M16 3.13a4 4 0 0 1 0 7.75", "M21 21v-2a4 4 0 0 0 -3 -3.85"]),
}
# Tasks has no rail entry unless the user adds one; its panel is known by its filter list (tasks-sidebar-filters.tsx).
ALSO = {"tasks": '[data-testid="tasks-sidebar-filters"]'}

# Soluma Files' mark: the design kit's files-mark.svg, one stroked path in a 615.12 x 488.23 box, stroke 104.4.
# It is drawn centred in a square of the box's width.
FILES_MARK = ("M52.2,115.03A62.83,62.83 0 0 1 115.03,52.2L240.23,52.2A31.42,31.42 0 0 1 263.73,62.77L313.08,118.4"
              "A31.42,31.42 0 0 0 336.58,128.97L500.09,128.97A62.83,62.83 0 0 1 562.92,191.8L562.92,373.19"
              "A62.83,62.83 0 0 1 500.09,436.03L115.03,436.03A62.83,62.83 0 0 1 52.2,373.19Z")
FILES_BOX = (615.12, 488.23)
FILES_STROKE = 104.4
RAIL_SIZES = (18.0, 20.0)   # px: the rail's icon on a wide screen, and in the phone's bottom bar


def arc_points(x1, y1, rx, ry, large, sweep, x2, y2):
    """Points along an SVG arc (no rotation: Tabler uses none), the end point included."""
    if rx == 0 or ry == 0 or (x1 == x2 and y1 == y2):
        return [(x2, y2)]
    dx, dy = (x1 - x2) / 2, (y1 - y2) / 2
    scale = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry)
    if scale > 1:
        rx, ry = rx * math.sqrt(scale), ry * math.sqrt(scale)
    num = max(0.0, rx * rx * ry * ry - rx * rx * dy * dy - ry * ry * dx * dx)
    den = rx * rx * dy * dy + ry * ry * dx * dx
    k = (math.sqrt(num / den) if den else 0.0) * (-1 if large == sweep else 1)
    cxp, cyp = k * rx * dy / ry, -k * ry * dx / rx
    cx, cy = cxp + (x1 + x2) / 2, cyp + (y1 + y2) / 2
    a1 = math.atan2((dy - cyp) / ry, (dx - cxp) / rx)
    a2 = math.atan2((-dy - cyp) / ry, (-dx - cxp) / rx)
    delta = a2 - a1
    if sweep and delta < 0:
        delta += 2 * math.pi
    elif not sweep and delta > 0:
        delta -= 2 * math.pi
    steps = max(1, math.ceil(abs(math.degrees(delta)) / STEP_DEG))
    return [(cx + rx * math.cos(a1 + delta * i / steps), cy + ry * math.sin(a1 + delta * i / steps)) for i in range(1, steps)] + [(x2, y2)]


def polylines(d: str) -> list[list[tuple[float, float]]]:
    """A path's subpaths as lists of points. Knows M L H V A Z, absolute and relative: all these icons use."""
    tokens = re.findall(r"[MLHVAZmlhvaz]|-?\d*\.?\d+", d)
    out, cur, i, cmd = [], [], 0, ""
    x = y = sx = sy = 0.0

    def num():
        nonlocal i
        i += 1
        return float(tokens[i - 1])

    while i < len(tokens):
        if re.match(r"[A-Za-z]", tokens[i]):
            cmd = tokens[i]
            i += 1
        rel = cmd.islower()
        c = cmd.upper()
        if c == "M":
            nx, ny = num(), num()
            x, y = (x + nx, y + ny) if rel else (nx, ny)
            sx, sy = x, y
            cur = [(x, y)]
            out.append(cur)
            cmd = "l" if rel else "L"
        elif c == "L":
            nx, ny = num(), num()
            x, y = (x + nx, y + ny) if rel else (nx, ny)
            cur.append((x, y))
        elif c == "H":
            nx = num()
            x = x + nx if rel else nx
            cur.append((x, y))
        elif c == "V":
            ny = num()
            y = y + ny if rel else ny
            cur.append((x, y))
        elif c == "A":
            rx, ry, _rot, large, sweep, nx, ny = num(), num(), num(), num(), num(), num(), num()
            ex, ey = (x + nx, y + ny) if rel else (nx, ny)
            cur.extend(arc_points(x, y, rx, ry, int(large), int(sweep), ex, ey))
            x, y = ex, ey
        elif c == "Z":
            cur.append((sx, sy))
            x, y = sx, sy
        else:
            raise ValueError(f"path command {cmd!r} is not handled")
    return out


def fmt(v: float) -> str:
    return f"{v:.2f}".rstrip("0").rstrip(".") or "0"


def capsule(p, q, r) -> str:
    """The segment p-q as a line 2r thick with round ends, always turning the same way."""
    dx, dy = q[0] - p[0], q[1] - p[1]
    length = math.hypot(dx, dy)
    nx, ny = -dy / length * r, dx / length * r
    a, b, c, d = (p[0] + nx, p[1] + ny), (q[0] + nx, q[1] + ny), (q[0] - nx, q[1] - ny), (p[0] - nx, p[1] - ny)
    rr = fmt(r)
    return (f"M{fmt(a[0])} {fmt(a[1])}L{fmt(b[0])} {fmt(b[1])}A{rr} {rr} 0 0 0 {fmt(c[0])} {fmt(c[1])}"
            f"L{fmt(d[0])} {fmt(d[1])}A{rr} {rr} 0 0 0 {fmt(a[0])} {fmt(a[1])}Z")


def outline(paths: list[str], size: float = SIZE, viewbox: float = VIEWBOX, stroke: float = STROKE, dy: float = 0.0) -> str:
    k = size / viewbox
    r = stroke / 2 * k
    parts = []
    for d in paths:
        for line in polylines(d):
            pts = [(x * k, (y + dy) * k) for x, y in line]
            # Points in one straight run make one capsule.
            run = [pts[0]]
            for pt in pts[1:]:
                if math.hypot(pt[0] - run[-1][0], pt[1] - run[-1][1]) < 1e-6:
                    continue
                if len(run) >= 2:
                    ax, ay = run[-1][0] - run[-2][0], run[-1][1] - run[-2][1]
                    bx, by = pt[0] - run[-1][0], pt[1] - run[-1][1]
                    if abs(ax * by - ay * bx) < 1e-6 and ax * bx + ay * by > 0:
                        run[-1] = pt
                        continue
                run.append(pt)
            parts.extend(capsule(run[n], run[n + 1], r) for n in range(len(run) - 1))
    return "".join(parts)


def block() -> str:
    lines = ["  /* panel-marks:begin (made by scripts/sunrise-panel-marks.py; do not edit by hand) */"]
    for name, (tour, paths) in ICONS.items():
        lines.append(f'  &:has([data-tour="{tour}"][aria-current="page"]) {{ --sol-panel-mark: path("{outline(paths)}"); --sol-panel-mark-size: {fmt(SIZE)}px; }} /* {name} */')
        if name in ALSO:
            lines.append(f'  &:has({ALSO[name]}) {{ --sol-panel-mark: path("{outline(paths)}"); --sol-panel-mark-size: {fmt(SIZE)}px; }} /* {name}, without a rail entry */')
    for size in RAIL_SIZES:
        mark = outline([FILES_MARK], size, FILES_BOX[0], FILES_STROKE, (FILES_BOX[0] - FILES_BOX[1]) / 2)
        lines.append(f'  --sol-files-mark-{fmt(size)}: path("{mark}"); /* Soluma Files, {fmt(size)} px */')
    lines.append(f'  &:has([data-tour="nav-files"][aria-current="page"]) {{ --sol-panel-mark: var(--sol-files-mark-{fmt(SIZE)}); --sol-panel-mark-size: {fmt(SIZE)}px; }} /* files */')
    lines.append("  /* panel-marks:end */")
    return "\n".join(lines)


def main() -> int:
    text = block()
    if "--print" in sys.argv:
        print(text)
        return 0
    css = SKIN.read_text(encoding="utf-8")
    pattern = re.compile(r"  /\* panel-marks:begin.*?/\* panel-marks:end \*/", re.S)
    if not pattern.search(css):
        print("skin.css has no panel-marks markers", file=sys.stderr)
        return 1
    SKIN.write_text(pattern.sub(lambda _: text, css), encoding="utf-8")
    print(f"wrote {len(ICONS) + 1} marks, {len(text)} characters")
    return 0


if __name__ == "__main__":
    sys.exit(main())

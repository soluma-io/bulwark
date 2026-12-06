# Side panel kit: changes

## 2.1.0 (2026-12-06)

Design-kit system rules 3, 10 to 14 (soluma-io/design-kit shell/SPEC.md section 0).

- **The sheet's head and footer.** The head is the entity's icon on a tile (`.sp-sheet-icon`, not a button), the
  title, and an X at its end that closes it; a back arrow (`[data-sp-sheet-back]`, `showBack(on)`, `onBack`) for a
  second view. Both bars take the top bar's colour. `sheetFooter(sheet, { primary, menu })` and `setFooter` put the
  action that carries the sheet out at the footer's end with its shortcut (Ctrl or Cmd+Enter) and a ⋮ before it; a
  menu with no room below opens above its button.
- **No skeletons (rule 12).** `.sp-skeleton` and its pulse are gone; `loadingLine(text)` is the one quiet line a body
  shows while it loads.
- **Configuration pages (rules 13 and 14).** Path left, title centred, centred icon tabs (`attachTabs`, "+N More"
  where they do not fit, sideways scrolling on a phone), one centred column of 760, switches (`attachSwitch`),
  settings that save themselves (`attachAutosave`, an error under its field), Danger zone, and lists with a search
  (`attachTableSearch`) over a plain table whose rows link to their pages. Demo `demo/config.html`, test
  `test/config.test.mjs`.

## 2.0.2 (2026-12-04)

- **The head's mark stays the Sunrise.** Only its tile turns with the theme (dark on light, light on dark); the glyph
  is drawn in the Sunrise on both. `sunriseMark(svg, id)` draws a stroked glyph so, `SUNRISE_STOPS` are its colours;
  `mountShell` does it for `.sp-head-mark > svg[data-sp-sunrise]`. 2.0.0 and 2.0.1 drew the glyph in the tile's opposite colour.

Why: Cameron, 2026-12-04, with Sales 0.2.0 live: "the icon is still supposed to be sunrise, just the app background
is dark light."

## 2.0.1 (2026-12-04)

- **A row with a menu of its own.** `sp-item-wrap` around an `sp-item` and an `sp-item-menu` button: the button takes
  no place, it is laid over the count's place and drawn while the row is pointed at, reached with the keyboard, or
  its menu is open; the count is not drawn meanwhile. The row is an item's height and counts stay in one column. On
  touch the button is always drawn and every item of the panel ends one button in. It works among a parent item's
  children too.
- Under Soluma Sunrise an item ends 12 px from the panel's edge (it was 8), the count column of the webmail's panes.

Why: Cameron, 2026-12-04, on the webmail's Contacts pane: "the thickness and the order of the number and menu is
off". The same rule is in the theme (Soluma Sunrise 1.12.1).

## 2.0.0 (2026-12-04): the shell

The kit grows from a side panel into the layout of a whole plugin page, so that every Soluma plugin has the same
regions and a new one starts with them drawn. Spec and wireframes: Cameron's canvas "Soluma Plugin Shell" and
`stage/plugin-shell/SPEC.md` on soluma.

- **The shell** (`sp-shell` on the root, beside `sp-root`): the panel, the top bar (`sp-top`), the secondary panel, a
  list as Mail's message list (`sp-list`, `sp-row`), the main view (`sp-main`) and the sheet (`sp-sheet`).
- **Twenty's measures, the theme's look.** Inside the shell every bar is 48 px (Twenty's `APP_HEADER_HEIGHT`), bar
  buttons 24, fields 32, panel items 28, a list's head 40, rows 52 (one line: 32), text 13 px. A framed Twenty page
  and a page of our own line up. No colour of the kit's own.
- **The panel's head is the entity**: the tool's mark on a filled app tile in the theme turned over (the tile the
  text colour, the glyph the ground; the glyph is the tool's icon in the rail), then the name over a small account
  line (`sp-entity`, `sp-entity-name`, `sp-account`) that opens a menu: the account, the way out to the full app, the
  tool's own entries, Disconnect.
- **No foot** in a shell's panel. `sp-foot` stays for 1.x markup.
- **No link out in a top bar**, and **a sheet is opened only by an icon that shows what it opens** (`sp-top-button`
  with `data-sp-sheet-open`, pressed while its sheet is open). The sheet is a style clone of Twenty's side panel:
  beside the page, 400 px (320 to 600), the collapse button first, no x, on the page's own ground. The list lends
  width so the main view keeps 400 px; where that is not enough the sheet lies over the page.
- **Phones**: one bar of ours with a hamburger (`sp-phonebar`, 44 px, right under the webmail's own bar, which a
  plugin cannot reach in Bulwark 1.22.2); the list first, a row opens the main view over it; the sheet fills the
  frame. On a medium frame (600 to 1099 px) the panel is a drawer opened from the top bar's hamburger. A page that
  frames an app has no top bar of ours and keeps its panel beside the page from 600 px up.
- `sidepanel.js`: `shellStore`, `watchLayout`, `layoutFor`, `attachList`, `attachSheet`, `mountShell`; `attachResize`
  takes `edge: 'start'` for a pane whose handle is before it (the sheet). `sp-search`, `sp-menu-label`, `sp-btn--xs`,
  `sp-check`, `sp-chip`, `sp-skeleton`.
- **Every 1.x class works as before.** Nothing of 2.0 applies outside `.sp-shell`: a root with `sp-root` alone is
  drawn exactly as under 1.6.1. The folder and the file names stay (`_sidepanel-kit`, `sidepanel.css`,
  `sidepanel.js`), so a plugin's vendoring note and hash test do not move.
- `demo/shell.html` and `test/shell.test.mjs` (1440, 768 and 390, light and dark, under Soluma Sunrise and the
  default theme).

Why: Cameron, 2026-12-04: "We need a shared design for our plugins [...] a consistant clean on brand visual layout
rather than a pile of mis-matched plugins", then "It should be essentially a replica of twenty's layout".

## 1.6.1 (2026-12-04)

- **One start line.** Under Soluma Sunrise every section name and every top-level item starts 12 px in, where the
  webmail's own panes start theirs (theme 1.11.1). Only the children of a parent item step in, by 24 px. `--sp-start`
  is the value (a row's content start inside its 2 px edge: 28 px in stock, 10 px under Sunrise). Other themes are
  unchanged.

Why: Cameron, 2026-12-04: "The first indent is too far in [...] where All in contacts starts, that is where every
section and top level menu item start."

## 1.6.0 (2026-12-03)

- **Parent items.** A menu item that holds items: `sp-tree` around a `sp-parent` row and its `sp-children`. The
  parent looks like any item, with a chevron after its name that is always drawn (down when open, to the side when
  closed). Children stand one step in (24 px) with a quiet line down from the parent's icon and an elbow into each
  child. In any theme.
- Two forms: a parent that only folds (the row is the toggle), and a parent that is also a place (`sp-parent-link`
  opens it, `sp-parent-toggle` after the name folds it).
- `sidepanel.js`: `attachTree(root, { folded, onChange })` and `setTreeOpen(tree, open)`; `mountPanel` wires the
  trees of a panel and keeps what is folded with the folded sections.
- The demo has a nested section; the test checks it under every theme.

Why: Cameron, 2026-12-03, with the CRM's "Automations" as the model: "This is the pattern for menu items that
contain nested items. Parent item has always visible carrot." The same pattern is in the theme (Soluma Sunrise
1.11.0) for Bulwark's own side panes.

## 1.5.0 (2026-12-03)

- **The section header, Soluma's standard.** Under Soluma Sunrise a section heading is quiet at rest (the name in
  sentence case, no chevron, no buttons). Under the pointer or with keyboard focus the row takes an item's hover
  fill, a small chevron appears after the name and the heading's buttons at the end of the row. A click anywhere
  on the row folds or opens the section; a click on one of its buttons does that button's thing. The row is an
  item's box: the same height and padding, no space above. On touch everything is drawn. The name is in the
  items' own font at 0.85 of their size (the ratio in the model), medium weight, quiet; the Mono capitals are
  gone.
- No new markup and no new class: `sp-section-head`, `sp-section-toggle`, `sp-section-action` as before. A plugin
  gets it by vendoring this version. `--sp-section-gap`, `--sp-section-chevron-rest` and `--sp-section-font-size`
  turn it.
- Under any other theme the heading is unchanged (Bulwark's stock one).
- The test checks the header at rest, under the pointer, with keyboard focus, a click in the row's padding, a
  click on its button, and its box against an item's.

Why: Cameron, 2026-12-03, with the CRM's side panel as the model: "This should become the standard panel section
style. All section headers should have an equal gap/pad/margin that is no different to a regular menu item." The
same header is in the theme (Soluma Sunrise 1.10.0) for Bulwark's own side panes.

## 1.4.0 (2026-12-03)

- **Alert.** `sp-alert` is the Alert of the Soluma design kit (`.s-alert`), rule for rule: a rounded card with a
  soft fill and a faint border of its tone, a tone icon, a bold title, a body line, small actions under the body
  and a ghost "x" to dismiss it. Five tones (neutral, info, success, warning, error) and the compact one line form.
  In any theme the tones come from the theme's own tone colours; under Soluma Sunrise they are the design kit's
  values, light and dark. It works anywhere in a frame, not only in a panel.
- **Buttons of an alert.** `sp-btn` with `--outline`, `--ghost`, `--sm`, `--icon`: the design kit's button in the
  forms an alert uses.
- `sidepanel.js`: `ALERT_TONES` (class, icon, paths, role), `X_PATHS`, `alertClass`, `alertEl`.
- **A notice at the foot of a panel is a compact Alert.** `sp-notice` and `sp-notice-title` stay for markup that
  has not moved, with the neutral compact look (it was a white card with 6 px corners).
- The demo shows the tones and the compact form; the test checks them under every theme.

Why: a plugin's notices were drawn with the plugin UI kit's Alert, a full-width bar that is not Soluma's shape
(Cameron, 2026-12-03: "The alert you had made is not in our style").

## 1.3.1 and earlier

See the git history of this folder.

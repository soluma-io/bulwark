# Side panel kit: changes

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

# Side panel kit: changes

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

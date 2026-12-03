# Soluma for Bulwark

Soluma's themes and plugins for [Bulwark Webmail](https://bulwarkmail.org), published to
[Bulwark Extensions](https://extensions.bulwarkmail.org).

- `themes/`: one folder per theme, each with its own `manifest.json`.
- `plugins/`: one folder per plugin, each with its own `manifest.json`.
  `plugins/_sidepanel-kit` is not a plugin: it is the side panel kit (CSS and a small module) that our plugins
  copy, so that a plugin's own side panel reads as one of Bulwark's in any theme. See its README.

Each folder is its own listing in the directory, added with that folder as its subpath.
Versions are tagged per extension, `<id>-v<version>` (for example `soluma-sunrise-v1.3.0`).

`scripts/soluma-sunrise.py` checks Soluma Sunrise against Bulwark's install-time rules and writes
`dist/soluma-sunrise.zip` (`--check` to check only). It reads the Soluma mark and icon from a sibling
checkout of `soluma-io/design-kit` (`--brand DIR` to point elsewhere).

`scripts/sunrise-panel-marks.py` writes the app marks of Soluma Sunrise's panel headers into its `skin.css`
(outlines for `clip-path`, made from the icons the app rail shows). Run it after changing an icon, before the check.

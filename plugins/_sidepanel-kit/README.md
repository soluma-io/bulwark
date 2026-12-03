# Side panel kit

What a Soluma plugin for [Bulwark Webmail](https://bulwarkmail.org) draws its own side panel with, so that the
panel reads as one of Bulwark's in any theme: the Mail sidebar's section headings that fold, its row states and
its resize handle, with Contacts' "+" menu in the header. Plain CSS and one small JavaScript module, no dependency,
no build step. Version 1.3.1, written
against Bulwark 1.22.1. Not made by or affiliated with Bulwark.

A plugin's interface runs in a sandboxed frame. Bulwark's classes and a theme's component rules (its skin) stop at
the frame; what does arrive is a fixed list of theme variables (`theme-tokens.json`, 47 of them), the font and the
dark class, and they are sent again whenever the theme changes. The kit is drawn from those variables only, each
with Bulwark's default as its fallback. It holds no colour of its own.

| File | What |
|---|---|
| `sidepanel.css` | the panel, its header, section headings, rows and their states, the handle; each rule names the Bulwark source it mirrors |
| `sidepanel.js` | `panelStore` (width and folded sections kept with `api.storage`), `attachResize` (drag, arrow keys, double-click), `attachMenu` (the header's "+" and its menu), `attachListDetail` and `attachDrawer` (phones), `mountPanel` (for plain HTML), `chevrons` |
| `theme-tokens.json` | the variables Bulwark hands a frame (`lib/plugin-sandbox/host-theme.ts`) |
| `demo/` | a page that stands in for a frame, with themes captured from a running Bulwark (`demo/themes.json`) |
| `test/` | `kit.test.mjs` (the demo under each theme, light and dark) and `capture-themes.mjs` (makes `demo/themes.json`) |

## Use

Copy `sidepanel.css` and `sidepanel.js` into the plugin (for example `src/vendor/sidepanel-kit/`), with a note of
the version and their hashes. Put the stylesheet's text in the page (a plugin bundle is one file: import it as
text) and write the panel with the kit's classes:

```html
<div class="sp-root">
  <aside class="sp-panel" aria-label="Notes">
    <div class="sp-head">
      <span class="sp-head-mark"><svg>…</svg></span>
      <span class="sp-head-title">Notes</span>
      <button type="button" class="sp-head-action" data-sp-menu="notes-new" aria-label="New"><svg>…</svg></button>
      <div class="sp-menu" id="notes-new" aria-label="New">
        <button type="button" class="sp-menu-item">New note</button>
        <div class="sp-menu-separator"></div>
        <button type="button" class="sp-menu-item">Import...</button>
      </div>
    </div>
    <div class="sp-scroll">
      <div class="sp-section" data-sp-section="pinned">
        <div class="sp-section-head">
          <button type="button" class="sp-section-toggle"><span class="sp-section-title">Pinned</span></button>
        </div>
        <div class="sp-section-body">
          <button type="button" class="sp-item" aria-current="page"><span class="sp-item-label">Welcome</span></button>
          <button type="button" class="sp-item" data-unread="true"><span class="sp-item-label">Inbox</span><span class="sp-count">3</span></button>
        </div>
      </div>
    </div>
    <div class="sp-notices"><div class="sp-notice">…</div></div>
    <div class="sp-foot">…</div>
  </aside>
  <div class="sp-handle"></div>
  <main>…</main>
</div>
```

```js
import { mountPanel } from './vendor/sidepanel-kit/sidepanel.js';
const panel = await mountPanel(root, { api, name: 'notes', label: 'Resize notes' });
```

`mountPanel` reads the kept width and folded sections, adds the chevrons, wires the titles and the handle, and
saves what the person changes. A plugin drawn with React keeps its own state instead and uses `panelStore(api, name)`
and `attachResize(handle, { getWidth, setWidth, onEnd })`; the Chat plugin does (its `src/ui.js`).

| Class | What it is |
|---|---|
| `sp-root` | the row holding the panel, the handle and the plugin's content |
| `sp-panel` | the panel; its width is `--sp-width` (set by the kit) |
| `sp-head`, `sp-head-mark`, `sp-head-title`, `sp-head-action` | the 56 px header: the plugin's mark (20 px), its name, and its one button, "+" |
| `sp-menu`, `sp-menu-item`, `sp-menu-separator` | the menu "+" opens (Bulwark's context menu, as Contacts has) |
| `sp-notices`, `sp-notice`, `sp-notice-title`, `sp-foot` | notices and nudges at the foot of the panel, and the footer under them |
| `sp-foot-name`, `sp-foot-action` | in the footer: the person's name, and "open in the full app" (the square with an arrow), which sits between the name and Sign out |
| `sp-scroll` | the part that scrolls |
| `sp-section`, `sp-section-head`, `sp-section-toggle`, `sp-section-title`, `sp-section-body` | a section and its heading; `aria-expanded` on the toggle says whether it is open |
| `sp-section-action`, `sp-section-status` | a button beside a heading; a note after its title (what a folded section holds unread) |
| `sp-item` | a row: a `button` or a link. Selected: `aria-current="page"` (or `"true"`). Not available: `disabled` or `aria-disabled="true"`. Something dragged over it: `sp-drop`. Something unread in it: `data-unread="true"` |
| `sp-item-icon`, `sp-item-label` | a 16 px icon, the name |
| `sp-item-text`, `sp-item-line`, `sp-item-sub`, `sp-meta` | a row with two lines, for records (a booking with its time), not for menus, which are one line: its text block, a line, the quiet second line, a quiet note |
| `sp-count`, `sp-dot`, `sp-badge` | an unread count (a plain number), the dot, a filled mark (a mention) |
| `sp-empty` | the "nothing here" line |
| `sp-handle` | the resize handle, placed right after the panel |
| `sp-stack`, `sp-detail`, `sp-back` | phones, a panel that is the content: on the root, on the content pane, and the back arrow at the start of the content's header |
| `sp-bar`, `sp-bar-button`, `sp-bar-search` | phones: the first row (the search and "+", or a menu button and the search) |
| `sp-drawer`, `sp-scrim` | phones, a panel of filters: the flyout and the dimmed page (set by `attachDrawer`) |

Kept state: `api.storage` keys `sidepanel:<name>:width` (a number) and `sidepanel:<name>:folded` (a list of
section ids). Bulwark keeps plugin storage per plugin and per account in the browser, as it keeps its own
sidebar widths.

Limits, as Bulwark's Mail, Contacts and Calendar sidebars: 180 to 400 px, 256 px to start and after a
double-click, 10 px per arrow key. `mountPanel` also never lets the panel take more than the row's width less
`minContent` (320 px unless set).

Some rules of the standard are Cameron's and shape the header and the foot: the title is the plugin's own name
after its mark; the header has one button, "+", with a menu (more needs a very good reason); notices and nudges
sit at the foot, above the footer, never between the header and the list. A fourth: "open in the full app" is in the
footer for the app (its home) and at the end of the content pane's header for the item on screen (a deep link),
never in the panel's header and never in the "+" menu, which is for making things.

## Phones

Below Bulwark's phone width (600 px) a panel is not beside the page. Which pattern depends on what it holds:

- **The panel is the content** (rooms, documents, bookings): list, then detail. Put `sp-stack` on the root and
  `sp-detail` on the content pane, a `sp-back` button at the start of the content's header, and call
  `attachListDetail(root, { scroller })`: `show(true)` when an item opens, `show(false)` when it closes; the
  list keeps its scroll place. The panel's own header is not drawn on a phone (Bulwark's bar names the plugin);
  put the search and "+" in a `sp-bar` row. For the browser's back do not use the frame's history (Bulwark
  removes a frame whose history goes back): call `api.ui.openPage(pageId, itemPath)` when an item opens on a
  phone and follow the page's `path`. Bulwark starts the page's frame again when the address changes, so keep
  the list's scroll place in `sessionStorage` (Chat's `src/ui.js` shows how).
- **The panel is filters** (folders, address books): a flyout as Bulwark's own. Give the first row a button with
  `data-sp-drawer-open`; `mountPanel` does the rest (or `attachDrawer(panel)` yourself, and close it when a row
  is chosen).

## A theme's skin: the adapter

A theme with a skin (component rules) restyles Bulwark's own sidebars with selectors that never reach a frame, so
a panel drawn from the variables alone shows Bulwark's stock shapes there. For one skin the kit carries the rules
itself: **Soluma Sunrise**. `watchSkin(root)` (called by `mountPanel`; a React plugin calls it once on its root)
recognises the theme and sets `data-sp-skin="soluma-sunrise"` on the root, and the last block of `sidepanel.css`
then draws the theme's own rows: the selected row white with the Sunrise gradient edge, the theme's hover, Mono
small-caps section names, Mono counts. Under any other theme nothing is set and the look is Bulwark's stock one.

A frame is not told which theme is on, so the theme is recognised by four values of its palette among the
variables (`SKINS` in `sidepanel.js`). That can misfire: a theme with the same four values is taken for Sunrise; a
Sunrise release or an admin brand colour that changes one of them turns the adapter off (stock look). The kit's
test compares the fingerprint, the gradient and the Mono stack with `themes/soluma-sunrise` in this repository.

## What the kit cannot do

Fonts: a frame gets the theme's font names, not its font files. Any other theme with a skin: its component rules
do not reach a frame, and the kit knows only Sunrise's. See `~/soluma-agent/research/plugin-sidepanel-standard.md`.

## Demo and test

```sh
python3 -m http.server 19180 --bind 127.0.0.1 --directory plugins/_sidepanel-kit   # then open /demo/
cd plugins/_sidepanel-kit
docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD:/kit" -w /kit/test \
  mcr.microsoft.com/playwright:v1.65.1-noble sh -c 'npm ci --no-audit --no-fund && node kit.test.mjs'
```

The test reads the stylesheet (no colour outside a `var()` fallback, no variable Bulwark does not send) and
drives the demo under Soluma Sunrise, Nord, Catppuccin and Bulwark's default, light and dark: every state's
computed colours against the theme's variables, the accordion, the handle (drag, limits, arrow keys,
double-click), the header's menu, a notice at the foot, the kept state over a reload, a theme change under the page, right-to-left, touch rows and a
narrow frame, and both phone patterns at 390 px. `demo/themes.json` was read from Bulwark 1.22.1 in a lab with `test/capture-themes.mjs`.

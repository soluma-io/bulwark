// Shell kit 2.1.0 (the side panel kit, grown) for Bulwark plugins (soluma-io/bulwark, plugins/_sidepanel-kit).
// SPDX-License-Identifier: AGPL-3.0-only
//
// The behaviour that goes with sidepanel.css, with no dependency and no framework:
//   panelStore(api, name)   the panel's width and folded sections, kept per plugin (api.storage)
//   attachResize(handle, …) Bulwark's resize handle: drag, arrow keys, double-click to reset
//   attachMenu(button, menu) the header's "+" and its menu, as Contacts has
//   watchPhone(view, fn)    Bulwark's phone width, watched
//   attachListDetail(root)  on a phone, a panel that is the content: list, then detail, with back
//   attachDrawer(panel)     on a phone, a panel of filters: a flyout, as Bulwark's sidebars are
//   mountPanel(root, …)     both of the above for a panel written as plain HTML
//   chevrons()              the two chevron glyphs of a section heading
//   attachTree(root)        parent items (.sp-tree): chevrons, aria-expanded, fold on click
//   watchSkin(root)         the one theme skin the kit knows (Soluma Sunrise), recognised and applied
// The shell (2.0), for a whole plugin page (.sp-shell):
//   shellStore(api, name)   the widths of the panel, the list and the sheet, and what is folded
//   watchLayout(root, fn)   wide, medium or phone, from the frame's own width; data-sp-layout on the root
//   attachList(list, …)     a list of rows: open, the arrow keys, picking several, the bulk bar
//   attachSheet(sheet, …)   the sheet: opened by its icon buttons, closed by its X or Escape, the focus,
//                           pressed state; its back arrow; its footer (setFooter) and Ctrl or Cmd+Enter (2.1)
//   sheetFooter(sheet, …)   the sheet's footer bar: the main action, its shortcut, a ⋮ menu (2.1)
//   mountShell(root, …)     all of it for a page written as plain HTML
//   sunriseMark(svg)        the head's mark drawn in the Sunrise, on its tile (2.0.2)
// Configuration pages (2.1, rules 13 and 14):
//   attachTabs(nav, …)      centred tabs, the ones that do not fit folded into "+N More"
//   attachSwitch(button, …) a switch (role="switch"): aria-checked, click and keys
//   attachAutosave(ctl, …)  a control that saves itself: text half a second after typing stops,
//                           a switch or a select at once; a refused save shows under the field
//   attachTableSearch(…)    a configuration list's search: rows that do not match are hidden
//   loadingLine(text)       the one quiet line a body shows while it loads (no skeletons)
// A plugin drawn with React uses panelStore and attachResize and keeps its own state; one
// drawn as plain DOM calls mountPanel.
//
// What it mirrors (Bulwark 1.22.1): the limits and the default width of the Mail sidebar
// (stores/ui-store.ts:9-11), the handle of components/layout/resize-handle.tsx (pointer
// capture, one pointer at a time, a 10 px arrow step, the pane's size as the separator's
// value), saving at the end of a drag (ui-store.ts:150-156 persistColumnWidths) and the
// folded sections kept as a list of their ids (components/layout/sidebar.tsx:2446-2450).

/** The Mail, Contacts and Calendar sidebars' limits (ui-store.ts:9-11; contacts-app.tsx:1498-1499). */
export const WIDTH_MIN = 180;
export const WIDTH_MAX = 400;
export const WIDTH_DEFAULT = 256;
/** One arrow key press (resize-handle.tsx:35). */
export const KEYBOARD_STEP = 10;
export const KIT_VERSION = '2.1.0';

const WIDTH_KEY = 'width';
const FOLDED_KEY = 'folded';

/** A width inside the limits, as a whole number of px; anything that is not a number gives the default. */
export function clampWidth(value, { min = WIDTH_MIN, max = WIDTH_MAX, fallback = WIDTH_DEFAULT } = {}) {
  const n = typeof value === 'number' ? value : Number.NaN;
  if (!Number.isFinite(n)) return Math.max(min, Math.min(max, fallback));
  return Math.round(Math.max(min, Math.min(Math.max(min, max), n)));
}

/** The ids of the folded sections from what was stored: a list of strings, anything else is none. */
export function readFolded(value) {
  return new Set(Array.isArray(value) ? value.filter((id) => typeof id === 'string' && id.length > 0 && id.length <= 128).slice(0, 200) : []);
}

/**
 * The panel's kept state, through the plugin storage API (api.storage: per plugin and per
 * account, in this browser; no permission needed). Keys: `sidepanel:<name>:width` (a number)
 * and `sidepanel:<name>:folded` (a list of section ids). `name` tells two panels of one
 * plugin apart. Nothing here throws: where storage fails the panel works and forgets.
 */
export function panelStore(api, name = 'main') {
  const storage = api && api.storage;
  const key = (k) => `sidepanel:${name}:${k}`;
  const get = async (k) => {
    try { return storage ? await storage.get(key(k)) : null; } catch { return null; }
  };
  const set = async (k, value) => {
    try { if (storage) await storage.set(key(k), value); } catch { /* kept for this visit only */ }
  };
  return {
    /** { width: number | null, folded: Set<string> }; width is null when none was kept. */
    async load(limits) {
      const [width, folded] = await Promise.all([get(WIDTH_KEY), get(FOLDED_KEY)]);
      return { width: typeof width === 'number' && Number.isFinite(width) ? clampWidth(width, limits) : null, folded: readFolded(folded) };
    },
    saveWidth: (width) => set(WIDTH_KEY, Math.round(width)),
    saveFolded: (ids) => set(FOLDED_KEY, [...ids]),
  };
}

/**
 * Makes `handle` Bulwark's resize handle for a panel.
 *   getWidth()        the panel's width now, in px
 *   setWidth(px)      called with the new width, already inside the limits
 *   onEnd(px)         once per drag, key press or reset, after the last setWidth: save here
 *   min, max, fallback  the limits and the width a double-click goes back to
 *   maxFor()          optional: a tighter max for now (the room the frame has), in px
 *   label             the separator's name for screen readers ("Resize conversations")
 *   edge              'end' (the default): the handle is after the pane, as the panel's. 'start': the handle is
 *                     before the pane (the sheet's), so a move towards the start widens it (kit 2.0)
 * The handle gets role="separator", tabindex="0" and the size as its value. Returns a
 * function that takes it all off again.
 */
export function attachResize(handle, { getWidth, setWidth, onEnd, min = WIDTH_MIN, max = WIDTH_MAX, fallback = WIDTH_DEFAULT, maxFor, label, edge = 'end' } = {}) {
  const doc = handle.ownerDocument;
  const view = doc.defaultView;
  let pointer = null;
  let startX = 0;
  let startWidth = 0;

  const limitMax = () => {
    const room = typeof maxFor === 'function' ? Number(maxFor()) : Number.NaN;
    return Number.isFinite(room) ? Math.max(min, Math.min(max, room)) : max;
  };
  // In a right-to-left page the panel is on the right: a move to the left widens it.
  const sign = () => (view.getComputedStyle(handle).direction === 'rtl' ? -1 : 1) * (edge === 'start' ? -1 : 1);
  const describe = (width) => {
    handle.setAttribute('aria-valuenow', String(Math.round(width)));
    handle.setAttribute('aria-valuemin', String(min));
    handle.setAttribute('aria-valuemax', String(limitMax()));
  };
  const apply = (width) => {
    const next = clampWidth(width, { min, max: limitMax(), fallback });
    setWidth(next);
    describe(next);
    return next;
  };

  handle.setAttribute('role', 'separator');
  handle.setAttribute('aria-orientation', 'vertical');
  if (label) handle.setAttribute('aria-label', label);
  handle.tabIndex = 0;
  describe(getWidth());

  const endDrag = () => {
    if (pointer === null) return;
    const id = pointer;
    pointer = null;
    doc.documentElement.classList.remove('sp-resizing');
    handle.classList.remove('sp-dragging');
    try { if (handle.hasPointerCapture && handle.hasPointerCapture(id)) handle.releasePointerCapture(id); } catch { /* gone already */ }
    if (onEnd) onEnd(getWidth());
  };
  const onPointerDown = (e) => {
    // The main button only, and one pointer at a time (resize-handle.tsx:76).
    if (e.button !== 0 || pointer !== null) return;
    e.preventDefault();
    pointer = e.pointerId;
    startX = e.clientX;
    startWidth = getWidth();
    doc.documentElement.classList.add('sp-resizing');
    handle.classList.add('sp-dragging');
    // Capture: the moves keep coming when the pointer leaves the handle or the frame.
    try { handle.setPointerCapture(e.pointerId); } catch { /* a pointer that can't be captured */ }
  };
  const onPointerMove = (e) => {
    if (pointer === null || e.pointerId !== pointer) return;
    // No button held: the release happened where this frame did not hear of it.
    if (e.pointerType === 'mouse' && e.buttons === 0) { endDrag(); return; }
    apply(startWidth + (e.clientX - startX) * sign());
  };
  const onPointerEnd = (e) => {
    if (pointer === null || e.pointerId !== pointer) return;
    endDrag();
  };
  const onKeyDown = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    // The arrows belong to the handle while it has the focus (resize-handle.tsx:105-107).
    e.stopPropagation();
    const delta = (e.key === 'ArrowRight' ? KEYBOARD_STEP : -KEYBOARD_STEP) * sign();
    const next = apply(getWidth() + delta);
    if (onEnd) onEnd(next);
  };
  const onDoubleClick = () => {
    const next = apply(fallback);
    if (onEnd) onEnd(next);
  };

  handle.addEventListener('pointerdown', onPointerDown);
  handle.addEventListener('lostpointercapture', endDrag);
  handle.addEventListener('keydown', onKeyDown);
  handle.addEventListener('dblclick', onDoubleClick);
  doc.addEventListener('pointermove', onPointerMove);
  doc.addEventListener('pointerup', onPointerEnd);
  doc.addEventListener('pointercancel', onPointerEnd);
  view.addEventListener('blur', endDrag);

  return () => {
    endDrag();
    handle.removeEventListener('pointerdown', onPointerDown);
    handle.removeEventListener('lostpointercapture', endDrag);
    handle.removeEventListener('keydown', onKeyDown);
    handle.removeEventListener('dblclick', onDoubleClick);
    doc.removeEventListener('pointermove', onPointerMove);
    doc.removeEventListener('pointerup', onPointerEnd);
    doc.removeEventListener('pointercancel', onPointerEnd);
    view.removeEventListener('blur', endDrag);
  };
}

/**
 * Makes `button` the header's "+" and `menu` (a .sp-menu holding .sp-menu-item buttons) the
 * menu it opens, as Contacts' "+" opens Bulwark's context menu (contacts-sidebar.tsx:291-317;
 * components/ui/context-menu.tsx): under the button, in line with its end edge, kept inside
 * the frame; Escape and a press outside close it; the arrow keys, Home and End walk the
 * entries; choosing one closes it. Returns { open(), close(), detach() }.
 */
export function attachMenu(button, menu) {
  const doc = button.ownerDocument;
  const view = doc.defaultView;
  const entries = () => [...menu.querySelectorAll('.sp-menu-item')].filter((el) => !el.disabled && el.getAttribute('aria-disabled') !== 'true');
  const isOpen = () => !menu.hidden;
  button.setAttribute('aria-haspopup', 'menu');
  button.setAttribute('aria-expanded', 'false');
  menu.setAttribute('role', 'menu');
  menu.tabIndex = -1;
  menu.hidden = true;
  const place = () => {
    const at = button.getBoundingClientRect();
    const { width, height } = menu.getBoundingClientRect();
    const rtl = view.getComputedStyle(button).direction === 'rtl';
    const left = Math.max(4, Math.min(rtl ? at.left : at.right - width, view.innerWidth - width - 4));
    // Under the button; over it where there is no room below (a ⋮ in the sheet's footer).
    const below = at.bottom + 4;
    const top = below + height > view.innerHeight - 4 && at.top - 4 - height >= 4 ? at.top - 4 - height : below;
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
  };
  const close = (refocus = false) => {
    if (!isOpen()) return;
    menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (refocus) button.focus();
  };
  const open = (focusFirst = false) => {
    for (const el of menu.querySelectorAll('.sp-menu-item')) { el.setAttribute('role', 'menuitem'); el.tabIndex = -1; }
    for (const el of menu.querySelectorAll('.sp-menu-separator')) el.setAttribute('role', 'separator');
    menu.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    place();
    if (focusFirst) (entries()[0] || menu).focus(); else menu.focus({ preventScroll: true });
  };
  const onButton = (e) => { if (isOpen()) close(); else open(e.detail === 0); }; // detail 0: the keyboard pressed it
  const onButtonKey = (e) => { if (e.key === 'ArrowDown' && !isOpen()) { e.preventDefault(); open(true); } };
  const onMenuKey = (e) => {
    const list = entries();
    const i = list.indexOf(doc.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); (list[(i + 1) % list.length] || menu).focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); (list[(i - 1 + list.length) % list.length] || menu).focus(); }
    else if (e.key === 'Home') { e.preventDefault(); list[0]?.focus(); }
    else if (e.key === 'End') { e.preventDefault(); list[list.length - 1]?.focus(); }
    else if (e.key === 'Tab') close();
  };
  const onMenuClick = (e) => { if (e.target.closest('.sp-menu-item')) close(); };
  const onOutside = (e) => { if (isOpen() && !menu.contains(e.target) && !button.contains(e.target)) close(); };
  const onBlur = () => close();
  button.addEventListener('click', onButton);
  button.addEventListener('keydown', onButtonKey);
  menu.addEventListener('keydown', onMenuKey);
  menu.addEventListener('click', onMenuClick);
  doc.addEventListener('pointerdown', onOutside, true);
  view.addEventListener('blur', onBlur);
  view.addEventListener('resize', onBlur);
  return {
    open, close,
    detach() {
      close();
      button.removeEventListener('click', onButton);
      button.removeEventListener('keydown', onButtonKey);
      menu.removeEventListener('keydown', onMenuKey);
      menu.removeEventListener('click', onMenuClick);
      doc.removeEventListener('pointerdown', onOutside, true);
      view.removeEventListener('blur', onBlur);
      view.removeEventListener('resize', onBlur);
    },
  };
}

/** Below this width Bulwark is in its phone layout (hooks/use-media-query.ts:26). */
export const PHONE_BELOW = 600;

/** Calls fn(true or false) now and whenever the frame crosses Bulwark's phone width. Returns a function that stops it. */
export function watchPhone(view, fn) {
  const query = view.matchMedia(`(width < ${PHONE_BELOW}px)`);
  const tell = () => fn(query.matches);
  query.addEventListener('change', tell);
  tell();
  return () => query.removeEventListener('change', tell);
}

/**
 * List, then detail, for a panel that is the content, on a phone (.sp-stack on `root`).
 * show(true) when an item opens: the list's scroll place is kept. show(false) when it closes:
 * the list is back where it was. `scroller()` gives the element of the list that scrolls.
 * Returns { show(detail), shown() }.
 *
 * The browser's and the system's back: do NOT use history.pushState in a plugin frame. In
 * Bulwark 1.22.1 the frame is removed when its own history goes back (seen in the lab; the
 * host drops a frame that loads a second time, lib/plugin-sandbox/host-bridge.ts:451-462).
 * Go through the host instead: on a phone, when an item opens, call
 * api.ui.openPage(pageId, itemPath), which adds a step to the webmail's own history and hands
 * the page its `path`. Bulwark starts the page's frame again when the address changes (seen in
 * the lab), so keep the list's scroll place in sessionStorage and put it back when the page
 * starts on the list. The arrow in the detail's header closes the item in the frame.
 */
export function attachListDetail(root, { scroller } = {}) {
  let kept = 0;
  let shown = root.dataset.detail === 'true';
  return {
    show(detail) {
      if (detail === shown) return;
      shown = detail;
      if (detail) {
        kept = scroller?.()?.scrollTop ?? 0;
        root.dataset.detail = 'true';
      } else {
        root.dataset.detail = 'false';
        const el = scroller?.();
        if (el) el.scrollTop = kept;
      }
    },
    shown: () => shown,
  };
}

const FOCUSABLE = 'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/**
 * Makes the panel Bulwark's flyout (components/layout/edge-drawer.tsx, hooks/use-edge-drawer.ts):
 * off the start edge until opened, then over the page with the page dimmed behind it. The
 * focus goes to the current row, else the first control; Tab stays inside; Escape, a click
 * on the dimmed page and a swipe towards the start edge close it; closing gives the focus
 * back to what opened it. Closed, it is inert. (The swipe is not Bulwark's: Cameron asked
 * for it.) `onChange(open)` is told of every change. The plugin closes it when a row is
 * chosen. Returns { open(), close(), isOpen(), detach() }.
 */
export function attachDrawer(panel, { onChange } = {}) {
  const doc = panel.ownerDocument;
  let opener = null;
  let scrim = null;
  let touch = null;
  const isOpen = () => panel.dataset.open === 'true';
  const visible = () => [...panel.querySelectorAll(FOCUSABLE)].filter((el) => el.getClientRects().length > 0);
  // Off the page at once: becoming a drawer is not a slide.
  panel.style.transition = 'none';
  panel.classList.add('sp-drawer');
  panel.dataset.open = 'false';
  panel.inert = true;
  void panel.offsetWidth;
  panel.style.transition = '';

  const close = () => {
    if (!isOpen()) return;
    panel.dataset.open = 'false';
    panel.inert = true;
    scrim?.remove();
    scrim = null;
    const active = doc.activeElement;
    // A choice that moved the focus on (to the message box) keeps it there.
    if (!active || active === doc.body || panel.contains(active)) { if (opener?.isConnected) opener.focus(); }
    opener = null;
    onChange?.(false);
  };
  const open = () => {
    if (isOpen()) return;
    const active = doc.activeElement;
    opener = active && active !== doc.body && !panel.contains(active) ? active : null;
    scrim = doc.createElement('div');
    scrim.className = 'sp-scrim';
    scrim.setAttribute('aria-hidden', 'true');
    scrim.addEventListener('click', close);
    panel.before(scrim);
    panel.inert = false;
    panel.dataset.open = 'true';
    const current = panel.querySelector('[aria-current="true"]:not(:disabled), [aria-current="page"]:not(:disabled)');
    (current && current.getClientRects().length ? current : visible()[0])?.focus();
    onChange?.(true);
  };
  const onKey = (e) => {
    if (!isOpen()) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    const list = visible();
    if (!list.length) return;
    const first = list[0];
    const last = list[list.length - 1];
    if (e.shiftKey && (doc.activeElement === first || !panel.contains(doc.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  const onTouchStart = (e) => { const t = e.touches[0]; touch = t ? { x: t.clientX, y: t.clientY } : null; };
  const onTouchEnd = (e) => {
    const t = e.changedTouches[0];
    if (!touch || !t || !isOpen()) return;
    const rtl = doc.defaultView.getComputedStyle(panel).direction === 'rtl';
    const dx = (t.clientX - touch.x) * (rtl ? -1 : 1);
    if (dx < -60 && Math.abs(t.clientY - touch.y) < 40) close();
    touch = null;
  };
  panel.addEventListener('keydown', onKey);
  panel.addEventListener('touchstart', onTouchStart, { passive: true });
  panel.addEventListener('touchend', onTouchEnd, { passive: true });
  return {
    open, close, isOpen,
    detach() {
      close();
      panel.removeEventListener('keydown', onKey);
      panel.removeEventListener('touchstart', onTouchStart);
      panel.removeEventListener('touchend', onTouchEnd);
      panel.classList.remove('sp-drawer');
      delete panel.dataset.open;
      panel.inert = false;
    },
  };
}

/**
 * The theme skins the kit carries rules for (sidepanel.css, "A theme's skin"), each with the
 * fingerprint it is recognised by. A frame is not told which theme is on: it gets 47 variables,
 * a font stack and light or dark (Bulwark 1.22.1, lib/plugin-sandbox/host-theme.ts; the only
 * place a theme's id reaches a plugin is the onCustomThemeChange hook, in the background frame,
 * on a change, with ui:observe). So a skin is known by values only it sets: for Soluma Sunrise
 * its palette, four variables per mode (themes/soluma-sunrise/manifest.json: chart-1, unread,
 * secondary, card).
 *
 * How this can misfire: another theme with exactly these four values is taken for Sunrise (a
 * copy of it, which then gets its rows too); a Sunrise release that changes one of them is no
 * longer recognised, and the panel falls back to Bulwark's stock look until the fingerprint
 * follows (the kit's test fails against the theme's manifest when they drift apart); an admin
 * brand colour that overrides one of the four does the same.
 */
export const SKINS = {
  'soluma-sunrise': {
    light: { '--color-chart-1': '#f03d6e', '--color-unread': '#f03d6e', '--color-secondary': '#f6f0e6', '--color-card': '#ffffff' },
    dark: { '--color-chart-1': '#f03d6e', '--color-unread': '#ff6a45', '--color-secondary': '#1a1b1e', '--color-card': '#2a2b30' },
  },
};

/** The skin whose fingerprint these variables carry, or null. `read(name)` gives a variable's value. */
export function skinOf(read, dark) {
  for (const [id, modes] of Object.entries(SKINS)) {
    const want = modes[dark ? 'dark' : 'light'];
    if (Object.entries(want).every(([name, value]) => String(read(name) ?? '').trim().toLowerCase() === value)) return id;
  }
  return null;
}

/**
 * Keeps data-sp-skin on `root` in step with the theme the frame was handed: set when the
 * variables carry a known skin's fingerprint, removed otherwise, and looked at again whenever
 * Bulwark sends a new theme (it replaces a style element in <head> and toggles the dark class).
 * Returns a function that stops it.
 */
export function watchSkin(root) {
  const doc = root.ownerDocument;
  const view = doc.defaultView;
  const look = () => {
    const style = view.getComputedStyle(doc.documentElement);
    const id = skinOf((name) => style.getPropertyValue(name), doc.documentElement.classList.contains('dark'));
    if (id) root.dataset.spSkin = id; else delete root.dataset.spSkin;
  };
  const observer = new view.MutationObserver(look);
  observer.observe(doc.head, { childList: true, subtree: true, characterData: true });
  observer.observe(doc.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });
  look();
  return () => observer.disconnect();
}

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Tabler's chevron-down and chevron-right (MIT), the glyphs Bulwark's headings use. */
export const CHEVRON_DOWN = 'M6 9l6 6l6 -6';
export const CHEVRON_RIGHT = 'M9 6l6 6l-6 6';

function glyph(doc, path, className) {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: className })) svg.setAttribute(k, v);
  const p = doc.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', path);
  svg.appendChild(p);
  return svg;
}

function glyphs(doc, paths, className) {
  const svg = glyph(doc, paths[0], className);
  for (const d of paths.slice(1)) {
    const p = doc.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  }
  return svg;
}

/**
 * The Alert's tones (sidepanel.css "Alert"), as the Soluma design kit has them: the class, the
 * icon (Tabler's name and its paths, MIT) and the role. An error or a warning that answers an
 * action is role="alert", the rest role="status"; text that is there on load needs neither.
 */
const INFO_CIRCLE = ['M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0', 'M12 9h.01', 'M11 12h1v4h1'];
export const ALERT_TONES = Object.freeze({
  neutral: Object.freeze({ className: '', icon: 'info-circle', paths: INFO_CIRCLE, role: 'status' }),
  info: Object.freeze({ className: 'sp-alert--info', icon: 'info-circle', paths: INFO_CIRCLE, role: 'status' }),
  success: Object.freeze({ className: 'sp-alert--success', icon: 'circle-check', paths: ['M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0', 'M9 12l2 2l4 -4'], role: 'status' }),
  warning: Object.freeze({ className: 'sp-alert--warning', icon: 'alert-triangle', paths: ['M12 9v4', 'M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.536a1.914 1.914 0 0 0 -3.274 0', 'M12 16h.01'], role: 'alert' }),
  error: Object.freeze({ className: 'sp-alert--error', icon: 'alert-circle', paths: ['M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0', 'M12 8v4', 'M12 16h.01'], role: 'alert' }),
});
/** Tabler's x (MIT): the glyph of the button that dismisses an alert. */
export const X_PATHS = Object.freeze(['M18 6l-12 12', 'M6 6l12 12']);

/** The class of an alert of a tone ("sp-alert sp-alert--success"), compact or not. */
export function alertClass(tone = 'neutral', { compact = false } = {}) {
  const t = ALERT_TONES[tone] ?? ALERT_TONES.neutral;
  return ['sp-alert', t.className, compact ? 'sp-alert--compact' : ''].filter(Boolean).join(' ');
}

/**
 * An alert as an element, for a plugin that draws without a framework (one drawn with React
 * writes the same markup from ALERT_TONES and alertClass). `actions` are { label, onClick }:
 * the first is an outline button, the rest ghost, as the design kit sets them. With
 * `onDismiss` it gets the "x" at its end and removes itself when that is pressed; only make an
 * alert dismissible when nothing is lost by closing it.
 */
export function alertEl({ tone = 'neutral', title, body, actions = [], onDismiss, dismissLabel = 'Dismiss', compact = false, role, doc = document } = {}) {
  const t = ALERT_TONES[tone] ?? ALERT_TONES.neutral;
  const el = doc.createElement('div');
  el.className = alertClass(tone, { compact });
  el.setAttribute('role', role ?? t.role);
  el.appendChild(glyphs(doc, t.paths, 'sp-alert-icon'));
  const content = el.appendChild(doc.createElement('div'));
  content.className = 'sp-alert-content';
  const line = (className, text) => {
    if (text === undefined || text === null || text === '') return;
    const p = content.appendChild(doc.createElement('p'));
    p.className = className;
    if (text instanceof Node) p.appendChild(text); else p.textContent = String(text);
  };
  line('sp-alert-title', title);
  line('sp-alert-body', body);
  if (actions.length) {
    const row = content.appendChild(doc.createElement('div'));
    row.className = 'sp-alert-actions';
    actions.forEach((action, i) => {
      const b = row.appendChild(doc.createElement('button'));
      b.type = 'button';
      b.className = `sp-btn ${i === 0 ? 'sp-btn--outline' : 'sp-btn--ghost'} sp-btn--sm`;
      b.textContent = String(action.label);
      if (action.onClick) b.addEventListener('click', action.onClick);
    });
  }
  if (onDismiss) {
    const x = el.appendChild(doc.createElement('button'));
    x.type = 'button';
    x.className = 'sp-btn sp-btn--ghost sp-btn--sm sp-btn--icon';
    x.setAttribute('aria-label', dismissLabel);
    x.title = dismissLabel;
    x.appendChild(glyphs(doc, X_PATHS, ''));
    x.addEventListener('click', () => { el.remove(); onDismiss(); });
  }
  return el;
}

/** The two chevrons of a section toggle, as elements; sidepanel.css shows the one that applies. */
export function chevrons(doc = document) {
  return [glyph(doc, CHEVRON_DOWN, 'sp-chevron sp-chevron-open'), glyph(doc, CHEVRON_RIGHT, 'sp-chevron sp-chevron-closed')];
}

/** Folds or opens one section's markup: the toggle's aria-expanded and the body's hidden. */
export function setSectionOpen(section, open) {
  const toggle = section.querySelector('.sp-section-toggle');
  const body = section.querySelector('.sp-section-body');
  if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (body) body.hidden = !open;
}

/** Folds or opens one parent item's markup: aria-expanded on its toggle and the children's hidden. */
export function setTreeOpen(tree, open) {
  const toggle = tree.querySelector(':scope > .sp-parent > .sp-parent-toggle') || tree.querySelector(':scope > .sp-parent');
  const kids = tree.querySelector(':scope > .sp-children');
  if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (kids) kids.hidden = !open;
}

/**
 * Wires the parent items inside root (see sidepanel.css "A parent item and its children"):
 * each .sp-tree gets its chevrons (after the name, or in its .sp-parent-toggle), aria-expanded and
 * aria-controls, and a click on the toggle folds or opens it. A parent with a .sp-parent-toggle is
 * a place: its .sp-parent-link is left alone. `folded` is a Set of the folded ids
 * (`tree:<data-sp-tree>`), changed in place; `onChange(folded)` is called after each change.
 * A tree without data-sp-tree folds too, but is not kept. Returns a function that unwires.
 */
export function attachTree(root, { folded = new Set(), onChange, name = 'main' } = {}) {
  const doc = root.ownerDocument;
  const offs = [];
  [...root.querySelectorAll('.sp-tree')].forEach((tree, nth) => {
    const row = tree.querySelector(':scope > .sp-parent');
    const kids = tree.querySelector(':scope > .sp-children');
    if (!row) return;
    const own = row.querySelector(':scope > .sp-parent-toggle');
    const toggle = own || row;
    if (!toggle.querySelector(':scope > .sp-chevron')) {
      const pair = chevrons(doc);
      const label = own ? null : row.querySelector(':scope > .sp-item-label');
      if (label) label.after(...pair); else toggle.append(...pair);
    }
    const id = tree.dataset.spTree ? `tree:${tree.dataset.spTree}` : null;
    if (kids) {
      if (!kids.id) kids.id = `sp-kids-${name}-${tree.dataset.spTree || nth}`.replace(/[^A-Za-z0-9_-]/g, '_');
      toggle.setAttribute('aria-controls', kids.id);
    }
    setTreeOpen(tree, !(id && folded.has(id)));
    const onClick = () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      setTreeOpen(tree, open);
      if (id) {
        if (open) folded.delete(id); else folded.add(id);
        onChange?.(folded);
      }
    };
    toggle.addEventListener('click', onClick);
    offs.push(() => toggle.removeEventListener('click', onClick));
  });
  return () => { for (const off of offs) off(); };
}

/**
 * A panel written as plain HTML, wired up:
 *
 *   <div class="sp-root">
 *     <aside class="sp-panel" aria-label="Notes">
 *       <div class="sp-scroll">
 *         <div class="sp-section" data-sp-section="pinned">
 *           <div class="sp-section-head">
 *             <button type="button" class="sp-section-toggle"><span class="sp-section-title">Pinned</span></button>
 *           </div>
 *           <div class="sp-section-body"> <button type="button" class="sp-item">…</button> </div>
 *         </div>
 *       </div>
 *     </aside>
 *     <div class="sp-handle"></div>
 *     <main>…</main>
 *   </div>
 *
 * Options: api (the plugin API, for storage), name (which panel of the plugin), label (the
 * handle's name), min, max, fallback, minContent (px the rest of the row keeps; default 320),
 * skin (false: never apply a known theme's skin rules).
 * Resolves, once the kept state is applied, with { width(), setWidth(px), folded(), destroy() }.
 */
export async function mountPanel(root, { api, name = 'main', label, min = WIDTH_MIN, max = WIDTH_MAX, fallback = WIDTH_DEFAULT, minContent = 320, skin = true } = {}) {
  const panel = root.querySelector('.sp-panel');
  const handle = root.querySelector('.sp-handle');
  if (!panel) throw new Error('mountPanel: no .sp-panel inside the root');
  const store = panelStore(api, name);
  const kept = await store.load({ min, max, fallback });
  const folded = kept.folded;
  let width = kept.width ?? fallback;
  const show = (px) => { width = px; panel.style.setProperty('--sp-width', `${px}px`); };
  show(width);

  const sections = [...root.querySelectorAll('.sp-section[data-sp-section]')];
  const offs = [];
  for (const section of sections) {
    const id = section.dataset.spSection;
    const toggle = section.querySelector('.sp-section-toggle');
    const body = section.querySelector('.sp-section-body');
    if (!toggle) continue;
    if (!toggle.querySelector('.sp-chevron')) toggle.prepend(...chevrons(root.ownerDocument));
    if (body) {
      if (!body.id) body.id = `sp-body-${name}-${id}`.replace(/[^A-Za-z0-9_-]/g, '_');
      toggle.setAttribute('aria-controls', body.id);
    }
    setSectionOpen(section, !folded.has(id));
    const onClick = () => {
      if (folded.has(id)) folded.delete(id); else folded.add(id);
      setSectionOpen(section, !folded.has(id));
      store.saveFolded(folded);
    };
    toggle.addEventListener('click', onClick);
    offs.push(() => toggle.removeEventListener('click', onClick));
  }

  offs.push(attachTree(root, { folded, name, onChange: (set) => { store.saveFolded(set); } }));

  const add = root.querySelector('.sp-head-action[data-sp-menu]');
  const addMenu = add && root.ownerDocument.getElementById(add.dataset.spMenu);
  if (add && addMenu) offs.push(attachMenu(add, addMenu).detach);

  if (handle) {
    offs.push(attachResize(handle, {
      getWidth: () => width,
      setWidth: show,
      onEnd: (px) => { store.saveWidth(px); },
      min, max, fallback, label,
      maxFor: () => root.getBoundingClientRect().width - minContent,
    }));
  }
  // On a phone the panel is a flyout, opened by the menu button of the plugin's first row.
  let drawer = null;
  const toggle = root.querySelector('[data-sp-drawer-open]');
  const openDrawer = () => drawer?.open();
  const onPick = (e) => { if (drawer && e.target.closest('.sp-item')) drawer.close(); };
  if (toggle) {
    toggle.addEventListener('click', openDrawer);
    panel.addEventListener('click', onPick);
    offs.push(() => { toggle.removeEventListener('click', openDrawer); panel.removeEventListener('click', onPick); });
    offs.push(watchPhone(root.ownerDocument.defaultView, (phone) => {
      if (phone && !drawer) drawer = attachDrawer(panel);
      else if (!phone && drawer) { drawer.detach(); drawer = null; }
    }));
    offs.push(() => { drawer?.detach(); drawer = null; });
  }
  if (skin) offs.push(watchSkin(root));
  return {
    width: () => width,
    setWidth: (px) => { show(clampWidth(px, { min, max, fallback })); return store.saveWidth(width); },
    folded: () => new Set(folded),
    drawer: () => drawer,
    destroy: () => { for (const off of offs) off(); },
  };
}

// == The shell (kit 2.0) ==

/**
 * The Sunrise, the suite's mark colours, from the start edge to the end (soluma-io/design-kit, tokens/palette.json:
 * rose, coral, amber, gold). A plugin's mark is brand, not theme: it is the same in every theme, light and dark.
 */
export const SUNRISE_STOPS = Object.freeze([[0, '#F03D6E'], [0.36, '#FF6A45'], [0.7, '#FFA640'], [1, '#FFD873']]);

/**
 * Draws a mark in the Sunrise: `svg` is the glyph of the tool's icon in the rail (stroked paths on a 24 grid); it
 * gets a gradient across its view box and its stroke set to it. In the head of a shell the mark stands on a filled
 * tile that turns with the theme (dark on light, light on dark); the glyph stays the Sunrise on both (Cameron,
 * 2026-12-04: "the icon is still supposed to be sunrise, just the app background is dark light"). `id` must be
 * unique in the document. mountShell does this for a `.sp-head-mark > svg[data-sp-sunrise]`.
 */
export function sunriseMark(svg, id = 'sp-sunrise-mark') {
  const doc = svg.ownerDocument;
  const width = svg.viewBox && svg.viewBox.baseVal && svg.viewBox.baseVal.width ? svg.viewBox.baseVal.width : 24;
  let gradient = doc.getElementById(id);
  if (!gradient) {
    const defs = doc.createElementNS(SVG_NS, 'defs');
    gradient = doc.createElementNS(SVG_NS, 'linearGradient');
    gradient.id = id;
    gradient.setAttribute('gradientUnits', 'userSpaceOnUse');
    gradient.setAttribute('x1', '0'); gradient.setAttribute('y1', '0'); gradient.setAttribute('x2', String(width)); gradient.setAttribute('y2', '0');
    for (const [offset, colour] of SUNRISE_STOPS) {
      const stop = doc.createElementNS(SVG_NS, 'stop');
      stop.setAttribute('offset', String(offset));
      stop.setAttribute('stop-color', colour);
      gradient.append(stop);
    }
    defs.append(gradient);
    svg.prepend(defs);
  }
  svg.setAttribute('stroke', `url(#${id})`);
  return svg;
}

/** The secondary panel's limits and default: Mail's message list (stores/ui-store.ts:12-14). */
export const LIST_MIN = 240;
export const LIST_MAX = 600;
export const LIST_DEFAULT = 384;
/** The sheet's: Twenty's side panel (v2.65.1 SIDE_PANEL_CONSTRAINTS). */
export const SHEET_MIN = 320;
export const SHEET_MAX = 600;
export const SHEET_DEFAULT = 400;
/** The main view keeps this much; below it the list lends width, then the sheet lies over the page. */
export const MAIN_MIN = 400;
/** From this frame width up the panel is beside the page; below it (and above the phone width) it is a drawer. */
export const WIDE_FROM = 1100;

/**
 * The shell's kept state, on top of panelStore (same keys for the panel's width and what is folded):
 * `sidepanel:<name>:list` and `sidepanel:<name>:sheet` are the two other widths.
 */
export function shellStore(api, name = 'main') {
  const panel = panelStore(api, name);
  const storage = api && api.storage;
  const key = (k) => `sidepanel:${name}:${k}`;
  const num = async (k, limits) => {
    try {
      const v = storage ? await storage.get(key(k)) : null;
      return typeof v === 'number' && Number.isFinite(v) ? clampWidth(v, limits) : null;
    } catch { return null; }
  };
  const set = async (k, value) => {
    try { if (storage) await storage.set(key(k), Math.round(value)); } catch { /* kept for this visit only */ }
  };
  return {
    ...panel,
    /** { width, folded, list, sheet }: each width is null when none was kept. */
    async load(limits) {
      const [base, list, sheet] = await Promise.all([
        panel.load(limits),
        num('list', { min: LIST_MIN, max: LIST_MAX, fallback: LIST_DEFAULT }),
        num('sheet', { min: SHEET_MIN, max: SHEET_MAX, fallback: SHEET_DEFAULT }),
      ]);
      return { ...base, list, sheet };
    },
    saveList: (width) => set('list', width),
    saveSheet: (width) => set('sheet', width),
  };
}

/** 'phone', 'medium' or 'wide' for a frame this many px wide. */
export function layoutFor(width) {
  if (width < PHONE_BELOW) return 'phone';
  return width < WIDE_FROM ? 'medium' : 'wide';
}

/**
 * Keeps data-sp-layout on `root` in step with the root's own width (a frame is narrower than the
 * window: the webmail's rail and its side panel take their share) and calls fn(layout) on every
 * change. Returns a function that stops it.
 */
export function watchLayout(root, fn) {
  const view = root.ownerDocument.defaultView;
  let last = null;
  const look = () => {
    const layout = layoutFor(root.getBoundingClientRect().width || view.innerWidth);
    if (layout === last) return;
    last = layout;
    root.dataset.spLayout = layout;
    if (fn) fn(layout);
  };
  const ro = typeof view.ResizeObserver === 'function' ? new view.ResizeObserver(look) : null;
  if (ro) ro.observe(root); else view.addEventListener('resize', look);
  look();
  return () => { if (ro) ro.disconnect(); else view.removeEventListener('resize', look); };
}

/**
 * A list of rows (.sp-list holding .sp-row elements, each with data-id).
 *   onOpen(id, row)     a row was opened: a click, or Enter on it. The row gets aria-selected.
 *   onSelect(ids)       the ticked rows changed (a list of ids). With none, the list head is back.
 * Up and Down move between rows, Home and End go to the ends. Ctrl or Cmd with a click ticks a
 * row, Shift with a click ticks the range from the row opened or ticked last; so does a row's own
 * tick box (.sp-check). While any row is ticked the list has data-picking="true", the head
 * (.sp-list-head) is hidden and the bulk bar (.sp-list-bulk) shown, with the number in its
 * [data-sp-picked]; a [data-sp-clear] in it unticks all, a .sp-check in the head ticks all.
 * Returns { open(id), picked(), clear(), detach() }.
 */
export function attachList(list, { onOpen, onSelect } = {}) {
  const rows = () => [...list.querySelectorAll('.sp-row[data-id]')];
  const head = list.querySelector('.sp-list-head');
  const bulk = list.querySelector('.sp-list-bulk');
  const all = head ? head.querySelector('.sp-check') : null;
  let anchor = null;
  const picked = () => rows().filter((r) => r.dataset.checked === 'true').map((r) => r.dataset.id);
  const tell = () => {
    const ids = picked();
    const some = ids.length > 0;
    if (some) list.dataset.picking = 'true'; else delete list.dataset.picking;
    if (bulk) {
      bulk.hidden = !some;
      if (head) head.hidden = some;
      const count = bulk.querySelector('[data-sp-picked]');
      if (count) count.textContent = String(ids.length);
    }
    if (all) { all.checked = some && ids.length === rows().length; all.indeterminate = some && !all.checked; }
    if (onSelect) onSelect(ids);
  };
  const tick = (row, on) => {
    if (on) row.dataset.checked = 'true'; else delete row.dataset.checked;
    const box = row.querySelector(':scope > .sp-check');
    if (box) box.checked = on;
  };
  const open = (id) => {
    const row = rows().find((r) => r.dataset.id === id);
    for (const other of rows()) other.setAttribute('aria-selected', other === row ? 'true' : 'false');
    if (row) { anchor = row; if (onOpen) onOpen(id, row); }
  };
  const clear = () => { for (const r of rows()) tick(r, false); tell(); };
  const range = (to) => {
    const list_ = rows();
    const a = Math.max(0, list_.indexOf(anchor));
    const b = list_.indexOf(to);
    for (const r of list_.slice(Math.min(a, b), Math.max(a, b) + 1)) tick(r, true);
  };
  const onClick = (e) => {
    if (e.target.closest('[data-sp-clear]')) { clear(); return; }
    if (all && e.target === all) { for (const r of rows()) tick(r, all.checked); tell(); return; }
    const row = e.target.closest('.sp-row[data-id]');
    if (!row || !list.contains(row)) return;
    if (e.target.closest('.sp-row-actions')) return;
    const box = e.target.closest('.sp-check');
    if (box || e.ctrlKey || e.metaKey) {
      if (e.shiftKey) range(row); else tick(row, box ? box.checked : row.dataset.checked !== 'true');
      anchor = row;
      tell();
      return;
    }
    if (e.shiftKey) { range(row); tell(); return; }
    open(row.dataset.id);
  };
  const onKeyDown = (e) => {
    const row = e.target.closest('.sp-row[data-id]');
    if (!row || e.target !== row) return;
    const list_ = rows();
    const at = list_.indexOf(row);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: list_.length - 1 }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      list_[Math.max(0, Math.min(list_.length - 1, to))]?.focus();
    } else if ((e.key === 'Enter' || e.key === ' ') && row.tagName !== 'BUTTON') {
      e.preventDefault();
      open(row.dataset.id);
    } else if (e.key === 'Escape' && picked().length) {
      e.stopPropagation();
      clear();
    }
  };
  // A Shift click picks a range of rows; it must not also select their text.
  const onMouseDown = (e) => { if (e.shiftKey && e.target.closest('.sp-row[data-id]')) e.preventDefault(); };
  list.addEventListener('click', onClick);
  list.addEventListener('keydown', onKeyDown);
  list.addEventListener('mousedown', onMouseDown);
  if (bulk) bulk.hidden = true;
  return {
    open,
    picked,
    clear,
    detach: () => { list.removeEventListener('click', onClick); list.removeEventListener('keydown', onKeyDown); list.removeEventListener('mousedown', onMouseDown); },
  };
}

/** Tabler's dots-vertical and arrow-left (MIT): the footer's ⋮ and the head's back arrow. */
export const DOTS_PATHS = Object.freeze(['M12 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0', 'M12 19m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0', 'M12 5m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0']);
export const BACK_PATHS = Object.freeze(['M5 12l14 0', 'M5 12l6 6', 'M5 12l6 -6']);

/** True on a Mac (and an iPad), where the shortcut is Cmd+Enter; Ctrl+Enter elsewhere. */
export function isMac(view = globalThis) {
  const nav = view.navigator || {};
  return /mac|iphone|ipad/i.test((nav.userAgentData && nav.userAgentData.platform) || nav.platform || '');
}
/** The shortcut's hint as the footer's main action shows it: "⌘⏎" on a Mac, "Ctrl ⏎" elsewhere. */
export function shortcutHint(view = globalThis) {
  return isMac(view) ? '⌘⏎' : 'Ctrl ⏎';
}

/**
 * The sheet's footer bar (rule 3, kit 2.1): the action that carries the sheet's work out (Create,
 * Save, Send, Confirm) at the end, with its shortcut, and a ⋮ before it for the rest. Nothing of a
 * sheet's work floats under its content. Fills the sheet's .sp-sheet-foot (made when missing,
 * after .sp-sheet-body) and hides it when there is nothing to show.
 *   primary: { label, onClick, disabled, busy, shortcut = true }
 *   menu:    [{ label, onClick, danger, disabled } | 'separator']
 *   menuLabel: the ⋮'s accessible name ("More actions")
 * Returns { set(options), clear(), run(), detach() }. run() is what Ctrl or Cmd+Enter does: the
 * main action, unless it is disabled.
 */
export function sheetFooter(sheet, options = {}) {
  const doc = sheet.ownerDocument;
  const view = doc.defaultView;
  let foot = sheet.querySelector(':scope > .sp-sheet-foot');
  if (!foot) {
    foot = doc.createElement('div');
    foot.className = 'sp-sheet-foot';
    const body = sheet.querySelector(':scope > .sp-sheet-body');
    if (body) body.after(foot); else sheet.appendChild(foot);
  }
  const menuId = `${sheet.id || 'sp-sheet'}-more`;
  let menuOff = null;
  let primaryButton = null;
  let current = {};
  const clearOut = () => {
    if (menuOff) { menuOff(); menuOff = null; }
    doc.getElementById(menuId)?.remove();
    foot.replaceChildren();
    primaryButton = null;
  };
  const set = (next = {}) => {
    current = next;
    clearOut();
    const { primary, menu = [], menuLabel = 'More actions' } = next;
    const entries = menu.filter(Boolean);
    if (entries.length) {
      const more = foot.appendChild(doc.createElement('button'));
      more.type = 'button';
      more.className = 'sp-top-button';
      more.dataset.spSheetMore = '';
      more.setAttribute('aria-label', menuLabel);
      more.title = menuLabel;
      more.appendChild(glyphs(doc, DOTS_PATHS, ''));
      const list = doc.createElement('div');
      list.className = 'sp-menu';
      list.id = menuId;
      list.setAttribute('aria-label', menuLabel);
      for (const entry of entries) {
        if (entry === 'separator') { list.appendChild(doc.createElement('div')).className = 'sp-menu-separator'; continue; }
        const item = list.appendChild(doc.createElement('button'));
        item.type = 'button';
        item.className = entry.danger ? 'sp-menu-item sp-menu-item--danger' : 'sp-menu-item';
        item.textContent = String(entry.label);
        if (entry.disabled) item.disabled = true;
        if (entry.onClick) item.addEventListener('click', entry.onClick);
      }
      // The menu sits in the shell, not in the sheet, so the sheet's own overflow never cuts it.
      (sheet.closest('.sp-shell') || doc.body).appendChild(list);
      menuOff = attachMenu(more, list).detach;
    }
    if (primary) {
      const b = foot.appendChild(doc.createElement('button'));
      b.type = 'button';
      b.className = 'sp-btn sp-btn--xs';
      b.dataset.spSheetPrimary = '';
      b.appendChild(doc.createTextNode(String(primary.label)));
      if (primary.shortcut !== false) {
        const k = b.appendChild(doc.createElement('span'));
        k.className = 'sp-kbd';
        k.setAttribute('aria-hidden', 'true');
        k.textContent = shortcutHint(view);
        b.setAttribute('aria-keyshortcuts', isMac(view) ? 'Meta+Enter' : 'Control+Enter');
      }
      if (primary.disabled || primary.busy) b.disabled = true;
      if (primary.busy) b.setAttribute('aria-busy', 'true');
      if (primary.onClick) b.addEventListener('click', primary.onClick);
      primaryButton = b;
    }
    foot.hidden = !primary && !entries.length;
  };
  const run = () => { if (primaryButton && !primaryButton.disabled && sheet.contains(primaryButton)) { primaryButton.click(); return true; } return false; };
  // A footer written in the markup keeps its own buttons: its main action is the one marked data-sp-sheet-primary.
  const marked = foot.querySelector('[data-sp-sheet-primary]');
  if (options.primary || options.menu) set(options);
  else if (marked) primaryButton = marked;
  else if (!foot.children.length) foot.hidden = true;
  return {
    set,
    clear: () => set({}),
    run,
    get: () => current,
    detach: () => { if (menuOff) { menuOff(); menuOff = null; } doc.getElementById(menuId)?.remove(); },
  };
}

/**
 * The sheet (.sp-sheet inside a .sp-shell). It is opened only by an icon button that shows what it
 * opens: `open(opener)` takes that button, which is pressed (aria-pressed) while the sheet is
 * open; the same button again, the X at the end of the sheet's head ([data-sp-sheet-close]),
 * Escape, and on a medium frame a click on the dimmed page close it. The focus goes into the
 * sheet when it opens and back to the opener when it closes. Closed, it is not drawn.
 * The head (kit 2.1, rule 11): .sp-sheet-icon (the entity's icon on a tile, not a button), the
 * .sp-sheet-title, the X last; a [data-sp-sheet-back] button first, shown with `showBack(true)`
 * while a second view is open, calls `onBack`. The footer (rule 3): `setFooter({ primary, menu })`
 * (see sheetFooter); Ctrl or Cmd+Enter inside the sheet runs the main action.
 * `onChange(open, opener)` is told of every change. Returns { open(opener), close(), toggle(opener),
 * isOpen(), setFooter(options), footer, showBack(on), detach() }.
 */
export function attachSheet(sheet, { onChange, onBack, footer: footerOptions } = {}) {
  const doc = sheet.ownerDocument;
  const shell = sheet.closest('.sp-shell') || sheet.parentElement;
  let opener = null;
  let scrim = shell.querySelector(':scope > .sp-shell-scrim');
  if (!scrim) {
    scrim = doc.createElement('div');
    scrim.className = 'sp-shell-scrim';
    scrim.setAttribute('aria-hidden', 'true');
    sheet.before(scrim);
  }
  const footer = sheetFooter(sheet, footerOptions);
  const back = sheet.querySelector(':scope > .sp-sheet-head > [data-sp-sheet-back]');
  const showBack = (on) => { if (back) back.hidden = !on; };
  if (back && !back.hasAttribute('data-sp-shown')) showBack(false);
  const isOpen = () => sheet.dataset.open === 'true';
  const press = (on) => { if (opener) opener.setAttribute('aria-pressed', on ? 'true' : 'false'); };
  const close = () => {
    if (!isOpen()) return;
    sheet.dataset.open = 'false';
    delete shell.dataset.spSheet;
    press(false);
    const from = opener;
    opener = null;
    if (from && doc.contains(from) && from.getClientRects().length > 0) from.focus();
    if (onChange) onChange(false, from);
  };
  const open = (from) => {
    if (isOpen() && from && from !== opener) press(false);
    opener = from || opener || null;
    sheet.dataset.open = 'true';
    shell.dataset.spSheet = 'open';
    press(true);
    const first = sheet.querySelector('.sp-sheet-head [data-sp-sheet-close]') || sheet.querySelector(FOCUSABLE);
    if (first) first.focus();
    if (onChange) onChange(true, opener);
  };
  const toggle = (from) => { if (isOpen() && (!from || from === opener)) close(); else open(from); };
  const onKeyDown = (e) => {
    if (!isOpen() || e.defaultPrevented) return;
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey) {
      if (footer.run()) e.preventDefault();
      return;
    }
    if (e.key !== 'Escape') return;
    // A menu that is open inside the sheet closes first (its own handler stops the key).
    e.preventDefault();
    close();
  };
  const onClick = (e) => {
    if (e.target.closest('[data-sp-sheet-close]')) close();
    else if (back && e.target.closest('[data-sp-sheet-back]') && onBack) onBack();
  };
  sheet.addEventListener('keydown', onKeyDown);
  sheet.addEventListener('click', onClick);
  scrim.addEventListener('click', close);
  if (!isOpen()) sheet.dataset.open = 'false';
  return {
    open, close, toggle, isOpen, showBack,
    footer,
    setFooter: footer.set,
    detach: () => {
      sheet.removeEventListener('keydown', onKeyDown);
      sheet.removeEventListener('click', onClick);
      scrim.removeEventListener('click', close);
      footer.detach();
    },
  };
}

/**
 * A whole plugin page written as plain HTML with the kit's classes (see README, "The shell"):
 * the panel as mountPanel does it (kept width, folded sections, parent items, the "+" menu), plus
 * the account menu of the head (.sp-account[data-sp-menu]), the layout from the frame's width, the
 * panel as a drawer on a medium frame and on a phone (opened by any [data-sp-menu-button]), the
 * list's and the sheet's kept widths and handles (.sp-handle--list, .sp-handle--sheet), the list
 * (attachList) and the sheet (attachSheet; any [data-sp-sheet-open] button opens it, as its icon).
 * On a phone a row that opens shows the main view (data-sp-view="detail"); [data-sp-back] returns.
 * A configuration page's parts (2.1): every .sp-tabs (attachTabs) and .sp-switch (attachSwitch).
 * Options: api, name, labels { panel, list, sheet }, onOpen(id, row), onSelect(ids), onSheetBack(),
 * sheetFooter ({ primary, menu }, see sheetFooter), skin.
 * Returns { panel, list, sheet, layout(), showDetail(on), destroy() }.
 */
export async function mountShell(root, { api, name = 'main', labels = {}, onOpen, onSelect, onSheetBack, sheetFooter: footerOptions, skin = true } = {}) {
  const doc = root.ownerDocument;
  const offs = [];
  const store = shellStore(api, name);
  const kept = await store.load();
  const panelEl = root.querySelector(':scope > .sp-panel');
  const listEl = root.querySelector('.sp-list');
  const sheetEl = root.querySelector(':scope > .sp-sheet');

  const panel = panelEl ? await mountPanel(root, { api, name, label: labels.panel, skin }) : null;
  if (panel) offs.push(panel.destroy);
  else if (skin) offs.push(watchSkin(root));

  const mark = root.querySelector('.sp-head-mark > svg[data-sp-sunrise]');
  if (mark) sunriseMark(mark, `sp-sunrise-${name}`.replace(/[^A-Za-z0-9_-]/g, '_'));

  const account = root.querySelector('.sp-account[data-sp-menu]');
  const accountMenu = account && doc.getElementById(account.dataset.spMenu);
  if (account && accountMenu) offs.push(attachMenu(account, accountMenu).detach);

  // The list's width: kept, dragged at its end edge.
  let listWidth = kept.list ?? LIST_DEFAULT;
  const showList = (px) => { listWidth = px; listEl.style.setProperty('--sp-list-width', `${px}px`); };
  const listHandle = root.querySelector('.sp-handle.sp-handle--list');
  if (listEl) {
    showList(listWidth);
    if (listHandle) {
      offs.push(attachResize(listHandle, {
        getWidth: () => listEl.getBoundingClientRect().width,
        setWidth: showList,
        onEnd: (px) => { store.saveList(px); },
        min: LIST_MIN, max: LIST_MAX, fallback: LIST_DEFAULT, label: labels.list,
        maxFor: () => listEl.parentElement.getBoundingClientRect().width - MAIN_MIN,
      }));
    }
  }

  // The sheet: kept width, dragged at its start edge; over the page where there is no room beside it.
  let sheetWidth = kept.sheet ?? SHEET_DEFAULT;
  const showSheet = (px) => { sheetWidth = px; sheetEl.style.setProperty('--sp-sheet-width', `${px}px`); };
  const room = () => {
    if (!sheetEl) return;
    const need = (panelEl && !panelEl.classList.contains('sp-drawer') ? panelEl.getBoundingClientRect().width : 0) + (listEl ? LIST_MIN : 0) + MAIN_MIN + sheetWidth;
    if (root.dataset.spLayout === 'wide' && root.getBoundingClientRect().width < need) root.dataset.spOver = 'true'; else delete root.dataset.spOver;
  };
  let sheet = null;
  if (sheetEl) {
    showSheet(sheetWidth);
    sheet = attachSheet(sheetEl, { onChange: room, onBack: onSheetBack, footer: footerOptions });
    offs.push(sheet.detach);
    const sheetHandle = root.querySelector(':scope > .sp-handle.sp-handle--sheet');
    if (sheetHandle) {
      offs.push(attachResize(sheetHandle, {
        getWidth: () => sheetWidth,
        setWidth: (px) => { showSheet(px); room(); },
        onEnd: (px) => { store.saveSheet(px); },
        min: SHEET_MIN, max: SHEET_MAX, fallback: SHEET_DEFAULT, label: labels.sheet, edge: 'start',
      }));
    }
    const onOpener = (e) => {
      const button = e.target.closest('[data-sp-sheet-open]');
      if (button && root.contains(button)) sheet.toggle(button);
    };
    root.addEventListener('click', onOpener);
    offs.push(() => root.removeEventListener('click', onOpener));
  }

  // On a phone: the list, then the main view over it.
  const showDetail = (on) => { if (on) root.dataset.spView = 'detail'; else delete root.dataset.spView; };
  const onBack = (e) => { if (e.target.closest('[data-sp-back]')) showDetail(false); };
  root.addEventListener('click', onBack);
  offs.push(() => root.removeEventListener('click', onBack));

  const list = listEl ? attachList(listEl, { onOpen: (id, row) => { showDetail(true); if (onOpen) onOpen(id, row); }, onSelect }) : null;
  if (list) offs.push(list.detach);

  // The panel beside the page on a wide frame, a drawer on a medium one and on a phone.
  let drawer = null;
  const onMenuButton = (e) => { if (drawer && e.target.closest('[data-sp-menu-button]')) drawer.open(); };
  const onPick = (e) => { if (drawer && e.target.closest('.sp-item:not(.sp-parent)')) drawer.close(); };
  root.addEventListener('click', onMenuButton);
  if (panelEl) panelEl.addEventListener('click', onPick);
  offs.push(() => { root.removeEventListener('click', onMenuButton); if (panelEl) panelEl.removeEventListener('click', onPick); });
  let layout = 'wide';
  offs.push(watchLayout(root, (next) => {
    layout = next;
    if (panelEl) {
      if (next !== 'wide' && !drawer) drawer = attachDrawer(panelEl);
      else if (next === 'wide' && drawer) { drawer.detach(); drawer = null; }
    }
    room();
  }));
  offs.push(() => { drawer?.detach(); drawer = null; });

  // A configuration page's tabs and switches.
  for (const nav of root.querySelectorAll('.sp-tabs')) offs.push(attachTabs(nav).detach);
  for (const sw of root.querySelectorAll('.sp-switch')) offs.push(attachSwitch(sw).detach);

  return {
    panel, list, sheet,
    layout: () => layout,
    drawer: () => drawer,
    showDetail,
    destroy: () => { for (const off of offs.reverse()) off(); },
  };
}

/* == Configuration pages (kit 2.1, rules 13 and 14) == */

/** The one quiet line a list, the main view or a sheet's body shows while it loads (rule 12): no skeletons. */
export function loadingLine(text = 'Loading…', doc = document) {
  const p = doc.createElement('p');
  p.className = 'sp-loading';
  p.setAttribute('role', 'status');
  p.textContent = text;
  return p;
}

/** Room the "+N More" button takes, and the gap between tabs (sidepanel.css .sp-tabs-row). */
const MORE_ROOM = 96;
const TAB_GAP = 4;

/**
 * Centred configuration tabs (.sp-tabs > .sp-tabs-row > a.sp-tab, the current one aria-current="page").
 * Each tab is its own address (a link), so reload and back keep it. Tabs that do not fit fold into
 * "+N More" with a chevron and a menu of the folded ones; the current tab always stays in the row,
 * taking the last place when it would fold. On a phone (below 600 px) nothing folds: the row scrolls
 * sideways. One tab only: the bar is not drawn. `label(n)` writes the button's text. Returns
 * { update(), detach() }.
 */
export function attachTabs(nav, { label = (n) => `+${n} More` } = {}) {
  const doc = nav.ownerDocument;
  const view = doc.defaultView;
  const row = nav.querySelector('.sp-tabs-row') || nav;
  const tabs = () => [...row.querySelectorAll(':scope > .sp-tab:not(.sp-tabs-more)')];
  if (tabs().length < 2) { nav.hidden = true; return { update() {}, detach() {} }; }
  let more = row.querySelector(':scope > .sp-tabs-more');
  if (!more) {
    more = row.appendChild(doc.createElement('button'));
    more.type = 'button';
    more.className = 'sp-tab sp-tabs-more';
    more.append(doc.createTextNode(''), glyph(doc, CHEVRON_DOWN, ''));
  }
  const menu = doc.createElement('div');
  menu.className = 'sp-menu';
  menu.id = `${nav.id || 'sp-tabs'}-more`;
  menu.setAttribute('aria-label', nav.getAttribute('aria-label') || 'More tabs');
  (nav.closest('.sp-shell') || doc.body).appendChild(menu);
  const menuCtl = attachMenu(more, menu);
  const update = () => {
    const all = tabs();
    for (const t of all) delete t.dataset.spFolded;
    more.style.display = 'none';
    if (view.innerWidth < PHONE_BELOW) return;
    const room = nav.clientWidth - parseFloat(view.getComputedStyle(nav).paddingInlineStart) - parseFloat(view.getComputedStyle(nav).paddingInlineEnd);
    const widths = all.map((t) => t.getBoundingClientRect().width + TAB_GAP);
    if (widths.reduce((a, b) => a + b, 0) <= room) return;
    let used = MORE_ROOM;
    let fit = 0;
    while (fit < widths.length && used + widths[fit] <= room) used += widths[fit++];
    fit = Math.max(1, fit);
    let shown = all.slice(0, fit);
    const cur = all.findIndex((t) => t.getAttribute('aria-current') === 'page');
    if (cur >= fit) shown = [...all.slice(0, fit - 1), all[cur]];
    const folded = all.filter((t) => !shown.includes(t));
    for (const t of folded) t.dataset.spFolded = '';
    more.style.display = '';
    more.firstChild.textContent = label(folded.length);
    const items = folded.map((t) => {
      const a = doc.createElement('a');
      a.className = 'sp-menu-item';
      a.href = t.getAttribute('href') || '#';
      for (const n of t.childNodes) a.appendChild(n.cloneNode(true));
      // The tab itself does the work (its link, or the plugin's own handler on it).
      a.addEventListener('click', (e) => { e.preventDefault(); t.click(); });
      return a;
    });
    menu.replaceChildren(...items);
  };
  const ro = new view.ResizeObserver(() => update());
  ro.observe(nav);
  update();
  return {
    update,
    detach() { ro.disconnect(); menuCtl.detach(); menu.remove(); },
  };
}

/**
 * A switch: a <button class="sp-switch" role="switch" aria-checked="false"> with an aria-label (or
 * an aria-labelledby on the row's title). A click or Space flips it; `onChange(checked)` is told.
 * Returns { set(checked), get(), detach() }.
 */
export function attachSwitch(button, { onChange } = {}) {
  button.setAttribute('role', 'switch');
  if (button.tagName === 'BUTTON') button.type = 'button';
  if (!button.hasAttribute('aria-checked')) button.setAttribute('aria-checked', 'false');
  const get = () => button.getAttribute('aria-checked') === 'true';
  const set = (on) => button.setAttribute('aria-checked', on ? 'true' : 'false');
  const onClick = () => {
    if (button.disabled) return;
    set(!get());
    if (onChange) onChange(get());
    button.dispatchEvent(new button.ownerDocument.defaultView.CustomEvent('sp-change', { bubbles: true, detail: { checked: get() } }));
  };
  button.addEventListener('click', onClick);
  return { set, get, detach: () => button.removeEventListener('click', onClick) };
}

/**
 * A control on a configuration page that saves itself, as Twenty's settings do (no Save button):
 * a text field `delay` ms after typing stops (500 by default; 400 on an entity page's name, as
 * Twenty) and when it is left, a select or a switch at once. `save(value)` returns or resolves to
 * nothing, or to { error: 'text' } (or throws) when the value is refused: the error is shown under
 * the field (.sp-field-error, made when missing), the control is marked aria-invalid, and the value
 * stays in it. `status` (an element with role="status", for screen readers) is told "Saving…",
 * "Saved." or "Not saved.". Returns { flush(), detach() }.
 */
export function attachAutosave(control, { save, delay = 500, status, value: read } = {}) {
  const doc = control.ownerDocument;
  const view = doc.defaultView;
  const isSwitch = control.getAttribute('role') === 'switch';
  const isText = !isSwitch && (control.tagName === 'TEXTAREA' || (control.tagName === 'INPUT' && !['checkbox', 'radio', 'color', 'range'].includes(control.type)));
  const field = control.closest('.sp-field, .sp-setting');
  const valueOf = read || (() => (isSwitch ? control.getAttribute('aria-checked') === 'true' : control.type === 'checkbox' ? control.checked : control.value));
  let errorEl = field && field.querySelector('.sp-field-error');
  const showError = (text) => {
    if (!field) return;
    if (!errorEl) {
      errorEl = doc.createElement('p');
      errorEl.className = 'sp-field-error';
      errorEl.id = `${control.id || 'sp-field'}-error`;
      (field.querySelector('.sp-setting-text') || field).appendChild(errorEl);
    }
    errorEl.textContent = text || '';
    errorEl.hidden = !text;
    if (text) { control.setAttribute('aria-invalid', 'true'); control.setAttribute('aria-describedby', errorEl.id); }
    else control.removeAttribute('aria-invalid');
  };
  const say = (text) => { if (status) status.textContent = text; };
  let timer = 0;
  let last = valueOf();
  let pending = false;
  const flush = async () => {
    view.clearTimeout(timer);
    if (!pending) return;
    pending = false;
    const value = valueOf();
    if (value === last) return;
    say('Saving…');
    let outcome;
    try { outcome = await save(value); } catch (err) { outcome = { error: (err && err.message) || 'Not saved.' }; }
    if (outcome && outcome.error) { showError(String(outcome.error)); say('Not saved.'); return; }
    last = value;
    showError('');
    say('Saved.');
  };
  const onInput = () => { pending = true; view.clearTimeout(timer); timer = view.setTimeout(flush, delay); };
  const onNow = () => { pending = true; flush(); };
  if (isText) {
    control.addEventListener('input', onInput);
    control.addEventListener('blur', flush);
  } else if (isSwitch) control.addEventListener('sp-change', onNow);
  else control.addEventListener('change', onNow);
  return {
    flush,
    detach() {
      view.clearTimeout(timer);
      control.removeEventListener('input', onInput);
      control.removeEventListener('blur', flush);
      control.removeEventListener('sp-change', onNow);
      control.removeEventListener('change', onNow);
    },
  };
}

/**
 * A configuration list's search (rule 14): as the person types, the table's rows (.sp-table-row
 * other than the head) whose text does not hold the words are hidden, and the table's
 * .sp-table-empty line says `noMatch` ("No members match your search") when none is left, or
 * `empty` ("No members") when the table has no rows at all. Returns { filter(text), detach() }.
 */
export function attachTableSearch(input, table, { empty = 'Nothing here', noMatch = 'Nothing matches your search' } = {}) {
  const doc = table.ownerDocument;
  let line = table.querySelector('.sp-table-empty');
  if (!line) {
    line = table.appendChild(doc.createElement('p'));
    line.className = 'sp-table-empty';
  }
  const rows = () => [...table.querySelectorAll('.sp-table-row:not(.sp-table-head)')];
  const filter = (text) => {
    const words = String(text || '').toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    const all = rows();
    for (const r of all) {
      const hay = r.textContent.toLowerCase();
      const ok = words.every((w) => hay.includes(w));
      r.hidden = !ok;
      if (ok) shown += 1;
    }
    line.textContent = all.length === 0 ? empty : noMatch;
    line.hidden = shown > 0;
  };
  const onInput = () => filter(input.value);
  input.addEventListener('input', onInput);
  filter(input.value);
  return { filter, detach: () => input.removeEventListener('input', onInput) };
}

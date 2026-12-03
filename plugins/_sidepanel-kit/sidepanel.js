// Side panel kit 1.1.0 for Bulwark plugins (soluma-io/bulwark, plugins/_sidepanel-kit).
// SPDX-License-Identifier: AGPL-3.0-only
//
// The behaviour that goes with sidepanel.css, with no dependency and no framework:
//   panelStore(api, name)   the panel's width and folded sections, kept per plugin (api.storage)
//   attachResize(handle, …) Bulwark's resize handle: drag, arrow keys, double-click to reset
//   attachMenu(button, menu) the header's "+" and its menu, as Contacts has
//   mountPanel(root, …)     both of the above for a panel written as plain HTML
//   chevrons()              the two chevron glyphs of a section heading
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
export const KIT_VERSION = '1.1.0';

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
 * The handle gets role="separator", tabindex="0" and the size as its value. Returns a
 * function that takes it all off again.
 */
export function attachResize(handle, { getWidth, setWidth, onEnd, min = WIDTH_MIN, max = WIDTH_MAX, fallback = WIDTH_DEFAULT, maxFor, label } = {}) {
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
  const sign = () => (view.getComputedStyle(handle).direction === 'rtl' ? -1 : 1);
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
    const width = menu.getBoundingClientRect().width;
    const rtl = view.getComputedStyle(button).direction === 'rtl';
    const left = Math.max(4, Math.min(rtl ? at.left : at.right - width, view.innerWidth - width - 4));
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(at.bottom + 4)}px`;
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
 * handle's name), min, max, fallback, minContent (px the rest of the row keeps; default 320).
 * Resolves, once the kept state is applied, with { width(), setWidth(px), folded(), destroy() }.
 */
export async function mountPanel(root, { api, name = 'main', label, min = WIDTH_MIN, max = WIDTH_MAX, fallback = WIDTH_DEFAULT, minContent = 320 } = {}) {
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
  return {
    width: () => width,
    setWidth: (px) => { show(clampWidth(px, { min, max, fallback })); return store.saveWidth(width); },
    folded: () => new Set(folded),
    destroy: () => { for (const off of offs) off(); },
  };
}

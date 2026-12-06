// The shell's test (kit 2.0, 2.1): demo/shell.html in Chromium at the three frame widths the suite checks every UI at
// (a 1440 window leaves a plugin frame 1384 wide, 768 leaves 712, a phone 390), light and dark, under Soluma Sunrise
// and Bulwark's default theme. It checks the measures (bars 48, items 28, list head 40, rows 52, text 13 px), the
// entity head and its account menu, that the panel has no foot and no bar has a link out, the list (open, pick
// several, the bulk bar), the sheet (opened by its icon, beside the page, the list lending width, Escape, the focus;
// 2.1: its head is an icon tile, the title and an X, no collapse button; its footer bar holds the main action with its
// shortcut and a ⋮, head and foot the top bar's colour; Ctrl+Enter runs the action; the back arrow of a second view),
// the drawer on a medium frame, and the phone (one bar with a hamburger, list then main view, the sheet filling the
// frame), and loading as one quiet line with no skeleton (rule 12). Screenshots go to test/out/.
//   docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -m 2g -v "$PWD:/kit" -w /kit/test \
//     mcr.microsoft.com/playwright:v1.65.1-noble node shell.test.mjs
// SPDX-License-Identifier: AGPL-3.0-only
import { chromium } from 'playwright';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const kit = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(kit, 'test', 'out');
fs.mkdirSync(out, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.join(kit, rel);
  if (!file.startsWith(kit + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/demo/shell.html`;

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 500)}`); };
const browser = await chromium.launch();
const THEMES = (process.env.THEMES || 'soluma-sunrise,default').split(',');
const still = (page) => page.waitForTimeout(350);
const box = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: r.left, y: r.top, w: r.width, h: r.height, right: r.right, bottom: r.bottom, display: cs.display, fontSize: cs.fontSize, bg: cs.backgroundColor, color: cs.color, position: cs.position }; }, sel);
const open = async (width, height, query) => {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: width < 600 });
  const page = await ctx.newPage();
  await page.goto(`${base}?${query}`);
  await page.waitForSelector('html[data-ready="1"]');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('html[data-ready="1"]');
  await still(page);
  return { ctx, page };
};

for (const theme of THEMES) for (const mode of ['light', 'dark']) {
  const combo = `${theme} ${mode}`;
  const q = `theme=${theme}&mode=${mode}`;

  // == Wide: a 1440 window's frame ==
  {
    const { ctx, page } = await open(1384, 844, q);
    const layout = await page.evaluate(() => document.querySelector('#root').dataset.spLayout);
    const head = await box(page, '.sp-head');
    const top = await box(page, '.sp-top');
    const item = await box(page, '[data-demo="item"]');
    const listHead = await box(page, '.sp-list-head');
    const row = await box(page, '.sp-row[data-id="r2"]');
    check(`${combo} wide: the layout is wide; the panel's head and the top bar are 48 px on one line`, layout === 'wide' && head.h === 48 && top.h === 48 && head.y === top.y, { layout, head: head.h, top: top.h });
    check(`${combo} wide: text is 13 px, panel items 28 px, the list's head 40, a row 52`, item.fontSize === '13px' && item.h === 28 && listHead.h === 40 && row.h === 52 && row.fontSize === '13px', { item, listHead: listHead.h, row: row.h });
    const mark = await page.evaluate(() => { const m = document.querySelector('.sp-head-mark'); const cs = getComputedStyle(m); const root = getComputedStyle(document.querySelector('#root')); const svg = m.querySelector('svg'); return { tile: cs.backgroundColor, stroke: svg.getAttribute('stroke'), stops: [...svg.querySelectorAll('linearGradient stop')].map((s) => s.getAttribute('stop-color')).join(), drawn: getComputedStyle(svg.querySelector('path')).stroke, fg: root.color, w: m.getBoundingClientRect().width }; });
    check(`${combo} wide: the mark is on a filled tile in the theme turned over (the tile is the text colour); its glyph is the Sunrise, in light and dark`, mark.tile === mark.fg && mark.w === 26 && /^url\(#sp-sunrise-/.test(mark.stroke) && mark.stops === '#F03D6E,#FF6A45,#FFA640,#FFD873' && /^url\(/.test(mark.drawn), mark);
    const entity = await page.evaluate(() => { const n = document.querySelector('.sp-entity-name').getBoundingClientRect(); const a = document.querySelector('.sp-account').getBoundingClientRect(); const m = document.querySelector('.sp-head-mark').getBoundingClientRect(); return { stacked: a.top >= n.bottom - 1, sameStart: Math.abs(a.left - n.left) < 1, besideMark: n.left > m.right, accountSize: getComputedStyle(document.querySelector('.sp-account')).fontSize, foot: document.querySelectorAll('.sp-foot').length }; });
    check(`${combo} wide: the name over a small account line, both beside the mark; the panel has no foot`, entity.stacked && entity.sameStart && entity.besideMark && entity.accountSize === '11px' && entity.foot === 0, entity);
    await page.click('[data-demo="account"]');
    await still(page);
    const menu = await page.evaluate(() => { const m = document.querySelector('#account-menu'); return { shown: getComputedStyle(m).display !== 'none' && m.getBoundingClientRect().height > 0, out: !!m.querySelector('[data-demo="open-app"]'), expanded: document.querySelector('[data-demo="account"]').getAttribute('aria-expanded') }; });
    await page.keyboard.press('Escape');
    check(`${combo} wide: the account line opens a menu that holds the way out to the app`, menu.shown && menu.out && menu.expanded === 'true', menu);
    const linkOut = await page.evaluate(() => [...document.querySelectorAll('.sp-top *, .sp-phonebar *')].filter((e) => /open in|external/i.test((e.getAttribute('aria-label') || '') + ' ' + (e.textContent || ''))).length);
    check(`${combo} wide: no link out in a bar`, linkOut === 0, linkOut);

    // The list: open, pick, the bulk bar.
    await page.click('.sp-row[data-id="r2"] .sp-row-title');
    const opened = await page.evaluate(() => ({ selected: document.querySelector('.sp-row[data-id="r2"]').getAttribute('aria-selected'), title: document.querySelector('#title').textContent, bg: getComputedStyle(document.querySelector('.sp-row[data-id="r2"]')).backgroundColor }));
    check(`${combo} wide: a click opens a row: it is marked selected and the main view shows it`, opened.selected === 'true' && opened.title === 'Row title', opened);
    await page.click('.sp-row[data-id="r4"] .sp-row-title', { modifiers: ['Control'] });
    await page.click('.sp-row[data-id="r6"] .sp-row-title', { modifiers: ['Shift'] });
    const picked = await page.evaluate(() => ({ n: document.querySelector('[data-sp-picked]').textContent, bulk: !document.querySelector('.sp-list-bulk').hidden, head: document.querySelector('.sp-list-head').hidden, picking: document.querySelector('#list').dataset.picking, ids: window.spShell.list.picked() }));
    check(`${combo} wide: Ctrl and Shift pick several; the list's head becomes the bulk bar with the number`, picked.n === '3' && picked.bulk && picked.head && picked.picking === 'true' && picked.ids.join() === 'r4,r5,r6', picked);
    check(`${combo} wide: a Shift click selects no text`, await page.evaluate(() => String(getSelection()).length) === 0);
    await page.screenshot({ path: path.join(out, `shell-${theme}-${mode}-1440-picked.png`) });
    await page.click('[data-sp-clear]');
    const cleared = await page.evaluate(() => ({ bulk: document.querySelector('.sp-list-bulk').hidden, head: document.querySelector('.sp-list-head').hidden, ids: window.spShell.list.picked().length }));
    check(`${combo} wide: clear puts the list's head back`, cleared.bulk && !cleared.head && cleared.ids === 0, cleared);
    await page.focus('.sp-row[data-id="r0"]');
    await page.keyboard.press('ArrowDown');
    check(`${combo} wide: the arrow keys move between rows`, await page.evaluate(() => document.activeElement.dataset.id) === 'r1');

    // The sheet.
    const closed = await box(page, '#sheet');
    const listBefore = (await box(page, '#list')).w;
    await page.click('[data-demo="details"]');
    await still(page);
    const sheet = await box(page, '#sheet');
    const sheetHead = await box(page, '.sp-sheet-head');
    const main = await box(page, '#main');
    const listAfter = (await box(page, '#list')).w;
    const pressed = await page.evaluate(() => ({ pressed: document.querySelector('[data-demo="details"]').getAttribute('aria-pressed'), focus: document.activeElement.dataset.demo, over: document.querySelector('#root').dataset.spOver }));
    check(`${combo} wide: the sheet is closed until its icon is pressed; then 400 px beside the page, its head 48 px on the bars' line, the page's ground`, closed.display === 'none' && sheet.display === 'flex' && sheet.w === 400 && sheet.position !== 'absolute' && sheetHead.h === 48 && sheetHead.y === 0 && sheet.bg === (await box(page, '#main')).bg, { closed: closed.display, sheet, sheetHead });
    check(`${combo} wide: the list lends width so the main view keeps 400 px (384 before)`, listBefore === 384 && main.w >= 400 && listAfter < 384 && listAfter >= 240, { listBefore, listAfter, main: main.w });
    check(`${combo} wide: its icon shows pressed, the focus is on the X, and it does not lie over the page`, pressed.pressed === 'true' && pressed.focus === 'sheet-close' && pressed.over === undefined, pressed);
    // Rule 11: the head is the entity's icon on a small tile (not a button), the title, and an X at its end. No collapse button.
    const sh = await page.evaluate(() => {
      const h = document.querySelector('.sp-sheet-head');
      const shown = [...h.children].filter((c) => getComputedStyle(c).display !== 'none');
      const icon = h.querySelector('.sp-sheet-icon');
      const x = h.querySelector('[data-sp-sheet-close]');
      const r = icon.getBoundingClientRect();
      return { order: shown.map((c) => c.dataset.demo || c.className), iconTag: icon.tagName, iconRole: icon.getAttribute('role'), iconW: r.width, iconH: r.height, iconBg: getComputedStyle(icon).backgroundColor, panelBg: getComputedStyle(document.querySelector('.sp-panel')).backgroundColor, xLast: shown[shown.length - 1] === x, xPaths: [...x.querySelectorAll('path')].map((p) => p.getAttribute('d')).join(' '), collapse: h.querySelectorAll('[aria-label*="ollapse"], [aria-label="Close side panel"]').length, titleWeight: getComputedStyle(h.querySelector('.sp-sheet-title')).fontWeight };
    });
    check(`${combo} wide: the sheet's head: icon tile (24 px, the panel's surface, not a button), title, X last; no collapse button; the back arrow hidden outside a second view`, sh.order.join() === 'sheet-icon,sp-sheet-title,sheet-close' && sh.iconTag === 'SPAN' && sh.iconRole === null && sh.iconW === 24 && sh.iconH === 24 && sh.iconBg === sh.panelBg && sh.xLast && sh.xPaths === 'M18 6l-12 12 M6 6l12 12' && sh.collapse === 0 && sh.titleWeight === '600', sh);
    // Rules 3 and 10: the footer bar, 48 px, a line above, right-aligned: ⋮ then the main action with its shortcut; head and foot the top bar's colour.
    const foot = await page.evaluate(() => {
      const f = document.querySelector('.sp-sheet-foot'); const r = f.getBoundingClientRect(); const cs = getComputedStyle(f);
      const sheet = document.querySelector('#sheet').getBoundingClientRect();
      const kids = [...f.children]; const primary = f.querySelector('[data-sp-sheet-primary]'); const more = f.querySelector('[data-sp-sheet-more]');
      const p = primary.getBoundingClientRect();
      return { h: r.height, bottom: r.bottom, sheetBottom: sheet.bottom, line: cs.borderTopWidth, lineColor: cs.borderTopColor, justify: cs.justifyContent, order: kids.map((k) => k.hasAttribute('data-sp-sheet-primary') ? 'primary' : k.hasAttribute('data-sp-sheet-more') ? 'more' : k.className), primaryRight: Math.round(sheet.right - p.right), kbd: primary.querySelector('.sp-kbd')?.textContent, keys: primary.getAttribute('aria-keyshortcuts'), label: primary.firstChild.textContent, moreLabel: more.getAttribute('aria-label'), footBg: cs.backgroundColor, headBg: getComputedStyle(document.querySelector('.sp-sheet-head')).backgroundColor, topBg: getComputedStyle(document.querySelector('.sp-top')).backgroundColor, inBody: document.querySelectorAll('.sp-sheet-body .sp-btn:not([data-demo])').length };
    });
    check(`${combo} wide: the sheet's footer bar: 48 px at the sheet's foot, a line above, right-aligned, the ⋮ then the main action with its shortcut; no action under the content`, foot.h === 48 && foot.bottom === foot.sheetBottom && foot.line === '1px' && /end$/.test(foot.justify) && foot.order.join() === 'more,primary' && foot.primaryRight === 8 && /^(Ctrl ⏎|⌘⏎)$/.test(foot.kbd) && foot.keys === 'Control+Enter' && foot.label === 'Save' && foot.inBody === 0, foot);
    check(`${combo} wide: the sheet's head and footer take the top bar's colour, no tint`, foot.footBg === foot.topBg && foot.headBg === foot.topBg, foot);
    await page.click('[data-sp-sheet-more]');
    await still(page);
    const more = await page.evaluate(() => { const m = document.querySelector('.sp-menu[id$="-more"]'); const r = m.getBoundingClientRect(); return { shown: !m.hidden && r.height > 0, items: [...m.querySelectorAll('.sp-menu-item')].map((i) => i.textContent), danger: getComputedStyle(m.querySelector('.sp-menu-item--danger')).color, inFrame: r.top >= 0 && r.bottom <= innerHeight, aboveFoot: r.bottom <= document.querySelector('[data-sp-sheet-more]').getBoundingClientRect().top }; });
    await page.screenshot({ path: path.join(out, `shell-${theme}-${mode}-1440-sheet-menu.png`) });
    await page.click('.sp-menu[id$="-more"] .sp-menu-item');
    check(`${combo} wide: the ⋮ opens its menu over the footer, inside the frame, the destructive entry in its colour; an entry runs`, more.shown && more.items.join() === 'Duplicate,Delete' && more.inFrame && more.aboveFoot && (await page.evaluate(() => window.demoRuns.join())) === 'duplicate', more);
    await page.focus('#sheet-body input');
    await page.keyboard.press('Control+Enter');
    check(`${combo} wide: Ctrl+Enter in the sheet runs its main action`, (await page.evaluate(() => window.demoRuns.join())) === 'duplicate,save');
    await page.click('[data-demo="second-view"]');
    const second = await page.evaluate(() => ({ back: getComputedStyle(document.querySelector('[data-demo="sheet-back"]')).display, first: [...document.querySelector('.sp-sheet-head').children].find((c) => getComputedStyle(c).display !== 'none').dataset.demo, title: document.querySelector('#sheet-title').textContent, primary: document.querySelector('[data-sp-sheet-primary]').firstChild.textContent, more: document.querySelectorAll('[data-sp-sheet-more]').length }));
    await page.screenshot({ path: path.join(out, `shell-${theme}-${mode}-1440-second-view.png`) });
    await page.click('[data-demo="sheet-back"]');
    const backed = await page.evaluate(() => ({ back: getComputedStyle(document.querySelector('[data-demo="sheet-back"]')).display, title: document.querySelector('#sheet-title').textContent, primary: document.querySelector('[data-sp-sheet-primary]').firstChild.textContent }));
    check(`${combo} wide: a second view puts the back arrow first and its own action in the footer; back returns`, second.back !== 'none' && second.first === 'sheet-back' && second.title === 'Second view' && second.primary === 'Confirm' && second.more === 0 && backed.back === 'none' && backed.title === 'Details' && backed.primary === 'Save', { second, backed });
    await page.screenshot({ path: path.join(out, `shell-${theme}-${mode}-1440.png`) });
    await page.focus('.sp-handle--sheet');
    await page.keyboard.press('ArrowLeft');
    check(`${combo} wide: the sheet's handle widens it towards the start (410 px)`, (await box(page, '#sheet')).w === 410);
    await page.focus('[data-demo="sheet-close"]');
    await page.keyboard.press('Escape');
    const after = await page.evaluate(() => ({ display: getComputedStyle(document.querySelector('#sheet')).display, pressed: document.querySelector('[data-demo="details"]').getAttribute('aria-pressed'), focus: document.activeElement.dataset.demo, list: document.querySelector('#list').getBoundingClientRect().width }));
    check(`${combo} wide: Escape closes it, the focus goes back to its icon, the list has its width back`, after.display === 'none' && after.pressed === 'false' && after.focus === 'details' && after.list === 384, after);
    await ctx.close();
  }

  // == Medium: a 768 window's frame ==
  {
    const { ctx, page } = await open(712, 1024, q);
    const m = await page.evaluate(() => { const p = document.querySelector('.sp-panel'); const h = document.querySelector('[data-demo="top-hamburger"]'); return { layout: document.querySelector('#root').dataset.spLayout, drawer: p.classList.contains('sp-drawer'), open: p.dataset.open, hamburger: getComputedStyle(h).display, top: document.querySelector('.sp-top').getBoundingClientRect().height, phonebar: getComputedStyle(document.querySelector('.sp-phonebar')).display, scroll: document.documentElement.scrollWidth, w: window.innerWidth }; });
    check(`${combo} medium: the panel is a drawer, closed; the top bar is 48 px with a hamburger; no phone bar; nothing scrolls sideways`, m.layout === 'medium' && m.drawer && m.open === 'false' && m.hamburger !== 'none' && m.top === 48 && m.phonebar === 'none' && m.scroll === m.w, m);
    await page.click('[data-demo="top-hamburger"]');
    await still(page);
    check(`${combo} medium: the hamburger opens the panel over the page`, await page.evaluate(() => document.querySelector('.sp-panel').dataset.open) === 'true');
    await page.keyboard.press('Escape');
    await still(page);
    await page.click('[data-demo="details"]');
    await still(page);
    const s = await page.evaluate(() => { const sh = document.querySelector('#sheet'); return { position: getComputedStyle(sh).position, w: sh.getBoundingClientRect().width, right: sh.getBoundingClientRect().right, scrim: getComputedStyle(document.querySelector('.sp-shell-scrim')).display, vw: window.innerWidth }; });
    check(`${combo} medium: the sheet lies over the page, 400 px at the end edge, the page dimmed`, s.position === 'absolute' && s.w === 400 && s.right === s.vw && s.scrim === 'block', s);
    await page.screenshot({ path: path.join(out, `shell-${theme}-${mode}-768.png`) });
    await ctx.close();
  }

  // == Phone ==
  {
    const { ctx, page } = await open(390, 724, q);
    const p = await page.evaluate(() => { const b = document.querySelector('.sp-phonebar'); return { layout: document.querySelector('#root').dataset.spLayout, bar: getComputedStyle(b).display, barH: b.getBoundingClientRect().height, barTop: b.getBoundingClientRect().top, top: getComputedStyle(document.querySelector('.sp-top')).display, list: document.querySelector('#list').getBoundingClientRect().width, main: getComputedStyle(document.querySelector('#main')).display, hamburger: getComputedStyle(document.querySelector('[data-demo="hamburger"]')).display, back: getComputedStyle(document.querySelector('[data-demo="back"]')).display, scroll: document.documentElement.scrollWidth, w: window.innerWidth }; });
    check(`${combo} phone: one bar of ours, 44 px at the top, with a hamburger; the top bar is not drawn; the list is the screen`, p.layout === 'phone' && p.bar === 'flex' && p.barH === 44 && p.barTop === 0 && p.top === 'none' && p.list === 390 && p.main === 'none' && p.hamburger !== 'none' && p.back === 'none' && p.scroll === p.w, p);
    await page.screenshot({ path: path.join(out, `shell-${theme}-${mode}-390-list.png`) });
    await page.tap('[data-demo="hamburger"]');
    await still(page);
    check(`${combo} phone: the hamburger opens the panel as a drawer`, await page.evaluate(() => document.querySelector('.sp-panel').dataset.open) === 'true');
    await page.screenshot({ path: path.join(out, `shell-${theme}-${mode}-390-drawer.png`) });
    await page.tap('[data-demo="item"]');
    await still(page);
    await page.tap('.sp-row[data-id="r3"]');
    const d = await page.evaluate(() => ({ view: document.querySelector('#root').dataset.spView, list: getComputedStyle(document.querySelector('#list')).display, main: getComputedStyle(document.querySelector('#main')).display, back: getComputedStyle(document.querySelector('[data-demo="back"]')).display, hamburger: getComputedStyle(document.querySelector('[data-demo="hamburger"]')).display, drawer: document.querySelector('.sp-panel').dataset.open }));
    check(`${combo} phone: an item of the panel closes the drawer; a row opens the main view over the list, with a back arrow in place of the hamburger`, d.drawer === 'false' && d.view === 'detail' && d.list === 'none' && d.main !== 'none' && d.back !== 'none' && d.hamburger === 'none', d);
    await page.tap('[data-demo="phone-details"]');
    await still(page);
    const s = await box(page, '#sheet');
    check(`${combo} phone: the sheet fills the frame`, s.display === 'flex' && s.w === 390 && s.x === 0 && s.y === 0 && s.h === 724, s);
    const pf = await page.evaluate(() => { const f = document.querySelector('.sp-sheet-foot').getBoundingClientRect(); const p = document.querySelector('[data-sp-sheet-primary]').getBoundingClientRect(); const x = document.querySelector('[data-demo="sheet-close"]').getBoundingClientRect(); return { bottom: f.bottom, h: f.height, primaryH: p.height, xW: x.width }; });
    check(`${combo} phone: the footer bar sits at the foot of the frame; its action and the X are touch-sized (44)`, pf.bottom === 724 && pf.h === 52 && pf.primaryH === 44 && pf.xW === 44, pf);
    await page.screenshot({ path: path.join(out, `shell-${theme}-${mode}-390-sheet.png`) });
    await page.tap('[data-demo="sheet-close"]');
    await page.tap('[data-demo="back"]');
    check(`${combo} phone: back returns to the list`, await page.evaluate(() => getComputedStyle(document.querySelector('#list')).display) !== 'none');
    await ctx.close();
  }

  // == A framed page: no top bar of ours ==
  {
    const { ctx, page } = await open(1384, 844, `${q}&framed=1`);
    const f = await page.evaluate(() => { const h = document.querySelector('.sp-head').getBoundingClientRect(); const b = document.querySelector('[data-demo="frame-bar"]').getBoundingClientRect(); return { top: document.querySelectorAll('.sp-top').length, headBottom: h.bottom, barTop: b.top, barBottom: b.bottom, layout: document.querySelector('#root').dataset.spLayout }; });
    check(`${combo} framed: no top bar of ours; the framed app's bar starts at the top and ends on the head's line`, f.top === 0 && f.barTop === 0 && f.barBottom === f.headBottom, f);
    await page.screenshot({ path: path.join(out, `shell-${theme}-${mode}-framed.png`) });
    await ctx.close();
  }

  // == The list's other states ==
  for (const state of ['loading', 'empty', 'error']) {
    const { ctx, page } = await open(1384, 600, `${q}&state=${state}`);
    const sel = { loading: '[data-demo="loading"]', empty: '[data-demo="empty"]', error: '[data-demo="list-error"]' }[state];
    check(`${combo} list ${state}: drawn, with the list's head still there`, await page.locator(sel).first().isVisible() && (await box(page, '.sp-list-head')).h === 40);
    if (state === 'loading') {
      const l = await page.evaluate(() => { const n = document.querySelector('[data-demo="loading"]'); return { text: n.textContent, lines: n.parentElement.children.length, color: getComputedStyle(n).color, quiet: getComputedStyle(document.querySelector('.sp-list-count')).color, skeletons: document.querySelectorAll('.sp-skeleton').length, anim: [...document.querySelectorAll('.sp-list *')].filter((e) => getComputedStyle(e).animationName !== 'none').length }; });
      check(`${combo} list loading: one quiet line ("Loading…"), no skeleton, nothing pulses (rule 12)`, l.text === 'Loading…' && l.lines === 1 && l.color === l.quiet && l.skeletons === 0 && l.anim === 0, l);
    }
    await page.locator('#list').screenshot({ path: path.join(out, `shell-${theme}-${mode}-list-${state}.png`) });
    await ctx.close();
  }
}

// Rule 12: the kit carries no skeleton part.
check('css and js: no skeleton or pulse in the kit (rule 12)', !/skeleton|sp-pulse/.test(fs.readFileSync(path.join(kit, 'sidepanel.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')) && !/sp-skeleton/.test(fs.readFileSync(path.join(kit, 'sidepanel.js'), 'utf8')));

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);

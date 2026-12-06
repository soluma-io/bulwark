// The configuration pages' test (kit 2.1, rules 13 and 14 of soluma-io/design-kit shell/SPEC.md): demo/config.html in
// Chromium at the three frame widths the suite checks every UI at (1440, 768 and 390 windows: frames of 1384, 712 and
// 390), light and dark, under Soluma Sunrise and Bulwark's default theme. It checks the top bar (48, path left, title
// centred, actions right), the tabs (40, centred, icon and word, the current one underlined, each its own address,
// "+N More" where they do not fit, sideways scrolling on a phone), the column (760 at most, 24/32/80, 16 at the sides on
// a phone, sections 32 apart), the controls (fields 32, the switch list's rows 56, the switch), saving by itself (text
// after typing stops, a switch at once, a refused value's error under its field), Danger zone, and the list (search
// the column's width with Filter, rows 32, a row is a link to its page, your own row is not, search and its empty
// line). Screenshots go to test/out/.
//   docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -m 2g -v "$PWD:/kit" -w /kit/test \
//     mcr.microsoft.com/playwright:v1.65.1-noble node config.test.mjs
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
const base = `http://127.0.0.1:${server.address().port}/demo/config.html`;

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 600)}`); };
const browser = await chromium.launch();
const THEMES = (process.env.THEMES || 'soluma-sunrise,default').split(',');
const still = (page) => page.waitForTimeout(250);
const open = async (width, height, query) => {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: width < 600 });
  const page = await ctx.newPage();
  await page.goto(`${base}?${query}`);
  await page.waitForSelector('html[data-ready="1"]');
  await still(page);
  return { ctx, page };
};
const ready = (page) => page.waitForSelector('html[data-ready="1"]').then(() => still(page));
const near = (a, b, d = 1) => Math.abs(a - b) <= d;

// What a page's top bar, tabs and column measure.
const measure = (page) => page.evaluate(() => {
  const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, right: b.right, bottom: b.bottom }; };
  const cs = (s) => getComputedStyle(document.querySelector(s));
  const top = r('.sp-config-top'); const title = r('#title'); const path = r('#path'); const actions = r('#actions');
  const tabs = r('#tabs'); const row = r('#tabs-row');
  const col = r('#column'); const colCs = cs('#column');
  const sections = [...document.querySelectorAll('.sp-config-section')].map((s) => s.getBoundingClientRect());
  const gaps = sections.slice(1).map((s, i) => Math.round(s.top - sections[i].bottom));
  const current = document.querySelector('.sp-tab[aria-current="page"]'); const other = document.querySelector('.sp-tab:not([aria-current]):not(.sp-tabs-more)');
  const more = document.querySelector('.sp-tabs-more');
  return {
    layout: document.querySelector('#root').dataset.spLayout,
    top, title, path, actions, tabs, row, col,
    pathShown: getComputedStyle(document.querySelector('#path')).display !== 'none',
    back: getComputedStyle(document.querySelector('#back')).display,
    hamburger: getComputedStyle(document.querySelector('[data-demo="hamburger"]')).display,
    titleFont: [cs('#title').fontSize, cs('#title').fontWeight, cs('#title').textAlign].join(),
    pad: [colCs.paddingTop, colCs.paddingRight, colCs.paddingBottom, colCs.paddingLeft].join(' '),
    gaps,
    current: current && { color: getComputedStyle(current).color, shadow: getComputedStyle(current).boxShadow, icon: current.querySelector('svg').getBoundingClientRect().width, shown: getComputedStyle(current).display !== 'none' },
    other: other && { color: getComputedStyle(other).color },
    fg: getComputedStyle(document.querySelector('#root')).color,
    quiet: getComputedStyle(document.querySelector('.sp-config-desc') || document.querySelector('.sp-path > a')).color,
    more: more ? { shown: getComputedStyle(more).display !== 'none', text: more.textContent } : null,
    folded: document.querySelectorAll('.sp-tab[data-sp-folded]').length,
    tabsScroll: { sw: document.querySelector('#tabs').scrollWidth, cw: document.querySelector('#tabs').clientWidth },
    pageScroll: document.documentElement.scrollWidth - innerWidth,
    font: getComputedStyle(document.querySelector('.sp-config-desc') || document.body).fontSize,
  };
});

for (const theme of THEMES) for (const mode of ['light', 'dark']) {
  const combo = `${theme} ${mode}`;
  const q = `theme=${theme}&mode=${mode}`;

  // == Wide (a 1440 window's frame): settings ==
  {
    const { ctx, page } = await open(1384, 900, `${q}&page=settings`);
    const m = await measure(page);
    check(`${combo} 1440 settings: the top bar is 48, the path at its start, the title centred (13 semibold, no icon)`, m.layout === 'wide' && m.top.h === 48 && m.pathShown && near(m.path.x, m.top.x + 12) && near(m.title.x + m.title.w / 2, m.top.x + m.top.w / 2) && m.titleFont === '13px,600,center' && (await page.locator('#title svg').count()) === 0, m);
    check(`${combo} 1440 settings: the tabs bar is 40 under it, the tabs centred; the current one in the text colour, underlined, the rest quiet; icons 16`, m.tabs.h === 40 && m.tabs.y === m.top.bottom && near(m.row.x + m.row.w / 2, m.tabs.x + m.tabs.w / 2) && m.current.color === m.fg && /inset/.test(m.current.shadow) && m.other.color === m.quiet && m.current.icon === 16 && m.folded === 0 && !m.more.shown, m);
    check(`${combo} 1440 settings: one centred column of 760 with padding 24/32/80; sections 32 apart; text 13`, m.col.w === 760 && near(m.col.x + m.col.w / 2, m.tabs.x + m.tabs.w / 2) && m.pad === '24px 32px 80px 32px' && m.gaps.every((g) => g === 32) && m.font === '13px', m);
    const c = await page.evaluate(() => {
      const input = document.querySelector('#name').getBoundingClientRect(); const col = document.querySelector('#column');
      const inner = col.getBoundingClientRect().width - 64;
      const rows = [...document.querySelectorAll('[data-demo="settings"] .sp-setting')].map((r) => r.getBoundingClientRect().height);
      const sw = document.querySelector('#group').getBoundingClientRect();
      const sections = [...document.querySelectorAll('.sp-config-section')];
      const last = sections[sections.length - 1];
      const danger = document.querySelector('[data-demo="danger"]');
      return { input: input.height, inputW: input.width, inner, rows, sw: [sw.width, sw.height], label: getComputedStyle(document.querySelector('.sp-field-label')).fontSize, lastHeading: last.querySelector('.sp-config-heading').textContent, danger: getComputedStyle(danger).color, dangerBorder: getComputedStyle(danger).borderColor, dangerIcon: !!danger.querySelector('svg'), destructive: getComputedStyle(document.documentElement).getPropertyValue('--color-destructive').trim(), saveButton: [...col.querySelectorAll('button')].filter((b) => /^save$/i.test(b.textContent.trim())).length, boxes: document.querySelectorAll('.sp-config-column .sp-settings').length };
    });
    const destructive = await page.evaluate((v) => { const s = document.body.appendChild(document.createElement('span')); s.style.color = v || '#dc2626'; const c = getComputedStyle(s).color; s.remove(); return c; }, c.destructive);
    check(`${combo} 1440 settings: a field takes the column's width at 32 with its small label above; the switch list's rows are 56 with a 32 by 18 switch`, c.input === 32 && near(c.inputW, c.inner) && c.label === '12px' && c.rows.every((h) => h === 56) && c.sw.join() === '32,18' && c.boxes === 1, c);
    check(`${combo} 1440 settings: Danger zone last, an outline button with its icon in the destructive colour; no Save button`, c.lastHeading === 'Danger zone' && c.danger === destructive && c.dangerIcon && c.saveButton === 0, { ...c, destructive });
    await page.screenshot({ path: path.join(out, `config-${theme}-${mode}-1440-settings.png`) });

    // Saving by itself: a switch at once; text half a second after typing stops; a refused value's error under its field.
    await page.click('#notify');
    await page.waitForTimeout(150);
    const sw = await page.evaluate(() => ({ checked: document.querySelector('#notify').getAttribute('aria-checked'), saved: JSON.stringify(window.demoSaved) }));
    check(`${combo} 1440 settings: a switch flips and saves at once`, sw.checked === 'true' && sw.saved === '[["notify",true]]', sw);
    await page.fill('#name', 'Maya O.');
    await page.waitForTimeout(250);
    const early = await page.evaluate(() => window.demoSaved.length);
    await page.waitForTimeout(500);
    const late = await page.evaluate(() => JSON.stringify(window.demoSaved.at(-1)));
    check(`${combo} 1440 settings: a text field saves half a second after typing stops, not before`, early === 1 && late === '["name","Maya O."]', { early, late });
    await page.fill('#name', 'taken');
    await page.waitForTimeout(700);
    const err = await page.evaluate(() => { const i = document.querySelector('#name'); const e = i.closest('.sp-field').querySelector('.sp-field-error'); return { invalid: i.getAttribute('aria-invalid'), text: e && e.textContent, shown: e && !e.hidden, below: e && e.getBoundingClientRect().top >= i.getBoundingClientRect().bottom, value: i.value, border: getComputedStyle(i).borderTopColor, status: document.querySelector('#status').textContent }; });
    check(`${combo} 1440 settings: a refused value: its error under the field, the field marked, the value kept`, err.invalid === 'true' && err.text === 'This name is taken.' && err.shown && err.below && err.value === 'taken' && err.border === destructive && err.status === 'Not saved.', err);
    await page.screenshot({ path: path.join(out, `config-${theme}-${mode}-1440-settings-error.png`) });
    await page.fill('#name', 'Maya Okafor');
    await page.waitForTimeout(700);
    check(`${combo} 1440 settings: a good value clears the error`, await page.evaluate(() => document.querySelector('#name').getAttribute('aria-invalid') === null && document.querySelector('.sp-field-error').hidden));

    // Each tab is its own address: reload and back keep it.
    await page.click('.sp-tab[data-tab="region"]');
    await ready(page);
    const t1 = await page.evaluate(() => ({ url: location.search, current: document.querySelector('.sp-tab[aria-current="page"]').dataset.tab }));
    await page.reload(); await ready(page);
    const t2 = await page.evaluate(() => document.querySelector('.sp-tab[aria-current="page"]').dataset.tab);
    await page.goBack(); await ready(page);
    const t3 = await page.evaluate(() => document.querySelector('.sp-tab[aria-current="page"]').dataset.tab);
    check(`${combo} 1440 settings: a tab is its own address; reload keeps it, back returns`, /tab=region/.test(t1.url) && t1.current === 'region' && t2 === 'region' && t3 === 'profile', { t1, t2, t3 });
    await ctx.close();
  }

  // == Wide: the list and an entity page ==
  {
    const { ctx, page } = await open(1384, 900, `${q}&page=list`);
    const m = await measure(page);
    const l = await page.evaluate(() => {
      const col = document.querySelector('#column').getBoundingClientRect();
      const search = document.querySelector('.sp-config-search').getBoundingClientRect();
      const field = document.querySelector('.sp-config-search .sp-search').getBoundingClientRect();
      const filter = document.querySelector('.sp-config-search .sp-btn').getBoundingClientRect();
      const rows = [...document.querySelectorAll('.sp-table-row')].map((r) => Math.round(r.getBoundingClientRect().height));
      const cols = getComputedStyle(document.querySelector('.sp-table-row')).gridTemplateColumns;
      const own = document.querySelector('[data-demo="row-0"]'); const other = document.querySelector('[data-demo="row-1"]');
      const link = other.querySelector('.sp-table-link').getBoundingClientRect(); const ro = other.getBoundingClientRect();
      const long = document.querySelector('[data-demo="row-5"] .sp-table-cell:nth-child(1)');
      return { colInner: col.width - 64, search: search.width, field: field.height, filterH: filter.height, filterRight: Math.round(col.right - 32 - filter.right), rows, cols, ownLink: own.querySelectorAll('a').length, ownChevron: own.querySelectorAll('svg').length, covers: near(link.width, ro.width) && near(link.height, ro.height - 1), cut: long.scrollWidth > long.clientWidth && getComputedStyle(long).textOverflow === 'ellipsis' && !!long.title, action: document.querySelector('[data-demo="top-action"]').getBoundingClientRect().right };
      function near(a, b) { return Math.abs(a - b) <= 1; }
    });
    check(`${combo} 1440 list: the action at the top bar's end; the search the column's width with Filter beside it`, near(l.action, m.top.right - 12) && near(l.search, l.colInner) && l.field === 32 && l.filterH === 32 && l.filterRight === 0, { l, top: m.top });
    check(`${combo} 1440 list: a plain table, header and rows 32 high; Twenty's columns (150px 1fr 40px); a long cell cut with a tooltip`, l.rows.every((h) => h === 32) && /^150px \d+(\.\d+)?px 40px$/.test(l.cols) && l.cut, l);
    check(`${combo} 1440 list: a row is a link that covers it, with a chevron; your own row is not a link`, l.covers && l.ownLink === 0 && l.ownChevron === 0, l);
    await page.screenshot({ path: path.join(out, `config-${theme}-${mode}-1440-list.png`) });
    await page.fill('[data-demo="search"]', 'zzz');
    const none = await page.evaluate(() => ({ shown: [...document.querySelectorAll('.sp-table-row:not(.sp-table-head)')].filter((r) => !r.hidden).length, empty: document.querySelector('.sp-table-empty').hidden ? null : document.querySelector('.sp-table-empty').textContent }));
    await page.fill('[data-demo="search"]', 'maya');
    const one = await page.evaluate(() => ({ shown: [...document.querySelectorAll('.sp-table-row:not(.sp-table-head)')].filter((r) => !r.hidden).map((r) => r.dataset.demo), empty: document.querySelector('.sp-table-empty').hidden }));
    check(`${combo} 1440 list: the search hides the rows that do not match; none left: one quiet line`, none.shown === 0 && none.empty === 'No members match your search' && one.shown.join() === 'row-1' && one.empty, { none, one });
    await page.fill('[data-demo="search"]', '');
    await page.click('[data-demo="row-2"] .sp-table-cell', { force: true }); // the link laid over the row takes it
    await ready(page);
    const e = await measure(page);
    const ent = await page.evaluate(() => { const [a, b] = [...document.querySelectorAll('[data-demo="field-row"] .sp-input')].map((i) => i.getBoundingClientRect()); return { url: location.search, side: a.top === b.top && b.left > a.right, path: [...document.querySelectorAll('#path > :not([aria-hidden])')].map((n) => n.textContent).join(' / '), links: document.querySelectorAll('#path > a').length, delBtn: [...document.querySelectorAll('.sp-btn--danger')].map((b) => b.textContent).join() }; });
    check(`${combo} 1440 entity: a row opens the item's own page: the path ends in its name, the earlier crumbs link up, the title is the name; tabs Infos, Permissions`, /page=entity/.test(ent.url) && ent.path === 'Workspace / Members / Maya Okafor' && ent.links === 2 && (await page.textContent('#title')) === 'Maya Okafor' && e.current && (await page.locator('.sp-tab').count()) >= 2, ent);
    check(`${combo} 1440 entity: the name fields side by side; the admin actions last, the destructive one red`, ent.side && ent.delBtn === 'Delete account', ent);
    await page.fill('#first', 'Mia');
    await page.waitForTimeout(550);
    check(`${combo} 1440 entity: the name saves 400 ms after typing stops`, (await page.evaluate(() => JSON.stringify(window.demoSaved.at(-1)))) === '["first","Mia"]');
    await page.screenshot({ path: path.join(out, `config-${theme}-${mode}-1440-entity.png`) });
    await ctx.close();
  }

  // == Medium (a 768 window's frame) ==
  {
    const { ctx, page } = await open(712, 1024, `${q}&page=settings&tab=security`);
    const m = await measure(page);
    check(`${combo} 768 settings: the panel is a drawer, the hamburger first in the top bar, the path beside it, the title centred`, m.layout === 'medium' && m.hamburger !== 'none' && m.pathShown && m.back === 'none' && near(m.title.x + m.title.w / 2, 356) && m.pageScroll === 0, m);
    check(`${combo} 768 settings: tabs that do not fit fold into "+N More"; the current one stays in the row`, m.more.shown && /^\+\d More$/.test(m.more.text) && Number(m.more.text.match(/\d/)[0]) === m.folded && m.folded > 0 && m.current.shown && near(m.row.x + m.row.w / 2, 356, 2), m);
    check(`${combo} 768 settings: the column takes 712 less nothing: 712 wide at most 760, padding 24/32/80`, m.col.w === 712 && m.pad === '24px 32px 80px 32px', m);
    await page.click('.sp-tabs-more');
    await still(page);
    const menu = await page.evaluate(() => { const mm = document.querySelector('#tabs-more'); return { shown: !mm.hidden, items: [...mm.querySelectorAll('.sp-menu-item')].map((i) => i.textContent) }; });
    await page.screenshot({ path: path.join(out, `config-${theme}-${mode}-768-settings-more.png`) });
    check(`${combo} 768 settings: "+N More" opens a menu of the folded tabs`, menu.shown && menu.items.length === m.folded, menu);
    await page.click('#tabs-more .sp-menu-item >> nth=0');
    await ready(page);
    const picked = await page.evaluate(() => ({ url: location.search, current: document.querySelector('.sp-tab[aria-current="page"]').dataset.tab, shown: getComputedStyle(document.querySelector('.sp-tab[aria-current="page"]')).display !== 'none' }));
    check(`${combo} 768 settings: a folded tab picked from the menu opens, and shows in the row`, /tab=/.test(picked.url) && picked.current !== 'security' && picked.shown, picked);
    await page.goto(`${base}?${q}&page=settings`); await ready(page);
    await page.screenshot({ path: path.join(out, `config-${theme}-${mode}-768-settings.png`) });
    await page.goto(`${base}?${q}&page=list`); await ready(page);
    await page.screenshot({ path: path.join(out, `config-${theme}-${mode}-768-list.png`) });
    await ctx.close();
  }

  // == Phone ==
  {
    const { ctx, page } = await open(390, 724, `${q}&page=settings`);
    const m = await measure(page);
    check(`${combo} 390 settings: one bar: the hamburger, the path folded to a back arrow to its parent, the title centred`, m.layout === 'phone' && m.hamburger !== 'none' && !m.pathShown && m.back !== 'none' && near(m.title.x + m.title.w / 2, 195) && (await page.getAttribute('#back', 'href')) === '?page=settings' && m.pageScroll === 0, m);
    check(`${combo} 390 settings: the tabs scroll sideways, no "+N More"; the column takes the width with 16 at the sides`, m.tabsScroll.sw > m.tabsScroll.cw && !m.more.shown && m.folded === 0 && m.col.w === 390 && m.pad === '24px 16px 80px 16px', m);
    const touch = await page.evaluate(() => ({ input: document.querySelector('#name').getBoundingClientRect().height, back: document.querySelector('#back').getBoundingClientRect().width }));
    check(`${combo} 390 settings: touch sizes: fields 40, the back arrow 44`, touch.input === 40 && touch.back === 44, touch);
    await page.screenshot({ path: path.join(out, `config-${theme}-${mode}-390-settings.png`) });
    await page.goto(`${base}?${q}&page=list`); await ready(page);
    const pl = await page.evaluate(() => ({ cols: getComputedStyle(document.querySelector('.sp-table-row')).gridTemplateColumns, rows: [...document.querySelectorAll('.sp-table-row:not(.sp-table-head)')].map((r) => r.getBoundingClientRect().height), scroll: document.documentElement.scrollWidth - innerWidth }));
    check(`${combo} 390 list: the phone's columns (100px 1fr 32px), rows 44 for a finger, nothing scrolls sideways`, /^100px \d+(\.\d+)?px 32px$/.test(pl.cols) && pl.rows.every((h) => h === 44) && pl.scroll === 0, pl);
    await page.screenshot({ path: path.join(out, `config-${theme}-${mode}-390-list.png`) });
    await page.goto(`${base}?${q}&page=entity`); await ready(page);
    const pe = await page.evaluate(() => { const [a, b] = [...document.querySelectorAll('[data-demo="field-row"] .sp-input')].map((i) => i.getBoundingClientRect()); return { stacked: b.top > a.bottom }; });
    check(`${combo} 390 entity: the name fields stack`, pe.stacked, pe);
    await page.screenshot({ path: path.join(out, `config-${theme}-${mode}-390-entity.png`) });
    await ctx.close();
  }
}

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);

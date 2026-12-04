// The kit's own test: the demo page in Chromium, under themes captured from a running Bulwark
// (demo/themes.json), light and dark. It checks that every state takes its colours from the theme
// variables, the accordion and its kept state, and the resize handle (drag, keys, double-click, limits,
// kept width, right-to-left). Screenshots go to test/out/.
//   docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD:/kit" -w /kit/test \
//     mcr.microsoft.com/playwright:v1.65.1-noble node kit.test.mjs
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
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html');
  const file = path.join(kit, rel);
  if (!file.startsWith(kit + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/demo/`;

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, ...(ok || detail === undefined ? {} : { detail }) }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 400)}`); };

// 0. The stylesheet itself: no colour of its own outside a var() fallback, and no variable Bulwark does not hand to frames.
const css = fs.readFileSync(path.join(kit, 'sidepanel.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = new Set(JSON.parse(fs.readFileSync(path.join(kit, 'theme-tokens.json'), 'utf8')).tokens);
const used = [...new Set([...css.matchAll(/var\((--(?!sp-)[a-z0-9-]+)/g)].map((m) => m[1]))];
check('css: every theme variable it reads is one Bulwark hands to frames', used.length > 8 && used.every((v) => tokens.has(v)), used.filter((v) => !tokens.has(v)));
// The menu's shadow is Tailwind's shadow-lg, black at 10%: a shadow, not a colour of the theme.
// So are the flyout's shadow (shadow-xl) and the dimmed page behind it (black at 50%, Bulwark's bg-black/50).
// One marked exception: the rules of the theme skin the kit knows (Soluma Sunrise) repeat that theme's own values.
const skinAt = css.indexOf('[data-sp-skin="soluma-sunrise"] {');
const skinEnd = css.indexOf('@media (forced-colors: active) {', css.lastIndexOf('[data-sp-skin="soluma-sunrise"] .sp-badge'));
const skinCss = css.slice(skinAt, skinEnd);
const themeDir = path.join(kit, '..', '..', 'themes', 'soluma-sunrise');
const themeCss = fs.readFileSync(path.join(themeDir, 'theme.css'), 'utf8');
const themeManifest = JSON.parse(fs.readFileSync(path.join(themeDir, 'manifest.json'), 'utf8'));
const { SKINS } = await import(path.join(kit, 'sidepanel.js'));
const riseInKit = skinCss.match(/--sp-skin-rise: (linear-gradient\([^;]+\));/)?.[1];
const riseInTheme = themeCss.match(/--sol-rise: (linear-gradient\(0deg[^;]+\));/)?.[1];
check('skin: the Sunrise edge and the Mono stack are the theme\'s own (theme.css --sol-rise, manifest fontMono)', !!riseInKit && riseInKit === riseInTheme && skinCss.includes(`--sp-skin-mono: ${themeManifest.typography.fontMono};`), { riseInKit, riseInTheme });
const fp = (mode) => Object.entries(SKINS['soluma-sunrise'][mode]).map(([k, v]) => [k, v, String(themeManifest.tokens[mode][k.replace('--color-', '')]).toLowerCase()]);
check('skin: the fingerprint Soluma Sunrise is recognised by is in its manifest, light and dark', [...fp('light'), ...fp('dark')].every(([, want, has]) => want === has), { light: fp('light'), dark: fp('dark') });
// The Alert under the skin: the Soluma design kit's own values (soluma-io/design-kit, tokens *-subtle, *-border-subtle, *-text,
// surface-sunken, border-subtle, text-secondary; read 2026-12-03), light then dark. The theme carries the tones' fills and borders too.
const DESIGN_KIT_ALERT = {
  light: { neutral: ['#F6F0E6', '#EDE4D6', '#625E58'], info: ['#EEF3FB', '#CBD9F3', '#375998'], success: ['#E9F8EC', '#BFE4C8', '#126635'], warning: ['#FFF2D2', '#F7D494', '#7F4E07'], error: ['#FFEEEC', '#FCCCC6', '#B7191C'] },
  dark: { neutral: ['#131416', '#34363C', '#A8A39A'], info: ['#212E45', '#364D76', '#94B8F8'], success: ['#1B3422', '#2A5938', '#79CD91'], warning: ['#382C11', '#604914', '#FFD873'], error: ['#422522', '#713C38', '#FE8B83'] },
};
{
  const sol = (name, nth) => [...themeCss.matchAll(new RegExp(`--sol-${name}: (#[0-9A-Fa-f]{6});`, 'g'))][nth]?.[1];
  const off = [];
  ['light', 'dark'].forEach((mode, nth) => {
    for (const tone of ['info', 'success', 'warning', 'error']) {
      const [bg, bd, text] = DESIGN_KIT_ALERT[mode][tone];
      if (sol(`${tone}-subtle`, nth) !== bg || sol(`${tone}-border-subtle`, nth) !== bd) off.push(`${mode} ${tone}`);
      if (tone === 'error' && sol('error-text', nth) !== text) off.push(`${mode} error text`);
    }
  });
  check('skin: the Alert\'s fills and borders (and the error red) are the ones the theme itself carries as --sol-*', off.length === 0, off);
}
const bare = (css.slice(0, skinAt) + css.slice(skinEnd)).replace(/rgb\(0 0 0 \/ 0\.\d+\)/g, '').replace(/var\(--(?!sp-)[a-z0-9-]+,\s*[^()]+\)/g, 'var()');
const literals = bare.match(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(|\boklch\(/g) || [];
check('css: no colour of its own (only fallbacks inside var())', literals.length === 0, literals);
const js = fs.readFileSync(path.join(kit, 'sidepanel.js'), 'utf8');
check('js: nothing Bulwark\'s admin upload refuses (eval, new Function, innerHTML =, document.cookie, document.write)', ![/\beval\s*\(/, /\bnew\s+Function\s*\(/, /document\.cookie/, /document\.write/, /innerHTML\s*=/].some((re) => re.test(js)));

const browser = await chromium.launch();
const COMBOS = (process.env.COMBOS || 'soluma-sunrise:light,soluma-sunrise:dark,builtin-nord:light,builtin-nord:dark,builtin-catppuccin:light,builtin-catppuccin:dark,default:light,default:dark').split(',');

// What the page computes for a CSS colour expression, through a probe element (so "the accent" is compared as the browser resolves it).
const probe = (page, expr) => page.evaluate((e) => {
  const el = document.body.appendChild(document.createElement('span'));
  el.style.color = e;
  const v = getComputedStyle(el).color;
  el.remove();
  return v;
}, expr);
const style = (page, sel, props) => page.evaluate(([s, p]) => { const cs = getComputedStyle(document.querySelector(s)); return Object.fromEntries(p.map((k) => [k, cs.getPropertyValue(k)])); }, [sel, props]);
const mix = (name, pct) => `color-mix(in oklab, var(--color-${name}) ${pct}%, transparent)`;
const still = (page) => page.waitForTimeout(260); // past the 150 ms colour transition
const hoverKeeps = async (page) => {
  // A selected row under the pointer must stay looking selected: the same computed styles as with the pointer away.
  const props = ['background-color', 'background-image', 'background-size', 'background-position', 'color', 'font-weight', 'border-inline-start-color', 'box-shadow', 'outline-style'];
  await page.mouse.move(900, 600);
  await still(page);
  const away = await style(page, '[data-demo="selected"]', props);
  await page.hover('[data-demo="selected"]');
  await still(page);
  const over = await style(page, '[data-demo="selected"]', props);
  const hovered = await page.evaluate(() => document.querySelector('[data-demo="selected"]').matches(':hover'));
  await page.mouse.move(900, 600);
  await still(page);
  return { same: hovered && props.every((k) => away[k] === over[k]), hovered, away, over };
};

for (const combo of COMBOS) {
  const [theme, mode] = combo.split(':');
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 720 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${base}?theme=${theme}&mode=${mode}`);
  await page.waitForSelector('html[data-ready="1"]');
  await page.mouse.move(900, 600);
  await still(page);
  const T = async (name) => probe(page, `var(--color-${name})`);
  const c = { fg: await T('foreground'), quiet: await T('muted-foreground'), accent: await T('accent'), accentFg: await T('accent-foreground'), primary: await T('primary'), primaryFg: await T('primary-foreground'), secondary: await T('secondary'), border: await T('border'), ring: await T('ring') };

  // The theme's skin: under Soluma Sunrise the kit applies that theme's own rows and titles; under any other, none.
  const skinOn = await page.evaluate(() => document.querySelector('.sp-root').dataset.spSkin || null);
  if (theme === 'soluma-sunrise') {
    const card = await T('card');
    const lit = await page.evaluate(() => { const cs = getComputedStyle(document.querySelector('[data-demo="selected"]')); const t = getComputedStyle(document.querySelector('.sp-section-title')); return { bg: cs.backgroundColor, image: cs.backgroundImage, size: cs.backgroundSize, pos: cs.backgroundPosition, repeat: cs.backgroundRepeat, edge: cs.borderInlineStartColor, shadow: cs.boxShadow, color: cs.color, weight: cs.fontWeight, title: { size: t.fontSize, weight: t.fontWeight, transform: t.textTransform, spacing: t.letterSpacing, color: t.color, font: t.fontFamily.slice(0, 12) } }; });
    check(`${combo}: recognised as Soluma Sunrise: the selected row is lit (the card colour) with the Sunrise as a 3 px start edge and a hairline, the name in medium weight`,
      skinOn === 'soluma-sunrise' && lit.bg === card && /linear-gradient\(0deg, rgb\(240, 61, 110\) 0%/.test(lit.image) && lit.size === '3px 100%' && lit.pos === '0% 0%' && lit.repeat === 'no-repeat' && lit.edge === 'rgba(0, 0, 0, 0)' && lit.shadow.includes('0px 0px 0px 1px') && !lit.shadow.includes('inset') && lit.color === c.fg && lit.weight === '500', { skinOn, lit, card });
    // The section header, Soluma's standard: quiet at rest, an item's box, the whole row folds, its buttons keep their own click.
    const head = () => page.evaluate(() => {
      const s = document.querySelector('.sp-section[data-sp-section="states"]');
      const h = s.querySelector('.sp-section-head'); const t = h.querySelector('.sp-section-toggle'); const title = h.querySelector('.sp-section-title'); const act = h.querySelector('.sp-section-action');
      const open = t.getAttribute('aria-expanded') === 'true';
      const chev = t.querySelector(open ? '.sp-chevron-open' : '.sp-chevron-closed');
      const item = s.querySelector('[data-demo="rest"]'); const ic = getComputedStyle(item.querySelector('.sp-item-label')); const next = document.querySelector('.sp-section[data-sp-section="people"] .sp-section-head');
      const r = (el) => el.getBoundingClientRect(); const tc = getComputedStyle(title); const ring = getComputedStyle(t, '::after');
      return { open, h: r(h).height, x: Math.round(r(title).left - r(h).left), bg: getComputedStyle(h).backgroundColor,
        itemH: open ? r(item).height : null, itemX: open ? Math.round(r(item.querySelector('.sp-item-label')).left - r(item).left) : null, gapBelow: open ? r(item).top - r(h).bottom : null,
        gapAbove: Math.round(r(next).top - r(next.parentElement.previousElementSibling).bottom), nextH: r(next).height,
        chev: getComputedStyle(chev).opacity, chevW: getComputedStyle(chev).width, chevAfter: r(chev).left >= r(title).right && r(chev).left - r(title).right <= 6,
        act: getComputedStyle(act).opacity, actAtEnd: Math.round(r(h).right - r(act).right), actOver: document.elementFromPoint(r(act).left + r(act).width / 2, r(act).top + r(act).height / 2)?.closest('button') === act,
        title: { size: tc.fontSize, ratio: +(parseFloat(tc.fontSize) / parseFloat(ic.fontSize)).toFixed(3), sameFont: tc.fontFamily === ic.fontFamily, weight: tc.fontWeight, transform: tc.textTransform, spacing: tc.letterSpacing, color: tc.color, mono: /Mono/.test(tc.fontFamily) },
        focusOn: document.activeElement === t && t.matches(':focus-visible'), ring: { style: ring.outlineStyle, width: ring.outlineWidth, color: ring.outlineColor, offset: ring.outlineOffset }, own: getComputedStyle(t).outlineStyle };
    });
    await page.mouse.move(900, 600);
    await still(page);
    const hRest = await head();
    check(`${combo}: under Soluma Sunrise a section header at rest is quiet: the name in sentence case, in the items' font at 0.85 of their size, medium, the quiet colour, no chevron, no button, no fill`,
      hRest.open && hRest.title.ratio === 0.85 && hRest.title.sameFont && hRest.title.weight === '500' && hRest.title.transform === 'none' && ['normal', '0px'].includes(hRest.title.spacing) && hRest.title.color === c.quiet && !hRest.title.mono && hRest.chev === '0' && hRest.act === '0' && hRest.bg === 'rgba(0, 0, 0, 0)', hRest);
    check(`${combo}: and its box is an item's: the same height, the name where an item's name starts, nothing between the header and its first row, nothing above the next header`,
      hRest.h === hRest.itemH && hRest.nextH === hRest.itemH && hRest.x === hRest.itemX && hRest.gapBelow === 0 && hRest.gapAbove === 0, hRest);
    check(`${combo}: one start line: under Soluma Sunrise a section name and an item's name both start 12 px in`, hRest.x === 12 && hRest.itemX === 12, { x: hRest.x, itemX: hRest.itemX });
    const headBox = await page.locator('.sp-section[data-sp-section="states"] .sp-section-head').boundingBox();
    await page.mouse.move(headBox.x + 4, headBox.y + headBox.height / 2);
    await still(page);
    const hOver = await head();
    check(`${combo}: under the pointer the header takes an item's hover fill, the name turns to ink, a 12 px chevron stands after the name and the button at the end of the row`,
      hOver.bg === c.accent && hOver.title.color === c.fg && hOver.chev === '1' && hOver.chevW === '12px' && hOver.chevAfter && hOver.act === '1' && hOver.actAtEnd === 8 && hOver.actOver, hOver);
    // A click in the row's padding, away from the name and the button, folds the section; a second one opens it.
    await page.mouse.click(headBox.x + 4, headBox.y + headBox.height - 2);
    const hFolded = await head();
    await page.mouse.move(900, 600);
    await still(page);
    const hFoldedRest = await head();
    await page.mouse.click(headBox.x + headBox.width - 6, headBox.y + 2);
    const hOpened = await head();
    check(`${combo}: a click anywhere on the header row folds the section and opens it again (the start padding, the end corner); folded and at rest it shows no chevron`,
      !hFolded.open && !hFoldedRest.open && hFoldedRest.chev === '0' && hOpened.open, { hFolded: hFolded.open, hFoldedRest: hFoldedRest.chev, hOpened: hOpened.open });
    let added = 0;
    await page.exposeFunction('spDemoAdded', () => { added += 1; });
    await page.evaluate(() => document.querySelector('.sp-section[data-sp-section="states"] .sp-section-action').addEventListener('click', () => window.spDemoAdded()));
    await page.click('.sp-section[data-sp-section="states"] .sp-section-action');
    const hAfterAction = await head();
    check(`${combo}: a click on the header's own button does that button's thing and does not fold the section`, added === 1 && hAfterAction.open, { added, open: hAfterAction.open });
    await page.mouse.move(900, 600);
    await page.keyboard.press('Shift+Tab'); // from the button back to the toggle, by keyboard
    await still(page);
    const hFocus = await head();
    check(`${combo}: with keyboard focus the header shows the same (fill, chevron, button) and the outline runs around the whole row, inside it`,
      hFocus.focusOn && hFocus.bg === c.accent && hFocus.chev === '1' && hFocus.act === '1' && hFocus.own === 'none' && hFocus.ring.style === 'solid' && hFocus.ring.width === '2px' && hFocus.ring.color === c.ring && hFocus.ring.offset === '-2px', hFocus);
    await page.screenshot({ path: path.join(out, `section-header-${theme}-skin-${mode}-focus.png`) });
    await page.evaluate(() => document.activeElement.blur());
    await page.mouse.move(headBox.x + 40, headBox.y + headBox.height / 2);
    await still(page);
    await page.screenshot({ path: path.join(out, `section-header-${theme}-skin-${mode}-hover.png`) });
    await page.mouse.move(900, 600);
    await still(page);
    await page.screenshot({ path: path.join(out, `section-header-${theme}-skin-${mode}-rest.png`) });
    await page.hover('[data-demo="rest"]');
    await still(page);
    const skinHover = await style(page, '[data-demo="rest"]', ['background-color']);
    const skinHoverWant = c.accent;
    await page.mouse.move(900, 600);
    await still(page);
    const keptSkin = await hoverKeeps(page);
    check(`${combo}: under Soluma Sunrise a selected row under the pointer keeps its selected look (no hover on top)`, keptSkin.same, keptSkin);
    check(`${combo}: under Soluma Sunrise hover is the theme's step down (its accent colour)`, skinHover['background-color'] === skinHoverWant, { skinHover, skinHoverWant });
    // The Alert under the skin: each tone's fill, border and icon are the design kit's own.
    const hex = (v) => probe(page, v);
    const skinAlerts = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-demo-alert]')].map((el) => { const cs = getComputedStyle(el); return [el.dataset.demoAlert, [cs.backgroundColor, cs.borderTopColor, getComputedStyle(el.querySelector('.sp-alert-icon')).color]]; })));
    const wantAlerts = {};
    for (const [tone, vals] of Object.entries(DESIGN_KIT_ALERT[mode])) wantAlerts[tone] = await Promise.all(vals.map(hex));
    check(`${combo}: under Soluma Sunrise the Alert's five tones are the design kit's fills, borders and icon colours`, JSON.stringify(skinAlerts) === JSON.stringify(wantAlerts), { skinAlerts, wantAlerts });
    const skinOutline = await page.evaluate(() => getComputedStyle(document.querySelector('[data-demo-alert="error"] .sp-btn--outline')).borderTopColor);
    check(`${combo}: and its outline button has the design kit's control border`, skinOutline === await hex(mode === 'dark' ? '#79746D' : '#96928A'), { skinOutline });
    await page.screenshot({ path: path.join(out, `alerts-${theme}-skin-${mode}.png`) });
    // The rest of this theme's run looks at the kit without the skin: Bulwark's stock look in Sunrise's colours.
    await page.goto(`${base}?theme=${theme}&mode=${mode}&skin=0`);
    await page.waitForSelector('html[data-ready="1"]');
    await page.mouse.move(900, 600);
    await still(page);
  } else {
    check(`${combo}: no skin is applied under a theme the kit does not know`, skinOn === null, { skinOn });
  }

  // The panel and a section heading.
  const panel = await style(page, '.sp-panel', ['background-color', 'border-inline-end-color', 'width']);
  const title = await style(page, '.sp-section-title', ['font-size', 'font-weight', 'color', 'text-transform', 'letter-spacing']);
  const chev = await style(page, '.sp-section-toggle > .sp-chevron-open', ['color', 'width', 'display']);
  check(`${combo}: the panel is the theme's secondary surface with its border, 256 px wide`, panel['background-color'] === c.secondary && panel['border-inline-end-color'] === c.border && panel.width === '256px', { panel, c });
  check(`${combo}: a section title is 14 px, semibold, in the foreground colour, as written; its chevron 14 px and quiet`,
    title['font-size'] === '14px' && title['font-weight'] === '600' && title.color === c.fg && title['text-transform'] === 'none' && chev.color === c.quiet && chev.width === '14px', { title, chev });

  // Item states.
  const rest = await style(page, '[data-demo="rest"]', ['color', 'background-color', 'border-inline-start-color', 'border-inline-start-width', 'font-weight', 'padding-inline-start']);
  const sel = await style(page, '[data-demo="selected"]', ['color', 'background-color', 'border-inline-start-color', 'font-weight']);
  check(`${combo}: at rest a row is foreground on nothing, with a clear 2 px start edge`, rest.color === c.fg && rest['background-color'] === 'rgba(0, 0, 0, 0)' && rest['border-inline-start-width'] === '2px' && rest['border-inline-start-color'] === 'rgba(0, 0, 0, 0)' && rest['font-weight'] === '400' && rest['padding-inline-start'] === '28px', rest);
  check(`${combo}: the selected row is the accent with its text colour, semibold, the start edge in the primary`, sel['background-color'] === c.accent && sel.color === c.accentFg && sel['font-weight'] === '600' && sel['border-inline-start-color'] === c.primary, { sel, c });
  const keptStock = await hoverKeeps(page);
  check(`${combo}: a selected row under the pointer keeps its selected look (no hover on top)`, keptStock.same, keptStock);
  await page.hover('[data-demo="rest"]');
  await still(page);
  const hover = await style(page, '[data-demo="rest"]', ['background-color']);
  const hoverWant = await probe(page, mix('muted', 50));
  check(`${combo}: hover is half of the muted colour`, hover['background-color'] === hoverWant && hoverWant !== 'rgba(0, 0, 0, 0)', { hover, hoverWant });
  await page.mouse.move(900, 600);
  await page.focus('.sp-section[data-sp-section="states"] .sp-section-toggle');
  await page.keyboard.press('Tab'); // the Add button
  await page.keyboard.press('Tab'); // the first row
  await still(page);
  const focus = await page.evaluate(() => { const el = document.activeElement; const cs = getComputedStyle(el); return { demo: el.dataset.demo, visible: el.matches(':focus-visible'), color: cs.outlineColor, width: cs.outlineWidth, style: cs.outlineStyle, offset: cs.outlineOffset }; });
  check(`${combo}: keyboard focus on a row is a 2 px outline in the ring colour, drawn inside`, focus.demo === 'rest' && focus.visible && focus.color === c.ring && focus.width === '2px' && focus.style === 'solid' && focus.offset === '-2px', { focus, ring: c.ring });
  const dis = await style(page, '[data-demo="disabled"]', ['color', 'cursor', 'background-color']);
  const drop = await style(page, '[data-demo="drop"]', ['background-color', 'box-shadow']);
  const dropWant = await probe(page, mix('primary', 20));
  check(`${combo}: a row that is not available is quiet; a drop target is a fifth of the primary with a 2 px inner ring`, dis.color === c.quiet && dis.cursor === 'default' && drop['background-color'] === dropWant && drop['box-shadow'].includes(c.primary) && drop['box-shadow'].includes('inset'), { dis, drop, dropWant });
  const count = await style(page, '[data-demo="unread"] .sp-count', ['color', 'font-weight', 'font-size', 'background-color']);
  const unreadName = await style(page, '[data-demo="unread"] .sp-item-label', ['font-weight']);
  const dot = await style(page, '[data-demo="dot"] .sp-dot', ['background-color', 'width']);
  const badge = await style(page, '[data-demo="mention"] .sp-badge', ['background-color', 'color', 'font-weight']);
  check(`${combo}: an unread count is a plain semibold number, the dot and the mention badge are the primary`, count.color === c.fg && count['font-weight'] === '600' && count['font-size'] === '12px' && count['background-color'] === 'rgba(0, 0, 0, 0)' && unreadName['font-weight'] === '600' && dot['background-color'] === c.primary && dot.width === '8px' && badge['background-color'] === c.primary && badge.color === c.primaryFg, { count, dot, badge });
  const sub = await style(page, '[data-demo="two-line"] .sp-item-sub', ['color', 'font-size']);
  check(`${combo}: a row's second line is 12 px and quiet`, sub.color === c.quiet && sub['font-size'] === '12px', sub);

  // The handle.
  const handle = await style(page, '.sp-handle', ['width', 'cursor', 'background-color', 'touch-action']);
  await page.hover('.sp-handle');
  await still(page);
  const handleHover = await style(page, '.sp-handle', ['background-color']);
  const handleHoverWant = await probe(page, mix('primary', 30));
  await page.mouse.move(900, 600);
  await page.focus('.sp-handle');
  await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab'); // keyboard modality, so :focus-visible applies
  await still(page);
  const handleFocus = await page.evaluate(() => { const el = document.activeElement; const cs = getComputedStyle(el); return { isHandle: el.classList.contains('sp-handle'), bg: cs.backgroundColor, outline: cs.outlineColor, width: cs.outlineWidth, role: el.getAttribute('role'), now: el.getAttribute('aria-valuenow'), min: el.getAttribute('aria-valuemin'), max: el.getAttribute('aria-valuemax'), label: el.getAttribute('aria-label'), orientation: el.getAttribute('aria-orientation') }; });
  const handleFocusWant = await probe(page, mix('primary', 40));
  check(`${combo}: the handle is a 4 px seam; hover and focus tint it with the primary, focus adds the ring`, handle.width === '4px' && handle.cursor === 'col-resize' && handle['background-color'] === 'rgba(0, 0, 0, 0)' && handle['touch-action'] === 'none' && handleHover['background-color'] === handleHoverWant && handleFocus.isHandle && handleFocus.bg === handleFocusWant && handleFocus.outline === c.ring && handleFocus.width === '2px', { handle, handleHover, handleHoverWant, handleFocus, handleFocusWant });
  check(`${combo}: the handle is a named separator that says the panel's width and limits`, handleFocus.role === 'separator' && handleFocus.orientation === 'vertical' && handleFocus.now === '256' && handleFocus.min === '180' && handleFocus.max === '400' && handleFocus.label === 'Resize demo panel', handleFocus);
  await page.mouse.move(900, 600);
  await page.evaluate(() => document.activeElement.blur());
  await still(page);
  await page.screenshot({ path: path.join(out, `kit-${theme}-${mode}.png`) });

  // The header and its "+" menu; the notice at the foot.
  const head = await page.evaluate(() => { const h = document.querySelector('.sp-head'); const cs = getComputedStyle(h); const a = getComputedStyle(h.querySelector('.sp-head-action')); return { height: cs.height, border: cs.borderBottomColor, buttons: h.querySelectorAll(':scope > button').length, mark: getComputedStyle(h.querySelector('.sp-head-mark')).width, action: a.width, title: getComputedStyle(h.querySelector('.sp-head-title')).fontWeight, menuHidden: document.getElementById('demo-menu').hidden }; });
  await page.hover('.sp-head-action');
  await still(page);
  const addHover = await style(page, '.sp-head-action', ['background-color', 'color']);
  await page.mouse.move(900, 600);
  await page.focus('.sp-head-action');
  await page.keyboard.press('Enter');
  await still(page);
  const menu = await page.evaluate(() => { const m = document.getElementById('demo-menu'); const cs = getComputedStyle(m); const b = m.getBoundingClientRect(); const a = document.querySelector('.sp-head-action').getBoundingClientRect(); return { hidden: m.hidden, role: m.getAttribute('role'), expanded: document.querySelector('.sp-head-action').getAttribute('aria-expanded'), bg: cs.backgroundColor, border: cs.borderTopColor, position: cs.position, width: Math.round(b.width), below: Math.round(b.top - a.bottom), endAligned: Math.abs(Math.round(b.right - a.right)) <= 1 || b.left <= 5, focus: document.activeElement.dataset.demo, focusBg: getComputedStyle(document.activeElement).backgroundColor, sep: getComputedStyle(m.querySelector('.sp-menu-separator')).backgroundColor, roles: [...m.querySelectorAll('.sp-menu-item')].map((i) => i.getAttribute('role')).join() }; });
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
  const third = await page.evaluate(() => document.activeElement.dataset.demo);
  await page.keyboard.press('ArrowDown');
  const wrapped = await page.evaluate(() => document.activeElement.dataset.demo);
  await page.keyboard.press('Escape');
  const closed = await page.evaluate(() => ({ hidden: document.getElementById('demo-menu').hidden, focus: document.activeElement.classList.contains('sp-head-action') }));
  await page.click('.sp-head-action');
  await page.mouse.click(900, 600);
  const outside = await page.evaluate(() => document.getElementById('demo-menu').hidden);
  await page.click('.sp-head-action');
  await page.click('[data-demo="menu-second"]');
  const chosen = await page.evaluate(() => document.getElementById('demo-menu').hidden);
  const bgWant = await T('background'); const mutedWant = await T('muted');
  check(`${combo}: the header is 56 px with the mark, the title and one button, "+", which takes the accent on hover`, head.height === '56px' && head.border === c.border && head.buttons === 1 && head.mark === '20px' && head.action === '32px' && head.title === '600' && head.menuHidden && addHover['background-color'] === c.accent && addHover.color === c.accentFg, { head, addHover });
  check(`${combo}: "+" opens a menu under it in the theme's colours; the arrows walk it and wrap, Escape, a press outside and a choice close it`, !menu.hidden && menu.role === 'menu' && menu.expanded === 'true' && menu.bg === bgWant && menu.border === c.border && menu.position === 'fixed' && menu.width >= 200 && menu.below === 4 && menu.endAligned && menu.focus === 'menu-first' && menu.focusBg === mutedWant && menu.sep === c.border && menu.roles === 'menuitem,menuitem,menuitem' && third === 'menu-third' && wrapped === 'menu-first' && closed.hidden && closed.focus && outside && chosen, { menu, third, wrapped, closed, outside, chosen, bgWant, mutedWant });
  const foot = await page.evaluate(() => { const n = document.querySelector('[data-demo="notice"]').getBoundingClientRect(); const cs = getComputedStyle(document.querySelector('[data-demo="notice"]')); return { belowList: n.top >= document.querySelector('.sp-scroll').getBoundingClientRect().bottom - 1, aboveFoot: n.bottom <= document.querySelector('[data-demo="foot"]').getBoundingClientRect().top + 1, bg: cs.backgroundColor, border: cs.borderTopColor, footColor: getComputedStyle(document.querySelector('[data-demo="foot"]')).color }; });
  check(`${combo}: a notice sits at the foot of the panel, above the footer: a compact neutral Alert (the side surface, the border colour, 10 px corners)`, foot.belowList && foot.aboveFoot && foot.bg === c.secondary && foot.border === c.border && foot.footColor === c.quiet, foot);

  // The Alert: the design kit's anatomy and sizes, the tones from the theme's own tone colours.
  const A = await page.evaluate(() => {
    const px = (el, props) => { const cs = getComputedStyle(el); return Object.fromEntries(props.map((k) => [k, cs.getPropertyValue(k)])); };
    const one = (el) => ({ ...px(el, ['background-color', 'border-top-color', 'border-top-width', 'border-top-left-radius', 'padding-top', 'padding-left', 'font-size', 'line-height', 'display', 'column-gap']), role: el.getAttribute('role'), kids: [...el.children].map((k) => k.className.baseVal ?? k.className).join('|'),
      icon: px(el.querySelector('.sp-alert-icon'), ['color', 'width', 'height', 'margin-top']), paths: el.querySelectorAll('.sp-alert-icon path').length,
      title: px(el.querySelector('.sp-alert-title'), ['font-weight', 'color', 'margin-top']), body: el.querySelector('.sp-alert-body') ? px(el.querySelector('.sp-alert-body'), ['color', 'margin-top']) : null });
    const err = document.querySelector('[data-demo-alert="error"]');
    const [outline, ghost] = err.querySelectorAll('.sp-alert-actions .sp-btn');
    const x = err.querySelector(':scope > .sp-btn');
    const rect = (el) => { const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; };
    return { tones: Object.fromEntries([...document.querySelectorAll('[data-demo-alert]')].map((el) => [el.dataset.demoAlert, one(el)])),
      compact: one(document.querySelector('[data-demo-compact="info"]')),
      actions: px(err.querySelector('.sp-alert-actions'), ['display', 'gap', 'margin-top']), actionsUnderBody: err.querySelector('.sp-alert-actions').getBoundingClientRect().top >= err.querySelector('.sp-alert-body').getBoundingClientRect().bottom,
      outline: { ...px(outline, ['background-color', 'border-top-color', 'color', 'font-size', 'font-weight', 'border-top-left-radius', 'padding-left']), ...rect(outline) }, ghost: { ...px(ghost, ['background-color', 'border-top-color', 'color']), ...rect(ghost) },
      x: { ...px(x, ['background-color', 'border-top-color']), ...rect(x), label: x.getAttribute('aria-label'), atEnd: Math.round(err.getBoundingClientRect().right - x.getBoundingClientRect().right), glyph: x.querySelectorAll('svg path').length } };
  });
  const clear = 'rgba(0, 0, 0, 0)';
  const toneVar = { info: 'info', success: 'success', warning: 'warning', error: 'destructive' };
  const toneOk = [];
  for (const [tone, name] of Object.entries(toneVar)) {
    const want = [await probe(page, `color-mix(in srgb, var(--color-${name}) 10%, var(--color-background))`), await probe(page, `color-mix(in srgb, var(--color-${name}) 30%, var(--color-background))`), await T(name)];
    const has = [A.tones[tone]['background-color'], A.tones[tone]['border-top-color'], A.tones[tone].icon.color];
    if (JSON.stringify(want) !== JSON.stringify(has)) toneOk.push({ tone, want, has });
  }
  check(`${combo}: an alert's tone is the theme's own (info, success, warning, destructive): a tenth of it on the page as the fill, three tenths as the border, the icon in the tone; neutral is the side surface with the border colour and a quiet icon`,
    toneOk.length === 0 && A.tones.neutral['background-color'] === c.secondary && A.tones.neutral['border-top-color'] === c.border && A.tones.neutral.icon.color === c.quiet, { toneOk, neutral: A.tones.neutral });
  const n = A.tones.error;
  check(`${combo}: the Alert is the design kit's: a grid (icon, words, dismiss) with a 12 px gap, 14 by 16 px padding, a 1 px border, 12 px corners, 14 on 21 px text; an 18 px icon; a semibold title, the body quiet 2 px under it`,
    n.display === 'grid' && n['column-gap'] === '12px' && n['padding-top'] === '14px' && n['padding-left'] === '16px' && n['border-top-width'] === '1px' && n['border-top-left-radius'] === '12px' && n['font-size'] === '14px' && n['line-height'] === '21px'
    && n.icon.width === '18px' && n.icon.height === '18px' && n.icon['margin-top'] === '1.5px' && n.title['font-weight'] === '600' && n.title.color === c.fg && n.body.color === c.quiet && n.body['margin-top'] === '2px' && /^sp-alert-icon\|sp-alert-content\|sp-btn /.test(n.kids), n);
  check(`${combo}: icons and roles by tone: info-circle for neutral and info, circle-check, alert-triangle, alert-circle; warnings and errors are role="alert", the rest role="status"`,
    Object.entries(A.tones).map(([k, v]) => `${k}:${v.paths}:${v.role}`).join(' ') === 'neutral:3:status info:3:status success:2:status warning:3:alert error:3:alert', Object.entries(A.tones).map(([k, v]) => `${k}:${v.paths}:${v.role}`));
  check(`${combo}: actions sit under the body, 12 px down and 8 px apart: an outline small button (32 px high, 8 px corners, 13 px medium, the input border), then a ghost one (no border)`,
    A.actionsUnderBody && A.actions.display === 'flex' && A.actions.gap === '8px' && A.actions['margin-top'] === '12px' && A.outline.h === 32 && A.outline['border-top-left-radius'] === '8px' && A.outline['font-size'] === '13px' && A.outline['font-weight'] === '500' && A.outline['padding-left'] === '12px'
    && A.outline['border-top-color'] === await T('input') && A.outline['background-color'] === clear && A.outline.color === c.fg && A.ghost.h === 32 && A.ghost['border-top-color'] === clear && A.ghost['background-color'] === clear, { actions: A.actions, outline: A.outline, ghost: A.ghost });
  check(`${combo}: the compact form is one line: 9 by 12 px padding, 10 px corners, a 16 px icon, the title in medium weight`, A.compact['padding-top'] === '9px' && A.compact['padding-left'] === '12px' && A.compact['border-top-left-radius'] === '10px' && A.compact.icon.width === '16px' && A.compact.title['font-weight'] === '500', A.compact);
  await page.hover('[data-demo-alert="error"] .sp-btn--outline');
  await still(page);
  const hovered = await style(page, '[data-demo-alert="error"] .sp-btn--outline', ['background-color', 'border-top-color']);
  await page.focus('[data-demo-alert="error"] .sp-btn--ghost');
  await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
  const ringed = await page.evaluate(() => { const cs = getComputedStyle(document.activeElement); return { ghost: document.activeElement.classList.contains('sp-btn--ghost'), width: cs.outlineWidth, offset: cs.outlineOffset, color: cs.outlineColor }; });
  check(`${combo}: a button's hover is a wash of the text colour (5%) with the quiet colour as its border; keyboard focus is a 2 px ring, 2 px out`, hovered['background-color'] === await probe(page, 'color-mix(in srgb, var(--color-foreground) 5%, transparent)') && hovered['border-top-color'] === c.quiet && ringed.ghost && ringed.width === '2px' && ringed.offset === '2px' && ringed.color === c.ring, { hovered, ringed });
  await page.mouse.move(900, 600);
  await page.evaluate(() => document.activeElement.blur());
  await still(page);
  await page.locator('#alerts').screenshot({ path: path.join(out, `alerts-${theme}-${mode}.png`) });
  await page.click('[data-demo-alert="error"] > .sp-btn');
  const gone = await page.evaluate(() => ({ error: !!document.querySelector('[data-demo-alert="error"]'), rest: document.querySelectorAll('[data-demo-alert]').length }));
  check(`${combo}: dismiss is a ghost icon button (32 px, "x", named Dismiss) at the end of the alert, 8 px into its padding; pressing it takes that alert away and no other`, A.x.w === 32 && A.x.h === 32 && A.x.label === 'Dismiss' && A.x.glyph === 2 && A.x['border-top-color'] === clear && A.x.atEnd === 9 && !gone.error && gone.rest === 4, { x: A.x, gone });
  const full = await page.evaluate(() => { const b = document.querySelector('[data-demo="open-full"]'); const f = [...b.parentElement.children]; const cs = getComputedStyle(b); return { place: f.indexOf(b), of: f.length, inHead: !!document.querySelector('.sp-head [data-demo="open-full"]'), label: b.getAttribute('aria-label'), title: b.title, width: cs.width, color: cs.color }; });
  check(`${combo}: "open in the full app" is a named 24 px button in the footer, between the name and Sign out, not in the header`, full.place === 1 && full.of === 3 && !full.inHead && full.label === 'Open in the full app' && full.title === full.label && full.width === '24px' && full.color === c.quiet, full);
  await page.mouse.move(900, 600);

  // A row with a menu of its own: one height, one column of counts.
  const wrap = () => page.evaluate(() => {
    const q = (d) => document.querySelector(`[data-demo="${d}"]`); const r = (el) => el.getBoundingClientRect(); const cs = getComputedStyle;
    const item = q('with-menu'); const plain = q('plain-count'); const menu = q('item-menu'); const count = item.querySelector('.sp-count'); const pc = plain.querySelector('.sp-count');
    return { h: r(item).height, plainH: r(plain).height, wrapH: r(q('wrap')).height, countR: Math.round(r(item).right - r(count).right), plainR: Math.round(r(plain).right - r(pc).right), count: cs(count).visibility, plainCount: cs(pc).visibility,
      menu: { opacity: cs(menu).opacity, w: r(menu).width, h: r(menu).height, over: r(menu).left <= r(count).left && r(menu).right >= r(count).right, inRow: r(menu).top >= r(item).top && r(menu).bottom <= r(item).bottom, label: menu.getAttribute('aria-label') },
      focus: document.activeElement === menu && menu.matches(':focus-visible') };
  });
  await page.mouse.move(900, 600);
  await still(page);
  const w0 = await wrap();
  check(`${combo}: an item with a menu is as high as an item without, its count in the same column at the end, and at rest the menu button is not drawn`,
    w0.h === w0.plainH && w0.wrapH === w0.h && w0.countR === w0.plainR && w0.count === 'visible' && w0.menu.opacity === '0', w0);
  await page.hover('[data-demo="with-menu"]');
  await still(page);
  const w1 = await wrap();
  check(`${combo}: under the pointer its 24 px menu button is drawn in the count's place, inside the row, and the count is not drawn; other rows keep theirs`,
    w1.menu.opacity === '1' && w1.menu.w === 24 && w1.menu.h === 24 && w1.menu.over && w1.menu.inRow && w1.count === 'hidden' && w1.plainCount === 'visible' && w1.h === w0.h && !!w1.menu.label, w1);
  await page.mouse.move(900, 600);
  await page.focus('[data-demo="with-menu"]');
  await page.keyboard.press('Tab');
  await still(page);
  const w2 = await wrap();
  check(`${combo}: Tab from the item reaches its menu button, which is then drawn with the count hidden`, w2.focus && w2.menu.opacity === '1' && w2.count === 'hidden', w2);
  await page.evaluate(() => { document.activeElement.blur(); document.querySelector('[data-demo="item-menu"]').setAttribute('aria-expanded', 'true'); });
  await still(page);
  const w3 = await wrap();
  await page.evaluate(() => document.querySelector('[data-demo="item-menu"]').removeAttribute('aria-expanded'));
  await still(page);
  const w4 = await wrap();
  check(`${combo}: while its menu is open the button stays drawn; closed and away from the row, the count is back`, w3.menu.opacity === '1' && w3.count === 'hidden' && w4.menu.opacity === '0' && w4.count === 'visible', { open: w3.menu, closed: w4.menu });

  // Parent items: a menu item with items inside (in any theme).
  const tree = () => page.evaluate(() => {
    const q = (d) => document.querySelector(`[data-demo="${d}"]`);
    const r = (el) => el.getBoundingClientRect(); const cs = getComputedStyle;
    const shown = (el) => !!el && el.getClientRects().length > 0;
    const parent = q('parent'); const flat = q('flat'); const first = q('child-first'); const last = q('child-last'); const linkRow = q('parent-link-row'); const toggle = q('parent-toggle'); const grand = q('grandchild'); const grandLast = q('grandchild-last');
    const chev = (el, open) => el.querySelector(`:scope > .sp-chevron-${open ? 'open' : 'closed'}`);
    const label = (el) => el.querySelector('.sp-item-label'); const icon = (el) => el.querySelector('.sp-item-icon');
    const open = parent.getAttribute('aria-expanded') === 'true'; const c = chev(parent, open); const pl = cs(label(parent)); const fl = cs(label(flat));
    const line = (el, pseudo) => { const x = cs(el, pseudo); return { content: x.content, left: x.insetInlineStart, top: x.top, bottom: x.bottom, w: x.width, bg: x.backgroundColor, bottomEdge: `${x.borderBottomWidth} ${x.borderBottomStyle} ${x.borderBottomColor}`, startEdge: `${x.borderInlineStartWidth} ${x.borderInlineStartStyle}`, radius: x.borderEndStartRadius }; };
    return {
      open, controls: parent.getAttribute('aria-controls') === parent.nextElementSibling.id, kidsHidden: parent.nextElementSibling.hidden,
      same: pl.fontSize === fl.fontSize && pl.fontWeight === fl.fontWeight && pl.color === fl.color && pl.fontFamily === fl.fontFamily && r(parent).height === r(flat).height && r(icon(parent)).left === r(icon(flat)).left,
      chev: { shown: shown(c), other: shown(chev(parent, !open)), w: cs(c).width, opacity: cs(c).opacity, after: Math.round(r(c).left - r(label(parent)).right), color: cs(c).color },
      countAtEnd: Math.round(r(parent).right - r(parent.querySelector('.sp-count')).right),
      step: shown(first) ? Math.round(r(icon(first)).left - r(icon(parent)).left) : null, underName: shown(first) ? Math.round(r(icon(first)).left - r(label(parent)).left) : null,
      step2: shown(grand) ? Math.round(r(icon(grand)).left - r(icon(linkRow)).left) : null, linkRowStep: shown(linkRow) ? Math.round(r(icon(linkRow)).left - r(icon(parent)).left) : null,
      lineX: shown(first) ? Math.round(parseFloat(cs(first, '::after').insetInlineStart) + 2 + 0.5 - (r(icon(parent)).left - r(parent).left + 8)) : null,
      first: shown(first) ? { pass: line(first, '::before'), elbow: line(first, '::after') } : null,
      last: shown(last) ? { pass: line(last, '::before'), elbow: line(last, '::after') } : null,
      mid: shown(linkRow) ? { pass: line(linkRow.parentElement, '::before'), elbow: line(linkRow, '::after') } : null,
      grandLast: shown(grandLast) ? line(grandLast, '::after') : null,
      link: shown(toggle) ? { expanded: toggle.getAttribute('aria-expanded'), label: toggle.getAttribute('aria-label'), w: cs(toggle).width, after: Math.round(r(toggle).left - r(label(linkRow)).right), chevShown: shown(chev(toggle, toggle.getAttribute('aria-expanded') === 'true')), kidsHidden: linkRow.nextElementSibling.hidden } : null,
    };
  });
  const guide = await probe(page, 'color-mix(in oklab, var(--color-foreground) 16%, transparent)');
  await page.mouse.move(900, 600);
  await still(page);
  const t0 = await tree();
  check(`${combo}: a parent item looks like any item (font, size, colour, height, icon place) with a 12 px chevron right after its name, drawn at rest, and its count still at the end`,
    t0.open && t0.controls && t0.same && t0.chev.shown && !t0.chev.other && t0.chev.w === '12px' && t0.chev.opacity === '1' && t0.chev.after >= 0 && t0.chev.after <= 8 && t0.chev.color === c.quiet && t0.countAtEnd === 8, t0);
  check(`${combo}: its children stand one step in (24 px: a child's icon under the parent's name), a child's children one more, and a parent among children stands with them`,
    t0.step === 24 && t0.underName === 0 && t0.step2 === 24 && t0.linkRowStep === 24, { step: t0.step, underName: t0.underName, step2: t0.step2, linkRowStep: t0.linkRowStep });
  const elbow = (e) => e && e.content !== 'none' && e.w === '9px' && e.bottomEdge === `1px solid ${guide}`;
  check(`${combo}: a quiet line runs down from the parent's icon with an elbow into each child: it passes every child but the last (a parent among them too, with what it holds) and the last child turns the corner`,
    t0.lineX === 0 && elbow(t0.first.elbow) && t0.first.pass.content !== 'none' && t0.first.pass.w === '1px' && t0.first.pass.bg === guide && t0.first.elbow.startEdge.startsWith('0px')
    && elbow(t0.mid.elbow) && t0.mid.pass.content !== 'none' && t0.mid.pass.bg === guide
    && elbow(t0.last.elbow) && t0.last.pass.content === 'none' && t0.last.elbow.startEdge === '1px solid' && t0.last.elbow.radius === '5px'
    && elbow(t0.grandLast) && t0.grandLast.startEdge === '1px solid', { lineX: t0.lineX, first: t0.first, mid: t0.mid, last: t0.last, grandLast: t0.grandLast, guide });
  await page.screenshot({ path: path.join(out, `parent-items-${theme}-${mode}-open.png`), clip: { x: 0, y: 0, width: 300, height: 720 } });
  // The second form: the name is a place of its own, the small button after it folds.
  let opened = 0;
  await page.exposeFunction(`spDemoOpened_${theme.replace(/\W/g, '')}_${mode}`, () => { opened += 1; });
  await page.evaluate((fn) => document.querySelector('[data-demo="parent-link"]').addEventListener('click', () => window[fn]()), `spDemoOpened_${theme.replace(/\W/g, '')}_${mode}`);
  await page.click('[data-demo="parent-link"]');
  const tLink = await tree();
  await page.click('[data-demo="parent-toggle"]');
  const tLinkFolded = await tree();
  check(`${combo}: a parent that is a place: a click on its name opens it and folds nothing; its 20 px button after the name (named, with the chevron) folds it`,
    opened === 1 && tLink.link.expanded === 'true' && !tLink.link.kidsHidden && tLink.link.w === '20px' && tLink.link.after >= 0 && tLink.link.after <= 8 && !!tLink.link.label && tLink.link.chevShown
    && tLinkFolded.link.expanded === 'false' && tLinkFolded.link.kidsHidden && tLinkFolded.link.chevShown && tLinkFolded.step2 === null, { opened, before: tLink.link, after: tLinkFolded.link });
  await page.click('[data-demo="parent-toggle"]');
  // The first form: a click anywhere on the row folds; the chevron turns and stays drawn.
  const pBox = await page.locator('[data-demo="parent"]').boundingBox();
  await page.mouse.click(pBox.x + pBox.width - 40, pBox.y + pBox.height / 2);
  await page.mouse.move(900, 600);
  await still(page);
  const tFolded = await tree();
  await page.screenshot({ path: path.join(out, `parent-items-${theme}-${mode}-folded.png`), clip: { x: 0, y: 0, width: 300, height: 720 } });
  await page.focus('[data-demo="parent"]');
  await page.keyboard.press('Enter');
  const tBack = await tree();
  check(`${combo}: a parent that only folds: a click anywhere on its row folds it (children gone, the chevron to the side and still drawn), Enter opens it again`,
    !tFolded.open && tFolded.kidsHidden && tFolded.step === null && tFolded.chev.shown && !tFolded.chev.other && tFolded.chev.opacity === '1' && tBack.open && !tBack.kidsHidden && tBack.step === 24, { folded: tFolded.chev, open: tBack.open });
  await page.mouse.move(900, 600);

  // The accordion.
  const toggle = page.locator('.sp-section[data-sp-section="people"] .sp-section-toggle');
  const before = await page.evaluate(() => { const s = document.querySelector('.sp-section[data-sp-section="people"]'); const t = s.querySelector('.sp-section-toggle'); const b = s.querySelector('.sp-section-body'); return { expanded: t.getAttribute('aria-expanded'), controls: t.getAttribute('aria-controls') === b.id, hidden: b.hidden, open: getComputedStyle(t.querySelector('.sp-chevron-open')).display, closed: getComputedStyle(t.querySelector('.sp-chevron-closed')).display }; });
  await toggle.click();
  const folded = await page.evaluate(() => { const s = document.querySelector('.sp-section[data-sp-section="people"]'); const t = s.querySelector('.sp-section-toggle'); const b = s.querySelector('.sp-section-body'); return { expanded: t.getAttribute('aria-expanded'), hidden: b.hidden, shown: getComputedStyle(b).display, open: getComputedStyle(t.querySelector('.sp-chevron-open')).display, closed: getComputedStyle(t.querySelector('.sp-chevron-closed')).display, rows: [...b.querySelectorAll('.sp-item')].filter((r) => r.offsetParent !== null).length }; });
  check(`${combo}: a click on a section title folds it (aria-expanded, the rows gone, the chevron to the side)`, before.expanded === 'true' && before.controls && !before.hidden && before.open !== 'none' && before.closed === 'none' && folded.expanded === 'false' && folded.hidden && folded.shown === 'none' && folded.open === 'none' && folded.closed !== 'none' && folded.rows === 0, { before, folded });
  await toggle.focus();
  await page.keyboard.press('Enter');
  const reopened = await toggle.getAttribute('aria-expanded');
  await page.keyboard.press('Space');
  const refolded = await toggle.getAttribute('aria-expanded');
  check(`${combo}: Enter and Space on the title open and fold it`, reopened === 'true' && refolded === 'false', { reopened, refolded });

  // The resize handle.
  const width = () => page.evaluate(() => Math.round(document.querySelector('.sp-panel').getBoundingClientRect().width));
  const box = await page.locator('.sp-handle').boundingBox();
  const y = box.y + 300;
  const x0 = box.x + box.width / 2;
  await page.mouse.move(x0, y); await page.mouse.down(); await page.mouse.move(x0 + 30, y, { steps: 3 }); await page.mouse.move(x0 + 60, y, { steps: 3 });
  const midDrag = await page.evaluate(() => ({ dragging: document.querySelector('.sp-handle').classList.contains('sp-dragging'), locked: document.documentElement.classList.contains('sp-resizing') }));
  await page.mouse.up();
  const dragged = await width();
  const afterDrag = await page.evaluate(() => ({ locked: document.documentElement.classList.contains('sp-resizing'), now: document.querySelector('.sp-handle').getAttribute('aria-valuenow') }));
  check(`${combo}: dragging the seam 60 px widens the panel by 60 px`, dragged === 316 && midDrag.dragging && midDrag.locked && !afterDrag.locked && afterDrag.now === '316', { dragged, midDrag, afterDrag });
  await page.mouse.move(x0 + 60, y); await page.mouse.down(); await page.mouse.move(x0 + 500, y, { steps: 5 }); await page.mouse.up();
  const atMax = await width();
  await page.mouse.move(256 + 144, y); await page.mouse.down(); await page.mouse.move(20, y, { steps: 5 }); await page.mouse.up();
  const atMin = await width();
  check(`${combo}: the width stops at 400 px and at 180 px`, atMax === 400 && atMin === 180, { atMax, atMin });
  await page.focus('.sp-handle');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  const keyedUp = await width();
  await page.keyboard.press('ArrowLeft');
  const keyedDown = await width();
  check(`${combo}: the arrow keys move the seam 10 px a press`, keyedUp === 210 && keyedDown === 200, { keyedUp, keyedDown });
  await page.reload();
  await page.waitForSelector('html[data-ready="1"]');
  const kept = { width: await width(), folded: await page.locator('.sp-section[data-sp-section="people"] .sp-section-toggle').getAttribute('aria-expanded'), other: await page.locator('.sp-section[data-sp-section="states"] .sp-section-toggle').getAttribute('aria-expanded') };
  check(`${combo}: after a reload the width and the folded section are as they were left`, kept.width === 200 && kept.folded === 'false' && kept.other === 'true', kept);
  await page.locator('.sp-handle').dblclick();
  const reset = await width();
  await page.reload();
  await page.waitForSelector('html[data-ready="1"]');
  const resetKept = await width();
  check(`${combo}: a double-click puts the width back to 256 px, and that is kept`, reset === 256 && resetKept === 256, { reset, resetKept });

  // The theme changes under the page, as a 'theme-change' does in a frame: the same rows follow.
  const otherMode = mode === 'dark' ? 'light' : 'dark';
  await page.selectOption('#mode', otherMode);
  await still(page);
  const sel2 = await style(page, '[data-demo="selected"]', ['background-color', 'color']);
  const want2 = { bg: await T('accent'), fg: await T('accent-foreground') };
  check(`${combo}: when the theme switches to ${otherMode} the selected row takes the new accent at once`, sel2['background-color'] === want2.bg && sel2.color === want2.fg && want2.bg !== c.accent, { sel2, want2, was: c.accent });
  check(`${combo}: no script errors`, errors.length === 0, errors);
  await ctx.close();
}

// Once: right-to-left (the panel on the right, a drag to the left widens it), touch rows, a narrow frame.
{
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 720 } });
  const page = await ctx.newPage();
  await page.goto(`${base}?theme=builtin-nord&mode=light&dir=rtl&touch=1`);
  await page.waitForSelector('html[data-ready="1"]');
  const geo = await page.evaluate(() => { const p = document.querySelector('.sp-panel').getBoundingClientRect(); const cs = getComputedStyle(document.querySelector('[data-demo="rest"]')); return { right: Math.round(p.right), width: Math.round(p.width), minHeight: cs.minHeight, height: Math.round(document.querySelector('[data-demo="rest"]').getBoundingClientRect().height), padRight: cs.paddingRight, borderRight: cs.borderRightWidth }; });
  const box = await page.locator('.sp-handle').boundingBox();
  const x0 = box.x + box.width / 2;
  await page.mouse.move(x0, 400); await page.mouse.down(); await page.mouse.move(x0 - 50, 400, { steps: 4 }); await page.mouse.up();
  const widened = await page.evaluate(() => Math.round(document.querySelector('.sp-panel').getBoundingClientRect().width));
  await page.focus('.sp-handle');
  await page.keyboard.press('ArrowLeft');
  const keyed = await page.evaluate(() => Math.round(document.querySelector('.sp-panel').getBoundingClientRect().width));
  check('right-to-left: the panel is on the right, its rows indent from the right, a drag or an arrow to the left widens it', geo.right === 1100 && geo.padRight === '28px' && geo.borderRight === '2px' && widened === geo.width + 50 && keyed === widened + 10, { geo, widened, keyed });
  check('touch: rows are at least 44 px high when Bulwark says so (--touch-row-min-h)', geo.minHeight === '44px' && geo.height >= 44, geo);
  await page.setViewportSize({ width: 620, height: 720 });
  await page.reload();
  await page.waitForSelector('html[data-ready="1"]');
  await page.locator('.sp-handle').dblclick();
  const box2 = await page.locator('.sp-handle').boundingBox();
  await page.mouse.move(box2.x + 2, 400); await page.mouse.down(); await page.mouse.move(box2.x - 300, 400, { steps: 4 }); await page.mouse.up();
  const narrow = await page.evaluate(() => ({ width: Math.round(document.querySelector('.sp-panel').getBoundingClientRect().width), max: document.querySelector('.sp-handle').getAttribute('aria-valuemax') }));
  check('a narrow frame: the panel leaves the content its 320 px (620 px wide: at most 300)', narrow.width === 300 && narrow.max === '300', narrow);
  await ctx.close();
}

// A phone (390 px wide): the panel is a flyout opened from the first row's menu button.
for (const mode of ['light', 'dark']) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(`${base}?theme=builtin-nord&mode=${mode}`);
  await page.waitForSelector('html[data-ready="1"]');
  const geo = () => page.evaluate(() => { const p = document.querySelector('.sp-panel'); const r = p.getBoundingClientRect(); const cs = getComputedStyle(p); const bar = document.querySelector('.sp-bar'); const b = bar.getBoundingClientRect(); return { drawer: p.classList.contains('sp-drawer'), open: p.dataset.open, inert: p.inert, left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), visibility: cs.visibility, position: cs.position, scrim: !!document.querySelector('.sp-scrim'), scrimBg: document.querySelector('.sp-scrim') ? getComputedStyle(document.querySelector('.sp-scrim')).backgroundColor : null, handle: getComputedStyle(document.querySelector('.sp-handle')).display, bar: getComputedStyle(bar).display, barHeight: Math.round(b.height), firstInBar: bar.firstElementChild.classList.contains('sp-bar-button'), searchInBar: !!bar.querySelector('.sp-bar-search'), focus: document.activeElement?.dataset.demo || document.activeElement?.className, wide: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 }; });
  const closed = await geo();
  check(`phone ${mode}: the panel is off the page and out of reach; the first row is 56 px with the menu button, then the search`, closed.drawer && closed.open === 'false' && closed.inert && closed.visibility === 'hidden' && closed.right <= 0 && !closed.scrim && closed.handle === 'none' && closed.bar === 'flex' && closed.barHeight === 56 && closed.firstInBar && closed.searchInBar && !closed.wide, closed);
  await page.click('[data-sp-drawer-open]');
  await page.waitForTimeout(450);
  const opened = await geo();
  check(`phone ${mode}: the menu button opens it as Bulwark's flyout: 288 px from the start edge over a dimmed page, the focus on the current row`, opened.open === 'true' && !opened.inert && opened.visibility === 'visible' && opened.left === 0 && opened.width === 288 && opened.position === 'fixed' && opened.scrim && opened.scrimBg === 'rgba(0, 0, 0, 0.5)' && opened.focus === 'selected', opened);
  if (mode === 'light') await page.screenshot({ path: path.join(out, 'kit-phone-open.png') });
  for (let i = 0; i < 30; i++) await page.keyboard.press('Tab');
  const trapped = await page.evaluate(() => document.querySelector('.sp-panel').contains(document.activeElement));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(450);
  const escaped = await geo();
  const backOnButton = await page.evaluate(() => document.activeElement.hasAttribute('data-sp-drawer-open'));
  check(`phone ${mode}: Tab stays inside it; Escape closes it and gives the menu button the focus back`, trapped && escaped.open === 'false' && escaped.inert && !escaped.scrim && escaped.right <= 0 && backOnButton, { trapped, escaped, backOnButton });
  await page.click('[data-sp-drawer-open]');
  await page.waitForTimeout(350);
  await page.mouse.click(360, 400);
  await page.waitForTimeout(350);
  const scrimClosed = (await geo()).open;
  await page.click('[data-sp-drawer-open]');
  await page.waitForTimeout(350);
  await page.evaluate(() => { const p = document.querySelector('.sp-panel'); const t = (type, x) => p.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: type === 'touchend' ? [] : [new Touch({ identifier: 1, target: p, clientX: x, clientY: 300 })], changedTouches: [new Touch({ identifier: 1, target: p, clientX: x, clientY: 300 })] })); t('touchstart', 220); t('touchend', 90); });
  await page.waitForTimeout(350);
  const swiped = (await geo()).open;
  await page.click('[data-sp-drawer-open]');
  await page.waitForTimeout(350);
  await page.click('[data-demo="rest"]');
  await page.waitForTimeout(350);
  const chosen = await geo();
  const picked = await page.evaluate(() => document.querySelector('[data-demo="rest"]').getAttribute('aria-current'));
  check(`phone ${mode}: a click on the dimmed page, a swipe towards the edge and choosing a row each close it`, scrimClosed === 'false' && swiped === 'false' && chosen.open === 'false' && picked === 'page', { scrimClosed, swiped, chosen: chosen.open, picked });
  await page.setViewportSize({ width: 900, height: 780 });
  await page.waitForTimeout(300);
  const wide = await geo();
  check(`phone ${mode}: at 900 px the panel is beside the page again, with its handle and no first row`, !wide.drawer && wide.open === undefined && !wide.inert && wide.left === 0 && wide.width === 256 && wide.handle !== 'none' && wide.bar === 'none', wide);
  await ctx.close();
}

// A phone, a panel that is the content (?stack=1): list, then detail, with back.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 330 } });
  const page = await ctx.newPage();
  await page.goto(`${base}?theme=builtin-nord&mode=light&stack=1`);
  await page.waitForSelector('html[data-ready="1"]');
  const view = () => page.evaluate(() => { const shown = (el) => el.getClientRects().length > 0; const p = document.querySelector('.sp-panel'); const d = document.querySelector('.sp-detail'); return { list: shown(p), detail: shown(d), width: Math.round(p.getBoundingClientRect().width), head: shown(document.querySelector('.sp-head')), handle: shown(document.querySelector('.sp-handle')), back: shown(document.querySelector('.sp-back')), drawer: p.classList.contains('sp-drawer'), scroll: Math.round(document.querySelector('.sp-scroll').scrollTop), folded: [...document.querySelectorAll('.sp-section-toggle')].map((t) => t.getAttribute('aria-expanded')).join() }; });
  await page.click('.sp-section[data-sp-section="empty"] .sp-section-toggle');
  await page.evaluate(() => { document.querySelector('.sp-scroll').scrollTop = 40; });
  const list = await view();
  await page.click('[data-demo="unread"]');
  const detail = await view();
  await page.click('[data-demo="back"]');
  await page.waitForTimeout(300);
  const byArrow = await view();
  const historyLength = await page.evaluate(() => history.length);
  check('phone, list then detail: the list fills the frame with no header of its own and no handle; a row opens the detail alone with a back arrow', list.list && !list.detail && list.width === 390 && !list.head && !list.handle && !list.drawer && list.scroll === 40 && detail.detail && !detail.list && detail.back, { list, detail });
  check('phone, list then detail: the arrow returns to the list at the same scroll place with the same sections folded, and the kit adds nothing to the history', byArrow.list && !byArrow.detail && byArrow.scroll === 40 && byArrow.folded === list.folded && /false/.test(list.folded) && historyLength === 2, { byArrow, historyLength });
  await page.setViewportSize({ width: 900, height: 600 });
  await page.waitForTimeout(200);
  const wide = await view();
  check('list then detail at 900 px: the panel and the detail side by side, the header back, no back arrow', wide.list && wide.detail && wide.head && wide.handle && !wide.back && wide.width === 256, wide);
  await ctx.close();
}

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ passed: results.length - failed.length, failed: failed.length, results }, null, 1));
console.log(`passed ${results.length - failed.length}, failed ${failed.length}`);
process.exit(failed.length ? 1 : 0);

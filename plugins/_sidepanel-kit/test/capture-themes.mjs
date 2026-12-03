// Reads, from a running Bulwark, what a plugin frame is handed for a list of themes in light and
// dark: the same reading Bulwark's snapshotHostTheme() does (lib/plugin-sandbox/host-theme.ts:90-107),
// the computed value of each THEME_TOKENS variable on <html>, the body's font stack and the dark class.
// Writes demo/themes.json, which the demo page and the kit's test replay as Bulwark's frame runtime does
// (themeSnapshotToCSS, host-theme.ts:116-134). Lab use only: it signs in to the admin console to set the
// default theme (the password comes from a file and is never printed).
//   BW=http://cloud.lab.localhost:19190 ADMIN_PASSWORD_FILE=/secrets/BULWARK_ADMIN SUNRISE_ZIP=/in/soluma-sunrise.zip \
//     node capture-themes.mjs /out/themes.json
// SPDX-License-Identifier: AGPL-3.0-only
import { chromium } from 'playwright';
import fs from 'node:fs';

const BW = process.env.BW;
const out = process.argv[2];
const TOKENS = JSON.parse(fs.readFileSync(new URL('../theme-tokens.json', import.meta.url), 'utf8')).tokens;
const THEMES = (process.env.THEMES || 'default,builtin-nord,builtin-catppuccin,builtin-solarized,soluma-sunrise').split(',');
const browser = await chromium.launch();
const admin = await browser.newContext();
const signIn = await admin.request.post(`${BW}/api/admin/auth`, { data: { password: fs.readFileSync(process.env.ADMIN_PASSWORD_FILE, 'utf8').trim() }, headers: { Origin: BW } });
if (!signIn.ok()) { console.error('admin sign-in', signIn.status()); process.exit(1); }
if (process.env.SUNRISE_ZIP && fs.existsSync(process.env.SUNRISE_ZIP)) {
  const up = await admin.request.post(`${BW}/api/admin/themes`, { multipart: { file: { name: 'soluma-sunrise.zip', mimeType: 'application/zip', buffer: fs.readFileSync(process.env.SUNRISE_ZIP) } }, headers: { Origin: BW } });
  console.error('theme upload', up.status());
}
async function setDefault(id) {
  const pr = await admin.request.get(`${BW}/api/admin/policy`, { headers: { Origin: BW } });
  const pol = await pr.json();
  pol.themePolicy = { ...(pol.themePolicy || {}), defaultThemeId: id === 'default' ? null : id };
  const etag = pr.headers().etag;
  const put = await admin.request.put(`${BW}/api/admin/policy`, { data: pol, headers: { Origin: BW, ...(etag ? { 'If-Match': etag } : {}) } });
  if (!put.ok()) throw new Error(`policy ${put.status()}`);
}
const result = { bulwark: '1.22.1', captured: new Date().toISOString().slice(0, 10), themes: {} };
for (const id of THEMES) {
  await setDefault(id);
  for (const mode of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: mode });
    const page = await ctx.newPage();
    await page.goto(`${BW}/en/login`);
    await page.getByRole('button', { name: /Launch Demo/i }).click();
    await page.waitForURL(/\/mail\//, { timeout: 60_000 });
    await page.locator('[data-testid="folder-row"]').first().waitFor({ timeout: 60_000 });
    await page.waitForTimeout(1500);
    const snap = await page.evaluate((tokens) => {
      const root = document.documentElement;
      const computed = getComputedStyle(root);
      const vars = {};
      for (const t of tokens) { const v = computed.getPropertyValue(t).trim(); if (v) vars[t] = v; }
      return { dark: root.classList.contains('dark'), fontFamily: getComputedStyle(document.body).fontFamily, vars, skin: document.body.getAttribute('data-theme-skin') };
    }, TOKENS);
    if (snap.dark !== (mode === 'dark')) throw new Error(`${id} ${mode}: the page is not ${mode}`);
    result.themes[`${id}:${mode}`] = snap;
    console.error(`${id} ${mode}: ${Object.keys(snap.vars).length} variables, skin ${snap.skin || 'none'}`);
    await ctx.close();
  }
}
await setDefault('default');
fs.writeFileSync(out, JSON.stringify(result, null, 1));
await browser.close();

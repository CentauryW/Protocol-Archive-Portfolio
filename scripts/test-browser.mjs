import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const screenshots = process.argv[2];
if (screenshots) await mkdir(screenshots, { recursive: true });
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const base = server.resolvedUrls.local[0];
const log = '#/archives/demo-signal-log';
const audit = '#/archives/demo-receiver-audit';
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
const unexpected = [];
const context = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1600, height: 900 } });
context.on('request', request => {
  if (!request.url().startsWith(base) && !request.url().startsWith('data:')) unexpected.push(request.url());
});
context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
const desktop = await context.newPage();
desktop.setDefaultTimeout(12000);
const shot = async (page, name) => {
  if (!screenshots) return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(screenshots, name + '.png'), animations: 'disabled' });
};
const count = (page, selector, expected) => page.waitForFunction(
  ([key, total]) => document.querySelectorAll(key).length === total, [selector, expected],
);
const layout = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

try {
  await desktop.goto(base);
  const language = desktop.getByRole('combobox', { name: 'Language', exact: true });
  await language.waitFor();
  assert.equal(await language.inputValue(), 'en');
  await desktop.getByText('Synthetic Demo Data', { exact: true }).waitFor();
  const search = desktop.locator('.arc-search input');
  await count(desktop, '.arc-item', 2);
  await search.fill('receiver');
  await count(desktop, '.arc-item', 1);
  await search.fill('');
  await count(desktop, '.arc-item', 2);
  await desktop.locator('.arc-item').filter({ hasText: 'West Gate Signal Log' }).first().click();
  await desktop.locator('.arc-preview h2').getByText('West Gate Signal Log', { exact: true }).waitFor();
  await shot(desktop, 'archives-desktop');
  await desktop.locator('.arc-detail-link').click();
  await desktop.locator('.ad-heading h2').filter({ hasText: 'West Gate Signal Log' }).waitFor();
  await desktop.locator('.ad-heading select').selectOption('demo-log-amended');
  await desktop.locator('.ad-index').getByRole('link', { name: /The amended log checks the signed receipt/ }).click();
  await desktop.locator('.ad-content').getByText(/The amended log checks the signed receipt/).first().waitFor();
  await desktop.getByRole('link', { name: 'Versions & sources', exact: true }).first().click();
  await desktop.locator('.ad-references').getByRole('link', { name: 'Checkpoint Reference Card' }).click();
  await desktop.locator('.ad-heading h2').filter({ hasText: 'Checkpoint Reference Card' }).waitFor();
  await desktop.locator('.ad-back').click();
  await desktop.locator('.ad-references').getByRole('link', { name: 'Checkpoint Reference Card' }).waitFor();

  const handoff = base + log + '?claim=demo-claim-handoff';
  await desktop.goto(handoff);
  const claim = desktop.locator('.ad-content');
  await claim.getByText('Query result · Historical occurrence', { exact: true }).waitFor();
  for (const heading of ['Evidence for', 'Limits the claim', 'Evidence against']) {
    await claim.getByRole('heading', { name: heading, exact: true }).waitFor();
  }
  await claim.evaluate(element => element.scrollIntoView({ block: 'start' }));
  await shot(desktop, 'evidence-desktop');
  await claim.getByRole('link', { name: /receiver saw no acknowledgment/i }).click();
  await desktop.locator('.ad-heading h2').filter({ hasText: 'Receiver Audit' }).waitFor();
  const popupEvent = desktop.waitForEvent('popup');
  await desktop.locator('.ad-content').getByRole('link', { name: 'Read synthetic source' }).first().click();
  const popup = await popupEvent;
  await popup.getByText(/No receiver acknowledgment arrived at 14:05/).waitFor();
  assert.match(popup.url(), /\/records\/receiver-audit\.txt$/);
  await popup.close();
  await desktop.goto(base + log + '?claim=demo-claim-training-only');
  await claim.getByText('Query result · Current fact', { exact: true }).waitFor();

  await desktop.goto(base + audit + '?tab=people');
  await desktop.locator('.lore-work button[data-world="unknown"]').filter({ hasText: 'Kite' }).click();
  const profile = desktop.getByRole('dialog');
  await profile.waitFor();
  await profile.locator('a[href*="omega-demo-kite"]').waitFor();
  await profile.locator('a[href*="alpha-demo-kite"]').waitFor();
  await profile.locator('a[href*="alpha-demo-kite"]').click();
  assert.match(desktop.url(), /alpha-demo-kite/);
  const unresolved = desktop.locator('.lore details[data-key="unknown"]');
  await unresolved.waitFor();
  if (!(await unresolved.evaluate(element => element.open))) await unresolved.locator('summary').first().click();
  await unresolved.getByText('Receiver Audit', { exact: true }).waitFor();
  await shot(desktop, 'identity-desktop');
  await desktop.locator('.agent-return-work').click();
  await desktop.locator('.ad-heading h2').filter({ hasText: 'Receiver Audit' }).waitFor();

  await desktop.goto(base + '#/network');
  await desktop.getByRole('button', { name: 'Dual Worlds', exact: true }).click();
  await count(desktop, '.graph-node', 4);
  await count(desktop, '.graph-edge', 2);
  const worlds = desktop.getByRole('combobox', { name: 'World', exact: true });
  await worlds.selectOption('alpha');
  await count(desktop, '.graph-node', 2);
  await count(desktop, '.graph-edge', 1);
  await worlds.selectOption('all');
  await count(desktop, '.graph-edge', 2);
  const edge = desktop.getByRole('button', { name: 'Training marker handoff', exact: true });
  await edge.focus();
  await edge.press('Enter');
  await desktop.getByRole('link', { name: 'Open related archive evidence' }).waitFor();
  await shot(desktop, 'network-desktop');
  await desktop.getByRole('link', { name: 'Open related archive evidence' }).click();
  await claim.getByText('Query result · Historical occurrence', { exact: true }).waitFor();
  await language.selectOption('zh-Hans');
  await desktop.getByText('原创合成演示数据', { exact: true }).waitFor();
  await desktop.locator('.top select').selectOption('en');

  const mobile = await context.newPage();
  await mobile.setViewportSize({ width: 390, height: 844 });
  await mobile.goto(base + '#/archives');
  await count(mobile, '.arc-item', 2);
  assert.ok(await layout(mobile), 'mobile Archives page overflows horizontally');
  await shot(mobile, 'archives-mobile');
  await mobile.goto(handoff);
  await mobile.getByText('Query result · Historical occurrence', { exact: true }).waitFor();
  assert.ok(await layout(mobile), 'mobile claim page overflows horizontally');
  await mobile.locator('.portfolio-query').evaluate(element => element.scrollIntoView({ block: 'center' }));
  await shot(mobile, 'evidence-mobile');
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpected, []);
  console.log('PASS desktop and mobile Archives, editions, evidence and local excerpts, person scopes, network, and bilingual UI');
} finally {
  await browser.close();
  await server.close();
}

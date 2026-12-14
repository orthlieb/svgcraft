// Points picked with Direct Selection: the right-click menu offers only what
// works on them, and Cut, Copy, Delete and Object via Copy / Cut take the
// segments between them, not the whole object.
import { test, expect, load, toScreen } from './fixtures.js';

// An open zigzag of four points, and a square beside it.
const SCENE =
  '<path id="z" d="M100 100L200 200L300 100L400 200" fill="none" stroke="#000" stroke-width="4"/>' +
  '<rect id="r" x="500" y="100" width="80" height="80" fill="#2563eb"/>';

const ctx = (page) => page.locator('#sc-ctx');
const entries = (page) =>
  ctx(page).evaluate((m) =>
    [...m.children].map((c) =>
      c.localName === 'hr'
        ? '—'
        : (c.querySelector(':scope > span, .sc-sub-btn > span')?.textContent || '').trim(),
    ),
  );
const item = (page, label) => ctx(page).locator(`button:has(> span:text-is("${label}"))`).first();
const d = (page, id = 'z') =>
  page.evaluate((id) => document.getElementById(id)?.getAttribute('d') ?? null, id);
const paths = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('#sc-doc path')].map((p) => p.getAttribute('d')),
  );

// Edit the zigzag's points and pick the middle two (as a lasso would).
async function pickMiddle(page) {
  await load(page, SCENE);
  await page.keyboard.press('a');
  await page.evaluate(() => {
    const n = window.svgcraft.tools.node;
    n.target(document.getElementById('z'));
    const t = n.targets[0];
    n.picked = [
      [t, 0, 1],
      [t, 0, 2],
    ];
    n.redraw();
  });
}
async function rightClick(page) {
  const p = await toScreen(page, 250, 150);
  await page.mouse.click(p.x, p.y, { button: 'right' });
  await expect(ctx(page)).toBeVisible();
}

test('the menu offers only what works on the picked points', async ({ page }) => {
  await pickMiddle(page);
  await rightClick(page);
  expect(await entries(page)).toEqual([
    'Cut',
    'Copy',
    'Delete Points',
    '—',
    'Object via Copy',
    'Object via Cut',
    '—',
    'Corner',
    'Smooth',
    '—',
    'Deselect Points',
  ]);
  // The points are still picked: the right-click didn't change them.
  expect(await page.evaluate(() => window.svgcraft.tools.node.picked.length)).toBe(2);
});

test('Object via Cut lifts the segment out onto a layer of its own', async ({ page }) => {
  await pickMiddle(page);
  await rightClick(page);
  await item(page, 'Object via Cut').click();
  // The zigzag keeps the rest, in two pieces that still meet the cut part.
  expect(await d(page)).toBe('M100 100L200 200M300 100L400 200');
  const all = await paths(page);
  expect(all).toContain('M200 200L300 100');
  expect(await page.evaluate(() => window.svgcraft.state.sel.length)).toBe(1);
});

test('Copy and Cut put just the segment on the clipboard; Cut takes it out', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await pickMiddle(page);
  await rightClick(page);
  await item(page, 'Copy').click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toMatch(/<path[^>]* d="M200 200L300 100"/);
  // Copy left the zigzag whole, and nothing new on the page.
  expect(await d(page)).toBe('M100 100L200 200L300 100L400 200');
  expect((await paths(page)).length).toBe(1);
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await rightClick(page);
  await item(page, 'Cut').click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toMatch(/<path[^>]* d="M200 200L300 100"/);
  await expect.poll(() => d(page)).toBe('M100 100L200 200M300 100L400 200');
  // The square is untouched.
  await expect(page.locator('#r')).toBeAttached();
});

test('Delete Points takes the picked points, not the object', async ({ page }) => {
  await pickMiddle(page);
  await rightClick(page);
  await item(page, 'Delete Points').click();
  expect(await d(page)).toBe('M100 100L400 200');
  await page.keyboard.press('Control+z');
  expect(await d(page)).toBe('M100 100L200 200L300 100L400 200');
});

test('Ctrl+X cuts just the segment between the picked points too', async ({ page }) => {
  await pickMiddle(page);
  await page.locator('#sc-stage').focus();
  await page.keyboard.press('Control+x');
  await expect.poll(() => d(page)).toBe('M100 100L200 200M300 100L400 200');
});

test('with no points picked, the menu is the object’s as before', async ({ page }) => {
  await load(page, SCENE);
  await page.keyboard.press('a');
  await page.evaluate(() => window.svgcraft.tools.node.target(document.getElementById('z')));
  await rightClick(page);
  expect(await entries(page)).toContain('Arrange');
});

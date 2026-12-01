// Hiding or showing a layer leaves the Layers list where it is: only a new
// selection scrolls its row into view.
import { test, expect, load } from './fixtures.js';

const MANY = Array.from(
  { length: 60 },
  (_, i) => `<rect id="r${i}" data-name="Box ${i}" x="${i * 5}" y="10" width="4" height="4"/>`,
).join('');

const list = (page) => page.locator('#sc-layers');
const scrollTop = (page) => list(page).evaluate((ol) => ol.scrollTop);
const eye = (page, n) =>
  page
    .locator('#sc-layers li', { has: page.locator(`.sc-layer-name:text-is("Box ${n}")`) })
    .locator('.sc-eye');

test('an eye clicked far from the selection doesn’t scroll the list', async ({ page }) => {
  await load(page, MANY);
  // Select the front-most box: the top row.
  await page
    .locator('#sc-layers li', { has: page.locator('.sc-layer-name:text-is("Box 59")') })
    .click();
  expect(await list(page).evaluate((ol) => ol.scrollHeight > ol.clientHeight)).toBe(true);
  // Scroll down to the back-most boxes and hide one.
  await list(page).evaluate((ol) => (ol.scrollTop = ol.scrollHeight));
  const before = await scrollTop(page);
  expect(before).toBeGreaterThan(0);
  await eye(page, 1).click();
  await expect(page.locator('#r1')).toHaveAttribute('display', 'none');
  expect(await scrollTop(page)).toBe(before);
  // And shown again.
  await eye(page, 1).click();
  await expect(page.locator('#r1')).not.toHaveAttribute('display', 'none');
  expect(await scrollTop(page)).toBe(before);
});

test('with nothing selected, the list stays put too; a new selection is still revealed', async ({
  page,
}) => {
  await load(page, MANY);
  await list(page).evaluate((ol) => (ol.scrollTop = ol.scrollHeight / 2));
  const before = await scrollTop(page);
  const mid = await list(page).evaluate((ol) => {
    const r = ol.getBoundingClientRect();
    const li = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2).closest('li');
    return li.querySelector('.sc-layer-name').textContent.replace('Box ', '');
  });
  await eye(page, mid).click();
  expect(await scrollTop(page)).toBe(before);
  // Selecting a layer off-screen (on the canvas) brings its row into view.
  await page.evaluate(() => {
    window.svgcraft.state.sel = [document.getElementById('r59')];
    // eslint-disable-next-line no-undef -- the editor's own global
    afterChange();
  });
  await expect.poll(() => scrollTop(page)).toBe(0);
});

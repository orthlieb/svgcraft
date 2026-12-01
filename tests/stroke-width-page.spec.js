// The stroke width fields show and set a stroke's width as it looks on the
// page, whatever the shape's own scale or its groups'.
import { test, expect } from './fixtures.js';

// a: no transform, 4 wide. b: scaled ×2 with stroke-width 2, so 4 on the
// page. c: in a group scaled ×3 with stroke-width 1.5, so 4.5.
const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">' +
  '<path id="a" d="M20 20h100v50H20z" fill="none" stroke="#000" stroke-width="4"/>' +
  '<path id="b" d="M10 10h50v25H10z" transform="translate(150 20) scale(2)" fill="none" stroke="#000" stroke-width="2"/>' +
  '<g transform="scale(3)"><rect id="c" x="10" y="40" width="30" height="20" fill="none" stroke="#000" stroke-width="1.5"/></g>' +
  '</svg>';

const field = (page) => page.locator('#sc-appearance [data-bind="strokeWidth"]');
async function pick(page, id) {
  await page.evaluate((id) => {
    const s = window.svgcraft;
    s.setTool('select');
    s.state.sel = [document.getElementById(id)];
    s.readStyle(s.state.sel[0]);
    s.syncActions();
  }, id);
}
const attr = (page, id) =>
  page.evaluate((id) => document.getElementById(id).getAttribute('stroke-width'), id);

test('the width shown is the width on the page', async ({ page }) => {
  await page.evaluate((s) => window.svgcraft.openSvg(s, 'w.svg'), SVG);
  for (const [id, w] of [
    ['a', '4'],
    ['b', '4'],
    ['c', '4.5'],
  ]) {
    await pick(page, id);
    await expect(field(page)).toHaveValue(w);
  }
});

test('a width typed in is the width on the page', async ({ page }) => {
  await page.evaluate((s) => window.svgcraft.openSvg(s, 'w.svg'), SVG);
  await pick(page, 'b');
  await field(page).fill('6');
  await field(page).press('Enter');
  // Scaled ×2: 3 in its own units.
  expect(await attr(page, 'b')).toBe('3');
  await pick(page, 'c');
  await field(page).fill('6');
  await field(page).press('Enter');
  expect(await attr(page, 'c')).toBe('2');
  await pick(page, 'a');
  await field(page).fill('6');
  await field(page).press('Enter');
  expect(await attr(page, 'a')).toBe('6');
  // All three now look the same, and say so.
  for (const id of ['a', 'b', 'c']) {
    await pick(page, id);
    await expect(field(page)).toHaveValue('6');
  }
});

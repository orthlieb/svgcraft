// Fill and Stroke in the options bar: the drawing tools' paint pickers.
// Each button shows its paint; its dropdown chooses None, a colour (this
// drawing's colours, the swatches, or any colour with its alpha), a gradient
// or a pattern, for the next shape and the selection.
import { test, expect, load, select, tab } from './fixtures.js';

const SCENE =
  '<rect id="a" x="20" y="20" width="100" height="80" fill="#2563eb" fill-opacity="0.5"/>' +
  '<circle id="b" cx="250" cy="150" r="40" fill="#dc2626"/>';
const pop = (page) => page.locator('#sc-paintpop');
const fillBtn = (page) => page.locator('.sc-paintbtn[data-paint="fill"]');
const st = (page) =>
  page.evaluate(() => {
    const s = window.svgcraft.state;
    return { fill: s.fill, fillA: s.fillA, on: s.fillOn, grad: !!s.fillGrad, pat: s.fillPat?.id };
  });

test.beforeEach(async ({ page }) => {
  await load(page, SCENE);
  await page.keyboard.press('r');
});

test('the shape tools show Fill and Stroke; the dropdown offers this drawing’s colours', async ({
  page,
}) => {
  await expect(fillBtn(page)).toBeVisible();
  await expect(page.locator('.sc-paintbtn[data-paint="stroke"]')).toBeVisible();
  await fillBtn(page).click();
  await expect(pop(page)).toBeVisible();
  await expect(pop(page).locator('[data-mode="solid"]')).toHaveAttribute('aria-checked', 'true');
  // The drawing's own colours, with their alpha, first.
  const mine = pop(page).locator('.sc-paintpop-grid').first();
  await expect(mine.locator('.sc-paintpop-tile[aria-label="#2563eb 50%"]')).toHaveCount(1);
  await expect(mine.locator('.sc-paintpop-tile[aria-label="#dc2626"]')).toHaveCount(1);
  await pop(page).locator('.sc-paintpop-tile[aria-label="#2563eb 50%"]').click();
  expect(await st(page)).toMatchObject({ fill: '#2563eb', fillA: 0.5, on: true });
  await expect(fillBtn(page)).toHaveAttribute('aria-label', 'Fill: #2563eb at 50%');
});

test('any colour by hex and alpha; None; and the next shape gets it', async ({ page }) => {
  await fillBtn(page).click();
  const hex = pop(page).locator('.sc-hex');
  await hex.fill('#16a34a');
  await hex.press('Enter');
  const alpha = pop(page).locator('input[aria-label="Alpha"]');
  await alpha.fill('75');
  await alpha.press('Enter');
  expect(await st(page)).toMatchObject({ fill: '#16a34a', fillA: 0.75 });
  await page.keyboard.press('Escape');
  await expect(pop(page)).toBeHidden();
  await expect(fillBtn(page)).toBeFocused();
  // Draw: the new rectangle has it.
  await page.evaluate(() => window.svgcraft.setTool('rect'));
  const s = await page.locator('#sc-stage').boundingBox();
  await page.mouse.move(s.x + 500, s.y + 500);
  await page.mouse.down();
  await page.mouse.move(s.x + 600, s.y + 580, { steps: 3 });
  await page.mouse.up();
  const made = page.locator('#sc-doc > rect').last();
  await expect(made).toHaveAttribute('fill', '#16a34a');
  await expect(made).toHaveAttribute('fill-opacity', '0.75');
  // None.
  await fillBtn(page).click();
  await pop(page).locator('[data-mode="none"]').click();
  expect((await st(page)).on).toBe(false);
});

test('a gradient or a pattern from the dropdown goes on the shape just drawn', async ({ page }) => {
  const s = await page.locator('#sc-stage').boundingBox();
  await page.mouse.move(s.x + 500, s.y + 500);
  await page.mouse.down();
  await page.mouse.move(s.x + 600, s.y + 580, { steps: 3 });
  await page.mouse.up();
  const made = page.locator('#sc-doc > rect').last();
  await fillBtn(page).click();
  await pop(page).locator('[data-mode="gradient"]').click();
  await pop(page).locator('.sc-paintpop-tile[aria-label="Sunset"]').click();
  expect((await st(page)).grad).toBe(true);
  await expect(made).toHaveAttribute('fill', /^url\(#sc-grad-\d+\)$/);
  await pop(page).locator('[data-mode="pattern"]').click();
  await pop(page).locator('.sc-paintpop-tile[aria-label="Dots"]').click();
  expect((await st(page)).pat).toBe('dots');
  await expect(made).toHaveAttribute('fill', /^url\(#sc-pat-\d+\)$/);
  // Custom… opens the Libraries window on Patterns.
  await pop(page).locator('.sc-libpick-manage').click();
  await expect(page.locator('#sc-libraries [data-tab="patterns"]')).toHaveAttribute(
    'aria-selected',
    'true',
  );
});

test('picking a pattern, its foreground and background are chosen right there', async ({
  page,
}) => {
  // The circle selected, with the Rectangle tool still on (its Fill button).
  await page.evaluate(() => {
    const s = window.svgcraft;
    s.state.sel = [document.getElementById('b')];
    s.readStyle(s.state.sel[0]);
  });
  await fillBtn(page).click();
  await pop(page).locator('[data-mode="pattern"]').click();
  await pop(page).locator('.sc-paintpop-tile[aria-label="Stripes"]').click();
  const fg = pop(page).locator('[aria-label="Foreground hex"]');
  const bgOn = pop(page).locator('[aria-label="Background on"]');
  const bg = pop(page).locator('[aria-label="Background hex"]');
  // The foreground is the paint's colour; no background yet.
  await expect(fg).toHaveValue('#dc2626');
  await expect(bgOn).not.toBeChecked();
  await fg.fill('#1e3a8a');
  await fg.press('Enter');
  await bg.fill('#fde68a');
  await bg.press('Enter');
  const def = () =>
    page.evaluate(() => {
      const id = document.getElementById('b').getAttribute('fill').slice(5, -1);
      const p = document.getElementById(id);
      return { color: p.getAttribute('color'), html: p.innerHTML };
    });
  expect(await def()).toMatchObject({ color: '#1e3a8a' });
  expect((await def()).html).toContain('fill="#fde68a"');
  await expect(pop(page).locator('[aria-label="Background on"]')).toBeChecked();
  // They're the paint's, not the pattern's: another pattern keeps them.
  await pop(page).locator('.sc-paintpop-tile[aria-label="Dots"]').click();
  expect(await def()).toMatchObject({ color: '#1e3a8a' });
  expect((await def()).html).toContain('fill="#fde68a"');
  expect((await def()).html).toContain('<circle');
  // Background off: see-through.
  await pop(page).locator('[aria-label="Background on"]').uncheck();
  expect((await def()).html).not.toContain('data-sc-bg');
});

test('Appearance’s hex is empty for a gradient or no paint, and typing one makes it solid', async ({
  page,
}) => {
  await load(
    page,
    '<defs><linearGradient id="g"><stop offset="0" stop-color="#ff0000"/><stop offset="1" stop-color="#0000ff"/></linearGradient></defs>' +
      '<rect id="a" x="20" y="20" width="100" height="80" fill="url(#g)" stroke="none"/>' +
      '<rect id="b" x="150" y="20" width="100" height="80" fill="#2563eb"/>',
  );
  await tab(page, 'props');
  const hexOf = (k) => page.locator(`#sc-${k}-hex`);
  await select(page, 'a');
  await page.evaluate(() => window.syncStyleUI());
  await expect(hexOf('fill')).toHaveValue('');
  await expect(hexOf('fill')).toHaveAttribute('placeholder', 'Gradient');
  await expect(hexOf('stroke')).toHaveValue('');
  await expect(hexOf('stroke')).toHaveAttribute('placeholder', 'None');
  // A solid one shows its colour.
  await select(page, 'b');
  await page.evaluate(() => window.syncStyleUI());
  await expect(hexOf('fill')).toHaveValue('#2563eb');
  await expect(hexOf('fill')).toHaveAttribute('placeholder', '');
  // Typed into the gradient's: solid.
  await select(page, 'a');
  await page.evaluate(() => window.syncStyleUI());
  await hexOf('fill').fill('00ff00');
  await hexOf('fill').press('Enter');
  await expect(page.locator('#a')).toHaveAttribute('fill', '#00ff00');
  await expect(hexOf('fill')).toHaveAttribute('placeholder', '');
});

test('a colour field takes hex with or without #, short hex, or red, green and blue', async ({
  page,
}) => {
  await fillBtn(page).click();
  const hex = pop(page).locator('.sc-hex');
  for (const [typed, want] of [
    ['001122', '#001122'],
    ['#00AAff', '#00aaff'],
    ['abc', '#aabbcc'],
    ['233, 244, 235', '#e9f4eb'],
    ['10 20 30', '#0a141e'],
    ['rgb(255,0,128)', '#ff0080'],
  ]) {
    await hex.fill(typed);
    await hex.press('Enter');
    expect((await st(page)).fill, typed).toBe(want);
  }
  // Not a colour (or out of range): the paint stays as it was.
  for (const typed of ['300, 0, 0', 'banana', '12345']) {
    await hex.fill(typed);
    await hex.press('Enter');
    expect((await st(page)).fill, typed).toBe('#ff0080');
  }
  // The panels' fields take it too.
  await select(page, 'b');
  await tab(page, 'props');
  await page.fill('#sc-fill-hex', '37, 99, 235');
  await page.press('#sc-fill-hex', 'Enter');
  await expect(page.locator('#b')).toHaveAttribute('fill', '#2563eb');
  await expect(page.locator('#sc-fill-hex')).toHaveValue('#2563eb');
});

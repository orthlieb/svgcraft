// Help screenshots for the README's Features section, Shape tools to the
// end of the section (see scripts/gen-help-screens.mjs).

// The panel group holding Color, Swatches, Gradients and Patterns, and the
// one holding Properties, Character … Animation, History.
const COLOR_GROUP = '.sc-pgroup:has([data-tab="props"])';
const PROPS_GROUP = '.sc-pgroup:has([data-tab="props"])';

// Drag the mouse through document points, as a hand would.
async function stroke(h, pts) {
  const at = [];
  for (const p of pts) at.push(await h.at(...p));
  await h.page.mouse.move(at[0].x, at[0].y);
  await h.page.mouse.down();
  for (const p of at.slice(1)) await h.page.mouse.move(p.x, p.y, { steps: 3 });
  await h.page.mouse.up();
}

// A wave across the drawing, as points.
const wave = (x0, x1, y, amp, n = 40) =>
  Array.from({ length: n + 1 }, (_, i) => [
    x0 + ((x1 - x0) * i) / n,
    y + amp * Math.sin((i / n) * Math.PI * 3),
  ]);

// The box round some document rectangles and page elements, in page
// pixels, plus pad. bars: true stretches it to the window's top-left
// corner, taking in the menu bar, the options bar and the toolbar.
async function around(h, { doc = [], els = [], pad = 12, bars = false }) {
  const boxes = [];
  for (const [x0, y0, x1, y1] of doc) {
    const a = await h.at(x0, y0);
    const b = await h.at(x1, y1);
    boxes.push({ x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y });
  }
  for (const e of els) boxes.push(await h.page.locator(e).first().boundingBox());
  const vp = h.page.viewportSize();
  const x0 = bars ? 0 : Math.max(0, Math.min(...boxes.map((b) => b.x)) - pad);
  const y0 = bars ? 0 : Math.max(0, Math.min(...boxes.map((b) => b.y)) - pad);
  const x1 = Math.min(vp.width, Math.max(...boxes.map((b) => b.x + b.width)) + pad);
  const y1 = Math.min(vp.height, Math.max(...boxes.map((b) => b.y + b.height)) + pad);
  return { pad: 0, clip: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } };
}

// Fold every other panel group away and let this one grow to fit its
// content, so a panel shows whole.
async function tall(h, group) {
  await h.page.evaluate((sel) => {
    const g = document.querySelector(sel);
    for (const o of document.querySelectorAll('#sc-panel > .sc-pgroup'))
      if (o !== g && !o.classList.contains('collapsed')) o.querySelector('.sc-pcollapse').click();
    g.style.setProperty('--h', '2000px');
  }, group);
}

// The clip for a panel group, from its tabs down to the last thing showing
// in it, so the empty space a tall group leaves isn't in the shot.
async function panel(h, group, pad = 10) {
  const clip = await h.page.evaluate((sel) => {
    const g = document.querySelector(sel);
    const r = g.getBoundingClientRect();
    let bottom = r.top;
    for (const e of g.querySelectorAll('*')) {
      const b = e.getBoundingClientRect();
      if (b.height && e.checkVisibility()) bottom = Math.max(bottom, b.bottom);
    }
    return { x: r.left, y: r.top, width: r.width, height: Math.min(r.height, bottom - r.top) };
  }, group);
  clip.height = Math.min(clip.height + pad, h.page.viewportSize().height - clip.y);
  return { clip };
}

// A drawing of a few plain shapes for the tool shots.
const SHAPES = `
  <rect data-name="Box" x="80" y="90" width="220" height="160" fill="#2563eb"/>
  <ellipse data-name="Disc" cx="460" cy="170" rx="110" ry="80" fill="#dc2626"/>
  <polygon data-name="Star" points="660,80 684,150 758,150 698,193 721,263 660,220 599,263 622,193 562,150 636,150" fill="#e8a33d"/>`;

export default [
  {
    id: 'shape-tools',
    async shoot(h) {
      await h.open(SHAPES, 'shapes.svg', 800, 340);
      await h.page.click('#sc-shape-btn', { button: 'right' });
      await h.page.waitForSelector('#sc-shape-menu:not([hidden])');
      await h.shot(['#sc-shape-menu', '#sc-shape-btn'], { pad: 12 });
      // A click without a drag: the Create box.
      await h.page.keyboard.press('Escape');
      await h.page.evaluate(() => window.svgcraft.setTool('polygon'));
      await h.clickDoc(400, 280, null);
      await h.page.waitForSelector('#sc-createshape[open]');
      await h.page.fill('[data-cs-shape="ratio"]', '50');
      await h.shot('#sc-createshape', { pad: 0, name: 'shape-tools-create' });
      // The Custom Shape tool's picker.
      await h.page.keyboard.press('Escape');
      await h.page.evaluate(() => window.svgcraft.setTool('custom'));
      await h.page.click('#sc-custom-shape');
      await h.page.waitForSelector('#sc-libpick-pop:not([hidden])');
      await h.shot(['#sc-libpick-pop', '#sc-custom-shape'], { pad: 8, name: 'shape-tools-custom' });
    },
  },
  {
    id: 'pencil',
    async shoot(h) {
      await h.open('', 'sketch.svg', 1000, 700);
      await h.page.evaluate(() => window.svgcraft.setTool('pencil'));
      await stroke(h, wave(60, 560, 130, 60));
      await stroke(h, wave(60, 560, 260, 40, 30));
      // A zigzag: sharp where it turns (Corners), straight between.
      const zig = [];
      for (let i = 0; i < 5; i++)
        for (let k = 0; k < 6; k++)
          zig.push([80 + i * 100 + k * 16, (i % 2 ? 300 : 390) + (i % 2 ? 1 : -1) * k * 18]);
      await stroke(h, zig);
      await h.shot(
        null,
        await around(h, {
          doc: [[0, 0, 600, 400]],
          els: ['.sc-opt[data-for="pencil"]'],
          bars: true,
        }),
      );
    },
  },
  {
    id: 'pen',
    async shoot(h) {
      await h.open('', 'pen.svg', 1000, 700);
      await h.clickDoc(60, 340, 'pen');
      await h.dragDoc([200, 100], [290, 100]);
      await h.dragDoc([400, 340], [490, 340]);
      await h.clickDoc(560, 120, null);
      await h.shot(null, await around(h, { doc: [[0, 0, 600, 400]], bars: true }));
    },
  },
  {
    id: 'free-transform-and-object-transform',
    async shoot(h) {
      await h.open(SHAPES, 'shapes.svg', 800, 340);
      await h.select('Box');
      await h.menu('Object', 'freeTransform');
      await h.page.waitForSelector('.sc-opt[data-for="transform"]:visible');
      await h.page.fill('[aria-label="Angle"]', '15');
      await h.page.press('[aria-label="Angle"]', 'Enter');
      await h.shot(
        null,
        await around(h, {
          doc: [[0, 0, 340, 300]],
          els: ['.sc-opt[data-for="transform"]'],
          bars: true,
          pad: 4,
        }),
      );
    },
  },
  {
    id: 'distort-and-perspective',
    async shoot(h) {
      await h.open(
        '<rect data-name="Card" x="80" y="60" width="320" height="220" rx="18" fill="#2563eb"/>' +
          '<circle data-name="Dot" cx="240" cy="170" r="70" fill="#f59e0b"/>',
        'card.svg',
        800,
        340,
      );
      await h.select('Card', 'Dot');
      await h.menu('Object', 'tfPerspective');
      // Pull the top-left corner in: the top-right comes in to match.
      const c = await h.page.locator('[data-handle="q0"]').boundingBox();
      await h.page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
      await h.page.mouse.down();
      await h.page.mouse.move(c.x + c.width / 2 + 70, c.y + c.height / 2 + 2, { steps: 6 });
      await h.page.mouse.up();
      await h.shot(
        null,
        await around(h, {
          doc: [[0, 0, 480, 320]],
          els: ['.sc-opt[data-for="transform"]'],
          bars: true,
          pad: 4,
        }),
      );
    },
  },
  {
    id: 'align-and-distribute',
    async shoot(h) {
      await h.select('Bubble 1', 'Bubble 2', 'Bubble 4');
      await h.menu('Object', 'alignHCenter', { click: false });
      const menus = h.page.locator('.sc-menu-list:not([hidden])');
      await h.shot([menus.nth(0), menus.nth(1)], { pad: 6 });
    },
  },
  {
    id: 'eyedropper',
    async shoot(h) {
      await h.open(SHAPES, 'shapes.svg', 800, 340);
      await h.select('Disc');
      await h.page.evaluate(() => window.svgcraft.setTool('eyedropper'));
      await h.shot(null, { clip: { x: 0, y: 0, width: 1280, height: 560 } });
    },
  },
  {
    id: 'edit-points',
    async shoot(h) {
      await h.open(
        '<path data-name="Leaf" d="M80 330 C 120 130 300 70 460 110 C 420 260 300 360 80 330 Z" fill="#16a34a"/>',
        'leaf.svg',
        1000,
        700,
      );
      await h.select('Leaf');
      await h.page.evaluate(() => window.svgcraft.setTool('node'));
      await h.clickDoc(460, 110, null);
      await h.shot(null, await around(h, { doc: [[0, 0, 560, 400]], bars: true }));
    },
  },
  {
    id: 'simplify',
    async shoot(h) {
      // A traced-looking blob: a wobbly outline of 240 points, and specks.
      const pts = [];
      for (let i = 0; i < 240; i++) {
        const t = (i / 240) * Math.PI * 2;
        const r = 150 + 25 * Math.sin(3 * t) + ((i * 7919) % 5) - 2;
        pts.push(`${(330 + r * Math.cos(t)).toFixed(1)} ${(300 + r * Math.sin(t)).toFixed(1)}`);
      }
      const specks = [
        [560, 140],
        [590, 420],
        [120, 520],
      ]
        .map(([x, y]) => `M${x} ${y}l3 -2l2 3l-3 2Z`)
        .join('');
      await h.open(
        `<path data-name="Trace" d="M${pts.join('L')}Z${specks}" fill="#2563eb"/>`,
        'trace.svg',
        1000,
        620,
      );
      await h.select('Trace');
      await h.menu('Object', 'simplifyPath');
      await h.page.locator('#sc-simplify').waitFor();
      await h.page.fill('[data-simp="amount"] input[type=number]', '60');
      await h.page.dispatchEvent('[data-simp="amount"] input[type=number]', 'input');
      await h.page.waitForTimeout(300);
      // The dialog off to the right of the shape.
      const at = await h.at(560, 150);
      await h.page.evaluate(
        ([x, y]) => {
          const d = document.getElementById('sc-simplify');
          d.style.margin = '0';
          d.style.transform = 'none';
          d.style.left = `${x}px`;
          d.style.top = `${y}px`;
        },
        [at.x, at.y],
      );
      await h.shot(null, await around(h, { doc: [[150, 120, 520, 480]], els: ['#sc-simplify'] }));
    },
  },
  {
    id: 'fill-rule-and-path-direction',
    async shoot(h) {
      await h.open(
        '<path data-name="Rings" fill-rule="evenodd" fill="#7c3aed" d="M840 60a170 170 0 1 0 0.1 0Z M840 120a110 110 0 1 0 0.1 0Z M840 180a50 50 0 1 0 0.1 0Z"/>',
        'rings.svg',
        1100,
        500,
      );
      await h.select('Rings');
      await h.tab('props');
      await tall(h, PROPS_GROUP);
      await h.page.waitForSelector('#sc-fillrule-props:visible');
      await h.shot(
        null,
        await around(h, { doc: [[660, 50, 1020, 410]], els: ['#sc-fillrule-props'] }),
      );
    },
  },
  {
    id: 'animate',
    async shoot(h) {
      await h.select('Bream');
      await h.tab('animation');
      await tall(h, PROPS_GROUP);
      await h.page.selectOption('#sc-anim-add', 'popIn');
      await h.page.selectOption('#sc-anim-add', 'float');
      await h.page.waitForSelector('#sc-anim-list li');
      await h.shot(null, await panel(h, PROPS_GROUP));
    },
  },
  {
    id: 'animations-left-out',
    async shoot(h) {
      await h.page.evaluate(() =>
        window.svgcraft.openSvg(
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">' +
            '<style>@keyframes glow { to { opacity: 0.5 } }</style>' +
            '<rect data-name="Card" x="120" y="70" width="160" height="160" rx="16" fill="#2563eb">' +
            '<animateTransform attributeName="transform" type="rotate" values="0 200 150;90 200 150;360 200 150" dur="2s" repeatCount="indefinite"/>' +
            '</rect></svg>',
          'card.svg',
        ),
      );
      await h.page.click('#sc-alert-more');
      await h.page.locator('#sc-smil-report').waitFor();
      await h.shot('#sc-smil-report', { pad: 0 });
    },
  },
  {
    id: 'when-an-animation-starts',
    async shoot(h) {
      await h.select('Bubble 1');
      await h.tab('animation');
      await tall(h, PROPS_GROUP);
      await h.page.selectOption('#sc-anim-add', 'pulse');
      await h.page.selectOption('#sc-anim-timing [data-anim-opt="trigger"]', 'click');
      await h.page.selectOption('#sc-anim-timing [data-anim-opt="on"]', { label: 'Title' });
      const p = h.page.locator('#sc-anim-timing [data-anim-opt="pause"]');
      await p.fill('1.5');
      await p.dispatchEvent('change');
      await h.page.evaluate(() => document.activeElement.blur());
      await h.shot(null, await panel(h, PROPS_GROUP));
    },
  },
  {
    id: 'pivot',
    async shoot(h) {
      await h.select('Bream');
      await h.tab('animation');
      await tall(h, PROPS_GROUP);
      await h.page.selectOption('#sc-anim-add', 'swing');
      // Its pivot dragged down to the end of the handle.
      await h.page.evaluate(() => {
        // eslint-disable-next-line no-undef -- the editor's own global
        setPivot([0.5, 0.96]);
      });
      await h.page.mouse.move(5, 5);
      const b = await h.page.evaluate(() => {
        /* eslint-disable no-undef -- the editor's own globals */
        const r = bboxDoc(state.sel[0]);
        /* eslint-enable no-undef */
        return [r.x - 30, r.y - 30, r.x + r.w + 30, r.y + r.h + 30];
      });
      await h.shot(null, await around(h, { doc: [b], els: [PROPS_GROUP], pad: 6 }));
    },
  },
  {
    id: 'stagger',
    async shoot(h) {
      // The five bubbles, a group of their own.
      await h.select('Bubbles');
      await h.tab('animation');
      await tall(h, PROPS_GROUP);
      await h.page.selectOption('#sc-anim-add', 'popIn');
      const st = h.page.locator('#sc-anim-opts [data-anim-opt="stagger"]');
      await st.fill('0.15');
      await st.dispatchEvent('change');
      await h.page.evaluate(() => document.activeElement.blur());
      await h.shot(
        null,
        await around(h, { doc: [[40, 40, 520, 420]], els: [PROPS_GROUP], pad: 6 }),
      );
    },
  },
  {
    id: 'move-along-path',
    async shoot(h) {
      // A curve for the bream to swim along, above it.
      await h.page.evaluate(() => {
        /* eslint-disable no-undef -- the editor's own globals */
        mk(
          'path',
          {
            'data-name': 'Flight path',
            d: 'M660 250C600 60 330 40 250 200',
            fill: 'none',
            stroke: '#f5f5f5',
            'stroke-width': '3',
            'stroke-dasharray': '10 8',
          },
          doc,
        );
        afterChange();
        /* eslint-enable no-undef */
      });
      await h.select('Bream', 'Flight path');
      await h.tab('animation');
      await tall(h, PROPS_GROUP);
      await h.page.selectOption('#sc-anim-add', 'followPath');
      await h.page.check('#sc-anim-opts [data-anim-opt="orient"]');
      await h.page.waitForSelector('#sc-anim-list li');
      await h.shot(
        null,
        await around(h, { doc: [[200, 20, 800, 400]], els: [PROPS_GROUP], pad: 6 }),
      );
    },
  },
  {
    id: 'morph',
    async shoot(h) {
      // A star for a bubble to turn into, above it.
      await h.page.evaluate(() => {
        /* eslint-disable no-undef -- the editor's own globals */
        mk(
          'polygon',
          {
            'data-name': 'Star',
            points:
              '640,120 662,170 716,174 675,209 688,262 640,234 592,262 605,209 564,174 618,170',
            fill: 'none',
            stroke: '#f5f5f5',
            'stroke-width': '3',
            'stroke-dasharray': '8 6',
          },
          doc,
        );
        afterChange();
        /* eslint-enable no-undef */
      });
      await h.select('Bubble 1', 'Star');
      await h.tab('animation');
      await tall(h, PROPS_GROUP);
      await h.page.selectOption('#sc-anim-add', 'morph');
      await h.page.waitForSelector('#sc-anim-list li');
      await h.shot(
        null,
        await around(h, { doc: [[40, 40, 800, 420]], els: [PROPS_GROUP], pad: 6 }),
      );
    },
  },
  {
    id: 'zoom-and-pan',
    async shoot(h) {
      await h.open(SHAPES, 'shapes.svg', 800, 340);
      await h.page.evaluate(() => window.svgcraft.setTool('zoom'));
      await h.menu('View', 'zoomIn', { click: false });
      await h.shot(
        null,
        await around(h, { els: ['.sc-menu-list:not([hidden])'], bars: true, pad: 6 }),
      );
    },
  },
  {
    id: 'pixel-grid-and-snap-to-pixel',
    async shoot(h) {
      await h.open(
        '<rect data-name="Key" x="4" y="4" width="10" height="7" rx="1.5" fill="#2563eb"/><path data-name="Bit" d="M14 7.5h6" stroke="#e8a33d" stroke-width="1"/>',
        'icon.svg',
        24,
        16,
      );
      await h.menu('View', 'togglePixelGrid');
      await h.menu('View', 'toggleSnapPixel');
      await h.select('Key');
      await h.shot(null, await around(h, { doc: [[0, 0, 24, 16]], pad: 8 }));
    },
  },
  {
    id: 'eraser',
    async shoot(h) {
      const lines = [0, 1, 2, 3, 4]
        .map(
          (i) =>
            `<path data-name="Line ${i + 1}" d="M60 ${60 + i * 70} H 540" stroke="#e8a33d" stroke-width="10" stroke-linecap="round" fill="none"/>`,
        )
        .join('');
      await h.open(lines, 'lines.svg', 1000, 700);
      await h.page.evaluate(() => window.svgcraft.setTool('eraser'));
      await h.page.click('[data-eraser="cut"]');
      await stroke(
        h,
        Array.from({ length: 41 }, (_, i) => [260 + 60 * Math.sin(i / 6), 20 + i * 9.5]),
      );
      await h.shot(null, await around(h, { doc: [[0, 0, 600, 400]], bars: true }));
    },
  },
  {
    id: 'gradients',
    async shoot(h) {
      await h.select('Backdrop');
      await tall(h, COLOR_GROUP);
      await h.page.click('[aria-label="Fill type"] [data-kind="linear"]');
      await h.page.waitForSelector('#sc-grad-preset:visible');
      await h.page.click('#sc-grad-preset');
      await h.page.click('#sc-libpick-pop .sc-libpick-tile[data-id="sunset"]');
      await h.page.click('[data-fold="stroke"]');
      await h.shot('#sc-appearance', { pad: 6 });
      await h.page.click('[data-fold="stroke"]');
    },
  },
  {
    id: 'stroke-options',
    async shoot(h) {
      await h.select('Frame');
      await tall(h, COLOR_GROUP);
      await h.page.selectOption('.sc-appearance [data-stroke-dash]', 'custom');
      await h.shot('#sc-appearance', { pad: 6 });
    },
  },
  {
    id: 'rounded-rectangles',
    async shoot(h) {
      await h.open(
        '<rect data-name="Card" x="560" y="80" width="360" height="240" rx="36" fill="#2563eb"/>',
        'card.svg',
        1000,
        400,
      );
      await h.select('Card');
      await h.tab('props');
      await tall(h, PROPS_GROUP);
      await h.page.waitForSelector('#sc-corner-props:visible');
      await h.shot(
        null,
        await around(h, { doc: [[540, 60, 940, 340]], els: ['#sc-corner-props'] }),
      );
    },
  },
  {
    id: 'patterns',
    async shoot(h) {
      await h.select('Backdrop');
      await tall(h, COLOR_GROUP);
      await h.page.click('[aria-label="Fill type"] [data-kind="pattern"]');
      await h.page.click('#sc-pat-pick');
      await h.page.click('#sc-libpick-pop .sc-libpick-tile[data-id="crosshatch"]');
      // Ink and a background behind it.
      await h.page.fill('#sc-pat-ink-hex', '#1e3a8a');
      await h.page.press('#sc-pat-ink-hex', 'Enter');
      await h.page.check('#sc-pat-bg-on');
      await h.page.fill('#sc-pat-bg-hex', '#fde68a');
      await h.page.press('#sc-pat-bg-hex', 'Enter');
      await h.page.click('[data-fold="stroke"]');
      await h.shot('#sc-appearance', { pad: 6 });
      await h.page.click('[data-fold="stroke"]');
      await h.page.click('#sc-pat-pick');
      await h.page.waitForSelector('#sc-libpick-pop:not([hidden])');
      await h.shot(['#sc-libpick-pop', '#sc-pat-pick'], { pad: 8, name: 'patterns-picker' });
      await h.page.keyboard.press('Escape');
      // The Fill dropdown of a drawing tool, on Pattern: the tiles in this
      // paint's colours, and the colours under them.
      await h.page.keyboard.press('r');
      await h.page.click('.sc-paintbtn[data-paint="fill"]');
      await h.page.locator('#sc-paintpop [data-mode="pattern"]').click();
      await h.page.waitForTimeout(200);
      await h.shot(['#sc-paintpop', '.sc-paintbtn[data-paint="fill"]'], {
        pad: 8,
        name: 'patterns-colours',
      });
    },
  },
  {
    id: 'libraries',
    async shoot(h) {
      await h.tab('swatches');
      await h.page.evaluate(() => {
        document.getElementById('sc-libraries').style.height = '230px';
        document.activeElement.blur();
      });
      await h.page.mouse.move(5, 500);
      await h.shot('#sc-libraries', { pad: 0 });
    },
  },
  {
    id: 'global-swatches',
    async shoot(h) {
      await h.tab('swatches');
      await h.page.evaluate(() => {
        /* eslint-disable no-undef -- the editor's own globals */
        lib.swatches[5].global = true;
        libSel.swatches = lib.swatches[5].id;
        renderLibraries();
        /* eslint-enable no-undef */
        document.getElementById('sc-libraries').style.height = '230px';
        document.activeElement.blur();
      });
      await h.page.mouse.move(5, 500);
      await h.shot(['#sc-palette', '[data-lib="swatches"]'], { pad: 8 });
    },
  },
  {
    id: 'fill-and-stroke',
    async shoot(h) {
      await h.open(SHAPES, 'shapes.svg', 800, 340);
      await h.page.evaluate(() => window.svgcraft.setTool('rect'));
      await h.page.click('.sc-paintbtn[data-paint="fill"]');
      await h.page.waitForSelector('#sc-paintpop:not([hidden])');
      await h.page.mouse.move(5, 600);
      await h.shot(['#sc-paintpop', '.sc-opt.on:has(.sc-paintbtn)'], { pad: 8 });
    },
  },
  {
    id: 'colours',
    async shoot(h) {
      await h.open(SHAPES, 'shapes.svg', 800, 340);
      await h.select('Disc');
      await tall(h, COLOR_GROUP);
      await h.shot('#sc-appearance', { pad: 6 });
    },
  },
  {
    id: 'selecting-moving-and-arranging',
    async shoot(h) {
      await h.open(SHAPES, 'shapes.svg', 800, 340);
      await h.select('Box', 'Disc');
      await h.shot(null, { clip: { x: 0, y: 0, width: 1008, height: 600 } });
    },
  },
];

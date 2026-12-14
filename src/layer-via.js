// SVGCraft — Layer → New → Layer via Copy and Layer via Cut.
'use strict';

// Layer via Copy (Ctrl+J) and Layer via Cut (Ctrl+Shift+J) put
// the selected part of a layer on a new layer above it. Here the part is
// either the segments between points picked with Edit Points, or whole
// layers: Copy duplicates them in place, Cut lifts shapes picked inside a
// group out onto layers of their own, looking just the same.

const copyNode = (nd) => ({ ...nd, hin: nd.hin && { ...nd.hin }, hout: nd.hout && { ...nd.hout } });

// A node model split at its picked points: `take`, the segments with both
// ends picked (runs of them, open; a closed subpath picked all round stays
// closed), and `keep`, the rest. Where a run is taken out, the paths either
// side end at its end points, so the parts still meet there.
function splitAtPicked(subs, isPicked) {
  const take = [];
  const keep = [];
  subs.forEach((sp, si) => {
    const n = sp.nodes.length;
    const segs = [];
    for (let i = 0; i < n - 1; i++) segs.push([i, i + 1]);
    if (sp.closed && n > 1) segs.push([n - 1, 0]);
    const on = segs.map(([a, b]) => isPicked(si, a) && isPicked(si, b));
    const whole = { closed: sp.closed, nodes: sp.nodes.map(copyNode) };
    if (!on.includes(true)) return keep.push(whole);
    if (!on.includes(false)) return take.push(whole);
    // Walk the segments from a change of state, so no run wraps around.
    const k0 = sp.closed ? on.findIndex((v, k) => v !== on.at(k - 1)) : 0;
    let run = null;
    for (let m = 0; m < segs.length; m++) {
      const k = (k0 + m) % segs.length;
      if (run?.on !== on[k]) {
        run = { on: on[k], closed: false, nodes: [copyNode(sp.nodes[segs[k][0]])] };
        (on[k] ? take : keep).push(run);
      }
      run.nodes.push(copyNode(sp.nodes[segs[k][1]]));
    }
  });
  // An open run has no handle before its first point or after its last.
  for (const r of [...take, ...keep])
    if (!r.closed) {
      r.nodes[0].hin = null;
      r.nodes.at(-1).hout = null;
    }
  const clean = (list) => list.map(({ closed, nodes }) => ({ closed, nodes }));
  return { take: clean(take), keep: clean(keep) };
}

// With Direct Selection: each shape's picked part, [{ t, part }], for the
// shapes with a segment that has both ends picked (none: []).
function pickedParts() {
  const n = tools.node;
  if (state.tool !== 'node' || !n.picked.length) return [];
  return n.targets
    .filter((t) => t.el.isConnected)
    .map((t) => ({ t, part: splitAtPicked(t.subs, (si, ni) => n.isPicked(si, ni, t)) }))
    .filter((x) => x.part.take.length);
}
// Points picked with Direct Selection: Cut, Copy and Delete work on them.
const pointsPicked = () => state.tool === 'node' && tools.node.picked.length > 0;

// Take the picked parts out of their shapes: what's left of each stays
// (the paths either side of a taken run still meet), and a shape with
// nothing left goes.
function removeParts(parts) {
  const n = tools.node;
  for (const { t, part } of parts) {
    if (part.keep.length) t.subs = part.keep;
    else {
      t.el.remove();
      n.targets = n.targets.filter((x) => x !== t);
    }
  }
  n.picked = [];
  state.sel = state.sel.filter((el) => el.isConnected);
  n.write(n.targets.filter((t) => t.el.isConnected));
}

// The picked parts as SVG for the clipboard, as Copy writes a selection:
// each a path drawn like its shape, made for a moment beside it.
function partsSvg(parts) {
  const made = parts.map(({ t, part }) => {
    const p = pathLike(t.el, part.take);
    t.el.after(p);
    return p;
  });
  const sel = state.sel;
  state.sel = made;
  try {
    return serialize({ selection: true });
  } finally {
    state.sel = sel;
    made.forEach((p) => p.remove());
  }
}

// What Copy and Cut put on the clipboard: the picked points' part (with
// Direct Selection), else the selection. null: nothing to copy (said why).
function clipboardSvg() {
  if (pointsPicked()) {
    const parts = pickedParts();
    if (!parts.length) {
      warn('Pick two or more neighbouring points: the segments between them are copied.');
      return null;
    }
    return partsSvg(parts);
  }
  return state.sel.length ? serialize({ selection: true }) : null;
}
// After Cut has copied: take the picked part out, or delete the selection.
function cutRemove() {
  if (pointsPicked()) {
    const parts = pickedParts();
    if (
      refuseLocked(
        parts.map((x) => x.t.el),
        'edit',
      )
    )
      return;
    removeParts(parts);
    commit();
  } else cmds.delete();
}

// A new path drawn like `el` (its style, transform and effects), with the
// given node model.
function pathLike(el, subs) {
  const p = mk('path');
  const skip = ['id', 'd', 'data-name', 'data-rect', 'data-radii', 'data-sc-clipper'];
  for (const a of el.attributes)
    if (!SHAPE_GEOMETRY.includes(a.name) && !skip.includes(a.name)) p.setAttribute(a.name, a.value);
  // A line / polyline has no default fill; a path does.
  if (['line', 'polyline'].includes(el.localName) && !p.hasAttribute('fill'))
    p.setAttribute('fill', 'none');
  p.setAttribute('d', nodesD(subs));
  return p;
}

// The new layer, above the one it came from, ends up selected with the
// Move tool.
function selectNew(els) {
  setTool('select');
  state.sel = els;
  commit();
  readStyle(els[0]);
}

function layerViaCopy() {
  const parts = pickedParts();
  if (parts.length) {
    const made = parts.map(({ t, part }) => {
      const p = pathLike(t.el, part.take);
      t.el.after(p);
      return p;
    });
    return selectNew(made);
  }
  if (pointsPicked())
    return warn('Pick two or more neighbouring points: the segments between them are copied.');
  if (!state.sel.length) return warn('Select objects, or points with Direct Selection, to copy.');
  cmds.duplicate(0);
}

// Shapes picked inside a group that Layer via Cut can lift out (not the
// shape a clipping group clips with).
const liftable = () =>
  state.sel.filter(
    (el) => el.parentNode !== doc && doc.contains(el) && !el.hasAttribute('data-sc-clipper'),
  );

function layerViaCut() {
  const parts = pickedParts();
  if (parts.length) {
    if (
      refuseLocked(
        parts.map((x) => x.t.el),
        'edit',
      )
    )
      return;
    const made = parts.map(({ t, part }) => {
      const p = pathLike(t.el, part.take);
      t.el.after(p);
      return p;
    });
    removeParts(parts);
    return selectNew(made);
  }
  if (pointsPicked())
    return warn('Pick two or more neighbouring points: the segments between them are cut.');
  const els = inDocOrder(liftable());
  if (!els.length)
    return warn('Pick a shape inside a group (Ctrl/⌘-click it), or points with Direct Selection.');
  if (refuseLocked(els, 'edit')) return;
  // Each goes just above the top-level layer it was in, in the same order.
  const after = new Map(els.map((el) => [el, topLevel(el).nextSibling]));
  for (const el of els) reparent(el, doc, after.get(el));
  selectNew(els);
  say(`Object via Cut: ${els.length} object${els.length > 1 ? 's' : ''} out of the group.`);
}

// Run: node src/shadow.check.ts. Fails if a shadowed box, rounded box or oval needs a mask to look right (issue 189):
// Word and PowerPoint paste an EMF, which has no masks, so a masked shadow came out whole, over its box.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { shadowOf } from "./render.ts";

type P = [number, number];
const area = (poly: P[]) => Math.abs(poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
const inside = (poly: P[], [x, y]: P) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };

// A box 100 by 60 with a shadow 5 down and right: an L of 5 × 60 + 5 × 100 − 25, all outside the box. Either way round.
const box: P[] = [[0, 0], [100, 0], [100, 60], [0, 60]];
for (const outline of [box, [...box].reverse(), [...box, box[0]]]) {
  const s = shadowOf(outline, 5, 5);
  assert.ok(s);
  assert.ok(Math.abs(area(s) - (5 * 60 + 5 * 100 - 25)) < 1e-9, `box shadow area ${area(s)}`);
  assert.ok(!inside(s, [50, 30]) && !inside(s, [99, 59]), "nothing of the shadow inside the box");
  assert.ok(inside(s, [102, 30]) && inside(s, [50, 62]) && inside(s, [102, 62]), "the shadow right, below and at the corner");
  assert.ok(!inside(s, [102, 2]) && !inside(s, [2, 62]), "square ends, as the box moved");
}
// An oval (a 64-gon) and a turned box: the shadow is the moved outline less the outline, |A| − |A ∩ B|.
const oval: P[] = Array.from({ length: 64 }, (_, k): P => [50 * Math.cos((k * Math.PI) / 32), 30 * Math.sin((k * Math.PI) / 32)]);
const turned: P[] = box.map(([x, y]): P => [x * Math.cos(0.4) - y * Math.sin(0.4), x * Math.sin(0.4) + y * Math.cos(0.4)]);
for (const outline of [oval, turned]) {
  const s = shadowOf(outline, 4, 4);
  assert.ok(s);
  // Monte Carlo against the definition.
  let hits = 0, want = 0;
  const moved = outline.map(([x, y]): P => [x + 4, y + 4]);
  for (let x = -80; x < 120; x += 0.5) for (let y = -60; y < 120; y += 0.5) {
    const shade = inside(moved, [x, y]) && !inside(outline, [x, y]);
    if (shade) want++;
    if (inside(s, [x, y]) === shade) hits++;
  }
  assert.ok(want > 100);
  assert.ok(hits > 400 * 360 - want * 0.05, "the shadow is the moved outline less the outline");
}
// No offset: no shadow. A shape not convex keeps the masked copy.
assert.equal(shadowOf(box, 0, 0), undefined);
assert.equal(shadowOf([[0, 0], [10, 0], [10, 10], [5, 3], [0, 10]], 1, 1), undefined);
// A shadow larger than its shape falls clear of it, whole.
assert.deepEqual(shadowOf([[0, 0], [2, 0], [2, 2], [0, 2]], 5, 5), [[5, 5], [7, 5], [7, 7], [5, 7]]);

// The editor draws an unblurred shadow as that polygon, with no mask; a mask only for a blur or a shape not convex.
const editor = readFileSync(new URL("Editor.tsx", import.meta.url), "utf8");
assert.match(editor, /const part = shade\.blur > 0 \? undefined : kept\(shadows, sh, [^\n]*shadowOf\(shapeTrace\(sh, L, frame\.bond\)\.paths\[0\]/);
assert.match(editor, /const masked = part === undefined;/);
assert.match(editor, /<g mask=\{masked \? `url\(#outside\$\{sh\.id\}\)` : undefined\}>/);

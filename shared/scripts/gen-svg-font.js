#!/usr/bin/env node
// Generate an SVG <font> from a TTF, for pebble-fctx-compiler.
//
// SVG fonts are y-up with the baseline at y=0; opentype.js emits y-down, so y
// is negated. Coordinates stay in font units (em = unitsPerEm); the fctx
// compiler rescales them.
//
// --slash-zero adds a diagonal bar across the 0's counter, for fonts with no
// slashed zero of their own.
//
// Usage: node gen-svg-font.js [--slash-zero] <in.ttf> <out.svg> <font-id> <chars>
const fs = require('fs');
const opentype = require('opentype.js');

const slashZero = process.argv.includes('--slash-zero');
const [inPath, outPath, fontId, chars] = process.argv.slice(2).filter((a) => a !== '--slash-zero');
if (!inPath || !outPath || !fontId || !chars) {
  console.error('usage: gen-svg-font.js [--slash-zero] <in.ttf> <out.svg> <font-id> <chars>');
  process.exit(1);
}

const font = opentype.parse(fs.readFileSync(inPath));
const em = font.unitsPerEm;
const capHeight = (font.tables.os2 || {}).sCapHeight || Math.round(em * 0.7);

function pathData(glyph) {
  const x = Math.round;
  const y = (v) => -Math.round(v);
  let d = '';
  for (const c of glyph.getPath(0, 0, em).commands) {
    switch (c.type) {
      case 'M': d += `M${x(c.x)} ${y(c.y)}`; break;
      case 'L': d += `L${x(c.x)} ${y(c.y)}`; break;
      case 'C': d += `C${x(c.x1)} ${y(c.y1)} ${x(c.x2)} ${y(c.y2)} ${x(c.x)} ${y(c.y)}`; break;
      case 'Q': d += `Q${x(c.x1)} ${y(c.y1)} ${x(c.x)} ${y(c.y)}`; break;
      case 'Z': d += 'Z'; break;
    }
  }
  return d;
}

// A bar from low on the counter's left wall to high on its right wall, its
// ends on the walls so it never overlaps the ring. Assumes straight inner
// walls between 15% and 85% of the counter height, true of a rounded-rect 0.
function slashPath(glyph) {
  const boxes = [];
  for (const c of glyph.getPath(0, 0, em).commands) {
    if (c.type === 'M') {
      boxes.push({ x0: c.x, x1: c.x, y0: c.y, y1: c.y });
    }
    if ('x' in c) {
      const b = boxes[boxes.length - 1];
      b.x0 = Math.min(b.x0, c.x); b.x1 = Math.max(b.x1, c.x);
      b.y0 = Math.min(b.y0, c.y); b.y1 = Math.max(b.y1, c.y);
    }
  }
  boxes.sort((a, b) => (a.x1 - a.x0) - (b.x1 - b.x0));
  const [inner, outer] = boxes;  // y-down here, like getPath
  const t = ((inner.x0 - outer.x0) + (outer.x1 - inner.x1)) * 0.75;  // bar thickness, vertical: 1.5x the side stroke
  const h = inner.y1 - inner.y0;
  const yl = inner.y1 - h * 0.25, yr = inner.y0 + h * 0.25;  // left end low, right end high
  const x = Math.round, y = (v) => -Math.round(v);
  return `M${x(inner.x0)} ${y(yl + t / 2)}L${x(inner.x1)} ${y(yr + t / 2)}L${x(inner.x1)} ${y(yr - t / 2)}L${x(inner.x0)} ${y(yl - t / 2)}Z`;
}

function esc(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const glyphs = [];
for (const ch of chars) {
  const g = font.charToGlyph(ch);
  if (!g || g.index === 0) {
    continue;  // .notdef
  }
  const d = pathData(g) + (slashZero && ch === '0' ? slashPath(g) : '');
  glyphs.push(`    <glyph unicode="${esc(ch)}" horiz-adv-x="${Math.round(g.advanceWidth || em / 2)}" d="${d}"/>`);
}

fs.writeFileSync(outPath, `<?xml version="1.0" standalone="no"?>
<svg xmlns="http://www.w3.org/2000/svg">
<defs>
  <font id="${fontId}" horiz-adv-x="${Math.round(em / 2)}">
    <font-face units-per-em="${em}" ascent="${font.ascender}" descent="${font.descender}" cap-height="${capHeight}"/>
${glyphs.join('\n')}
  </font>
</defs>
</svg>
`);
console.log(`wrote ${outPath}: ${glyphs.length} glyphs, em=${em}, cap=${capHeight}`);

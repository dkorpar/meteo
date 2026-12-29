// One-off: convert DHMZ CroatiaRegionsCounties.shp (HTRS96/TM, metres) into simplified SVG paths.
// Usage: node tools/counties-to-svg.cjs /path/CroatiaRegionsCounties  -> app/src/static/counties.json
// Source: https://meteo.hr/upozorenja/CroatiaRegionsCounties.tar.xz. EMMA_ID = "HR0" + (10 + ZU_RB).
// TM is a planar projection, so the coordinates can be drawn directly (y flipped).
const fs = require('fs');
const path = require('path');
const base = process.argv[2];
const shp = fs.readFileSync(base + '.shp');
const dbf = fs.readFileSync(base + '.dbf');
const TOLERANCE = 450; // metres, Douglas-Peucker

function readDbf(buf) {
  const records = buf.readUInt32LE(4), headerLen = buf.readUInt16LE(8), recordLen = buf.readUInt16LE(10);
  const fields = [];
  for (let off = 32; buf[off] !== 0x0d; off += 32) {
    fields.push({ name: buf.toString('latin1', off, off + 11).replace(/\0.*$/, ''), len: buf[off + 16] });
  }
  const rows = [];
  for (let r = 0; r < records; r++) {
    let off = headerLen + r * recordLen + 1;
    const row = {};
    for (const f of fields) { row[f.name] = buf.toString('utf8', off, off + f.len).trim(); off += f.len; }
    rows.push(row);
  }
  return rows;
}

function readShp(buf) {
  const shapes = [];
  let off = 100;
  while (off < buf.length) {
    const len = buf.readInt32BE(off + 4) * 2, rec = off + 8;
    const type = buf.readInt32LE(rec);
    if (type === 5 || type === 15) {
      const numParts = buf.readInt32LE(rec + 36), numPoints = buf.readInt32LE(rec + 40);
      const parts = [];
      for (let i = 0; i < numParts; i++) parts.push(buf.readInt32LE(rec + 44 + i * 4));
      const ptsOff = rec + 44 + numParts * 4;
      const rings = parts.map((start, i) => {
        const end = i + 1 < numParts ? parts[i + 1] : numPoints, ring = [];
        for (let p = start; p < end; p++) ring.push([buf.readDoubleLE(ptsOff + p * 16), buf.readDoubleLE(ptsOff + p * 16 + 8)]);
        return ring;
      });
      shapes.push(rings);
    } else shapes.push([]);
    off = rec + len;
  }
  return shapes;
}

function simplify(points, tol) {
  if (points.length < 4) return points;
  const keep = new Uint8Array(points.length); keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); let maxD = 0, idx = -1;
    const [x1, y1] = points[a], [x2, y2] = points[b], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * points[i][0] - dx * points[i][1] + x2 * y1 - y2 * x1) / L;
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tol) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return points.filter((_, i) => keep[i]);
}

const rows = readDbf(dbf), shapes = readShp(shp);
let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
shapes.flat(2).forEach(([x, y]) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); });
const W = 1000, scale = W / (maxX - minX), H = Math.round((maxY - minY) * scale);
const out = rows.map((row, i) => {
  // Rings are closed (first == last point), so simplify each half separately
  const ring = r => { const m = r.length >> 1; return [...simplify(r.slice(0, m + 1), TOLERANCE).slice(0, -1), ...simplify(r.slice(m), TOLERANCE)]; };
  const d = shapes[i].map(ring).filter(r => r.length >= 4)
    .map(r => 'M' + r.map(([x, y]) => `${((x - minX) * scale).toFixed(1)} ${((maxY - y) * scale).toFixed(1)}`).join('L') + 'Z').join('');
  const zuRb = +row.ZU_RB;
  return { emma: 'HR0' + (10 + zuRb), name: row.ZU_IME, seat: row.ZU_SJ, d };
});
const counties = out.map(c => ({ emma: c.emma, name: c.name.replace(/ županija$/, ''), d: c.d }));
const json = `${JSON.stringify({ width: W, height: H, counties })}\n`;
fs.writeFileSync(path.join(__dirname, '../app/src/static/counties.json'), json);
console.log(rows.length, 'counties', W + 'x' + H, (json.length / 1024).toFixed(0) + ' KB', out.map(c => c.emma + ' ' + c.name).join(' | '));

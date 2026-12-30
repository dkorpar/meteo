// One-off: add the address and district of new iszz.azo.hr air-quality stations to pipeline/air/stations.json.
// Usage: node tools/geocode-stations.cjs. Existing entries are kept, so hand fixes stay.
// The portal has no station address, so both come from OSM Nominatim reverse lookups (1 request/second,
// per its usage policy). OSM data © OpenStreetMap contributors (ODbL). The portal's own "Opis lokacije"
// (location description, from its Word export) is printed for each new station: where it names a street,
// a crossing or a part of town, follow it by hand (address, district, lat/lon) and set "from": "portal".
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const FILE = path.join(__dirname, '../pipeline/air/stations.json');
const PORTAL = 'https://iszz.azo.hr/iskzl/rs';
const UA = { 'User-Agent': 'meteo-pwa/0.1 (one-off station gazetteer)' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clean = s => (s ?? '').replace(/\s+/g, ' ').trim();
const plain = s => clean(s).replace(/^(Gradska četvrt|Gradski kotar|Mjesni odbor|Grad|Općina) /, '');

async function json(url) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: UA }).catch(e => e);
    if (res.ok) return res.json();
    const retry = !(res instanceof Response) || res.status === 429 || res.status >= 500;
    if (!retry || attempt === 2) throw new Error(`${res.status ?? res.message} ${url}`);
    await sleep(10_000 * (attempt + 1));
  }
}

/** "Opis lokacije" per upper-case station name, from the Word export of all networks */
async function portalNotes() {
  const form = await json(`${PORTAL}/emetaw/frm`);
  const ids = form.fields[0].list.map(r => r[0]).join('.');
  const res = await fetch(`${PORTAL}/emetaw/list/word?m=${ids}`, { headers: UA });
  const docx = path.join(os.tmpdir(), 'iszz-stations.docx');
  fs.writeFileSync(docx, Buffer.from(await res.arrayBuffer()));
  const xml = execFileSync('unzip', ['-p', docx, 'word/document.xml'], { maxBuffer: 64 << 20 }).toString();
  const lines = [...xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)]
    .map(p => [...p[0].matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map(t => t[1]).join(''))
    .filter(l => l.trim());
  const notes = new Map();
  lines.forEach((l, i) => {
    if (l !== 'Opis lokacije') return;
    let j = i;
    while (j > 0 && lines[j] !== 'Naziv') j--;
    notes.set(clean(lines[j + 1]).toUpperCase(), clean(lines[i + 1]));
  });
  return notes;
}

const reverse = (lat, lon, zoom) =>
  json(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=${zoom}&addressdetails=1&accept-language=hr`,
  );

async function lookup(lat, lon) {
  const r = await reverse(lat, lon, 18);
  await sleep(1100);
  const a = r.address ?? {};
  const place = plain(a.town ?? a.village ?? a.city_district ?? a.city ?? a.municipality);
  // A bare number is a county road ref (Ž5079), not a street
  const road = /^\d+$/.test(a.road ?? '') ? null : a.road;
  const street = road ? [road, a.house_number].filter(Boolean).join(' ') : a.hamlet || a.isolated_dwelling;
  const named = r.name && ![a.road, place].includes(r.name) ? r.name : '';
  const parts = [named, street, [a.postcode, place].filter(Boolean).join(' ')];
  // Zoom 12 returns the city district boundary around the point (the zoom 18 "suburb" can be a neighbour)
  const area = await reverse(lat, lon, 12);
  await sleep(1100);
  const official = area.category === 'boundary' && ['suburb', 'quarter'].includes(area.addresstype) ? area.name : null;
  const district = official ?? a.suburb ?? a.quarter ?? a.neighbourhood ?? a.village ?? a.hamlet ?? a.town;
  return { address: parts.filter(Boolean).join(', '), district: plain(district) };
}

(async () => {
  const known = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : [];
  const ids = new Set(known.map(s => s.id));
  const portal = await json(`${PORTAL}/eaqi/indeks?h=0`);
  const fresh = portal.filter(s => !ids.has(s.id));
  const notes = fresh.length ? await portalNotes() : new Map();
  // Saved after every station, so a failed run keeps what it found
  const save = () => {
    known.sort((a, b) => a.id - b.id);
    fs.writeFileSync(FILE, `${JSON.stringify(known, null, 2)}\n`);
  };
  for (const s of fresh) {
    const lat = +s.x.toFixed(6);
    const lon = +s.y.toFixed(6);
    const entry = { id: s.id, name: clean(s.naziv), ...(await lookup(lat, lon)), lat, lon };
    known.push(entry);
    save();
    console.log(`${entry.id} ${entry.name}: ${entry.address} | ${entry.district}`);
    console.log(`  portal: ${notes.get(entry.name.toUpperCase()) ?? '-'}`);
  }
  const live = new Set(portal.map(s => s.id));
  for (const s of known) if (!live.has(s.id)) console.log(`${s.id} ${s.name}: no longer in the station list (kept)`);
  save();
  console.log('done', fresh.length, 'added,', known.length, 'stations');
})();

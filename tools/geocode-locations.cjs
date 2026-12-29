// One-off: fill in missing coordinates in app/src/static/locations.json with OSM Nominatim
// (1 request/second, per its usage policy). OSM data © OpenStreetMap contributors (ODbL).
// To add a DHMZ 7d location, add { code, slug, name, county, area } to the list, then run
// `node tools/geocode-locations.cjs`; check the result on a map, a few need fixing by hand.
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '../app/src/static/locations.json');
const locations = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function find(q) {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=hr&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'meteo-pwa/0.1 (one-off gazetteer build)' } });
  const hits = await res.json();
  return hits[0] ? [+(+hits[0].lat).toFixed(4), +(+hits[0].lon).toFixed(4)] : null;
}

(async () => {
  for (const c of locations) {
    if (Number.isFinite(c.lat) && Number.isFinite(c.lon)) continue;
    const plain = c.name.replace(/^(NP|PP) /, '').replace(/ - .*$/, '');
    let hit = await find(`${c.name}, ${c.county}, Hrvatska`);
    await sleep(1100);
    if (!hit && plain !== c.name) { hit = await find(`${plain}, ${c.county}, Hrvatska`); await sleep(1100); }
    if (!hit) { hit = await find(`${plain}, Hrvatska`); await sleep(1100); }
    if (hit) [c.lat, c.lon] = hit;
    console.log(c.code, hit ? hit.join(',') : 'MISSING');
  }
  fs.writeFileSync(FILE, `${JSON.stringify(locations)}\n`);
  console.log('done', locations.filter(c => Number.isFinite(c.lat)).length, '/', locations.length);
})();

// Estilo Mapa 3D (§21): baja los datos reales de un mapa para <Mapa3D />.
//   node src/estilos/mapa-datos.mjs "lugar de salida" "lugar de llegada"
// Ubica los dos lugares (Nominatim), traza la ruta en auto (OSRM) y baja los edificios de la zona
// (Overpass, OpenStreetMap). Deja public/mapa.json. Necesita internet; datos © OpenStreetMap.
import fs from 'node:fs';

const UA = { 'User-Agent': 'plantilla-proyecto-mapa/1.0' };
const [desde, hasta] = process.argv.slice(2);
if (!desde || !hasta) {
  console.error('Uso: node src/estilos/mapa-datos.mjs "lugar de salida" "lugar de llegada"');
  process.exit(1);
}

/** fetch + JSON con 3 intentos: los servidores públicos a veces cortan. */
async function json(url, init) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, init);
      if (r.ok) return await r.json();
      if (i >= 2) throw new Error(`${r.status} en ${new URL(url).host}`);
    } catch (e) {
      if (i >= 2) throw e;
    }
    await new Promise((ok) => setTimeout(ok, 2000 * (i + 1)));
  }
}

async function ubica(q) {
  const [hit] = await json(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`, { headers: UA });
  if (!hit) throw new Error(`No encontré «${q}» en el mapa: escríbelo con la ciudad.`);
  return [Number(hit.lon), Number(hit.lat)];
}

const a = await ubica(desde);
await new Promise((ok) => setTimeout(ok, 1100)); // Nominatim pide una consulta por segundo
const b = await ubica(hasta);
const ruta = await json(`https://router.project-osrm.org/route/v1/driving/${a.join(',')};${b.join(',')}?overview=full&geometries=geojson`, { headers: UA });
if (ruta.code !== 'Ok') throw new Error(`No hay ruta entre «${desde}» y «${hasta}».`);
const coords = ruta.routes[0].geometry.coordinates;

const lons = coords.map((c) => c[0]);
const lats = coords.map((c) => c[1]);
const m = 0.003;
const bbox = [Math.min(...lats) - m, Math.min(...lons) - m, Math.max(...lats) + m, Math.max(...lons) + m].map((v) => v.toFixed(5)).join(',');
const query = `[out:json][timeout:120];(way[building](${bbox}););out geom tags;`;
let osm;
for (const url of ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']) {
  try {
    osm = await json(url, { method: 'POST', headers: { ...UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body: `data=${encodeURIComponent(query)}` });
    break;
  } catch { /* el siguiente servidor */ }
}
if (!osm) throw new Error('Los servidores de OpenStreetMap no respondieron: prueba de nuevo en un minuto.');

const lat0 = (a[1] + b[1]) / 2;
const lon0 = (a[0] + b[0]) / 2;
const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
const P = (lon, lat) => [Math.round((lon - lon0) * kx * 10) / 10, Math.round(-(lat - lat0) * 110540 * 10) / 10];
const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 0) >>> 0;
const edificios = osm.elements
  .filter((e) => e.geometry && e.geometry.length > 3)
  .map((e) => {
    const t = e.tags ?? {};
    const h = parseFloat(t.height) || (parseFloat(t['building:levels']) || 0) * 3.2 || 6 + (hash(e.id) % 14);
    return { h: Math.round(Math.min(h, 180)), p: e.geometry.map((g) => P(g.lon, g.lat)) };
  });
fs.mkdirSync('public', { recursive: true });
fs.writeFileSync('public/mapa.json', JSON.stringify({ b: edificios, ruta: coords.map(([lo, la]) => P(lo, la)), metros: Math.round(ruta.routes[0].distance) }));
console.log(`public/mapa.json: ${edificios.length} edificios, ruta de ${(ruta.routes[0].distance / 1000).toFixed(1)} km`);

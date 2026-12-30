// Erzeugt aus dem Export des Entwurfs die Daten der Webseite.
// Aufruf: node werkzeug/bauen.mjs <vitrine.json>
// Schreibt docs/modell.glb, docs/daten.json und docs/downloads/scheibe-*.dxf
import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync(process.argv[2]));
const bi = JSON.parse(fs.readFileSync('quelle/build_it.tab.txt'));
const P = Object.fromEntries([...fs.readFileSync('quelle/main.asm.txt', 'utf8').matchAll(/^  param (\w+) = ([\d.]+) mm/gm)].map(m => [m[1], +m[2]]));
const id = b => b.id.replace('main.asm#', '');
const buf = s => Buffer.from(s, 'base64');
const floats = s => { const b = buf(s); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const ints = s => { const b = buf(s); return new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const runde = x => Math.round(x * 10) / 10;

// Maße jedes Teils in der Einbaulage (Achsen: x rechts, y nach hinten, z hoch)
const box = {};
for (const b of d.bodies) {
  const p = floats(d.shapes[b.shape].positions), m = b.matrix, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) {
    const v = m[k] * p[i] + m[4 + k] * p[i + 1] + m[8 + k] * p[i + 2] + m[12 + k];
    lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v);
  }
  box[id(b)] = { lo, hi, size: hi.map((v, k) => runde(v - lo[k])) };
}

// GLB: gleiche Formen nur einmal, eine Farbe je Material
const teile = [], gltf = { asset: { version: '2.0', generator: 'werkzeug/bauen.mjs' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] };
let off = 0;
const view = (arr, target) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), pad = (4 - b.length % 4) % 4; gltf.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: b.length, target }); teile.push(b, Buffer.alloc(pad)); off += b.length + pad; return gltf.bufferViews.length - 1; };
const lin = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const mat = {}, material = c => mat[c] ??= gltf.materials.push({ name: c, pbrMetallicRoughness: { baseColorFactor: [1, 3, 5].map(i => lin(parseInt(c.slice(i, i + 2), 16) / 255)).concat(1), metallicFactor: 0, roughnessFactor: 0.75 } }) - 1;
const netz = {};
function mesh(b) {
  const key = b.shape + b.color;
  if (key in netz) return netz[key];
  const s = d.shapes[b.shape], pos = floats(s.positions), nor = floats(s.normals), idx = ints(s.indices), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  pos.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); });
  const a = (bufferView, componentType, count, type, x = {}) => gltf.accessors.push({ bufferView, componentType, count, type, ...x }) - 1;
  const attributes = { POSITION: a(view(pos, 34962), 5126, pos.length / 3, 'VEC3', { min: lo, max: hi }), NORMAL: a(view(nor, 34962), 5126, nor.length / 3, 'VEC3') };
  const nach = {};
  for (const f of s.faces) (nach[f.color ?? b.color] ??= []).push(...idx.subarray(f.first * 3, (f.first + f.count) * 3));
  const primitives = Object.entries(nach).map(([c, l]) => ({ attributes, indices: a(view(new Uint32Array(l), 34963), 5125, l.length, 'SCALAR'), material: material(c) }));
  return netz[key] = gltf.meshes.push({ primitives }) - 1;
}
// Drehung von z-oben (mm) nach y-oben (m)
gltf.nodes.push({ name: 'vitrine', matrix: [.001, 0, 0, 0, 0, 0, -.001, 0, 0, .001, 0, 0, 0, 0, 0, 1], children: [] });
for (const b of d.bodies) { gltf.nodes[0].children.push(gltf.nodes.length); gltf.nodes.push({ name: id(b), mesh: mesh(b), matrix: b.matrix }); }
gltf.buffers.push({ byteLength: off });
let js = Buffer.from(JSON.stringify(gltf)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 32)]);
const kopf = (n, t) => { const b = Buffer.alloc(8); b.writeUInt32LE(n, 0); b.write(t, 4, 'latin1'); return b; };
const h = Buffer.alloc(12); h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(12 + 8 + js.length + 8 + off, 8);
fs.writeFileSync('docs/modell.glb', Buffer.concat([h, kopf(js.length, 'JSON'), js, kopf(off, 'BIN\0'), ...teile]));

// Scheiben: Umriss mit R5 in den Innenecken, dazu DXF und SVG
const fp = P.leiste_h + 5, R = 5, H = box.scheibe_1.size[2], halb = P.rw / 2 + P.luft - P.fuge_acryl / 2, S = Number(fs.readFileSync('quelle/main.asm.txt', 'utf8').match(/schulter = ([\d.]+) mm/)?.[1] ?? 338);
const scheiben = [1, 2, 3, 4].map(n => {
  const oben = P['b' + n] - 2 * P.luft, links = n === 1 ? P.rwo : halb, rechts = n === 4 ? P.rwo - Math.max(P.panel_t, P.leiste_t) : halb, ecke = n === 1 ? P.leiste_t : 0;
  const B = links + oben + rechts, a = links + oben, k = -Math.tan(Math.PI / 8);
  const pts = [[ecke, 0, 0], [B, 0, 0], [B, S, 0], [a + R, S, k], [a, S + R, 0], [a, H, 0], [links, H, 0], [links, S + R, k], [links - R, S, 0], [0, S, 0]];
  if (ecke) pts.push([0, fp, 0], [ecke - R, fp, k], [ecke, fp - R, 0]);
  let f = 0; // Fläche, Kreissegmente der Innenecken kommen dazu
  pts.forEach(([x, y, w], i) => { const [u, v] = pts[(i + 1) % pts.length]; f += (x * v - u * y) / 2; if (w) f -= R * R * (Math.PI / 4 - 1 / 2); });
  const soll = d.shapes[d.bodies.find(b => id(b) === 'scheibe_' + n).shape].volume / 5;
  if (Math.abs(f - soll) > 1 || Math.abs(B - box['scheibe_' + n].size[0]) > .1) throw Error(`Scheibe ${n} passt nicht zum Modell: ${f} statt ${soll} mm²`);
  const g = l => l.join('\r\n') + '\r\n';
  fs.writeFileSync(`docs/downloads/scheibe-${n}.dxf`, g([0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$INSUNITS', 70, 4, 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES', 0, 'POLYLINE', 8, 'KONTUR', 66, 1, 70, 1, 10, 0, 20, 0, 30, 0, ...pts.flatMap(([x, y, w]) => [0, 'VERTEX', 8, 'KONTUR', 10, x, 20, y, 30, 0, 42, w]), 0, 'SEQEND', 8, 'KONTUR', 0, 'ENDSEC', 0, 'EOF']));
  const pfad = pts.map(([x, y], i) => { const w = i && pts[i - 1][2]; return (i ? w ? `A${R} ${R} 0 0 1 ` : 'L' : 'M') + x + ' ' + (H - y); }).join('') + 'Z';
  return { n, unten: B, oben, links, rechts, hoehe: H, absatz: S, ecke: ecke ? [ecke, fp] : null, pfad };
});

// Platzhalter in den Texten der Bauanleitung durch Maße ersetzen
const bohr = s => ['1l', '1r', '2l', '2r', '3l', '3r', '4l', '4r'].map(k => (box['stuetze_' + k].lo[0] + box['stuetze_' + k].hi[0]) / 2 - box[s].lo[0]);
const bl = bohr('boden_links').slice(0, 4).map(Math.round), br = bohr('boden_rechts').slice(4).map(Math.round), hf = box.haube_front;
const wert = {
  'main.total - 2 * main.leiste_t': P.b1 + P.b2 + P.b3 + P.b4 + 3 * P.rw + 2 * P.rwo - 2 * P.leiste_t,
  'stuetze_1l.ymin - boden_links.ymin': box.stuetze_1l.lo[1] - box.boden_links.lo[1],
  'stuetze_1l.duebel_t': 22, 'boden_links.duebel_t': 10, 'haube_front.ecke_b': P.leiste_t + 4, 'haube_front.ecke_h': P.leiste_h + 1,
  'licht_vorn_links.length': box.licht_vorn_links.size[0], 'halter_1l.zmin': box.halter_1l.lo[2],
  'zwischenboden_1.depth': box.zwischenboden_1.size[1], 'zwischenboden_1.t': box.zwischenboden_1.size[2], 'scheibe_1.ecke_b': P.leiste_t, 'scheibe_1.ecke_h': fp,
};
bl.forEach((v, i) => wert['boden_links.s' + (i + 1)] = v); br.forEach((v, i) => wert['boden_rechts.s' + (i + 1)] = v);
const text = t => t?.replace(/\{\(?([^{}]*?)\)? as length[^}]*\}/g, (g, x) => { const v = wert[x] ?? P[x.replace('main.', '')]; if (v === undefined) throw Error('Unbekannter Wert ' + g); return `${String(runde(v)).replace('.', ',')} mm`; });
// Cutlist: Teile und ihre Lage auf den Rohplatten (Werkskanten sind die langen Seiten)
const S16 = 'Möbelbauplatte 16 mm', g = n => box[n].size, KERF = 3, PLATTE = [2000, 500], STANGE = 2000;
const cut = [
  { id: 'A', name: 'Bodenplatte links', n: 1, l: g('boden_links')[0], b: g('boden_links')[1], aus: S16, danach: '8 Dübellöcher 8 mm, 10 mm tief' },
  { id: 'B', name: 'Bodenplatte rechts', n: 1, l: g('boden_rechts')[0], b: g('boden_rechts')[1], aus: S16, danach: '8 Dübellöcher 8 mm, 10 mm tief' },
  { id: 'C', name: 'Stütze', n: 8, l: g('stuetze_1l')[1], b: g('stuetze_1l')[2], aus: S16, danach: 'je 2 Dübellöcher 8 mm, 22 mm tief' },
  { id: 'D', name: 'Technikhaube, Deckel', n: 1, l: g('haube_deckel')[1], b: g('haube_deckel')[0], aus: S16, danach: '5 Schraubenlöcher 4 mm, gesenkt' },
  { id: 'E', name: 'Technikhaube, Seite', n: 1, l: g('haube_seite')[1], b: g('haube_seite')[2], aus: S16, danach: '16 Lüftungslöcher 12 mm' },
  { id: 'F', name: 'Technikhaube, Front', n: 1, l: g('haube_front')[0], b: g('haube_front')[2], aus: S16, danach: `Ecke unten links ${P.leiste_t + 4} × ${P.leiste_h + 1} mm ausschneiden` },
  { id: 'G', name: 'Schiene', n: 2, l: g('schiene_links')[0], aus: 'Alu-U-Profil 10 × 10 × 10 × 1 mm', danach: 'entgraten' },
  { id: 'H', name: 'Halter', n: 8, l: g('halter_1l')[2], aus: 'Alu-U-Profil 10 × 10 × 10 × 1 mm', danach: 'entgraten, je 1 Loch 3,5 mm' },
  { id: 'K', name: 'Lichtprofil', n: 2, l: g('licht_vorn_links')[0], aus: 'Alu-Eckprofil für LED 16 × 16 mm', danach: 'entgraten, Abdeckung mitkürzen' },
];
const c = Object.fromEntries(cut.map(x => [x.id, x])), [PL, PB] = PLATTE;
const unten = (t, x, w, h) => ({ t, x, y: PB - h, w, h }), rest = c.A.l + KERF; // „unten“: an der vorderen Werkskante
const platten = [
  { name: 'Platte 1', teile: [unten('A', 0, c.A.l, c.A.b), unten('D', rest, c.D.b, c.D.l)], text: `Erst quer bei ${c.A.l} mm schneiden. Aus dem Abschnitt den Haubendeckel sägen.` },
  { name: 'Platte 2', teile: [unten('B', 0, c.B.l, c.B.b), unten('E', c.B.l + KERF, c.E.b, c.E.l)], text: `Erst quer bei ${c.B.l} mm schneiden. Aus dem Abschnitt die Haubenseite sägen.` },
  { name: 'Platte 3', teile: [...[0, 1, 2, 3].flatMap(i => [{ t: 'C', x: i * (c.C.b + KERF), y: 0, w: c.C.b, h: c.C.l }, unten('C', i * (c.C.b + KERF), c.C.b, c.C.l)]), unten('F', 4 * (c.C.b + KERF), c.F.l, c.F.b)], text: `Vier Streifen von ${c.C.b} mm quer abschneiden. Jeden Streifen von beiden Werkskanten aus auf ${c.C.l} mm teilen, in der Mitte bleiben ${PB - 2 * c.C.l} mm für das Sägeblatt. Danach die Haubenfront.` },
];
for (const p of platten) p.teile.forEach((a, i) => {
  if (a.x < 0 || a.y < 0 || a.x + a.w > PL || a.y + a.h > PB) throw Error(`${p.name}: Teil ${a.t} passt nicht auf die Platte`);
  for (const b of p.teile.slice(i + 1)) if (a.x < b.x + b.w + KERF && b.x < a.x + a.w + KERF && a.y < b.y + b.h + KERF && b.y < a.y + a.h + KERF) throw Error(`${p.name}: ${a.t} und ${b.t} zu dicht`);
});
const reihe = (...ts) => { let x = 0; return ts.map(t => { const r = { t, x, w: c[t].l }; x += c[t].l + KERF; if (x - KERF > STANGE) throw Error('Stange zu kurz'); return r; }); };
const stangen = [1, 2].map(n => ({ name: `Alu-U-Profil ${n}`, teile: reihe('G', 'H', 'H', 'H', 'H') })).concat([1, 2].map(n => ({ name: `LED-Eckprofil ${n}`, teile: reihe('K') })));
for (const t of cut) { const n = [...platten, ...stangen].flatMap(p => p.teile).filter(x => x.t === t.id).length; if (n !== t.n) throw Error(`${t.name}: ${n} statt ${t.n} im Schnittplan`); }
const komma = x => String(x).replace('.', ',');
fs.writeFileSync('docs/downloads/cutlist.csv', '\ufeff' + [['Teil', 'Bezeichnung', 'Anzahl', 'Länge mm', 'Breite mm', 'Material', 'Danach'], ...cut.map(x => [x.id, x.name, x.n, komma(x.l), x.b ? komma(x.b) : '', x.aus, x.danach])].map(z => z.map(v => `"${v}"`).join(';')).join('\r\n') + '\r\n');

const fuerSeite = t => t?.replace('du hast 3550 mm gemessen', 'gemessen wurden 3550 mm').replace('Die Maße stehen in der Einkaufsliste.', 'Die Maße stehen unter „Bestellmaße“.').replaceAll('ins Modell', 'in den Entwurf').replaceAll('im Modell ein,', 'im Entwurf ein,');
const zb = [1, 2, 3, 4].map(n => box['zwischenboden_' + n].size);
const extra = [
  { name: 'Frontscheiben, Acrylglas XT klar, 5 mm', anzahl: 4, text: 'Formzuschnitt nach Zeichnung, Kanten poliert. Maße und DXF-Dateien unter „Bestellmaße“. Erst nach dem Test mit Pappschablonen bestellen.' },
  { name: 'Zwischenböden, Acrylglas XT klar, 10 mm', anzahl: 4, text: `${zb.map(z => z[0]).join(', ')} mm breit, je ${zb[0][1]} mm tief, Kanten poliert.` },
  { name: 'LED-Band 24 V, warmweiß bis kaltweiß (CCT, 2700 bis 6500 K), COB, 3-adrig', text: 'Etwa 3,5 m, eine 5-m-Rolle reicht. Höchstens 10 mm breit und 10 W/m.' },
  { name: 'Alu-Eckprofil für LED, 45°, 16 × 16 mm, mit Abdeckung, 2 m', anzahl: 2 },
  { name: 'Zigbee-Controller Gledopto GL-C-008P', anzahl: 1 },
  { name: 'LED-Netzteil 24 V, 60 W, geschlossen, für Möbeleinbau zugelassen', anzahl: 1, text: 'Mit steckbarem Netzkabel, höchstens 135 × 60 × 40 mm.' },
  { name: 'Holzdübel 8 × 30 mm', anzahl: 16 },
];
const daten = {
  masse: P, scheiben, cutlist: { teile: cut, platte: PLATTE, stange: STANGE, platten, stangen }, box: Object.fromEntries(Object.entries(box).map(([k, v]) => [k, v.size])),
  vorher: bi.before.map(s => ({ titel: s.title, text: fuerSeite(text(s.note)) })),
  kaufen: [...bi.buy.slice(0, 2).map((b, i) => ({ name: b.name, text: text(b.note), anzahl: [3, 2][i] })), ...extra, ...bi.buy.slice(2).map(b => ({ name: b.name, text: text(b.note), anzahl: b.count }))], werkzeug: bi.tools,
  zuschnitt: [...bi.buy.filter(b => b.step).flatMap(b => [b.step.mark, b.step]).map(s => ({ titel: s.title, text: fuerSeite(text(s.note)) })), ...bi.making.flatMap(m => m.steps).map(s => ({ titel: s.title, text: fuerSeite(text(s.note)) }))],
  schritte: bi.steps.map(s => ({ titel: s.title, text: fuerSeite(text(s.note)), teile: (s.moves ?? []).flatMap(m => m.add ?? []) })),
};
if (/\{[^"]* as /.test(JSON.stringify(daten.schritte.concat(daten.zuschnitt, daten.vorher)))) throw Error('Platzhalter übrig');
const drin = new Set(daten.schritte.flatMap(s => s.teile)), fehlt = d.bodies.map(id).filter(n => !drin.has(n));
fs.writeFileSync('docs/daten.json', JSON.stringify(daten, null, 1));
console.log('GLB', fs.statSync('docs/modell.glb').size, 'Teile', d.bodies.length, 'ohne Schritt:', fehlt.join(',') || '-');
console.table(scheiben.map(({ pfad, ...s }) => s));

import * as THREE from 'three';
import { OrbitControls } from './vendor/controls/OrbitControls.js';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const el = (tag, text, ...kinder) => { const e = document.createElement(tag); if (text != null) e.textContent = text; e.append(...kinder); return e; };
const zahl = x => String(x).replace('.', ',');
const daten = await (await fetch('daten.json')).json();

// ---------- Texte und Tabellen ----------
const tabelle = (ziel, kopf, zeilen) => {
  const reihe = (art, z) => el('tr', null, ...z.map(x => el(art, x)));
  $(ziel).append(el('thead', null, reihe('th', kopf)), el('tbody', null, ...zeilen.map(z => reihe('td', z))));
};
const mal = a => a.map(zahl).join(' × ') + ' mm';
tabelle('#t-scheiben', ['Scheibe', 'Breite unten', 'Breite oben', 'Höhe', 'Absatz links / rechts', 'Absatz ab Höhe', 'Aussparung'],
  daten.scheiben.map(s => [s.n + (s.n === 1 ? ' (links)' : s.n === 4 ? ' (rechts)' : ''), s.unten + ' mm', s.oben + ' mm', s.hoehe + ' mm', `${s.links} / ${s.rechts} mm`, s.absatz + ' mm', s.ecke ? `unten links ${s.ecke[0]} × ${s.ecke[1]} mm hoch` : 'keine']));
tabelle('#t-boeden', ['Boden', 'Breite', 'Tiefe'], [1, 2, 3, 4].map(n => { const [b, t] = daten.box['zwischenboden_' + n]; return [n, zahl(b) + ' mm', zahl(t) + ' mm']; }));
const NS = 'http://www.w3.org/2000/svg', svg = (t, a, text) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; return e; };
for (const s of daten.scheiben) {
  const H = s.hoehe, b = svg('svg', { viewBox: `-20 -60 1030 ${H + 125}`, role: 'img', 'aria-label': `Zeichnung Scheibe ${s.n}` });
  b.append(svg('path', { d: s.pfad, fill: '#e3eff1', stroke: '#25231f', 'stroke-width': 2.5 }));
  const t = (x, y, text, anchor = 'middle') => b.append(svg('text', { x, y, 'text-anchor': anchor }, text));
  const linie = (x1, y1, x2, y2) => b.append(svg('path', { d: `M${x1} ${y1}L${x2} ${y2}`, stroke: '#8a4b1f', 'stroke-width': 1.5 }));
  linie(s.links, -14, s.links + s.oben, -14); t(s.links + s.oben / 2, -24, s.oben);
  linie(0, H + 16, s.unten, H + 16); t(s.unten / 2, H + 48, s.unten);
  linie(s.unten + 16, H - s.absatz, s.unten + 16, H); t(s.unten + 26, H - s.absatz / 2, s.absatz, 'start');
  linie(s.links - 16, 0, s.links - 16, H - s.absatz - 12); t(s.links - 26, (H - s.absatz) / 2, H - s.absatz, 'end');
  t(s.links / 2, H - s.absatz + 36, s.links); t(s.unten - s.rechts / 2, H - s.absatz + 36, s.rechts);
  t(s.unten / 2, H / 2, `Gesamthöhe ${H}`);
  if (s.ecke) t(s.ecke[0] + 10, H - 26, `${s.ecke[0]} × ${s.ecke[1]} frei`, 'start');
  $('#zeichnungen').append(el('figure', null, el('figcaption', `Scheibe ${s.n}`), b));
}
// Cutlist mit Haken und Schnittplan
const cl = daten.cutlist, merk = 'vitrine-cutlist';
let fertig = {}; try { fertig = JSON.parse(localStorage.getItem(merk)) ?? {}; } catch {}
tabelle('#t-zuschnitt', ['Fertig', 'Teil', 'Bezeichnung', 'Anzahl', 'Länge × Breite', 'Material', 'Danach'], cl.teile.map(t => ['', t.id, t.name, t.n, mal(t.b ? [t.l, t.b] : [t.l]), t.aus, t.danach]));
$$('#t-zuschnitt tbody tr').forEach((z, i) => {
  const t = cl.teile[i], h = Object.assign(el('input'), { type: 'checkbox', checked: !!fertig[t.id] }); h.setAttribute('aria-label', `${t.name} fertig`);
  h.onchange = () => { fertig[t.id] = h.checked; try { localStorage.setItem(merk, JSON.stringify(fertig)); } catch {} };
  z.cells[0].append(h); z.cells[1].className = 'kennung';
});
const plan = (ziel, p, L, B, text) => {
  const platte = B > 100, rand = platte ? 60 : 50, b = svg('svg', { viewBox: `-6 -${rand} ${L + 12} ${B + rand + 14}`, role: 'img', 'aria-label': 'Schnittplan ' + p.name });
  const t = (x, y, s, k) => b.append(svg('text', { x, y, 'text-anchor': 'middle', class: k ?? '' }, s));
  b.append(svg('rect', { x: 0, y: 0, width: L, height: B, class: 'rest' }));
  for (const { t: id, x, y = 0, w, h = B } of p.teile) {
    b.append(svg('rect', { x, y, width: w, height: h, class: 'stueck' }));
    const m = x + w / 2 - (platte && w < 150 ? 17 : 0), q = y + h / 2;
    if (platte) { t(m, q - 4, id, 'gross'); t(m, q + 40, zahl(w)); if (id !== 'F') b.append(svg('path', { d: `M${x} ${y || h === B ? y + h : 0}h${w}`, class: 'kante' })); const s = svg('text', { x: 0, y: 0, 'text-anchor': 'middle', transform: `translate(${x + w - 8} ${q}) rotate(-90)` }, zahl(h)); b.append(s); }
    else if (w > 200) t(m, B - 14, `${id}: ${zahl(w)}`);
  }
  const halter = p.teile.filter(x => x.t === 'H'); if (halter.length) t(halter[1].x + 26, -14, `${halter.length} × H: ${zahl(halter[0].w)}`);
  if (platte) { // Schnittlinien von links gemessen
    for (const x of new Set(p.teile.map(q => q.x + q.w))) t(Math.min(x, L - 50), -18, zahl(x));
  }
  $(ziel).append(el('figure', null, el('figcaption', p.name), (d => (d.className = 'tabelle', d))(el('div', null, b)), ...(text ? [el('p', text)] : [])));
};
for (const p of cl.platten) plan('#platten', p, ...cl.platte, p.text);
for (const p of cl.stangen) plan('#stangen', p, cl.stange, 60);
$('#cut-druck').onclick = () => { document.body.classList.add('nur-cutlist'); print(); };
addEventListener('afterprint', () => document.body.classList.remove('nur-cutlist'));
for (const k of daten.kaufen) $('#l-kaufen').append(el('li', null, el('strong', (k.anzahl ? k.anzahl + ' × ' : '') + k.name), ...(k.text ? [el('br'), el('span', k.text)] : [])));
for (const w of daten.werkzeug) $('#l-werkzeug').append(el('li', w));
const eintrag = (s, i) => { const li = el('li', null, el('strong', s.titel)); if (i != null) { const k = el('button', 'Im Modell zeigen'); k.onclick = () => { zeigeSchritt(i); $('#modell').scrollIntoView(); }; li.append(k); } li.append(el('p', s.text)); return li; };
$('#l-zuschnitt').append(...daten.zuschnitt.map(s => eintrag(s)));
$('#l-vorher').append(...daten.vorher.map(s => eintrag(s)));
$('#l-schritte').append(...daten.schritte.map((s, i) => eintrag(s, i)));

// ---------- 3D ----------
const gruppe = n => /^(wand|kniestock|decke|sparren|sockel|fussleiste|akustikpanel)/.test(n) ? 'raum' : /^scheibe_/.test(n) ? 'scheiben'
  : /^(boden|schiene|licht|led|netzteil|haube|halter|zwischenboden|duebel|stuetze)/.test(n) ? 'vitrine' : 'sammlung';
const NAMEN = { wand: 'Wand', kniestock: 'Kniestockwand', decke: 'Holzdecke', sparren: 'Sparren', sockel: 'Fußleiste', fussleiste: 'Fußleiste', akustikpanel: 'Akustikpanel', boden: 'Bodenplatte', schiene: 'Alu-Schiene', licht: 'Lichtprofil', led: 'LED-Controller', netzteil: 'Netzteil', haube: 'Technikhaube', halter: 'Halter', scheibe: 'Frontscheibe', zwischenboden: 'Zwischenboden', duebel: 'Dübel', stuetze: 'Stütze', atari: 'Atari 2600', joystick: 'Atari-Joystick', ps1: 'PlayStation', ps2: 'PlayStation 2', snes: 'SNES', xbox: 'Xbox', n64: 'Nintendo 64', wii: 'Wii', game: 'Game Boy', gamecube: 'GameCube', mega: 'Mega Drive', gamepad: 'Wii U GamePad', fernbedienung: 'Wii-Fernbedienung', nunchuk: 'Nunchuk', modul: 'Game-Boy-Modul' };
const GERAET = { atari: 'Atari 2600', ps1: 'PlayStation', ps2: 'PlayStation 2', snes: 'SNES', xbox_360: 'Xbox 360', 360: 'Xbox 360', xbox: 'Xbox', n64: 'Nintendo 64', wii_u: 'Wii U', wii: 'Wii', mega: 'Mega Drive', cube: 'GameCube', gamecube: 'GameCube', game_boy: 'Game Boy' };
const geraet = n => GERAET[Object.keys(GERAET).sort((a, b) => b.length - a.length).find(k => n.includes(k))];
const name = n => n.startsWith('spiele_') ? 'Spiele ' + geraet(n) : n.startsWith('pad_') ? 'Controller ' + geraet(n) : n === 'xbox_360' ? 'Xbox 360' : n === 'wii_u' ? 'Wii U'
  : NAMEN[n.split('_')[0]] + (/^(scheibe|zwischenboden|sparren)_/.test(n) ? ' ' + n.split('_')[1] : '');

const canvas = $('#bild'), buehne = $('#buehne');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); }
catch { $('#status').textContent = 'Dieser Browser zeigt kein 3D an. Anleitung und Maße stehen weiter unten.'; throw new Error('WebGL fehlt'); }
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.1;
const szene = new THREE.Scene();
const kamera = new THREE.PerspectiveCamera(35, 1, .05, 30), steuerung = new OrbitControls(kamera, canvas);
steuerung.maxDistance = 9; steuerung.minDistance = .3; steuerung.maxPolarAngle = Math.PI * .52;
const himmel = new THREE.HemisphereLight(0xffffff, 0xb9ab98, 2), sonne = new THREE.DirectionalLight(0xffffff, 1.6);
sonne.position.set(-1.5, 2, 4); szene.add(himmel, sonne);
const fussboden = new THREE.Mesh(new THREE.PlaneGeometry(3.58, 1.5), new THREE.MeshStandardMaterial({ color: 0xa8917a, roughness: .9 }));
fussboden.rotation.x = -Math.PI / 2; fussboden.position.set(0, -.002, .5); szene.add(fussboden);

// LED-Band als leuchtender Streifen und mehrere Punktlichter
const leuchtstoff = new THREE.MeshBasicMaterial(), lampen = [];
for (const s of [-1, 1]) {
  const streifen = new THREE.Mesh(new THREE.BoxGeometry(1.75, .003, .003), leuchtstoff);
  streifen.position.set(s * .8805, .027, .2515); streifen.name = 'leuchtstreifen'; szene.add(streifen);
  for (const x of [.25, .66, 1.1, 1.51]) { const l = new THREE.PointLight(0xffffff, .3, 1.6, 1.5); l.position.set(s * x, .06, .235); lampen.push(l); szene.add(l); }
}
const farbe = k => { const t = k / 100, c = x => Math.min(255, Math.max(0, x)) / 255; return new THREE.Color().setRGB(1, c(99.47 * Math.log(t) - 161.12), c(138.52 * Math.log(t - 10) - 305.04), THREE.SRGBColorSpace); };

const teile = new Map(), glas = new THREE.MeshStandardMaterial({ color: 0xcfe6ea, transparent: true, opacity: .13, roughness: .05, depthWrite: false, side: THREE.DoubleSide });
const kante = new THREE.LineBasicMaterial({ color: 0x1c1a17, transparent: true, opacity: .22 }), glaskante = new THREE.LineBasicMaterial({ color: 0x3f7f8a, transparent: true, opacity: .75 });
const gltf = await new GLTFLoader().loadAsync('modell.glb').catch(() => { $('#status').textContent = 'Das Modell konnte nicht geladen werden. Bitte Seite neu laden.'; throw new Error('Modell fehlt'); });
const knoten = gltf.scene.getObjectByName('vitrine').children.slice(), linien = new Map();
for (const k of knoten) {
  const n = k.name, durchsichtig = /^(scheibe|zwischenboden)_/.test(n), netze = [];
  k.traverse(o => o.isMesh && netze.push(o));
  for (const m of netze) {
    if (durchsichtig) { m.material = glas; m.renderOrder = 2; }
    if (!linien.has(m.geometry)) linien.set(m.geometry, new THREE.EdgesGeometry(m.geometry, 35));
    const l = new THREE.LineSegments(linien.get(m.geometry), durchsichtig ? glaskante : kante); l.raycast = () => {}; m.add(l);
  }
  teile.set(n, { k, netze, gruppe: gruppe(n) });
}
szene.add(gltf.scene); $('#status').remove();

let schritt = null, gewaehlt = null; // schritt null: alles aufgebaut
const an = Object.fromEntries($$('[data-gruppe]').map(i => [i.dataset.gruppe, i.checked]));
const reihenfolge = new Map(); daten.schritte.forEach((s, i) => s.teile.forEach(t => reihenfolge.set(t, i)));
const male = () => { neu = true; };
let neu = true;
function aktualisiere() {
  // Von oben gesehen würden Decke und Sparren die Vitrine verdecken
  const vonOben = steuerung.getPolarAngle() < 1.05;
  for (const [n, t] of teile) {
    const da = schritt === null || (reihenfolge.get(n) ?? 0) <= schritt;
    t.k.visible = da && an[t.gruppe] !== false && !(vonOben && /^(decke|sparren)/.test(n));
  }
  const strom = $('#licht').checked && (schritt === null || schritt >= 7), f = farbe(+$('#kelvin').value);
  lampen.forEach(l => { l.visible = strom; l.color.copy(f); }); leuchtstoff.color.copy(strom ? f : new THREE.Color(.75, .73, .68));
  szene.traverse(o => { if (o.name === 'leuchtstreifen') o.visible = schritt === null || schritt >= 3; });
  himmel.intensity = strom ? 1.5 : 2.4; sonne.intensity = strom ? .8 : 1.5;
  szene.background = new THREE.Color(strom ? 0xb9b3a9 : 0xd9d5cd); fussboden.visible = an.raum;
  $('#kelvinwert').textContent = $('#kelvin').value + ' K';
  $('#schrittname').textContent = schritt === null ? 'Fertig aufgebaut' : `${schritt + 1} von ${daten.schritte.length}: ${daten.schritte[schritt].titel}`;
  $('#weiter').disabled = schritt === null; $('#zurueck').disabled = schritt === 0; $('#fertig').disabled = schritt === null;
  male();
}
function markiere(liste) {
  for (const { netze } of teile.values()) for (const m of netze) if (m.userData.alt) { m.material = m.userData.alt; delete m.userData.alt; }
  for (const n of liste) for (const m of teile.get(n)?.netze ?? []) { m.userData.alt = m.material; m.material = m.material.clone(); m.material.emissive.set(0xc8641e); m.material.emissiveIntensity = .8; if (m.material.transparent) m.material.opacity = .35; }
}
function zeigeSchritt(i) {
  schritt = i; gewaehlt = null; $('#teil').hidden = true;
  if (i !== null) for (const g of $$('[data-gruppe]')) { g.checked = true; an[g.dataset.gruppe] = true; }
  markiere(i ? daten.schritte[i].teile : []); aktualisiere();
}
const BLICK = { vorn: [0, .62, 4.5], schraeg: [-2.5, 1.05, 3.3], oben: [0, 4, 1.9], seite: [-4.2, .8, 1.5] };
function blicke(b) {
  const p = new THREE.Vector3(...BLICK[b]), eng = Math.max(1, 1.75 / kamera.aspect);
  steuerung.target.set(0, .36, 0); steuerung.maxDistance = 9 * eng;
  kamera.position.copy(steuerung.target).add(p.sub(steuerung.target).multiplyScalar(eng)); steuerung.update(); aktualisiere();
}
$$('[data-blick]').forEach(b => b.onclick = () => blicke(b.dataset.blick));
$$('[data-gruppe]').forEach(i => i.onchange = () => { an[i.dataset.gruppe] = i.checked; aktualisiere(); });
$('#licht').onchange = $('#kelvin').oninput = aktualisiere;
$('#zurueck').onclick = () => zeigeSchritt(schritt === null ? daten.schritte.length - 1 : schritt - 1);
$('#weiter').onclick = () => zeigeSchritt(schritt + 1 < daten.schritte.length ? schritt + 1 : null);
$('#fertig').onclick = () => zeigeSchritt(null);

let start;
canvas.addEventListener('pointerdown', e => start = [e.clientX, e.clientY]);
canvas.addEventListener('pointerup', e => {
  if (!start || e.button || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 6) return;
  const r = canvas.getBoundingClientRect(), strahl = new THREE.Raycaster();
  strahl.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), kamera);
  const netze = [...teile].filter(([, t]) => t.k.visible).flatMap(([n, t]) => t.netze.map(m => (m.userData.teil = n, m)));
  const treffer = strahl.intersectObjects(netze, false).map(t => t.object.userData.teil);
  const n = treffer.find(t => !t.startsWith('scheibe_')) ?? treffer[0]; // durch die Scheibe hindurch wählen
  const ziel = n && gruppe(n) === 'raum' && treffer[0].startsWith('scheibe_') ? treffer[0] : n;
  gewaehlt = ziel === gewaehlt ? null : ziel ?? null;
  markiere(gewaehlt ? [gewaehlt] : []); $('#teil').hidden = !gewaehlt;
  if (gewaehlt) $('#teil').textContent = gruppe(gewaehlt) === 'raum' ? name(gewaehlt) : `${name(gewaehlt)}: ${mal(daten.box[gewaehlt])} (B × T × H)`;
  male();
});
steuerung.addEventListener('change', aktualisiere);
let blick = false;
new ResizeObserver(() => {
  const { clientWidth: b, clientHeight: h } = buehne; if (!b || !h) return;
  renderer.setSize(b, h, false); kamera.aspect = b / h; kamera.updateProjectionMatrix();
  if (!blick) { blick = true; blicke('vorn'); } male();
}).observe(buehne);
renderer.setAnimationLoop(() => { if (neu) { neu = false; renderer.render(szene, kamera); } });

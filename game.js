'use strict';
{
/* ============================================================
   FOURFOLD DUEL
   1 data (elements, spells)   2 scene   3 effects   4 actors
   5 spells in the world       6 bot     7 match     8 online
   9 input                    10 hud/menu           11 loop
   To add a spell: add a row to SPELLS (and a look in LOOK).
   Online rule: each player decides the damage done to themselves.
   ============================================================ */
const $ = id => document.getElementById(id), T = window.THREE;
if (!T) { $('lead').textContent = 'The 3D library could not load. Check your connection and reload the page.'; throw new Error('three.js missing'); }
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const coarse = matchMedia('(pointer:coarse)').matches;

/* ---------- 1. data ---------- */
const ELS = ['W', 'F', 'A', 'R'];
const EL = {
  W: { n: 'Water', key: 'Q', c: 0x4dbdff, perk: 'mana regen', d: 'M12 2C8 8 5 11.500 5 15.500a7 7 0 0 0 14 0C19 11.500 16 8 12 2z' },
  F: { n: 'Fire', key: 'E', c: 0xff7a3c, perk: 'burn damage', d: 'M13 1c1 5 6 7 6 13a7 7 0 0 1-14 1c0-3 1.500-5 3-6 0 2 .8 3 2 3.500C9.500 8 10 4 13 1z' },
  A: { n: 'Wind', key: 'R', c: 0xbff3d6, perk: 'move speed', d: 'M2 8h11a2.500 2.500 0 1 0-2.500-2.500h-2.200A4.700 4.700 0 1 1 13 10.200H2zM2 12h16a3.600 3.600 0 1 1-3.600 3.600h2.200A1.400 1.400 0 1 0 18 14.200H2zM2 16h8a3 3 0 1 1-3 3h2.200a.8.8 0 1 0 .8-.8H2z' },
  R: { n: 'Rock', key: 'F', c: 0xd3a273, perk: 'armor', d: 'M7 3l8-1 6 7-2 10-9 3-8-6 1-8z' }
};
const icon = e => `<svg viewBox="0 0 24 24" aria-hidden="true" style="--k:var(--${e})"><path d="${EL[e].d}"/></svg>`;
/* sp speed, g gravity, r size, dmg damage, push knockback, burn [dps, s], slow [factor, s] */
const SPELLS = {
  W:  { n: 'Water jet', cost: 10, cd: .4, sp: 32, g: 3, r: .35, dmg: 12, push: 13, wet: 3, t: 'Pushes and soaks. The next fire hit bursts into steam.' },
  F:  { n: 'Firebolt', cost: 13, cd: .45, sp: 25, g: 5, r: .35, dmg: 13, push: 2, burn: [4, 3], t: 'Sets the target burning.' },
  A:  { n: 'Gust', cost: 12, cd: .5, sp: 38, g: 0, r: .9, life: .55, dmg: 5, push: 28, t: 'Short range, huge knockback. Blows steam back.' },
  R:  { n: 'Stone shot', cost: 16, cd: .7, sp: 24, g: 9, r: .45, dmg: 22, push: 6, melt: 6, t: 'Slow, heavy, chips armor.' },
  WW: { n: 'Healing spring', cost: 38, cd: .9, self: 1, t: 'Heals 26 and stops burning. Weaker each time this round.' },
  FF: { n: 'Fireball', cost: 32, cd: .9, sp: 19, g: 6, r: .6, dmg: 26, blast: 4, push: 18, burn: [4, 2.5], t: 'Slow arc, wide explosion.' },
  AA: { n: 'Updraft', cost: 18, cd: .5, self: 1, t: 'Launch high, then glide.' },
  RR: { n: 'Stone wall', cost: 16, cd: .6, wall: 1, t: 'Cover that stops shots. Steam ignores it.' },
  FW: { n: 'Evaporation', cost: 24, cd: .8, cloud: 1, t: 'Steam that goes through armor and walls.' },
  FR: { n: 'Lava', cost: 28, cd: .9, sp: 17, g: 12, r: .55, dmg: 10, blast: 2.6, pool: 'lava', push: 3, melt: 22, t: 'Melts armor, leaves a burning pool. Water turns it to steam.' },
  AF: { n: 'Fire lance', cost: 28, cd: .7, sp: 62, g: 0, r: .3, dmg: 14, push: 5, burn: [4, 2], t: 'Wind-driven fire: dead straight, very fast.' },
  AW: { n: 'Ice shards', cost: 22, cd: .6, sp: 40, g: 1, r: .25, n3: 3, spread: .045, dmg: 6, push: 1, slow: [.5, 2.2], t: 'Three shards that slow the target.' },
  RW: { n: 'Mud', cost: 18, cd: .7, sp: 18, g: 12, r: .5, dmg: 12, blast: 2.6, pool: 'mud', slow: [.45, 1.5], t: 'Sticky pool: slow, no jumping or dashing.' },
  AR: { n: 'Scattershot', cost: 24, cd: .8, sp: 34, g: 5, r: .22, n3: 8, spread: .1, life: .6, dmg: 5, push: 2.5, melt: 2, t: 'Close-range burst of rock splinters.' }
};
const LOOK = { W: [0x4dbdff, 'jet'], F: [0xff7a2a, 'flame'], A: [0xd8fff0, 'gust'], R: [0x8f7257, 'rock'], FF: [0xff5a14, 'ball'], FR: [0xff4a10, 'rock'], AF: [0xff8a2a, 'lance'], AW: [0x9fe0ff, 'shard'], RW: [0x4a3018, 'ball'], AR: [0xa07c58, 'chip'] }; // [particle colour, shape]; materials are in FX
const mix = a => [...a].sort().join('');
/* Weapons. A key is  s0..s2 (sword swing in the combo)  or  b0..b9 (how far the bow was drawn), then 0-2 elements: 's1F', 'b9AF'.
   One element enchants the weapon, two different ones do both, the same one twice is a special move. 'v' keys are waves thrown by a sword. */
const TOLL = .72; // all damage is scaled by this: lower means longer rounds
const DRAW = 1.05; // seconds to draw the bow fully
const CLASS = {
  mage: { n: 'Mage', sp: 1, ar: 0, t: 'Fourteen spells for every distance.' },
  sword: { n: 'Swordsman', sp: 1.17, ar: 60, t: 'Fast and armored, with a shield. Has to get close.' },
  bow: { n: 'Bowman', sp: 1.06, ar: -10, t: 'Deadly from far away, weak up close.' }
};
const TWICE = {
  sF: { n: 'Fire ring', cost: 28, ring: 4.6, dmg: 17, push: 13, burn: [4, 3], t: 'Flames burst out all around you.' },
  sW: { n: 'Frost ring', cost: 24, ring: 5.2, dmg: 9, push: 0, slow: [.45, 2.6], t: 'Freezes the ground: they cannot run.' },
  sA: { n: 'Leap strike', cost: 18, leap: 1, dmg: 17, push: 9, t: 'Jump at them, sword first.' },
  sR: { n: 'Earthquake', cost: 24, wave: 'vRR', dmg: 13, push: 6, melt: 14, t: 'A wave of stone runs along the ground.' },
  bF: { n: 'Explosive arrow', cost: 28, blast: 3.4, push: 13, burn: [4, 2.5], t: 'Blows up where it lands.' },
  bW: { n: 'Frost arrow', cost: 20, slow: [.45, 2.6], t: 'Freezes: they can hardly run.' },
  bA: { n: 'Arrow fan', cost: 22, n3: 3, spread: .07, k: .55, t: 'Three arrows at once.' },
  bR: { n: 'Piercing arrow', cost: 24, pierce: 1, k: .8, t: 'Goes straight through armor.' }
};
const TOUCH = { // what one element does to a blade or an arrow
  W: { s: 'Tide blade', b: 'Water arrow', cost: 5, t: 'Pushes and soaks: fire hits a soaked target harder.', f: q => { q.wet = 3; q.push += 5; } },
  F: { s: 'Flame blade', b: 'Fire arrow', cost: 6, t: 'Sets them burning.', f: (q, w) => { q.burn = w === 'b' ? [3, 2.5] : [4, 3]; } },
  A: { s: 'Wind blade', b: 'Wind arrow', cost: 6, t: { s: 'Every swing also throws a gust.', b: 'Dead straight and faster.' }, f: (q, w) => { q.push += 2; if (w === 'b') { q.g = 0; q.sp *= 1.3; } else q.wave = 1; } },
  R: { s: 'Stone blade', b: 'Stone arrow', cost: 7, t: 'Heavy: breaks armor.', f: q => { q.melt = (q.melt || 0) + 11; q.dmg *= 1.1; } }
};
const els = key => key.replace(/[^WFAR]/g, ''), made = {};
function spell(key) {
  if (Object.prototype.hasOwnProperty.call(SPELLS, key)) return SPELLS[key]; if (made[key]) return made[key]; const m = /^(s[0-2]|b\d|v)([WFAR]{0,2})$/.exec(key); if (!m) return;
  const w = key[0], n = +key[1] || 0, e = m[2], c = n / 9; let q;
  if (w === 's') q = { n: 'Sword', melee: 1, cost: 0, cd: [.42, .42, .68][n], reach: 3.1, dmg: [14, 14, 23][n], push: [4, 4, 13][n], t: 'Three swings, the third hits hardest.' };
  if (w === 'b') q = { n: 'Arrow', cost: 0, cd: .3, sp: 30 + 40 * c, g: 9 - 5 * c, r: .32, dmg: 4 + 11 * c, push: 3 + 7 * c, t: 'Hold to draw, release to shoot.' };
  if (w === 'v') q = e === 'RR' ? { n: '', sp: 21, g: 0, r: 1, life: .75, dmg: 15, push: 6, melt: 14 } : { n: '', sp: 26, g: 0, r: .8, life: .36, dmg: 6, push: 11 };
  if (w !== 'v' && e.length === 2 && e[0] === e[1]) { const x = TWICE[w + e[0]]; Object.assign(q, x, w === 'b' ? { dmg: q.dmg * (x.k || 1), push: x.push || q.push } : { cd: .75 }); }
  else if (e !== 'RR') { const names = []; for (const x of e) { TOUCH[x].f(q, w); q.cost += w === 'v' ? 0 : TOUCH[x].cost + (w === 'b' ? 4 : 0); names.push(TOUCH[x]); } if (names.length && w !== 'v') { const wn = w === 's' ? 's' : 'b'; q.n = names.length > 1 ? EL[e[0]].n + ' and ' + EL[e[1]].n.toLowerCase() + (w === 's' ? ' blade' : ' arrow') : names[0][wn]; q.t = names.length > 1 ? 'Both effects in one.' : names[0].t[wn] || names[0].t; } }
  return made[key] = q;
}
const looks = key => LOOK[key] || [els(key) ? EL[els(key)[0]].c : 0xf0dcb0, key[0] === 'b' ? 'arrow' : 'wave'];
const power = (b, key) => { key = els(key); if (!key) return 1; let s = 0; for (const e of key) s += b[ELS.indexOf(e)]; return .86 + .12 * s / key.length; };
const PTS = 6, WIN = 5, SPAWN = 22, R_ISLE = 38;

/* The island breaks up from the rim inwards. It is cut into bands, each band into chunks; a chunk shakes and glows for WARN seconds
   and then falls with everything on it. Which chunk goes when comes from its place alone, so both players see the same thing. */
const WARN = 3, BANDS = [{ r0: 31.5, r1: 38, n: 36, at: 15 }, { r0: 25.2, r1: 31.5, n: 30, at: 22 }, { r0: 18.9, r1: 25.2, n: 24, at: 29 }, { r0: 14.7, r1: 18.9, n: 20, at: 36 }];
const PIT = 9, WALL = 5; // depth of the tunnels under the sand, height of the wall round it
const crowd = { value: 0 }; // 0 calm .. 1 roaring; the stands read it
const quake = { value: 0 }; // seconds since the round began
const CHUNKS = BANDS.map((b, j) => Array.from({ length: b.n }, (_, i) => { const h = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453, seed = h - Math.floor(h), a = (i + .5) / b.n * 6.283185, m = (b.r0 + b.r1) / 2; return { at: b.at + seed * 1.1, seed, x: Math.cos(a) * m, z: Math.sin(a) * m }; }));
function chunkAt(x, z) { const d = Math.hypot(x, z); for (let j = 0; j < 4; j++) { const b = BANDS[j]; if (d >= b.r0 && d < b.r1 + 1) { let a = Math.atan2(z, x) / 6.283185; if (a < 0) a += 1; return CHUNKS[j][Math.min(b.n - 1, a * b.n | 0)]; } } return null; }
let W = null; // the dungeon, while we are in it (see dungeon.js). null means the arena
const ground = (x, z) => { if (W) return W.ground(x, z); if (Math.hypot(x, z) >= R_ISLE) return false; const c = chunkAt(x, z); return !c || quake.value < c.at; };
const safeR = () => { for (const b of BANDS) if (quake.value < b.at - WARN) return b.r1; return BANDS[3].r0; }; // radius that is neither gone nor about to go

/* ---------- 2. scene ---------- */
const canvas = $('c');
let ren; try { ren = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (e) {
  $('lead').textContent = 'This browser cannot show 3D graphics. Open the game in Chrome or Edge on a computer, and check that "Use graphics acceleration" is on in the browser settings.'; for (const b of document.querySelectorAll('#wrap button')) b.disabled = true; throw e;
}
let pr = Math.min(devicePixelRatio || 1, 1.25);
ren.outputEncoding = T.sRGBEncoding; ren.toneMapping = T.ACESFilmicToneMapping; ren.toneMappingExposure = .95;
ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFShadowMap;
const scene = new T.Scene(); scene.fog = new T.Fog(0xe59a72, 40, 230);
const cam = new T.PerspectiveCamera(62, 1, .1, 600); cam.rotation.order = 'YXZ';
const resize = () => { ren.setPixelRatio(pr); ren.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();
const lin = c => new T.Color(c).convertSRGBToLinear(); // hex colours are sRGB, lighting is linear
const SUN = V(-34, 25, -26).normalize(), TONE0 = { W: 0x35a8ff, F: 0xff5a1a, A: 0x7dffc4, R: 0xffa52e };
const ease = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
scene.add(new T.HemisphereLight(lin(0x9cc4e0), lin(0xb8866a), 1.05));
const sun = new T.DirectionalLight(lin(0xffc08a), 2.7); sun.position.copy(SUN).multiplyScalar(55); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -39, right: 39, top: 29, bottom: -23, near: 5, far: 110 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .04;
scene.add(sun);

/* textures, all painted once on a canvas */
const paint = (w, h, draw, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new T.CanvasTexture(c); if (srgb) t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; };
const stoneTex = paint(512, 512, g => { // light grey grain, chips and cracks; multiplied by vertex colours
  g.fillStyle = '#d9d9d9'; g.fillRect(0, 0, 512, 512);
  const tile = (x, y, f) => { for (const a of [0, -512, 512]) for (const b of [0, -512, 512]) { g.save(); g.translate(x + a, y + b); f(); g.restore(); } };
  for (let i = 0; i < 130; i++) { const r = rnd(20, 80), v = Math.random() < .5 ? '0,0,0' : '255,255,255', gr = g.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, `rgba(${v},.09)`); gr.addColorStop(1, `rgba(${v},0)`); g.fillStyle = gr; tile(rnd(512), rnd(512), () => g.fillRect(-r, -r, 2 * r, 2 * r)); }
  for (let i = 0; i < 9000; i++) { g.fillStyle = i & 1 ? '#0002' : '#fff3'; g.fillRect(rnd(512), rnd(512), rnd(1, 3), rnd(1, 3)); }
  for (let i = 0; i < 14; i++) { const pts = [[0, 0]]; let a = rnd(6.283); for (let k = 0; k < 9; k++) { a += rnd(-.7, .7); const p = pts[k]; pts.push([p[0] + Math.cos(a) * 14, p[1] + Math.sin(a) * 14]); }
    tile(rnd(512), rnd(512), () => { for (const [o, s] of [[1.5, '#fff5'], [0, '#0007']]) { g.strokeStyle = s; g.lineWidth = 1.6; g.beginPath(); pts.forEach(p => g.lineTo(p[0] + o, p[1] + o)); g.stroke(); } }); }
}); stoneTex.wrapS = stoneTex.wrapT = T.RepeatWrapping;
const softTex = paint(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.35, '#ffffffaa'); r.addColorStop(1, '#fff0'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }, false);
const puffTex = paint(128, 128, g => { // lumpy, for smoke, steam and clouds
  for (let i = 0; i < 26; i++) { const a = rnd(6.283), d = rnd(30), r = rnd(16, 32), x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, '#ffffff66'); q.addColorStop(1, '#fff0'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }
}, false);

const mat = (c, o = {}) => new T.MeshStandardMaterial({ color: lin(c), roughness: .9, flatShading: true, ...o });
const add = (g, m, x = 0, y = 0, z = 0, par = scene) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; par.add(o); return o; };
/* Kit: collects many small coloured shapes and bakes them into ONE mesh (one draw call).
   Faces get flat normals, box-projected uvs for stoneTex, a little colour jitter and darker feet (ao). */
class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.k = []; this.at = null; }
  on(x, z) { const c = chunkAt(x, z); this.at = c ? [c.at, c.seed, c.x, c.z] : [0, 0, 0, 0]; return this; } // what follows stands on the chunk at x, z
  put(geo, hex, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, ao = 0, jit = .05, par } = {}) {
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)).setPosition(x, y, z); if (par) m.premultiply(par);
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, col = lin(hex), v = [V(), V(), V()], n = V(), e = V(), k = 1 / 2.6;
    for (let i = 0; i < P.count; i += 3) {
      v.forEach((q, j) => q.fromBufferAttribute(P, i + j).applyMatrix4(m)); n.subVectors(v[1], v[0]).cross(e.subVectors(v[2], v[0])); if (n.lengthSq() < 1e-12) continue; n.normalize();
      const f = 1 + rnd(-jit, jit), ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
      for (const q of v) { const s = f * (1 - ao * clamp(1 - q.y / 1.6, 0, 1)); this.p.push(q.x, q.y, q.z); this.n.push(n.x, n.y, n.z); if (this.at) this.k.push(...this.at); this.c.push(col.r * s, col.g * s, col.b * s); ay > ax && ay > az ? this.u.push(q.x * k, q.z * k) : ax > az ? this.u.push(q.z * k, q.y * k) : this.u.push(q.x * k, q.y * k); }
    }
    geo.dispose(); if (g !== geo) g.dispose(); return this;
  }
  geo() { const g = new T.BufferGeometry(); [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['uv', this.u, 2], ...(this.k.length ? [['ck', this.k, 4]] : [])].forEach(([k, a, n]) => g.setAttribute(k, new T.Float32BufferAttribute(a, n))); return g; }
}
const FALL = `if(ck.x>0.){float q=qt-ck.x;vWarn=smoothstep(-WARN,-WARN+.5,q)*step(q,0.);
    if(q>0.){q=min(q,1.09+ck.y*.045);vec2 d=vec2(cos(ck.y*40.),sin(ck.y*40.));PLACE.y+=(dot(PLACE.xz-ck.zw,d)*.32-1.5)*q-5.5*q*q;}
    else if(q>-WARN)PLACE.y+=sin(qt*46.+ck.y*90.)*.045*(1.+q/WARN);}`.replace(/WARN(?=[,+)])/g, WARN + '.');
const falls = (m, tint = true, glowing = 'totalEmissiveRadiance+=vWarn*vec3(.42,.05,.004)*(.62+.38*sin(qt*9.));') => { // ck = when this vertex's chunk falls (0 = never), its seed, its middle
  const old = m.onBeforeCompile; m.onBeforeCompile = sh => { old?.call(m, sh); sh.uniforms.qt = quake;
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute vec4 ck;uniform float qt;varying float vWarn,vDeep;void main() {vWarn=0.;').replace('#include <project_vertex>', '#ifdef USE_INSTANCING\n' + FALL.replace(/PLACE\.xz/g, '(instanceMatrix*vec4(0.,0.,0.,1.)).xz').replace(/PLACE/g, 'transformed') + '\n#else\n' + FALL.replace(/PLACE/g, 'transformed') + '\n#endif\nvDeep=clamp((-.7-transformed.y)/5.5,0.,1.);\n#include <project_vertex>');
    if (tint) sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float qt;varying float vWarn,vDeep;void main() {').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=mix(vec3(1.),vec3(.2,.13,.11),vDeep);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + glowing); }; // little daylight reaches the pit
  m.customProgramCacheKey = () => 'falls' + tint + m.uuid; return m; };
const stoneMat = falls(mat(0xffffff, { map: stoneTex, vertexColors: true })), stoneShadow = falls(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }), false);

{ // sky
  scene.add(new T.Mesh(new T.SphereGeometry(400, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: V(-34, 13.5, -26).normalize() } },
    vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 sun;
      void main(){
        vec3 n=normalize(d);float h=n.y,s=max(dot(n,sun),0.);
        vec3 c=mix(vec3(.93,.55,.38),vec3(.72,.45,.47),smoothstep(-.02,.2,h));
        c=mix(c,vec3(.30,.40,.52),smoothstep(.12,.42,h));c=mix(c,vec3(.07,.18,.31),smoothstep(.35,.95,h));
        c=mix(c,vec3(.62,.36,.36),smoothstep(0.,-.5,h));
        float band=sin(n.x*5.+h*38.+sin(n.z*7.)*1.4)*sin(n.z*4.-h*21.);          // thin high clouds
        c=mix(c,vec3(1.,.66,.47),smoothstep(.35,1.,band)*smoothstep(.05,.16,h)*smoothstep(.55,.2,h)*.38);
        c=mix(c,vec3(1.,.74,.42),pow(s,7.)*.55);c+=vec3(1.,.72,.36)*pow(s,60.)*.35+vec3(1.,.9,.7)*smoothstep(.9988,.9994,s);
        gl_FragColor=vec4(c,1.);}` })));
}
const clouds = [];

/* ---------- the Colosseum ----------
   One mesh each: sand floor, the blocks under it, props and arena wall (they cast shadows), everything that never moves (stands, pit), crowd, flames. */
const RIM = Math.atan2(SUN.z, SUN.x); // the upper storeys are broken on this side, so the low sun shines in over the ruin
const offRim = a => Math.abs(Math.atan2(Math.sin(a - RIM), Math.cos(a - RIM))); // 0 at the breach .. PI opposite
const sunny = a => .52 + .48 * ease(.5, 2.1, offRim(a)); // the stands under the sun are in shade; painted in, because they cast no real shadow
const SEATS = [{ r: 40.3, y: 5.3, n: 8 }, { r: 50.2, y: 12.2, n: 7 }], STEP = [1.02, .58]; // two tiers: first row, number of rows; depth and height of a row
const AISLES = 16, inAisle = (a, r) => { const w = Math.PI * 2 / AISLES, d = ((a % w) + w) % w; return Math.min(d, w - d) * r < .85; };
const FLAMES = []; // [x, y, z, size, colour, glow only]
const obst = []; // cylinders: x, z, r, h
{
  const S = 2048, C = S / 2, k = C / R_ISLE, blots = []; // blots: soft dark contact shadows painted on the floor
  const kit = new Kit(), still = new Kit(), marble = 0xbdaa8e, stone = 0xa18a6b, dark = 0x78624b, wood = 0x8e6239, wood2 = 0x6b4728, iron = 0x2b2622, gold = 0xd2a047, CRIM = 0x8c2030, BLUE = 0x1f5f78, SAIL = 0xd8c39a;
  const boxy = (w, h, d, n = 1) => new T.BoxGeometry(w, h, d, 1, n, 1), cyl = (a, b, h, n = 8, open = false) => new T.CylinderGeometry(a, b, h, n, 1, open), TAU = Math.PI * 2;
  /* a band of quads round the middle from (r0,y0) up or out to (r1,y1), seen from inside and above; out = seen from outside */
  const ring = (K, r0, y0, r1, y1, n, hex, { out = false, shade = () => 1, a0 = 0, a1 = TAU, jit = .05, skip } = {}) => {
    for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n; if (skip && skip((a + b) / 2)) continue; const p = (t, r, y) => [Math.cos(t) * r, y, Math.sin(t) * r], A = p(a, r0, y0), B = p(b, r0, y0), D = p(b, r1, y1), E = p(a, r1, y1), g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute((out ? [B, A, E, B, E, D] : [A, B, D, A, D, E]).flat(), 3)); K.put(g, new T.Color(hex).multiplyScalar(shade((a + b) / 2) * (1 + rnd(-jit, jit))).getHex(), 0, 0, 0, { jit: 0 }); } };
  const facing = (a, r, y = 0) => new T.Matrix4().makeRotationY(-a - Math.PI / 2).setPosition(Math.cos(a) * r, y, Math.sin(a) * r); // local +z looks at the middle of the arena, x runs along the wall

  /* ----- cover: everything is placed twice, turned by 180 degrees, so both sides are equal. Spawns are (0,0,+-22). ----- */
  const twice = (x, z, f) => { f(x, z, 1); f(-x, -z, -1); };
  const column = (x, z, h) => { blots.push([x, z, 2]); kit.on(x, z);
    kit.put(boxy(2, .3, 2), dark, x, .15, z, { ry: x, ao: .3 }).put(cyl(.9, 1, .22, 12), marble, x, .41, z, { ao: .3 }).put(cyl(.8, .86, .14, 12), stone, x, .58, z, { ao: .3 });
    const n = Math.round((h - .9) / .95); for (let i = 0; i < n; i++) { const d = (h - .75) / n; kit.put(cyl(.7 - i * .015, .72 - i * .015, d - .03, 12), i % 3 === 1 ? stone : marble, x + Math.sin(i * 9 + x) * .025, .65 + d * (i + .5), z + Math.cos(i * 7) * .025, { ry: i * .5, ao: .35, jit: .09 }); } // drums
    if (h > 4) kit.put(cyl(1, .68, .4, 8), marble, x, h - .25, z, { ry: .4 }).put(boxy(2, .26, 2), stone, x, h + .03, z, { ry: x }); else kit.put(new T.DodecahedronGeometry(.6), marble, x + .12, h - .1, z, { rx: x }).put(new T.DodecahedronGeometry(.3), stone, x + 1.15, .15, z + .5, { rx: z });
    obst.push({ x, z, r: .95, h: h + .15 }); };
  for (const [x, z, h] of [[7.5, 6.5, 4.6], [-10, 9, 4.6], [14, 2, 4.6], [-5.5, 15.5, 2.6], [9, 17.5, 3], [19.5, 12, 4.6], [23.5, -18, 4.6]]) twice(x, z, (x, z) => column(x, z, h));
  const crate = (x, y, z, s, ry) => { const m = new T.Matrix4().makeRotationY(ry).setPosition(x, y, z); kit.put(boxy(s * .94, s * .94, s * .94), wood, 0, s / 2, 0, { par: m, ao: .25, jit: .1 }); for (const e of [-1, 1]) for (const f of [-1, 1]) kit.put(boxy(.12, s, .12), wood2, e * s * .46, s / 2, f * s * .46, { par: m }).put(boxy(s, .12, .12), wood2, 0, s * (.5 + e * .44), f * s * .46, { par: m }).put(boxy(.12, .12, s), wood2, f * s * .46, s * (.5 + e * .44), 0, { par: m }); };
  for (const [x, z] of [[12.5, 12], [-27, 8]]) twice(x, z, (x, z, s) => { kit.on(x, z); blots.push([x, z, 2.1]); crate(x - .3 * s, 0, z - .2 * s, 1.3, .3); crate(x + .85 * s, 0, z + .55 * s, .8, .9); kit.put(cyl(.3, .3, .8, 9), wood, x - .2 * s, .4, z + .95 * s, { ao: .3 }).put(cyl(.33, .33, .08, 9), iron, x - .2 * s, .55, z + .95 * s); obst.push({ x, z, r: 1.15, h: 1.32 }); });
  twice(-7, 2, (x, z, s) => { kit.on(x, z); blots.push([x, z, 2.1]); kit.put(boxy(1.9, .72, 1.5), stone, x, .36, z, { ry: .3, ao: .4 }).put(boxy(1.5, .6, 1.25), marble, x + .1 * s, 1.03, z, { ry: -.15, ao: .2 }).put(boxy(.7, .45, .6), dark, x - 1.1 * s, .2, z + .7 * s, { ry: 1, rz: .2 }); obst.push({ x, z, r: 1.15, h: 1.35 }); });
  twice(21, 3.5, (x, z, s) => { kit.on(x, z); blots.push([x, z, 2.3]); const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(0, s > 0 ? .6 : .6 + Math.PI, .16)).setPosition(x, .06, z), col = s > 0 ? CRIM : BLUE; // wrecked chariot
    kit.put(boxy(1.3, .12, 1.3), wood2, 0, .5, 0, { par: m }).put(boxy(1.3, .85, .1), col, 0, .92, -.62, { par: m }).put(boxy(1.36, .1, .16), gold, 0, 1.36, -.62, { par: m }).put(boxy(.1, .6, 1.1), col, -.62, .8, -.05, { par: m }).put(boxy(.1, .6, 1.1), col, .62, .8, -.05, { par: m }).put(boxy(.1, .1, 2.2), wood, 0, .42, -1.6, { par: m, rx: -.2 });
    const wheel = (px, py, pz, rx, ry) => { const w = m.clone().multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, 0)).setPosition(px, py, pz)); kit.put(new T.TorusGeometry(.55, .07, 5, 14), wood2, 0, 0, 0, { par: w }).put(new T.DodecahedronGeometry(.13), gold, 0, 0, 0, { par: w }); for (let i = 0; i < 4; i++) kit.put(boxy(.07, 1.06, .05), wood, 0, 0, 0, { rz: i * .785, par: w }); };
    wheel(-.8, .55, .1, 0, Math.PI / 2); wheel(1.25, .12, .55, 1.45, 0); obst.push({ x, z, r: 1.2, h: 1.42 }); });
  for (const [x, z, h] of [[2.05, 3.2, 1.25], [-.95, 13, 1.35], [-14, 17, 1.4]]) twice(x, z, (x, z, s) => { kit.on(x, z); blots.push([x, z, 2.1]); // drums of a fallen column: chest-high, jump on or over
    kit.put(cyl(1.02, 1.05, h * .52, 14), marble, x, h * .26, z, { ao: .45, jit: .1 }).put(cyl(1, 1.02, h * .46, 14), stone, x + .07 * s, h * .76, z, { ry: .3, ao: .2, jit: .1 }).put(cyl(.2, .2, .03, 6), dark, x + .07 * s, h, z).put(new T.DodecahedronGeometry(.32), marble, x + 1.1 * s, .12, z - .6 * s, { ao: .3 }); obst.push({ x, z, r: 1.1, h }); });
  const ruin = (x0, z0, dx, dz, hs, timber) => twice(x0, z0, (x, z, s) => { const ry = Math.atan2(-dz, dx), step = .98, l = Math.hypot(dx, dz); hs.forEach((h, i) => { // broken wall or palisade: one collider per block
    const px = x + dx / l * step * i * s, pz = z + dz / l * step * i * s, n = Math.max(1, Math.round(h / .5)); kit.on(px, pz); blots.push([px, pz, 1.5]); obst.push({ x: px, z: pz, r: .68, h }); const m = new T.Matrix4().makeRotationY(ry).setPosition(px, 0, pz);
    if (timber) { for (let j = 0; j < 3; j++) { const q = h - .3 + (j * 7 + i) % 3 * .08; kit.put(cyl(.17, .18, q, 6), j & 1 ? wood : wood2, (j - 1) * .33, q / 2, 0, { par: m, ao: .35, jit: .1 }).put(cyl(0, .17, .32, 6), 0x9a7348, (j - 1) * .33, q + .16, 0, { par: m }); } if (h > .9) kit.put(boxy(1.02, .16, .12), wood, 0, h * .7, .2, { par: m }).put(boxy(1.02, .16, .12), wood, 0, h * .3, .2, { par: m }).put(boxy(1.02, .16, .12), wood, 0, h * .7, -.2, { par: m }).put(boxy(1.02, .16, .12), wood, 0, h * .3, -.2, { par: m }); if (i % 2 === 0) kit.put(boxy(.12, h * .9, .12), wood2, 0, h * .4, .55, { par: m, rx: -.5 }).put(boxy(.12, h * .9, .12), wood2, 0, h * .4, -.55, { par: m, rx: .5 }); }
    else for (let j = 0; j < n; j++) kit.put(boxy(step * (j === n - 1 ? .96 : 1.02), h / n - .035, 1.12 + (i + j) % 3 * .05), [marble, stone, 0xb79f80][(i * 2 + j) % 3], px, h / n * (j + .5), pz, { ry, ao: .4, jit: .06 }); }); });
  ruin(5, 11, 1, 0, [2.7, 2.7, 2.1, 1.2]); ruin(-13.5, 2.5, 0, 1, [2.9, 2.9, 2.2, 1.4, .8], true); ruin(18, -9, 1, -1, [1.2, 2.2, 2.9, 2.9]);
  for (let i = 0; i < 44; i++) { const a = rnd(TAU), d = rnd(15, 36), s = rnd(.06, .17); kit.on(Math.cos(a) * d, Math.sin(a) * d).put(new T.TetrahedronGeometry(s * 1.4), i % 3 ? dark : marble, Math.cos(a) * d, s * .3, Math.sin(a) * d, { rx: i, jit: .1 }); } // chips of stone

  /* ----- arena wall: never falls ----- */
  kit.at = [0, 0, 0, 0];
  for (let j = 0; j < 4; j++) ring(kit, 38, [0, .5, 1.75, 3.05][j], 38, [.5, 1.75, 3.05, 4.4][j], [72, 60, 66, 60][j], [dark, stone, marble, stone][j], { jit: .1, a0: j * .02, a1: TAU + j * .02 });
  ring(kit, 38, 4.4, 37.8, 4.4, 72, dark); ring(kit, 37.8, 4.4, 37.8, 5, 72, marble); ring(kit, 37.8, 5, 38.6, 5, 72, marble);
  const gate = (a, w, h, col) => { const par = facing(a, 37.97), arch = r => { const p = new T.Shape(); p.moveTo(-r, 0); p.lineTo(-r, h - r); p.absarc(0, h - r, r, Math.PI, 0, true); p.lineTo(r, 0); return p; }; const outer = arch(w / 2 + .45); outer.holes.push(arch(w / 2));
    kit.put(new T.ExtrudeGeometry(outer, { depth: .28, bevelEnabled: false, curveSegments: 6 }), marble, 0, 0, 0, { par, ao: .3 }).put(new T.ShapeGeometry(arch(w / 2), 6), 0x0d0908, 0, 0, .05, { par, jit: 0 }).put(boxy(.6, .7, .4), gold, 0, h + .2, .2, { par });
    for (let x = -w / 2 + .3; x < w / 2; x += .42) { const top = h - w / 2 + Math.sqrt(Math.max(0, w * w / 4 - x * x)); kit.put(boxy(.07, top, .07), iron, x, top / 2, .13, { par }); } for (let y = .5; y < h - .5; y += .62) kit.put(boxy(w * .98, .07, .06), iron, 0, y, .14, { par });
    for (const s of [-1, 1]) banner(a + s * (w / 2 + 1.35) / 38, col, 1.1); };
  const banner = (a, col, w = 1.5) => { const par = facing(a, 37.7), p = new T.Shape(); p.moveTo(-w / 2, 0); p.lineTo(-w / 2, -2.9); p.lineTo(0, -3.4); p.lineTo(w / 2, -2.9); p.lineTo(w / 2, 0);
    kit.put(new T.ShapeGeometry(p), gold, 0, 4.7, 0, { par, jit: 0 }).put(new T.ShapeGeometry(p).scale(.84, .93, 1), col, 0, 4.68, .03, { par, jit: 0 }).put(new T.OctahedronGeometry(.3).scale(.7, 1.2, .1), gold, 0, 3.1, .05, { par, jit: 0 }).put(boxy(w + .3, .1, .14), wood2, 0, 4.72, .02, { par }); };
  for (const a of [Math.PI / 2, -Math.PI / 2]) gate(a, 3.6, 4, CRIM);
  for (let i = 0; i < 16; i++) { const a = (i + .5) / 16 * TAU; if (offs(a) > .13 && Math.abs(Math.cos(a)) > .25) banner(a, i & 1 ? CRIM : BLUE); }
  function offs(a) { const q = Math.PI / 2, d = (((a - q / 2) % q) + q) % q; return Math.min(d, q - d); } // distance to the nearest statue

  /* four colossal statues over their own small gates; each carries a bowl of its element */
  ELS.forEach((e, i) => { const a = i * Math.PI / 2 + Math.PI / 4, par = facing(a, 39.6, 4.9), col = [0x2c86b8, 0xc2451c, 0x7cc4a0, 0x8a5c34][i], put = (g, c, x, y, z, o = {}) => kit.put(g, c, x, y, z, { par, ...o }), body = 0xcdbfa6;
    gate(a, 2.4, 3.3, col); put(boxy(3.6, 1.1, 2.9), stone, 0, .55, 0); put(boxy(3.9, .25, 3.2), marble, 0, 1.2, 0); put(boxy(2.2, .5, .08), col, 0, .6, 1.47, { jit: 0 });
    const robe = new T.LatheGeometry([[1.25, 0], [1.02, 1.3], [.78, 2.9], [.85, 3.6]].map(p => new T.Vector2(...p)), 12), P = robe.attributes.position; for (let j = 0; j < P.count; j++) { const t = Math.atan2(P.getX(j), P.getZ(j)), f = 1 + .07 * Math.sin(t * 9) * (1 - P.getY(j) / 4); P.setXYZ(j, P.getX(j) * f, P.getY(j), P.getZ(j) * f * .8); } put(robe, body, 0, 1.3, 0, { jit: .03 });
    const wide = e === 'R' ? 1.22 : 1; put(cyl(1.05 * wide, .74, 1.5, 10).scale(1, 1, .68), body, 0, 5.4, 0); put(cyl(.4, 1.02 * wide, .35, 10).scale(1, 1, .7), body, 0, 6.3, 0); put(boxy(.42, 3.9, .16), col, .2, 4.35, .7, { rz: .32, jit: .02 }); put(cyl(.84, .8, .26, 10).scale(1, 1, .85), gold, 0, 4.55, 0); // sash and belt
    put(cyl(.24, .3, .4, 8), body, 0, 6.6, 0); put(new T.IcosahedronGeometry(.52, 1).scale(.88, 1.12, .95), body, 0, 7.2, 0, { jit: .02 }); put(boxy(.12, .3, .16), body, 0, 7.15, .52); put(new T.SphereGeometry(.56, 8, 5, 0, TAU, 0, 1.5), stone, 0, 7.32, -.06);
    put(cyl(.23, .27, 1.7, 7), body, -1.35, 6.5, .35, { rz: .62, rx: .3 }); put(cyl(.19, .22, 1.4, 7), body, -1.85, 7.7, .6, { rx: .1 }); put(cyl(.62, .25, .42, 9), gold, -1.85, 8.6, .65); { const p = V(-1.85, 9.3, .65).applyMatrix4(par); FLAMES.push([p.x, p.y, p.z, 2.6, TONE0[e]], [p.x, p.y, p.z, 8, TONE0[e], 1]); } // raised arm with the bowl
    put(cyl(.27, .23, 1.7, 7), body, 1.2 * wide, 5.5, .15, { rz: .2 }); put(cyl(.21, .19, 1.3, 7), body, 1.42 * wide, 4.4, .6, { rx: -.9 });
    if (e === 'W') { put(cyl(.09, .09, 7.6, 6), gold, 1.5, 4.9, 1.1); put(boxy(1.2, .12, .12), gold, 1.5, 8.2, 1.1); for (const x of [-.55, 0, .55]) put(cyl(0, .13, 1.1, 5), gold, 1.5 + x, 8.8, 1.1); }
    if (e === 'F') { for (let j = 0; j < 9; j++) { const t = (j / 8 - .5) * 3.6; put(cyl(0, .1, .9, 4), gold, Math.sin(t) * .8, 7.55 + Math.cos(t) * .8, -.05, { rz: -t }); } put(boxy(.16, 3.6, .3), gold, 1.55, 4, 1.15); put(boxy(.9, .16, .3), gold, 1.55, 5.2, 1.15); }
    if (e === 'A') for (const s of [-1, 1]) for (let j = 0; j < 6; j++) put(boxy(.42, 3.3 - j * .3, .1), j & 1 ? marble : body, s * (1 + j * .42), 6.1 - j * .33 + (j < 3 ? j * .3 : .75), -.75 - j * .05, { rz: -s * (.25 + j * .16) });
    if (e === 'R') { put(new T.DodecahedronGeometry(.42).scale(1, 1.3, .7), stone, 0, 6.75, .35); put(cyl(.11, .11, 4.6, 6), wood2, 1.7, 3.6, 1.1); put(boxy(1.7, .95, .95), dark, 1.7, 1.75, 1.1); } });
  scene.userData.crystals = [];
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; if (offs(a) < .1) continue; const x = Math.cos(a) * 38.35, z = Math.sin(a) * 38.35; kit.put(cyl(.1, .24, .8, 6), iron, x, 5.4, z).put(cyl(.46, .2, .32, 8), 0x8a5a2c, x, 5.95, z); FLAMES.push([x, 6.5, z, 1.35, 0xff8a2a], [x, 6.4, z, 4, 0xff6a1a, 1]); } // braziers
  const props = add(kit.geo(), stoneMat); props.customDepthMaterial = stoneShadow; for (const o of obst) o.c = chunkAt(o.x, o.z);

  /* ----- stands: never move, cast no shadow ----- */
  const sh = { shade: sunny, jit: .06 }; ring(still, 38.6, 4.9, 40.3, 4.9, 72, stone, sh);
  for (const { r, y, n } of SEATS) for (let i = 0; i < n; i++) { const R = r + i * STEP[0], Y = y + i * STEP[1]; ring(still, R, Y - STEP[1], R, Y, 72, i % 3 ? stone : marble, sh); ring(still, R, Y, R + STEP[0], Y, 72, marble, sh); }
  ring(still, 48.46, 9.36, 49, 9.36, 72, stone, sh); ring(still, 49, 9.36, 49, 12, 72, dark, sh); ring(still, 49, 12, 50.2, 12, 72, marble, sh); // walkway wall between the tiers
  ring(still, 57.34, 15.68, 59.2, 15.68, 72, stone, sh);
  for (let i = 0; i < AISLES; i++) { const a = i / AISLES * TAU, f = sunny(a), t = c => new T.Color(c).multiplyScalar(f).getHex(); // stairways and the doors they lead to
    for (const { r, y, n } of SEATS) for (let j = 0; j < n; j++) still.put(boxy(1.3, .3, .5), t(0xd6c6a8), 0, y + j * STEP[1] - .43, -.02, { par: facing(a, r + j * STEP[0] - .2), jit: .03 });
    const par = facing(a, 48.97, 9.36), p = new T.Shape(); p.moveTo(-.75, 0); p.lineTo(-.75, 1.5); p.absarc(0, 1.5, .75, Math.PI, 0, true); p.lineTo(.75, 0); still.put(new T.ShapeGeometry(p, 5), 0x120c0a, 0, 0, .03, { par, jit: 0 }); }
  { // two storeys of arches; the upper one survives only away from the breach
    const N = 56, W = 59.2 * TAU / N, arch = (w, h, aw, ah, d) => { const p = new T.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]].map(q => new T.Vector2(...q))), o = new T.Path(); o.moveTo(-aw, .5); o.lineTo(-aw, ah); o.absarc(0, ah, aw, Math.PI, 0, true); o.lineTo(aw, .5); o.closePath(); p.holes.push(o); return new T.ExtrudeGeometry(p, { depth: d, bevelEnabled: false, curveSegments: 5 }); };
    for (let i = 0; i < N; i++) { const a = (i + .5) / N * TAU, o = offRim(a), f = sunny(a), t = c => new T.Color(c).multiplyScalar(f).getHex(), par = facing(a, 60, 15.6), rag = Math.sin(i * 12.9) * .5 + Math.sin(i * 4.1) * .5;
      const low = o < .3 ? 0 : o < .62 + rag * .12 ? 1 : 2, high = o > 1.15 + rag * .16;
      if (low === 0) { still.put(boxy(W * .5, 1.2 + rag, 1), t(stone), rag, .5, 0, { par, rz: rag * .3 }); continue; }
      if (low === 1) { still.put(boxy(1.2, 3 + rag * 1.6, 1), t(stone), -W / 2 + .5, 1.6, .4, { par }); continue; }
      still.put(arch(W + .05, 5.6, 1.9, 2.9, 1), t(i % 2 ? marble : stone), 0, 0, 0, { par, jit: .03 }).put(cyl(.32, .36, 5.2, 6), t(marble), -W / 2, 2.6, 1.05, { par }).put(boxy(W + .1, .5, 1.5), t(dark), 0, 5.8, .5, { par });
      if (!high) { if (rag > 0) still.put(boxy(W * .6, 1 + rag * 1.5, .9), t(stone), rag, 6.5, .4, { par }); continue; }
      still.put(boxy(W + .05, 4, .9), t(i % 2 ? stone : marble), 0, 8, .4, { par, jit: .03 }).put(boxy(1.1, 1.3, .1), 0x1a1210, 0, 8.1, .9, { par, jit: 0 }).put(boxy(.6, 4, .3), t(marble), -W / 2, 8, .95, { par }).put(boxy(W + .1, .45, 1.4), t(dark), 0, 10.2, .5, { par });
      still.put(cyl(.1, .13, 4.6, 5), wood2, -W / 2, 11.5, 1.2, { par, rx: .12 }); // mast, and a strip of awning hung from it
      if (i % 2 === 0 && o > 1.35 + rag * .1) { const g = new T.BufferGeometry(), A = [-W * .98, 13, 1.6], B = [W * .92, 13, 1.6], D = [W * .72, 10.4, 13.2], E = [-W * .76, 10.4, 13.2], m0 = [-W * .4, 11.1, 7.5].map((v, q) => q ? v : -W * .87), m1 = [W * .82, 11.1, 7.5], q = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d]; const one = [...q(A, B, m1, m0), ...q(m0, m1, D, E)], two = []; for (let v = 0; v < one.length; v += 9) two.push(...one.slice(v, v + 3), ...one.slice(v + 6, v + 9), ...one.slice(v + 3, v + 6)); g.setAttribute('position', new T.Float32BufferAttribute([...one, ...two], 3)); still.put(g, i % 4 ? 0xb5503c : SAIL, 0, 0, 0, { par, jit: .03 }); still.put(boxy(.05, .05, 12), wood2, -W * .87, 11.7, 7.3, { par, rx: .22 }); } } }
  { // the emperor's box
    const a = 0, par = facing(a, 41.5, 4.9), put = (g, c, x, y, z, o = {}) => still.put(g, c, x, y, z, { par, ...o }); put(boxy(8, 1.2, 4.4), marble, 0, .6, 0); put(boxy(8.2, .9, .2), CRIM, 0, .7, 2.25, { jit: 0 }); put(boxy(8.2, .12, .26), gold, 0, 1.2, 2.25); for (const x of [-3.7, 3.7]) for (const z of [-1.9, 1.9]) { put(cyl(.2, .24, 4, 8), marble, x, 3.2, z); put(boxy(.6, .3, .6), gold, x, 5.3, z); }
    put(boxy(8.6, .35, 5), CRIM, 0, 5.6, 0, { jit: 0 }); put(cyl(0, 5.2, 1.5, 4).rotateY(Math.PI / 4).scale(1.1, 1, .62), CRIM, 0, 6.5, 0); put(new T.OctahedronGeometry(.4), gold, 0, 7.5, 0); put(boxy(1.2, .5, 1), gold, 0, 1.5, -.6); put(boxy(1.2, 1.7, .2), gold, 0, 2.2, -1.1); put(cyl(.25, .5, 1.1, 7), 0x6b2a6e, 0, 2.2, -.5); put(new T.IcosahedronGeometry(.24), 0xd09a70, 0, 2.95, -.5); }

  /* ----- the pit under the sand ----- */
  for (let j = 0; j < 4; j++) ring(still, 38, -9 + j * 2.25, 38, -6.75 + j * 2.25, 56 + j * 4, j & 1 ? stone : dark, { jit: .16 }); ring(still, 13, -9, 38, -9, 48, 0x6e5a45, { jit: .12 });
  for (let j = 0; j < 4; j++) ring(still, 13.9, -9 + j * 1.95, 13.9, -7.05 + j * 1.95, 40 + j * 4, j & 1 ? stone : dark, { out: true, jit: .16 }); ring(still, 13.9, -1.75, 14.5, -.9, 52, marble, { out: true }); // drum that carries the middle of the floor
  for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, par = new T.Matrix4().makeRotationY(-a + Math.PI / 2).setPosition(Math.cos(a) * 14, -9, Math.sin(a) * 14), p = new T.Shape(); p.moveTo(-.95, 0); p.lineTo(-.95, 3.6); p.absarc(0, 3.6, .95, Math.PI, 0, true); p.lineTo(.95, 0);
    still.put(new T.ShapeGeometry(p, 5), 0x080504, 0, 0, .02, { par, jit: 0 }); const b = a + Math.PI / 20; still.put(boxy(.9, 8, 1), stone, Math.cos(b) * 14.1, -5, Math.sin(b) * 14.1, { ry: -b, jit: .1 }); if (i % 2) { const q = [Math.cos(b) * 14.95, -4.6, Math.sin(b) * 14.95]; FLAMES.push([...q, 1.1, 0xff8a2a], [...q, 6.5, 0xff5a14, 1]); } }
  for (let i = 0; i < 18; i++) { const a = (i + .5) / 18 * TAU, p = new T.Shape(); p.moveTo(-1.5, 0); p.lineTo(-1.5, 3.8); p.absarc(0, 3.8, 1.5, Math.PI, 0, true); p.lineTo(1.5, 0); still.put(new T.ShapeGeometry(p, 5), 0x080504, 0, -9, 0, { par: facing(a, 37.9), jit: 0 }); if (i % 2) { const b = i / 18 * TAU, q = [Math.cos(b) * 37.3, -4.4, Math.sin(b) * 37.3]; FLAMES.push([...q, 1.2, 0xff8a2a], [...q, 7, 0xff5a14, 1]); } }
  for (const [r, n, w] of [[20.5, 15, .8], [28, 21, .8]]) for (let i = 0; i < n; i++) { if (i % 5 === 3) continue; const a = i / n * TAU, h = 1.8 + ((i * 7) % 5) * .75, L = r * TAU / n * .72; still.put(boxy(w, h, L, 2), i & 1 ? dark : stone, Math.cos(a) * r, -9 + h / 2, Math.sin(a) * r, { ry: -a, jit: .1 }).put(boxy(1.2, h + 1.6, 1.2, 2), stone, Math.cos(a + .5 * L / r) * r, -8.2 + h / 2, Math.sin(a + .5 * L / r) * r, { ry: -a, jit: .1 }); } // tunnel walls
  for (let i = 0; i < 170; i++) { const g = i % 17, c = (i / 17 | 0) * 2.4 + 1, d = [17.5, 24.5, 33][(i / 17 | 0) % 3], a = c + (g % 6 - 2.5) * .9 / d, r = d + ((g / 6 | 0) - 1) * .95, h = 1.3 + (i * 5 % 4) * .22; still.put(cyl(0, .13, h, 4), i % 3 ? 0x6b4a2c : 0x8d8478, Math.cos(a) * r, -9 + h / 2, Math.sin(a) * r, { rx: Math.sin(i) * .14, rz: Math.cos(i * 3) * .14 }); } // spikes
  const stands = add(still.geo(), stoneMat); stands.castShadow = stands.receiveShadow = false;

  /* ----- the sand ----- */
  const floor = paint(S, S, g => {
    const px = k / 27, soft = (x, y, r, col) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, col); q.addColorStop(1, col.slice(0, 7) + '00'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }, at = (a, r) => [C + Math.cos(a) * r * k, C + Math.sin(a) * r * k];
    g.fillStyle = '#97734a'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 260; i++) soft(rnd(S), rnd(S), rnd(50, 200), ['#7a5a3799', '#b08e5e88', '#8a684088'][i % 3]);
    // raked arcs, in sweeps of about two metres
    for (let i = 0; i < 520; i++) { const a = rnd(TAU), d = Math.sqrt(rnd()) * 36, [x, y] = at(a, d), R = rnd(2, 7) * k, w = rnd(.12, .4), b = rnd(TAU); for (let j = 0; j < 9; j++) { g.beginPath(); g.arc(x, y, R + j * .17 * k, b, b + w); g.strokeStyle = j & 1 ? '#6d4f2c3a' : '#e8cb9a38'; g.lineWidth = 2; g.stroke(); } }
    for (let i = 0; i < 26000; i++) { g.fillStyle = ['#6e502f55', '#e6cb9a55', '#8a683f55'][i % 3]; g.fillRect(rnd(S), rnd(S), rnd(1, 3), rnd(1, 3)); }
    // worn planks where the floor is jointed, half buried
    const plank = (a, r, w, l, turn) => { const [x, y] = at(a, r); g.save(); g.translate(x, y); g.rotate(a + turn); g.fillStyle = ['#6b4a2b', '#7d5833', '#5c3e24'][Math.random() * 3 | 0]; g.fillRect(-w * k / 2, -l * k / 2, w * k, l * k); g.fillStyle = '#22140a99'; g.fillRect(-w * k / 2, l * k / 2 - 2, w * k, 2); g.fillRect(w * k / 2 - 2, -l * k / 2, 2, l * k); g.fillStyle = '#c79c6a33'; g.fillRect(-w * k / 2, -l * k / 2, w * k, 2); for (let j = 0; j < 4; j++) { g.fillStyle = '#2a190d44'; g.fillRect(-w * k / 2, rnd(-l / 2, l / 2) * k, w * k, 1); } g.fillStyle = '#1c110a'; for (const e of [-.4, .4]) g.fillRect(w * k * e, -1, 2, 2); g.restore(); };
    for (const b of BANDS) for (let a = 0, q = .42 / b.r0; a < TAU; a += q) if (Math.sin(a * 11 + b.n) + Math.sin(a * 5) > -1.2) plank(a, b.r0, 1, .4, 0);
    BANDS.forEach((b, j) => CHUNKS[j].forEach((c, i) => { const a = i / b.n * TAU; for (let r = b.r0 + .6; r < b.r1 - .3; r += .42) if (Math.sin(r * 2 + i * 5) > -.45) plank(a, r, .4, .62, 0);
      if (c.seed > .62) { const m = (i + .5) / b.n * TAU, [x, y] = at(m, (b.r0 + b.r1) / 2), s = 1.25 * k; g.save(); g.translate(x, y); g.rotate(m); for (let p = 0; p < 6; p++) { g.fillStyle = p & 1 ? '#6f4c2b' : '#81603a'; g.fillRect(-s, -s + p * s / 3, 2 * s, s / 3 - 2); } g.strokeStyle = '#2a1a0f'; g.lineWidth = 5; g.strokeRect(-s, -s, 2 * s, 2 * s); g.fillStyle = '#2e2a28'; g.fillRect(-s, -s * .62, 2 * s, 5); g.fillRect(-s, s * .55, 2 * s, 5); g.beginPath(); g.arc(s * .7, 0, 5, 0, 7); g.lineWidth = 3; g.stroke(); g.restore(); } })); // trapdoors
    for (let i = 0; i < 1500; i++) { const b = BANDS[i & 3], a = rnd(TAU), r = i % 5 ? b.r0 + rnd(-.8, .8) : rnd(15, 37); soft(...at(a, r), rnd(6, 26), ['#97734abb', '#a68256aa', '#87663faa'][i % 3]); } // sand blown over them
    for (let i = 0; i < 13; i++) { const [x, y] = at(rnd(TAU), rnd(4, 32)); for (let j = 0; j < 8; j++) soft(x + rnd(-24, 24), y + rnd(-24, 24), rnd(5, 24), '#5a1c1444'); } // old stains
    ELS.forEach((e, i) => { const a = i * Math.PI / 2, col = ['#2f7fae', '#b8481f', '#7fb594', '#6d4a2c'][i]; // worn medallion: a ring and the four element signs, each facing its own statue
      g.globalAlpha = .62; g.beginPath(); g.arc(C, C, 6.1 * k, a + .04, a + 1.53); g.arc(C, C, 5.55 * k, a + 1.53, a + .04, true); g.closePath(); g.fillStyle = col; g.fill(); g.strokeStyle = '#6b4c28'; g.lineWidth = 3 * px; g.stroke();
      g.save(); g.translate(...at(a + .785, 1.9)); g.scale(.82, .82); g.beginPath(); g.arc(0, 0, .92 * k, 0, 7); g.fillStyle = '#4a382a'; g.fill(); g.strokeStyle = '#d9b26a'; g.lineWidth = 4 * px; g.stroke(); g.rotate(a + .785 + Math.PI / 2); g.scale(.052 * k, .052 * k); g.translate(-12, -12); g.fillStyle = col; g.fill(new Path2D(EL[e].d)); g.strokeStyle = '#e8c88a'; g.lineWidth = .6; g.stroke(new Path2D(EL[e].d)); g.restore(); }); g.globalAlpha = 1;
    for (let i = 0; i < 160; i++) soft(...at(rnd(TAU), rnd(1, 6.6)), rnd(5, 22), '#97734a99');
    for (const [x, z, r] of blots) soft(C + x * k, C + z * k, r * k, '#1c0f08d0');
    const edge = g.createRadialGradient(C, C, 33.5 * k, C, C, C); edge.addColorStop(0, '#20120800'); edge.addColorStop(1, '#201208b0'); g.fillStyle = edge; g.fillRect(0, 0, S, S);
  });
  const sandTex = paint(256, 256, g => { g.fillStyle = '#d2d2d2'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 15000; i++) { g.fillStyle = i & 1 ? '#0000001c' : '#ffffff2c'; g.fillRect(rnd(256), rnd(256), rnd(1, 3), rnd(1, 2)); } }); sandTex.wrapS = sandTex.wrapT = T.RepeatWrapping;
  const turf = new T.MeshStandardMaterial({ map: floor, roughness: 1 }); // the big painting is soft up close, so fine grain is tiled over it
  turf.onBeforeCompile = s => { s.uniforms.grain = { value: sandTex }; s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform sampler2D grain;void main() {').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb*=.3+1.05*texture2D(grain,vUv*30.).rgb;'); };
  falls(turf, true, `vec2 w=vUv*76.;float n=sin(w.x*.8+sin(w.y*1.1)*1.7)+sin(w.y*2.3+w.x*1.9)*.35,l=min(abs(sin(w.x*1.05+n*1.5)),abs(sin(w.y*.95+n*1.3+2.)));
    totalEmissiveRadiance+=vWarn*(vec3(3.6,.8,.08)*smoothstep(.13,.02,l)+vec3(.75,.07,.0)*smoothstep(.75,.0,l))*(.7+.3*sin(qt*9.));`); // cracks of light

  // one mesh, cut along the chunks; under each chunk hangs its own block: sand, stone, beams
  const P = [], N = [], U = [], K = [], rock = new Kit(), vert = (r, a, c) => { const x = Math.cos(a) * r, z = Math.sin(a) * r; P.push(x, 0, z); N.push(0, 1, 0); U.push((x / R_ISLE + 1) / 2, (1 - z / R_ISLE) / 2); K.push(...(c ? [c.at, c.seed, c.x, c.z] : [0, 0, 0, 0])); };
  for (let i = 0; i < 60; i++) { const a = i / 60 * TAU, b = (i + 1) / 60 * TAU; vert(0, 0); vert(14.7, b); vert(14.7, a); }
  rock.at = [0, 0, 0, 0]; ring(rock, 14.7, -.4, 14.7, 0, 60, 0x9c7748, { out: true }); ring(rock, 14.3, -1.1, 14.65, -.4, 60, dark, { out: true });
  BANDS.forEach((b, j) => CHUNKS[j].forEach((c, i) => {
    rock.at = [c.at, c.seed, c.x, c.z]; const A = q => (i + q / 3) / b.n * TAU, pt = (r, a, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
    for (let q = 0; q < 3; q++) { const a = A(q), e = A(q + 1); vert(b.r0, a, c); vert(b.r0, e, c); vert(b.r1, a, c); vert(b.r1, a, c); vert(b.r0, e, c); vert(b.r1, e, c); }
    for (const [y0, y1, col, s] of [[0, -.35, 0x9c7748, 0], [-.35, -1.05 - c.seed * .4, dark, .06]]) { const a = A(0) + s / b.r0, e = A(3) - s / b.r0, r0 = b.r0 + s, r1 = b.r1 - s, q = (p, q, r, s) => [...p, ...q, ...r, ...p, ...r, ...s], tri = [q(pt(r1, a, y0), pt(r1, e, y0), pt(r1, e, y1), pt(r1, a, y1)), q(pt(r0, e, y0), pt(r0, a, y0), pt(r0, a, y1), pt(r0, e, y1)), q(pt(r0, a, y0), pt(r1, a, y0), pt(r1, a, y1), pt(r0, a, y1)), q(pt(r1, e, y0), pt(r0, e, y0), pt(r0, e, y1), pt(r1, e, y1)), q(pt(r0, a, y1), pt(r1, a, y1), pt(r1, e, y1), pt(r0, e, y1))].flat();
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(tri, 3)); rock.put(g, col, 0, -.01, 0, { jit: .1 }); }
    const m = (i + .5) / b.n * TAU, w = b.r1 - b.r0; for (const s of [-1, 1]) rock.put(boxy(w * 1.06, .35, .3), s > 0 ? wood : wood2, c.x - Math.sin(m) * s * 1.4, -1.5, c.z + Math.cos(m) * s * 1.4, { ry: -m }); }));
  const tg = new T.BufferGeometry(); [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['ck', K, 4]].forEach(([k, a, n]) => tg.setAttribute(k, new T.Float32BufferAttribute(a, n)));
  const top = new T.Mesh(tg, turf); top.receiveShadow = true; scene.add(top); const slabs = add(rock.geo(), stoneMat); slabs.castShadow = slabs.receiveShadow = false;
}
const beatTime = { value: 0 }; let beat0 = 0; // the crowd's own clock: runs faster the more excited they are
{ // spectators: one instanced draw, eight triangles each, turned to the camera and moved in the vertex shader
  const p = [], part = [], quad = (x0, y0, x1, y1, x2, y2, x3, y3, w) => { for (const q of [[x0, y0], [x1, y1], [x2, y2], [x0, y0], [x2, y2], [x3, y3]]) { p.push(...q, 0); part.push(w); } }; // part: 0 clothes, 1 skin, 2 hair, 3 and 4 the arms
  quad(-.3, 0, .3, 0, .24, .72, -.24, .72, 0); quad(-.13, .7, .13, .7, .14, .95, -.14, .95, 1); quad(-.15, .9, .15, .9, .1, 1.06, -.1, 1.06, 2); quad(-.17, .6, -.3, 1.3, -.16, 1.24, 0, 0, 3); part.splice(-3, 3); p.splice(-9, 9); quad(.17, .6, .3, 1.3, .16, 1.24, 0, 0, 4); part.splice(-3, 3); p.splice(-9, 9);
  const at = [], col = [], cloth = [0xe9dcc0, 0xd9c7a0, 0xf0e6d2, 0xb8463a, 0x9c2f3a, 0xc98a3c, 0x3f7f8c, 0x6f8a58, 0x7a4b7c, 0xd6a35a, 0x8c6a4a], c = new T.Color();
  SEATS.forEach(({ r, y, n }, tier) => { for (let i = 0; i < n; i++) { const R = r + i * STEP[0] + .55, Y = y + i * STEP[1]; for (let a = rnd(.01); a < 6.283; a += rnd(.78, 1.12) / R) {
    if (inAisle(a, R) || Math.random() < .1 + tier * .12 + .1 * Math.sin(a * 13 + i)) continue; const s = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * R, q = ((a - Math.PI / 4) % (Math.PI / 2) + Math.PI / 2) % (Math.PI / 2); if (tier === 0 && (s < 4.8 || Math.min(q, Math.PI / 2 - q) * R < (i < 3 ? 2.6 : 0))) continue; // the emperor's box, the statues
    at.push(Math.cos(a) * R, Y, Math.sin(a) * R, Math.random()); c.set(cloth[Math.random() * cloth.length | 0]).multiplyScalar(sunny(a) * rnd(.8, 1.02)); col.push(c.r, c.g, c.b); } } });
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('part', new T.Float32BufferAttribute(part, 1)); g.setAttribute('at', new T.InstancedBufferAttribute(new Float32Array(at), 4)); g.setAttribute('col', new T.InstancedBufferAttribute(new Float32Array(col), 3)); g.instanceCount = at.length / 4;
  const m = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { t: beatTime, crowd, still: { value: calm ? 1 : 0 }, fogC: { value: scene.fog.color } },
    vertexShader: `attribute vec4 at;attribute vec3 col;attribute float part;uniform float t,crowd,still;varying vec3 c;varying float f;
      void main(){
        float s=at.w,mine=smoothstep(s*.55,s*.55+.4,crowd),k=1.-still,up=mine*mix(1.,.6,still);                    // the calm ones join last
        float wave=.5+.5*sin(atan(at.z,at.x)*3.-t*.7);mine*=.65+.35*wave;
        vec3 p=position;float beat=t*(1.+s*.35)+s*40.;
        if(p.y<.01)p.y=0.;else p.y+=up*.42;                                                                        // on their feet
        if(part>2.5){float side=part<3.5?-1.:1.,tip=step(1.,position.y);p.y-=tip*(1.-up)*1.05;p.x+=side*tip*(.12+.16*sin(beat*1.7+side)*k*up);}
        p.x+=sin(beat*.55)*(.035+.07*mine)*k*p.y;p.y+=abs(sin(beat))*.5*mine*mine*k;
        vec3 w=at.xyz;vec2 d=normalize(cameraPosition.xz-w.xz);w+=vec3(d.y,0.,-d.x)*p.x*1.12;w.y+=p.y*1.12;
        vec3 skin=mix(vec3(.80,.56,.40),vec3(.45,.28,.19),fract(s*7.3))*(col.r+col.g+col.b>.0?min(1.,length(col)*1.1+.25):1.),hair=mix(vec3(.12,.07,.05),vec3(.42,.30,.2),fract(s*13.7));
        c=part<.5?col*mix(.62,1.05,smoothstep(0.,.7,position.y)):part>1.5&&part<2.5?hair:part>2.5&&s>.72&&position.y>1.?vec3(.95,.9,.8):skin;c*=vec3(1.04,.93,.82);
        vec4 v=viewMatrix*vec4(w,1.);f=smoothstep(40.,230.,-v.z);gl_Position=projectionMatrix*v;}`,
    fragmentShader: 'varying vec3 c;varying float f;uniform vec3 fogC;void main(){gl_FragColor=vec4(mix(c,fogC,f),1.);}' });
  const o = new T.Mesh(g, m); o.frustumCulled = false; scene.add(o); o.onBeforeRender = () => { const n = performance.now() / 1000; beatTime.value += Math.min(.1, n - beat0) * (1.1 + 7 * crowd.value); beat0 = n; };
}
{ // braziers, torches and the statues' bowls: one instanced draw of billboards
  const quad = new T.PlaneGeometry(1, 1), g = new T.InstancedBufferGeometry(), at = [], tint = [], c = new T.Color(), t = { value: 0 }; g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv); g.instanceCount = FLAMES.length;
  for (const [x, y, z, s, hex, halo] of FLAMES) { at.push(x, y, z, s); c.set(hex); tint.push(c.r, c.g, c.b, halo ? 1 : 0); }
  g.setAttribute('at', new T.InstancedBufferAttribute(new Float32Array(at), 4)); g.setAttribute('tint', new T.InstancedBufferAttribute(new Float32Array(tint), 4));
  const o = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t },
    vertexShader: 'attribute vec4 at,tint;varying vec4 c;varying vec2 u;varying float s;void main(){c=tint;u=uv;s=at.x*3.1+at.z;vec3 w=at.xyz;vec2 d=normalize(cameraPosition.xz-w.xz);float k=at.w;w+=vec3(d.y,0.,-d.x)*position.x*k*mix(.62,1.,tint.a);w.y+=position.y*k+(1.-tint.a)*k*.22;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
    fragmentShader: `varying vec4 c;varying vec2 u;varying float s;uniform float t;void main(){vec2 p=u-.5;
      if(c.a>.5){float d=max(0.,1.-length(p)*2.);gl_FragColor=vec4(c.rgb,d*d*(.27+.05*sin(t*9.+s)));return;}
      float y=u.y,x=p.x*2.+sin(y*7.-t*9.+s)*.18*y+sin(y*15.-t*14.+s*2.)*.08*y,w=.72*sqrt(clamp(y*3.,0.,1.))*(1.-y)+.02,d=abs(x)/w,a=smoothstep(1.,.35,d)*smoothstep(1.,.7,y);
      gl_FragColor=vec4(mix(c.rgb,vec3(1.,.93,.7),smoothstep(.75,.0,d)*(1.-y*.8)),a);}` }));
  o.frustumCulled = false; o.renderOrder = 1; o.onBeforeRender = () => { t.value = calm ? 1 : performance.now() / 1000 % 1000; }; scene.add(o);
}

/* ---------- 3. effects ---------- */
class Puffs { // one pooled point cloud
  constructor(n, additive) {
    this.n = n; this.i = 0; this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.size = new Float32Array(n); this.v = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n); this.s0 = new Float32Array(n); this.grow = new Float32Array(n); this.gr = new Float32Array(n); this.a0 = new Float32Array(n);
    const g = this.g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.pos, 3)); g.setAttribute('col', new T.BufferAttribute(this.col, 4)); g.setAttribute('size', new T.BufferAttribute(this.size, 1)); g.setAttribute('rot', new T.BufferAttribute(new Float32Array(n).map(() => rnd(6.283)), 1));
    this.m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending, uniforms: { map: { value: additive ? softTex : puffTex }, k: { value: 600 } },
      vertexShader: 'attribute vec4 col;attribute float size,rot;varying vec4 c;varying vec2 r;uniform float k;void main(){c=col;r=vec2(cos(rot),sin(rot));vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=min(size*k/max(-m.z,.3),420.);gl_Position=projectionMatrix*m;}',
      // smoke puffs are turned at random and lit from above, sparks are plain dots
      fragmentShader: additive ? 'uniform sampler2D map;varying vec4 c;void main(){gl_FragColor=vec4(c.rgb,c.a*texture2D(map,gl_PointCoord).a);}'
        : 'uniform sampler2D map;varying vec4 c;varying vec2 r;void main(){vec2 p=gl_PointCoord-.5;gl_FragColor=vec4(c.rgb*mix(1.1,.68,gl_PointCoord.y),c.a*texture2D(map,mat2(r.x,r.y,-r.y,r.x)*p+.5).a);}' });
    const p = new T.Points(g, this.m); p.frustumCulled = false; p.renderOrder = additive ? 3 : 2; scene.add(p);
  }
  emit(x, y, z, vx, vy, vz, life, size, hex, grow = 0, grav = 0, a = 1) {
    const i = this.i = (this.i + 1) % this.n, j = i * 3; this.pos[j] = x; this.pos[j + 1] = y; this.pos[j + 2] = z; this.v[j] = vx; this.v[j + 1] = vy; this.v[j + 2] = vz; this.life[i] = this.max[i] = life; this.s0[i] = size; this.grow[i] = grow; this.gr[i] = grav; this.a0[i] = a;
    this.col[i * 4] = (hex >> 16 & 255) / 255; this.col[i * 4 + 1] = (hex >> 8 & 255) / 255; this.col[i * 4 + 2] = (hex & 255) / 255;
  }
  step(dt) {
    this.m.uniforms.k.value = innerHeight * pr * .83;
    for (let i = 0; i < this.n; i++) { if (this.life[i] <= 0) { this.size[i] = 0; this.col[i * 4 + 3] = 0; continue; } const j = i * 3, l = (this.life[i] -= dt) / this.max[i];
      this.v[j + 1] -= this.gr[i] * dt; this.pos[j] += this.v[j] * dt; this.pos[j + 1] += this.v[j + 1] * dt; this.pos[j + 2] += this.v[j + 2] * dt; this.size[i] = this.s0[i] + this.grow[i] * (1 - l); this.col[i * 4 + 3] = Math.max(0, Math.min(1, l * 1.6)) * this.a0[i]; }
    for (const k of ['position', 'col', 'size']) this.g.attributes[k].needsUpdate = true;
  }
}
const smoke = new Puffs(900, false), glow = new Puffs(1400, true);
const burst = (p, n, hex, sp, life, size, sys = glow, grav = 6, grow = 0, a = 1) => { for (let i = 0; i < n; i++) { const t = rnd(6.283), u = rnd(-1, 1), s = Math.sqrt(1 - u * u), v = sp * rnd(.3, 1); sys.emit(p.x, p.y, p.z, Math.cos(t) * s * v, Math.abs(u) * v, Math.sin(t) * s * v, life * rnd(.5, 1), size * rnd(.5, 1.2), hex, grow, grav, a); } };
const lights = [0, 1, 2].map(() => { const l = new T.PointLight(lin(0xff7a2a), 0, 14, 2); scene.add(l); return l; });
let shake = 0, freeze = 0, punch = 0, dodgeGlow = 0;

/* Spell materials are made once and shared by every shot, pool and wall, so casting never compiles a shader. */
const clock = { value: 0 }; // advanced in stepWorld
const NOISE = `
  float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
    return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
  float fbm(vec3 p){return noise(p)*.55+noise(p*2.1+7.)*.3+noise(p*4.3+3.)*.15;}
  // black crust split by glowing cracks; heat 0..1 widens the cracks until everything burns
  vec3 molten(vec3 p,float t,float heat){
    float w=fbm(p*.8+vec3(0.,t*.1,0.)),n=fbm(p*1.25+vec3(w*1.6,-t*.12,w)),ridge=1.-abs(2.*n-1.);
    float crack=smoothstep(1.-mix(.16,.75,heat),1.,ridge),pulse=.85+.15*sin(t*2.6+w*9.);
    vec3 crust=mix(vec3(.07,.035,.035),vec3(.27,.10,.07),noise(p*5.));
    vec3 hot=mix(vec3(.86,.13,.01),vec3(1.,.62,.12),smoothstep(.25,.75,crack));hot=mix(hot,vec3(1.,.93,.6),smoothstep(.82,1.,crack));
    return mix(crust,hot*pulse,smoothstep(0.,.22,crack))+vec3(.5,.07,.0)*smoothstep(1.-mix(.42,1.2,heat),1.,ridge)*.6;}`;
const shader = (vary, main, o) => new T.ShaderMaterial({ uniforms: { t: clock }, vertexShader: `varying vec3 p;varying vec3 nv;varying vec3 e;varying vec2 u;void main(){u=uv;vec4 w=modelMatrix*vec4(position,1.);nv=normalize(mat3(modelMatrix)*normal);e=cameraPosition-w.xyz;p=${vary};gl_Position=projectionMatrix*viewMatrix*w;}`, fragmentShader: 'varying vec3 p;varying vec3 nv;varying vec3 e;varying vec2 u;uniform float t;' + NOISE + 'void main(){' + main + '}', ...o });
const pool = main => shader('w.xyz', `vec2 c=(u-.5)*2.;float r=length(c),rag=r+(fbm(p*1.7)-.5)*.34;float edge=smoothstep(.93,.86,rag);if(edge<.01)discard;` + main, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const plain = o => new T.MeshBasicMaterial({ transparent: true, depthWrite: false, vertexColors: true, side: T.DoubleSide, toneMapped: false, ...o });
const glowMat = (o = {}) => { const m = mat(0xffffff, { vertexColors: true, side: T.DoubleSide, roughness: .3, ...o }); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance*=pow(vColor,vec3(1.6))*1.2;'); }; return m; }; // only the pale parts (blade, arrow head) take the emissive tint
const TONE = TONE0;
const FX = {
  lava: pool(`vec3 c3=molten(p*1.15,t,.28-.2*smoothstep(.55,.95,rag));c3=mix(c3,vec3(.06,.03,.03),smoothstep(.8,.9,rag)*.85);gl_FragColor=vec4(c3,edge);`),
  mud: pool(`vec3 q=p*.95+vec3(0.,t*.1,0.);float a=noise(q),b=noise(q+vec3(.1,0.,0.)),d=noise(q+vec3(0.,0.,.1)),grit=fbm(p*3.);
    float wet=smoothstep(.62,.42,a+(grit-.5)*.35);                                              // hollows hold water that mirrors the sunset
    vec3 n=normalize(vec3((a-b)*mix(4.,1.2,wet)+sin(t*2.+p.x*7.)*.02,1.,(a-d)*mix(4.,1.2,wet))),v=normalize(e),h=reflect(-v,n);
    float f=mix(.1,.5,wet)+.5*pow(1.-max(dot(v,n),0.),3.);vec3 sky=mix(vec3(.98,.62,.42),vec3(.46,.50,.60),smoothstep(.1,.75,h.y));
    vec3 c3=mix(vec3(.16,.09,.05),vec3(.36,.23,.13),grit*a*1.6)*mix(1.,.5,wet);
    c3=mix(c3,sky,f*.75)+vec3(1.,.8,.55)*pow(max(dot(h,normalize(vec3(-34.,25.,-26.))),0.),40.)*1.2;
    c3*=mix(1.,.45,smoothstep(.76,.88,rag));gl_FragColor=vec4(c3,edge*.97);`),
  FF: shader('position*1.6', 'float f=pow(1.-max(dot(normalize(nv),normalize(e)),0.),2.);gl_FragColor=vec4(molten(p+vec3(0.,0.,t*2.),t*5.,.8)+vec3(1.,.35,.05)*f,1.);'),
  FR: shader('position*1.5', 'gl_FragColor=vec4(molten(p,t*2.,.3),1.);'),
  W: plain({}), F: plain({}), AF: plain({}), A: plain({}),
  AW: mat(0x58c4ff, { emissive: lin(0x1c86e6), emissiveIntensity: .7, roughness: .12 }),
  R: mat(LOOK.R[0], { map: stoneTex }), AR: mat(LOOK.AR[0], { map: stoneTex }), RW: mat(LOOK.RW[0], { roughness: .22, flatShading: false }),
  wall: stoneMat, arrow: glowMat(), wave: plain({ color: lin(0xe8f2ff) }) // plus arrowW, arrowF ... and waveW, waveF ... below
};
for (const e of ELS) { FX['arrow' + e] = glowMat({ emissive: lin(TONE[e]).multiplyScalar(1.6) }); FX['wave' + e] = plain({ color: lin(TONE[e]).lerp(new T.Color(1, 1, 1), .05) }); }
/* Shot shapes, about one unit in radius, flying towards +z. */
const tube = (pts, seg = 9) => new T.LatheGeometry(pts.map(([r, z]) => new T.Vector2(r, z)), seg).rotateX(Math.PI / 2);
function comet(layers) { // nested tapering shells; each point is [radius, z, colour, alpha], and inner layers come last
  const p = [], c = [], ix = []; let base = 0;
  for (const pts of layers) { const g = tube(pts), n = pts.length; for (let i = 0; i < g.attributes.position.count; i++) { const [, , hex, a] = pts[i % n], k = lin(hex); c.push(k.r, k.g, k.b, a); } p.push(...g.attributes.position.array); ix.push(...[...g.index.array].map(i => i + base)); base += g.attributes.position.count; g.dispose(); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 4)); g.setIndex(ix); return g;
}
const SHAPE = {
  rock: new T.DodecahedronGeometry(1), ball: new T.IcosahedronGeometry(1, 3), shard: new T.OctahedronGeometry(1).scale(.8, .8, 4.6), chip: new T.TetrahedronGeometry(1.1).scale(.6, .6, 1.5),
  lance: comet([[[0, 2.6, 0xff5a10, .9], [.75, .4, 0xff4a08, .85], [.95, -1.5, 0xff4206, .6], [.5, -8, 0xff3000, .3], [0, -17, 0xd02000, 0]], [[0, 3, 0xffffff, 1], [.34, .4, 0xfff0b0, 1], [.36, -2, 0xffc040, 1], [.16, -8, 0xff9020, .7], [0, -14, 0xff7010, 0]]]),
  flame: comet([[[0, 1.25, 0xff5a10, .9], [1.05, .3, 0xff4a08, .9], [1.1, -.5, 0xff4206, .75], [.6, -2.6, 0xf03000, .4], [0, -5.2, 0xc01800, 0]], [[0, 1.05, 0xfff6c8, 1], [.66, .2, 0xffd860, 1], [.6, -.7, 0xffa828, .95], [.2, -2.4, 0xff7010, .5], [0, -3.4, 0xff5000, 0]]]),
  jet: comet([[[0, 1.5, 0x9be4ff, .9], [.95, .3, 0x1d7fe0, .75], [1, -.8, 0x1467cc, .7], [.6, -3.6, 0x2a8ae6, .5], [.75, -5, 0x6cc4ff, .3], [0, -7.5, 0xa8e2ff, 0]], [[0, 1.3, 0xffffff, 1], [.45, .3, 0xd8f6ff, .95], [.4, -1.5, 0x8fd8ff, .8], [0, -4.5, 0x60b8ff, 0]]]),
  gust: comet([1, .8, .58].map((r, i) => [[r, .5 - i * .9, 0xffffff, .75], [r * 1.12, .1 - i * .9, 0xc8f5e4, .5], [r * 1.2, -.9 - i * .9, 0x9fe6cf, 0]])),
  pool: new T.CircleGeometry(2.7, 40),
  // five units long, head at +z (scale .2 to .25)
  arrow: new Kit().put(new T.CylinderGeometry(.09, .09, 4.3, 5).rotateX(Math.PI / 2), 0x6b4a2c, 0, 0, -.2, { jit: 0 }).put(new T.ConeGeometry(.3, .95, 4).scale(1, 1, .5).rotateX(Math.PI / 2), 0xffffff, 0, 0, 2.3, { jit: 0 }).put(new T.CylinderGeometry(.13, .13, .22, 5).rotateX(Math.PI / 2), 0xd9b26a, 0, 0, 1.85, { jit: 0 })
    .put(new T.BoxGeometry(.05, .62, 1), 0xc9bfae, 0, 0, -2, { jit: 0 }).put(new T.BoxGeometry(.62, .05, 1), 0xc9bfae, 0, 0, -2, { jit: 0 }).geo(),
  wave: (() => { // crescent flying towards +z, about 4.4 wide: tilted and trailing upwards so it reads from behind too; colours above 1 stay white after tinting
    const p = [], c = [], ix = [], N = 24, rows = [[2.2, 0, 0, 5, .95], [2.05, -.1, .16, 3, .95], [1.9, -.3, .45, 1, .85], [1.6, -1.5, 1.3, .8, 0]];
    for (const [r, back, y, w, al] of rows) for (let i = 0; i <= N; i++) { const a = (i / N - .5) * 2.7, x = Math.sin(a) * r, thin = Math.cos(a * .58), yy = y * thin; p.push(x, yy + x * .3, Math.cos(a) * r - 1.3 + back * thin); c.push(w, w, w, al * Math.min(1, thin * 1.5 - .1)); }
    for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < N; i++) { const a = r * (N + 1) + i, b = a + N + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 4)); g.setIndex(ix); return g; })()
};
/* Sword sweeps and ground rings. Four meshes of each are made once and reused:
   slashFx(actor, n, hex)  n 0 left to right, 1 right to left, 2 overhead;  ringFx(pos, radius, hex);  stepSlashes(dt) moves both. */
const POOL = { slash: [], ring: [], i: 0, j: 0 };
{
  const fan = new T.RingGeometry(.75, 3, 40, 3, Math.PI / 2 - 1.2, 2.4), p = fan.attributes.position, uv = fan.attributes.uv; // a fan ahead of the actor, its outer edge raised like a bowl so it also shows from behind; u runs left to right, v outwards
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); uv.setXY(i, .5 + Math.atan2(x, y) / 2.4, (Math.hypot(x, y) - .75) / 2.25); p.setXYZ(i, x, Math.pow((Math.hypot(x, y) - .75) / 2.25, 1.5) - .3, -y); }
  const make = (geo, frag) => { const o = new T.Mesh(geo, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { c: { value: new T.Color() }, k: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform vec3 c;uniform float k;void main(){' + frag + '}' })); o.visible = false; o.frustumCulled = false; o.renderOrder = 2; scene.add(o); return { o, t: 9, a: null, r: 1 }; };
  for (let i = 0; i < 4; i++) {
    POOL.slash.push(make(fan, `float head=smoothstep(.08,.62,k)*1.12,d=head-u.x;if(d<0.)discard;                 // k 0..1 over a quarter second and a bit
      float tail=exp(-d*2.),edge=smoothstep(0.,.9,u.y)*smoothstep(1.,.95,u.y),line=smoothstep(.72,.93,u.y)*smoothstep(1.,.96,u.y),streak=.75+.25*sin(u.y*46.);
      float a=(edge*1.15*streak+line)*tail*smoothstep(1.,.6,k)*smoothstep(0.,.05,u.x)*smoothstep(1.,.95,u.x);gl_FragColor=vec4(mix(c,vec3(1.),clamp(line*exp(-d*3.5),0.,.85)),min(a,1.));`));
    const r = make(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), `float r=length(u-.5)*2.,R=1.-(1.-k)*(1.-k);float d=(R-r);if(d<0.||r>1.)discard;
      float a=smoothstep(.0,.03,d)*min(1.,exp(-d*7.)*1.5)*(1.-k*k);gl_FragColor=vec4(mix(c,vec3(1.),exp(-d*26.)*.75),a);`); r.o.renderOrder = 1; POOL.ring.push(r);
  }
}
function slashFx(a, n = 0, hex = 0xffffff) { const s = POOL.slash[POOL.i = (POOL.i + 1) % 4]; s.t = 0; s.a = a; s.n = n; s.o.material.uniforms.c.value.set(hex); }
function ringFx(pos, radius = 3, hex = 0xffffff) { const s = POOL.ring[POOL.j = (POOL.j + 1) % 4]; s.t = 0; s.o.position.set(pos.x, Math.max(pos.y, 0) + .07, pos.z); s.o.scale.setScalar(radius); s.o.material.uniforms.c.value.set(hex); }
function stepSlashes(dt) {
  for (const s of POOL.slash) { s.o.visible = s.t < .3; if (!s.o.visible) continue; s.o.material.uniforms.k.value = s.t / .3; s.t += dt;
    const { pos, yaw, pitch } = s.a, chop = s.n === 2; s.o.position.set(pos.x, pos.y + 1.15, pos.z); s.o.rotation.set((pitch || 0) + (chop ? .6 : 0), yaw, chop ? -Math.PI / 2 : s.n === 1 ? .22 : -.22, 'YXZ'); s.o.scale.x = s.n === 1 ? -1 : 1; }
  for (const s of POOL.ring) { s.o.visible = s.t < .35; if (s.o.visible) { s.o.material.uniforms.k.value = s.t / .35; s.t += dt; } }
}
const pillars = [0, 1, 2].map(i => new Kit().put(new T.CylinderGeometry(.42, .64, 1, 6, 3), 0xa39685, 0, 0, 0, { jit: .1 }).put(new T.CylinderGeometry(.3, .43, .05, 6), 0xc0b29c, .02, .515, 0, { rx: .08 * (i - 1), rz: .06, jit: .1 }).put(new T.DodecahedronGeometry(.24).scale(1, .4, 1), 0x857866, .42, -.36 + i * .05, .3, { ry: i }).geo()); // one metre tall, stretched to size
{ const warm = new T.Group(); warm.visible = false; for (const m of [...Object.values(FX), POOL.slash[0].o.material, POOL.ring[0].o.material]) warm.add(new T.Mesh(SHAPE.rock, m)); scene.add(warm); ren.compile(scene, cam); scene.remove(warm); } // compile now, not mid-fight

let ac = null, mute = false; // sound: all synthesised
const audio = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch { } };
let noiseBuf;
function snd(kind, at) {
  if (!ac || mute || ac.state !== 'running') return;
  const [f0, f1, dur, vol, tone] = { cast: [900, 300, .22, .22, 0], fire: [500, 160, .35, .3, 0], boom: [260, 40, .7, .6, 55], hit: [1400, 300, .14, .4, 130], rock: [300, 80, .3, .45, 80], wind: [600, 1800, .4, .22, 0], water: [1500, 500, .3, .22, 0], heal: [2000, 3000, .5, .04, 520], pick: [3000, 2500, .05, .05, 700], die: [300, 50, .9, .4, 90], win: [2000, 2600, .5, .03, 660], roar: [380, 900, 2.6, .5, 0], ooh: [420, 700, .9, .25, 0], slam: [240, 45, .4, .85, 62], thud: [420, 90, .2, .6, 105], slice: [3400, 900, .16, .4, 0], parry: [5200, 2400, .45, .4, 1180], dodge: [900, 3400, .3, .25, 740], crack: [170, 38, 2.2, .9, 36], swing: [700, 1500, .18, .3, 0], block: [2600, 900, .22, .4, 480], bow: [1800, 400, .12, .3, 190] }[kind] || []; if (!dur) return;
  const v = vol * (at ? clamp(1.300 - at.distanceTo(cam.position) / 40, .15, 1) : 1), t = ac.currentTime;
  if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd(-1, 1); }
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = 'bandpass'; f.Q.value = .8; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f).connect(g).connect(ac.destination); s.start(t, rnd(.5)); s.stop(t + dur);
  if (tone) { const o = ac.createOscillator(), h = ac.createGain(); o.frequency.setValueAtTime(tone, t); o.frequency.exponentialRampToValueAtTime(tone * (tone > 400 ? 1.500 : .5), t + dur); h.gain.setValueAtTime(Math.min(.25, v), t); h.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(h).connect(ac.destination); o.start(t); o.stop(t + dur); }
}

/* ---------- 4. actors ---------- */
/* ---------- casting runes: wrist bands, body rings, ground seal, circle in front of the hands ---------- */
const glyph = (g, seed, x, y, h) => { // a made-up letter: one stem and two or three strokes, always the same for a seed
  const R = n => { seed = (seed * 16807 + 11) % 2147483647; return seed % n; }, P = [[-.3, -.5], [.3, -.5], [-.3, 0], [.3, 0], [-.3, .5], [.3, .5], [0, -.2], [0, .25]], q = i => [x + P[i][0] * h, y + P[i][1] * h];
  g.beginPath(); const e = R(2); g.moveTo(...q(e)); g.lineTo(...q(4 + e)); for (let i = 0; i < 3; i++) { g.moveTo(...q(R(8))); g.lineTo(...q(R(8))); } g.stroke();
};
const SEAL = {}; ELS.forEach((e, n) => { SEAL[e] = paint(512, 512, g => { // white on clear, tinted by the material
  g.translate(256, 256); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; g.shadowColor = '#fff'; g.shadowBlur = 9;
  const ring = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }, poly = (k, r, w, a0 = 0, skip = 1) => { g.lineWidth = w; for (let j = 0; j < (skip > 1 && k % skip === 0 ? skip : 1); j++) { g.beginPath(); for (let i = 0; i <= k; i++) { const a = a0 + (i * skip + j) / k * 6.2832; g.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } g.stroke(); } };
  ring(240, 7); ring(178, 4); ring(170, 2);
  for (let i = 0; i < 18; i++) { g.save(); g.rotate(i / 18 * 6.2832); g.lineWidth = 5; glyph(g, n * 97 + i * 31 + 5, 0, -209, 34); g.restore(); }
  if (e === 'F') { poly(3, 170, 6); poly(3, 170, 3, Math.PI); poly(3, 62, 6); for (let i = 0; i < 6; i++) { const a = i * 1.0472; g.beginPath(); g.arc(Math.sin(a) * 118, Math.cos(a) * 118, 9, 0, 7); g.fill(); } }
  if (e === 'W') { for (let i = 0; i < 6; i++) { const a = i * 1.0472; g.lineWidth = 4; g.beginPath(); g.arc(Math.sin(a) * 82, Math.cos(a) * 82, 86, 0, 7); g.stroke(); } ring(38, 6); }
  if (e === 'A') { for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * 1.0472); g.lineWidth = 6; g.beginPath(); for (let k = 0; k <= 24; k++) { const a = k / 24 * 2.3, d = 30 + k * 5.8; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.stroke(); g.restore(); } ring(26, 6); }
  if (e === 'R') { poly(4, 170, 6); poly(4, 170, 6, Math.PI / 4); poly(8, 92, 5); poly(4, 58, 7, Math.PI / 4); }
}); });
const bandTex = paint(1024, 128, g => { // three thin lines and a row of letters, wraps round
  g.strokeStyle = '#fff'; g.lineCap = 'round'; g.shadowColor = '#fff'; g.shadowBlur = 7; for (const [y, w] of [[10, 5], [22, 2], [118, 5]]) { g.lineWidth = w; g.beginPath(); g.moveTo(-9, y); g.lineTo(1040, y); g.stroke(); }
  g.lineWidth = 7; for (let i = 0; i < 16; i++) glyph(g, i * 53 + 7, 32 + i * 64, 70, 58);
}); bandTex.wrapS = T.RepeatWrapping;
const key0 = a => a.cls === 'mage';
class Runes {
  constructor(m) {
    const G0 = new T.PlaneGeometry(2, 2), band = (r, h) => new T.CylinderGeometry(r, r, h, 28, 1, true), coil = (() => { const pts = []; for (let i = 0; i <= 44; i++) { const a = i / 44 * 6.2832 * 2.5; pts.push(V(Math.cos(a) * .165, i / 44 * .34 - .17, Math.sin(a) * .165)); } return new T.TubeGeometry(new T.CatmullRomCurve3(pts), 60, .009, 4); })();
    const mk = (geo, tex, par, add = true) => { const o = new T.Mesh(geo, new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false, fog: false, blending: add ? T.AdditiveBlending : T.NormalBlending })); o.visible = false; par.add(o); return o; };
    this.wrist = [m.aL, m.aR].map(a => { const b = mk(band(.21, .13), bandTex, a, false), c = mk(coil, null, a); b.position.y = -.52; c.position.y = -.38; return [b, c]; });
    this.orbit = [.72, .86].map((r, i) => { const h = new T.Group(); h.position.y = 1.02 - i * .3; m.g.add(h); return mk(band(r, .2), bandTex, h, false); });
    this.floor = [0, 1].map(() => { const o = mk(G0, SEAL.W, m.g, false); o.rotation.x = -Math.PI / 2; o.renderOrder = 1; return o; });
    this.front = new T.Group(); m.g.add(this.front); this.disc = [0, 1].map(i => { const o = mk(G0, SEAL.W, this.front, false); o.position.z = i * -.18; return o; });
    this.sel = ''; this.t = 9; this.k = 0; this.key = ''; this.pitch = 0;
  }
  flare(key, dir) { this.hand = key[0] !== 's'; this.key = els(key); this.pitch = Math.asin(clamp(dir.y, -1, 1)); } // called by conjure()
  step(a, dt, t) {
    if (a.sel !== this.sel) { this.sel = a.sel; this.t = 0; } this.t += dt;
    const on = !a.dead, sel = on ? this.sel : '', c = a.castT, w = calm ? .25 : 1, snap = 1 - Math.pow(1 - Math.min(1, this.t / .3), 3); // snap: rings tighten round you as you pick an element
    this.k += ((sel ? 1 : 0) - this.k) * Math.min(1, dt * 10); const pop = on ? Math.max(0, 1 - c / .4) : 0;
    const paintIt = (o, e, op, tex) => { o.visible = op > .01 && !!e; if (!o.visible) return; o.material.color.copy(TINT[e]); o.material.opacity = Math.min(1, op); if (tex) o.material.map = SEAL[e]; };
    this.wrist.forEach(([b, h], i) => { const e = sel[i] || sel[0], d = i ? 1 : -1; paintIt(b, e, this.k * (.75 + pop)); paintIt(h, e, this.k * (.8 + pop)); b.rotation.y = t * 2.6 * w * d; h.rotation.y = -t * 5 * w * d; b.scale.setScalar(1 + (1 - snap) * 1.4 + pop * .8); h.scale.set(1 + pop * .5, 1, 1 + pop * .5); });
    this.orbit.forEach((o, i) => { const e = sel[i]; paintIt(o, e, this.k * (.75 + pop * .4) * snap); o.rotation.y = t * (i ? -1.1 : .9) * w; o.parent.rotation.set(.2 * Math.sin(t * .8 + i * 2), 0, (i ? -.24 : .2) + .08 * Math.cos(t + i)); const q = 1.7 - .7 * snap + (1 - Math.pow(1 - Math.min(1, c / .4), 2)) * (c < .4 ? .9 : 0); o.scale.set(q, 1, q); if (c < .4) o.material.opacity *= 1 - c / .4 * .8; });
    const y = floorAt(a.pos.x, a.pos.z, a.pos.y) - a.pos.y + .045, near = y > -5, fl = Math.max(0, 1 - c / .7), big = SPELLS[this.key]?.self && key0(a) ? 1.7 : 1.150, key = fl > 0 && on ? this.key : sel; // the seal on the ground flares with every cast
    this.floor.forEach((o, i) => { paintIt(o, near && key[i] && !(i && key[1] === key[0]) ? key[i] : '', fl > 0 && on ? fl : this.k * .55 * snap, true); o.position.y = y + i * .012; o.rotation.z = t * (i ? -.9 : .6) * w; o.scale.setScalar((i ? .62 : 1) * (.95 + (fl > 0 ? (1 - fl * fl) * big : 0))); });
    const s = SPELLS[this.key], f = on && s && this.hand && !(s.self && key0(a)) ? Math.max(0, 1 - c / .75) : 0, size = this.key.length > 1 ? 1.02 : .78, grow = 1 - Math.pow(1 - Math.min(1, c / .13), 3);
    this.front.position.set(.3, 1.5 + Math.sin(this.pitch) * 1.1, -Math.cos(this.pitch) * 1.1); this.front.rotation.x = this.pitch;
    this.disc.forEach((o, i) => { paintIt(o, this.key[i], f * 1.7, true); o.rotation.z = (i ? -1 : 1) * (t * 2.4 * w + c * 3); o.scale.setScalar(size * (i ? .68 : 1) * (.25 + .75 * grow + (1 - f) * .25)); });
  }
}
const TINT = { W: lin(0x35a8ff), F: lin(0xff4a10), A: lin(0x7dffc4), R: lin(0xffa52e) }; // purer than the UI colours: runes are thin and sit on pale stone

/* Second looks, one per class. Only clothes: same size, same reach, same rules. `own` is the player's colour, worn as a sash. */
const SKINS = { mage: { n: 'Lamplighter', c: [0x5f7a3a, 0xd9a441, 0xc08a3a] }, sword: { n: 'Bell-Founder', c: [0xa8553a, 0xe0a04a, 0xb9853f] }, bow: { n: 'Kite Runner', c: [0xe8a22c, 0xf3ead6, 0x1f7f86] } };
const OUTFIT = {
  mage({ T0, h, k, own, skin, skin2, robe, trim, metal, metal2, hide, hide2, linen, lathe, flat, cyl, box, ball }) { // a village lamplighter: straw hat, patched coat, scarf, big moustache
    const PATCH = [0x7d9148, 0x4c6a4a, 0xa0803c, 0x6b5a34, 0x8a5a38, 0x3f6058];
    T0.put(flat(lathe([[.19, 1.6], [.33, 1.49], [.33, 1.28], [.29, 1.02], [.37, .7], [.45, .3]], 12), .84), robe, 0, 0, 0, { jit: .05 }).put(flat(lathe([[.3, .5], [.33, .12]], 10), .85), hide2);
    for (let i = 0; i < 15; i++) { const a = i * 2.4 + .3, y = .4 + (i * .37 % 1) * .95, r = y > 1 ? .295 : .285 + (1.02 - y) * .2; T0.put(box(.15, .15, .02), PATCH[i % 6], Math.sin(a) * r, y, Math.cos(a) * r * .84, { ry: a, rz: (i % 3 - 1) * .1 }); }
    T0.put(box(.035, 1, .03), hide2, 0, .82, -.31, { rx: -.09 }); for (let i = 0; i < 4; i++) T0.put(ball(.03), trim, .07, 1.36 - i * .16, -.262 - (i > 1 ? .015 * i : 0));
    T0.put(flat(cyl(.31, .32, .09, 12), .86), own, 0, 1.02, 0).put(box(.09, .34, .03), own, -.2, .86, -.27, { rz: .12 }).put(box(.2, .2, .1), hide, .33, .88, -.06, { rz: -.1 }).put(box(.21, .07, .11), hide2, .33, .96, -.06, { rz: -.1 }).put(box(.045, .74, .025), hide2, .02, 1.28, -.268, { rz: -.75 }) // sash, satchel and its strap
      .put(new T.TorusGeometry(.15, .06, 5, 10), 0xc8553a, 0, 1.6, 0, { rx: 1.57 }).put(box(.1, .3, .04), 0xc8553a, -.13, 1.44, -.245, { rz: -.12, rx: .12 }).put(box(.1, .03, .045), 0xe4d8be, -.147, 1.32, -.262, { rz: -.12, rx: .12 });
    h.put(ball(.17, 1, 1.12, 1), skin, 0, -.01, 0, { jit: .02 }).put(ball(.04, 1, 1, 1.3), skin2, 0, -.02, -.175).put(ball(.075, 1.2, .55, .6), 0x5a3620, -.06, -.075, -.16, { rz: .35 }).put(ball(.075, 1.2, .55, .6), 0x5a3620, .06, -.075, -.16, { rz: -.35 }).put(box(.075, .022, .03), 0x5a3620, -.07, .065, -.155, { rz: .18 }).put(box(.075, .022, .03), 0x5a3620, .07, .065, -.155, { rz: -.18 }).put(ball(.165, 1.05, .8, .9), 0x5a3620, 0, .0, .05)
      .put(lathe([[.52, .02], [.36, .1], [.2, .13]], 14), 0xdcb866, 0, 0, 0, { rx: .06, jit: .09 }).put(lathe([[.2, .13], [.185, .26], [.1, .31], [0, .32]], 12), 0xcfa853, 0, 0, 0, { rx: .06, jit: .09 }).put(cyl(.207, .212, .05, 12), own, 0, .16, 0, { rx: .06 }).put(box(.02, .22, .05), 0xd4e0c0, .2, .25, .02, { rz: -.35 }); // hat, band and a feather
    k.put(cyl(.035, .04, 1.9, 6), 0x7a5230, .2, 1.3, .31, { rz: -.32 }).put(cyl(.05, .05, .06, 6), metal, .46, 2.06, .31, { rz: -.32 }); for (let i = 0; i < 5; i++) { const a = .3 + i * .55; k.put(cyl(.028, .03, .13, 5), 0x7a5230, .63 - Math.cos(a - .3) * .14, 2.2 + Math.sin(a) * .13, .31, { rz: -a + .5 }); } // crook across the back
    k.put(cyl(.012, .012, .16, 4), metal2, .76, 2.16, .31).put(cyl(.03, .12, .09, 6), metal, .76, 2.05, .31).put(cyl(.12, .12, .025, 6), metal2, .76, 1.76, .31); for (let i = 0; i < 4; i++) k.put(box(.018, .25, .018), metal, .76 + Math.sin(i * 1.571 + .78) * .1, 1.89, .31 + Math.cos(i * 1.571 + .78) * .1);
  },
  sword({ T0, h, own, skin, skin2, robe, trim, metal, hide, hide2, linen, lathe, flat, cyl, box, ball }) { // an old bronze founder: bald, long braided beard, scorched clay apron, tools on the belt
    const hair = 0xb5441c; T0.put(flat(cyl(.36, .31, .52, 10), .74), linen, 0, 1.27, 0, { jit: .05 }).put(ball(.33, 1, .8, .86), linen, 0, 1.04, -.03, { jit: .04 }).put(flat(cyl(.17, .35, .13, 9), .76), linen, 0, 1.56, 0).put(cyl(.115, .13, .16, 7), skin2, 0, 1.6, 0);
    T0.put(flat(lathe([[.32, .95], [.37, .72], [.39, .56]], 11), .84), hide2).put(box(.4, .44, .035), robe, 0, 1.24, -.3, { rx: -.06 }).put(box(.5, .56, .035), robe, 0, .74, -.355, { rx: .05 }).put(box(.5, .05, .045), hide, 0, .47, -.37); // apron
    for (const [x, y, w] of [[-.12, .66, .1], [.1, .82, .07], [.05, 1.15, .06], [-.08, 1.32, .05]]) T0.put(box(w, w * .7, .012), 0x5a2c20, x, y, y > 1 ? -.322 : -.378, { rz: x * 5 }); // burns
    for (const s of [-1, 1]) T0.put(box(.05, .5, .03), hide2, .15 * s, 1.47, -.21, { rx: .75 }).put(box(.05, .6, .03), hide2, .15 * s, 1.32, .24);
    T0.put(flat(cyl(.355, .36, .1, 12), .86), own, 0, .97, 0).put(ball(.05), metal, 0, .97, -.32).put(cyl(.018, .018, .3, 5), 0x7a5230, -.33, .84, -.12).put(box(.13, .07, .07), 0x6c6a70, -.33, 1, -.12).put(cyl(.022, .022, .3, 5), 0x4a4a50, .34, .85, -.1, { rz: .15 }); // sash, hammer, tongs
    h.put(ball(.175, 1, 1.1, 1), skin, 0, .02, 0, { jit: .02 }).put(ball(.05, 1, .9, 1.2), skin2, 0, -.01, -.18).put(ball(.045), skin2, -.175, -.01, .01).put(ball(.045), skin2, .175, -.01, .01).put(box(.1, .035, .05), hair, -.075, .075, -.165, { rz: -.2 }).put(box(.1, .035, .05), hair, .075, .075, -.165, { rz: .2 })
      .put(ball(.17, 1.05, .85, .8), hair, 0, -.12, -.05).put(ball(.07, 1.3, .5, .6), hair, -.055, -.065, -.17, { rz: .3 }).put(ball(.07, 1.3, .5, .6), hair, .055, -.065, -.17, { rz: -.3 });
    for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) h.put(ball(.068 - i * .006, 1, .95, .9), i & 1 ? 0xc9551f : hair, s * (.07 + i * .012), -.2 - i * .085, [-.24, -.31, -.36, -.375][i]); h.put(cyl(.045, .045, .045, 7), metal, s * .12, -.535, -.38).put(ball(.045, 1, 1.2, 1), 0xc9551f, s * .122, -.585, -.38); } h.put(ball(.1, 1.1, .8, .8), hair, 0, -.17, -.17); // two braids with bronze rings
    h.put(cyl(.182, .182, .045, 10), hide2, 0, .1, 0, { rx: -.1 }).put(cyl(.05, .05, .05, 8), metal, -.075, .16, -.165, { rx: 1.4 }).put(cyl(.05, .05, .05, 8), metal, .075, .16, -.165, { rx: 1.4 }).put(cyl(.036, .036, .055, 8), 0x274650, -.075, .16, -.167, { rx: 1.4 }).put(cyl(.036, .036, .055, 8), 0x274650, .075, .16, -.167, { rx: 1.4 }); // smelting goggles pushed up
  },
  bow({ T0, h, k, own, skin, skin2, robe, trim, metal, hide, hide2, linen, lathe, flat, cyl, box, ball }) { // a harbour signaller: short saffron jacket, wide teal trousers, flags on her back
    const hair = 0x17131a; T0.put(flat(cyl(.275, .2, .5, 10), .72), linen, 0, 1.27, 0).put(flat(lathe([[.13, 1.6], [.29, 1.5], [.29, 1.3], [.255, 1.12]], 10, 1.1), .78), robe).put(cyl(.075, .09, .16, 7), skin2, 0, 1.6, 0).put(flat(lathe([[.262, 1.16], [.257, 1.11]], 10, 1.1), .8), trim).put(flat(lathe([[.15, 1.64], [.17, 1.55]], 9, .9), 1), trim);
    T0.put(flat(lathe([[.2, 1.08], [.27, .9], [.3, .74]], 10), .84), metal).put(flat(cyl(.22, .235, .11, 10), .82), own, 0, 1.04, 0).put(box(.08, .32, .025), own, .2, .88, -.17, { rz: .15 }).put(cyl(.05, .05, .2, 8), 0xb9853f, -.24, .93, -.1, { rx: 1.3 }).put(cyl(.06, .05, .05, 8), hide2, -.24, .96, -.21, { rx: 1.3 }); // sash and spyglass
    for (const s of [-1, 1]) T0.put(box(.045, .55, .03), hide2, .07 * s, 1.32, -.21, { rz: .5 * s });
    h.put(ball(.16, .96, 1.08, 1), skin, 0, -.01, 0, { jit: .02 }).put(ball(.03, 1, 1, 1.2), skin2, 0, -.025, -.165).put(box(.06, .018, .02), 0x8c3f38, 0, -.09, -.158).put(box(.065, .016, .025), hair, -.065, .062, -.15, { rz: .1 }).put(box(.065, .016, .025), hair, .065, .062, -.15, { rz: -.1 });
    for (let i = 0; i < 26; i++) { const a = i * 2.39996, y = 1 - i / 25 * 1.25, r = Math.sqrt(Math.max(0, 1 - y * y)), x = Math.sin(a) * r, z = Math.cos(a) * r; if (z < -.5 && y < .45) continue; h.put(ball(.068 + (i % 3) * .008), i % 4 ? hair : 0x2a2230, x * .165, .05 + y * .15, z * .165 + .015); } // cropped curls
    h.put(new T.TorusGeometry(.172, .02, 4, 14), trim, 0, .08, 0, { rx: 1.45 }).put(ball(.022), 0xb9853f, -.165, -.06, -.02).put(ball(.022), 0xb9853f, .165, -.06, -.02);
    const F = [[-1, 0xd8452f, 0xf3ead6], [1, 0x1f7f86, 0xe8a22c]]; for (const [s, a, b] of F) { k.put(cyl(.014, .016, 1.15, 5), 0x7a5230, .22 * s, 1.72, .25, { rz: -.3 * s }).put(ball(.03), 0xb9853f, .39 * s, 2.28, .25); for (let i = 0; i < 4; i++) k.put(box(.36, .085, .012), i & 1 ? b : a, (.55 - i * .026) * s, 2.18 - i * .083 - .055, .25 + .012 * i, { rz: -.3 * s, ry: .25 * s }); } // two striped signal flags
    k.put(cyl(.085, .07, .5, 8), hide, .02, 1.28, .26, { rz: -.35 }).put(cyl(.09, .09, .05, 8), trim, .1, 1.5, .26, { rz: -.35 }).put(box(.015, .2, .06), 0xd8452f, .15, 1.62, .24, { rz: -.35 }).put(box(.015, .2, .06), linen, .1, 1.64, .29, { rz: -.3 });
  }
};
function figure(robe, trim, cls = 'mage', alt = 0) { // facing -z; every limb is one mesh. Gladiators: 'sword' murmillo, 'bow' sagittarius, 'mage' masked oracle
  const shade = (c, k) => new T.Color(c).multiplyScalar(k).getHex(), blend = (c, d, k) => new T.Color(c).lerp(new T.Color(d), k).getHex(), warm = robe !== 0x3f7d3a && (robe >> 16 & 255) > (robe & 255);
  const livery = robe === 0x5b3a9e ? [0x6a45b8, 0xcfd8e6, 0xa9b4c4] : robe === 0x3f7d3a ? [0x3f8a3c, 0xd98a4e, 0xb8703c] : warm ? [0xa3222f, 0xd08a50, 0xb06a3a] : [0x178291, 0xf2bf4e, 0xd9a441]; // robe, trim, metal: violet and silver, green and copper, crimson and bronze, teal and gold
  const own = livery[0]; if (alt) livery.splice(0, 3, ...SKINS[cls].c); [robe, trim] = livery;
  const knight = cls === 'sword', archer = cls === 'bow', dark = shade(robe, .55), bright = blend(robe, 0xffffff, .16), metal = livery[2], metal2 = shade(metal, .66), skin = warm ? 0xa8683f : 0xc98a5c, skin2 = shade(skin, .86), hide = 0x6f4528, hide2 = 0x432718, linen = 0xe4d8be, black = 0x0b0910;
  const M = mat(0xffffff, { vertexColors: true, side: T.DoubleSide, roughness: knight ? .55 : .75 }), rim = lin(trim);
  M.onBeforeCompile = s => { s.uniforms.rim = { value: rim }; s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform vec3 rim;void main() {').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=rim*.3*pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);'); }; // thin bright outline, keeps the figure readable
  const g = new T.Group(), body = new T.Group(); g.add(body); scene.add(g);
  const flat = (geo, z = .72) => geo.scale(1, 1, z), cyl = (a, b, h, n = 8, open = false) => new T.CylinderGeometry(a, b, h, n, 1, open), box = (x, y, z) => new T.BoxGeometry(x, y, z), ball = (r, x = 1, y = 1, z = 1) => new T.SphereGeometry(r, 8, 6).scale(x, y, z);
  const lathe = (pts, n = 10, gap = 0) => new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), n, Math.PI + gap / 2, Math.PI * 2 - gap); // the gap opens towards the front
  const joint = (kit, x, y, z = 0, par = body, m = M) => { const o = add(kit.geo(), m); o.position.set(x, y, z); par.add(o); return o; };
  const strips = (kit, n, r, y, len, a, b) => { for (let i = 0; i < n; i++) { const w = i / n * 6.2832, x = Math.sin(w) * r, z = Math.cos(w) * r * .82; kit.put(box(.1, len, .03), i & 1 ? a : b, x, y - len / 2, z, { ry: w, rx: 0 }).put(box(.085, .05, .04), trim, x, y - len + .03, z, { ry: w }); } }; // pteruges
  const chest = (kit, w) => kit.put(flat(cyl(.33 * w, .225 * w, .5, 10), .7), skin, 0, 1.27, 0, { jit: .02 }).put(ball(.15 * w, 1.1, .78, .6), skin, -.13 * w, 1.38, -.165 * w, { jit: .02 }).put(ball(.15 * w, 1.1, .78, .6), skin, .13 * w, 1.38, -.165 * w, { jit: .02 }).put(flat(cyl(.15, .31 * w, .12, 9), .75), skin2, 0, 1.55, 0, { jit: .02 }).put(cyl(.095, .11, .16, 7), skin2, 0, 1.6, 0); // bare, muscular
  const T0 = new Kit(), h = new Kit();

  if (alt) OUTFIT[cls]({ T0, h, k: T0, own, skin, skin2, robe, trim, metal, metal2, hide, hide2, linen, lathe, flat, cyl, box, ball });
  else if (knight) {
    chest(T0, 1.08); for (const y of [1.08, 1.17, 1.26]) for (const s of [-1, 1]) T0.put(ball(.055, 1.15, .8, .6), skin2, .055 * s, y, -.175 - (y - 1.08) * .12, { jit: .02 });
    T0.put(box(.075, .78, .03), hide2, 0, 1.3, -.235, { rz: -.72, rx: .06 }).put(box(.075, .8, .03), hide2, 0, 1.3, .2, { rz: .72 }).put(new T.DodecahedronGeometry(.065), metal, .03, 1.31, -.26) // baldric
      .put(flat(cyl(.29, .3, .2, 12), .8), metal, 0, 1, 0).put(flat(cyl(.302, .302, .05, 12), .8), hide2, 0, 1, 0).put(box(.17, .17, .05), trim, 0, 1, -.245)
      .put(flat(lathe([[.28, .93], [.36, .72], [.4, .6]], 11), .84), robe); strips(T0, 13, .37, .9, .36, hide, bright); T0.put(box(.2, .5, .04), robe, 0, .7, -.33).put(box(.2, .05, .045), trim, 0, .47, -.33);
    h.put(new T.SphereGeometry(.2, 10, 6, 0, 6.2832, 0, 1.75), metal, 0, .05, 0).put(cyl(.195, .165, .22, 9), metal2, 0, -.09, 0).put(lathe([[.19, .06], [.29, .03], [.33, -.03]], 12), metal, 0, 0, .015).put(box(.27, .2, .05), black, 0, -.06, -.165); // helmet with a wide brim
    for (let i = -2; i <= 2; i++) h.put(box(.018, .21, .02), metal, i * .056, -.065, -.2); for (const y of [-.13, -.02]) h.put(box(.27, .018, .025), metal, 0, y, -.2); // grille
    h.put(box(.05, .1, .5), metal2, 0, .24, .02); for (let i = 0; i < 9; i++) { const a = -.95 + i * .27, r = .33 + .04 * Math.sin(i / 8 * 3.14); h.put(box(.075, .2 + .1 * Math.sin((i + 1) / 10 * 3.14), .115), i % 2 ? bright : robe, 0, .06 + Math.cos(a) * r, .03 + Math.sin(a) * r, { rx: a }); } h.put(box(.06, .34, .09), robe, 0, -.06, .38, { rx: -.12 }); // tall crest
  } else if (archer) {
    chest(T0, .86); T0.put(flat(lathe([[.2, .96], [.225, 1.12], [.262, 1.3]], 9), .74), robe).put(flat(cyl(.22, .235, .12, 10), .8), hide2, 0, .98, 0).put(box(.12, .12, .05), trim, 0, .98, -.19);
    for (const s of [-1, 1]) T0.put(box(.06, .62, .035), hide2, 0, 1.3, -.19, { rz: .62 * s, rx: .05 }).put(box(.06, .62, .035), hide2, 0, 1.3, .17, { rz: .62 * s }); T0.put(cyl(.09, .09, .04, 10), metal, 0, 1.3, -.215, { rx: 1.57 }); // harness
    T0.put(flat(lathe([[.21, .95], [.3, .74], [.34, .6]], 10), .85), robe); strips(T0, 10, .3, .92, .26, hide, hide2); T0.put(flat(lathe([[.335, .62], [.35, .56]], 10), .85), trim);
    T0.put(flat(lathe([[.14, 1.64], [.25, 1.55], [.3, 1.46]], 9), .8), bright).put(cyl(.1, .078, .62, 8), hide, .13, 1.32, .3, { rz: -.42, rx: .1 }).put(cyl(.106, .106, .06, 8), trim, .25, 1.6, .33, { rz: -.42, rx: .1 }).put(cyl(.09, .09, .05, 8), trim, .04, 1.12, .28, { rz: -.42, rx: .1 }) // scarf, quiver
      .put(box(.02, .24, .07), bright, .31, 1.74, .33, { rz: -.42 }).put(box(.02, .22, .07), linen, .25, 1.78, .38, { rz: -.34 }).put(box(.07, .24, .02), bright, .25, 1.75, .3, { rz: -.5 });
    h.put(ball(.165), skin, 0, -.01, 0, { jit: .02 }).put(box(.26, .1, .05), black, 0, .02, -.14).put(flat(cyl(.17, .2, .16, 8), .95), bright, 0, -.15, 0).put(lathe([[.2, .04], [.19, .14], [.13, .27], [.04, .38], [0, .5]], 10), metal).put(cyl(.215, .215, .045, 10), trim, 0, .05, 0).put(cyl(.0, .03, .14, 5), trim, 0, .52, 0) // tall open bronze helmet
      .put(box(.03, .2, .13), metal2, -.17, -.06, -.06, { rz: .1 }).put(box(.03, .2, .13), metal2, .17, -.06, -.06, { rz: -.1 }).put(flat(lathe([[.2, .04], [.23, -.12], [.25, -.2]], 9, 3.3), 1), metal2); // cheek plates, neck guard
  } else {
    T0.put(flat(lathe([[.2, 1.6], [.33, 1.48], [.32, 1.3], [.26, 1.02], [.33, .72], [.4, .4], [.46, .1]], 14), .82), linen, 0, 0, 0, { jit: .025 }); // white tunic to the ground
    { const drape = lathe([[.24, 1.62], [.375, 1.47], [.36, 1.28], [.33, 1.02], [.41, .7], [.48, .28]], 14, 1.7).rotateY(-.75), P = drape.attributes.position; for (let i = 0; i < P.count; i++) { const f = 1 + .035 * Math.sin(Math.atan2(P.getX(i), P.getZ(i)) * 11); P.setXYZ(i, P.getX(i) * f, P.getY(i), P.getZ(i) * f * .84); } T0.put(drape, robe, 0, 0, 0, { jit: .04 }); } // toga wrapped round it, one side open
    T0.put(box(.2, .6, .05), robe, -.05, 1.24, -.262, { rz: .62, rx: .04 }).put(box(.04, .6, .06), trim, .03, 1.295, -.264, { rz: .62, rx: .04 }).put(flat(cyl(.29, .3, .06, 12), .84), trim, 0, 1, 0).put(flat(lathe([[.455, .16], [.47, .08]], 14), .82), trim).put(new T.DodecahedronGeometry(.075), metal, -.24, 1.49, -.17) // sash, belt, brooch
      .put(box(.17, .62, .03), bright, .1, .66, -.315, { rx: .14 }).put(box(.17, .05, .035), trim, .1, .37, -.36, { rx: .14 });
    const veil = lathe([[.3, -.24], [.285, -.04], [.25, .12], [.15, .235], [.0, .27]], 10, 1.75), P = veil.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i) + .2; P.setZ(i, P.getZ(i) * 1.08 + y * y * .3); }
    h.put(ball(.135), black, 0, 0, 0).put(cyl(.12, .16, .14, 7), linen, 0, -.17, 0).put(veil, robe).put(cyl(.165, .1, .27, 9).scale(1, 1, .8), metal, 0, -.01, -.065).put(box(.05, .13, .06), trim, 0, -.02, -.2).put(box(.25, .035, .05), trim, 0, .08, -.185).put(box(.23, .05, .035), black, 0, .028, -.178).put(box(.1, .02, .03), black, 0, -.095, -.17); // metal mask under a veil
    if (warm) for (let i = 0; i < 9; i++) { const a = (i / 8 - .5) * 2.7; h.put(cyl(0, .035, .3, 4), trim, Math.sin(a) * .36, .08 + Math.cos(a) * .36, .0, { rz: -a }); } // crown of rays
    else for (let i = 0; i < 14; i++) { const a = (i / 13 - .5) * 4.6, s = a < 0 ? -1 : 1; h.put(new T.OctahedronGeometry(1).scale(.035, .1, .02), trim, Math.sin(a) * .285, .13 + .05 * Math.cos(a), -Math.cos(a) * .27 + .02, { ry: -a, rz: s * .9 }); } // laurel wreath
    h.put(lathe([[.285, .1], [.29, .06]], 12), trim, 0, 0, .02);
  }
  joint(T0, 0, 0); const head = joint(h, 0, 1.7);
  const ey = alt ? .02 : knight ? -.03 : .025, ez = alt ? [-.164, -.168, -.152][knight ? 1 : archer ? 2 : 0] : knight ? -.192 : archer ? -.168 : -.197, lid = alt ? 0 : .2, eyes = new T.Mesh(new Kit().put(box(alt ? .034 : .05, alt ? .036 : .022, .02), 0xffffff, -.068, ey, ez, { rz: -lid, jit: 0 }).put(box(alt ? .034 : .05, alt ? .036 : .022, .02), 0xffffff, .068, ey, ez, { rz: lid, jit: 0 }).geo(), new T.MeshBasicMaterial({ color: lin(alt ? 0x20140f : warm ? 0xffd070 : 0x9ff4ff), toneMapped: false })); head.add(eyes);

  const arm = s => { // the hand is at y -.58 for everyone
    const k = new Kit(), x = s * (archer ? .34 : knight ? .42 : .38), o = { jit: .02 }, bare = f => k.put(ball(.125 * f, 1, 1.05, 1), skin, 0, -.02, 0, o).put(cyl(.085 * f, .075 * f, .28, 8), skin, 0, -.17, 0, o).put(cyl(.078 * f, .055 * f, .26, 8), skin, 0, -.41, 0, o).put(new T.DodecahedronGeometry(.072 * f), skin2, 0, -.58, 0, o);
    if (alt) { const f = knight ? 1.16 : archer ? .82 : .9, sleeve = knight ? linen : robe; k.put(ball(.125 * f, 1, 1.05, 1), sleeve, 0, -.02, 0).put(cyl(.1 * f, .11 * f, .3, 8), sleeve, 0, -.17, 0); if (knight) k.put(cyl(.128, .128, .06, 8), linen, 0, -.3, 0).put(cyl(.086, .07, .26, 8), skin, 0, -.4, 0, o).put(cyl(.098, .088, .15, 8), hide2, 0, -.46, 0); else if (archer) k.put(cyl(.094, .094, .04, 8), trim, 0, -.31, 0).put(cyl(.062, .05, .26, 8), skin, 0, -.42, 0, o).put(cyl(.07, .062, .13, 8), s < 0 ? hide2 : metal, 0, -.46, 0); else k.put(cyl(.1, .125, .2, 8), robe, 0, -.38, 0).put(box(.09, .09, .02), 0xa0803c, 0, -.2, .1, { rz: .2 }).put(cyl(.13, .13, .035, 8), hide2, 0, -.47, 0); k.put(new T.DodecahedronGeometry(.075 * f), archer ? skin2 : hide, 0, -.58, 0, o); }
    else if (knight && s > 0) { // sword arm: manica of overlapping plates and a tall shoulder guard
      for (let i = 0; i < 7; i++) k.put(cyl(.115 - i * .005, .127 - i * .005, .085, 8), i & 1 ? metal2 : metal, 0, -.06 - i * .07, 0); k.put(new T.DodecahedronGeometry(.095), hide2, 0, -.58, 0).put(new T.SphereGeometry(.23, 9, 4, 0, 6.2832, 0, 1.6).scale(1, .9, 1), metal, .05, -.02, 0, { rz: -.3 }).put(cyl(.235, .245, .045, 9, true), trim, .05, -.035, 0, { rz: -.3 }).put(box(.04, .2, .34), metal2, .17, .12, 0, { rz: -.25 });
    } else if (knight) { bare(1.18); k.put(cyl(.1, .085, .2, 8), hide2, 0, -.42, 0).put(cyl(.105, .105, .03, 8), trim, 0, -.33, 0).put(cyl(.112, .108, .05, 8), metal, 0, -.13, 0); }
    else if (archer) { bare(.88); if (s < 0) for (let i = 0; i < 4; i++) k.put(cyl(.085 - i * .004, .092 - i * .004, .07, 8), i & 1 ? hide2 : hide, 0, -.32 - i * .058, 0); else k.put(cyl(.076, .07, .16, 8), hide2, 0, -.43, 0); k.put(cyl(.1, .1, .04, 8), trim, 0, -.11, 0).put(new T.SphereGeometry(.13, 8, 3, 0, 6.2832, 0, 1.5), robe, 0, .0, 0); }
    else { k.put(cyl(.06, .055, .3, 7), skin, 0, -.4, 0, o).put(new T.DodecahedronGeometry(.07), skin2, 0, -.58, 0, o).put(cyl(.1, .165, .36, 9).scale(1, 1, .9), s < 0 ? robe : linen, 0, -.15, 0).put(cyl(.167, .172, .04, 9).scale(1, 1, .9), trim, 0, -.33, 0).put(cyl(.085, .068, .14, 8), metal, 0, -.45, 0).put(ball(.125), s < 0 ? robe : linen, 0, 0, 0); }
    const a = joint(k, x, 1.45); a.rotation.order = 'YXZ'; return a;
  };
  const leg = s => { const k = new Kit(), o = { jit: .02 };
    if (alt) { const c = archer ? metal : knight ? 0x4a4038 : 0x54452c, w = archer ? 1.25 : 1; k.put(cyl(.13 * w, .11 * w, .46, 8), c, 0, -.2, 0).put(cyl(.11 * w, archer ? .075 : .085, .2, 8), c, 0, -.5, 0).put(cyl(.085, .078, .26, 8), archer ? skin2 : hide2, 0, -.7, 0).put(cyl(.1, .1, .05, 8), archer ? trim : hide, 0, -.59, 0).put(box(.14, .08, .3), archer ? hide : hide2, 0, -.84, -.05); return joint(k, .13 * s, .88); }
    k.put(cyl(.125, .085, .46, 8), knight || archer ? skin : linen, 0, -.2, 0, o).put(cyl(.085, .055, .4, 8), knight || archer ? skin2 : skin, 0, -.62, 0, o).put(box(.13, .06, .29), hide2, 0, -.85, -.05).put(box(.1, .06, .2), skin2, 0, -.81, -.05, o);
    if (knight) k.put(cyl(.112, .078, .42, 8), metal, 0, -.6, -.012).put(ball(.1, 1, 1.1, .7), metal, 0, -.39, -.055).put(cyl(.116, .116, .03, 8), trim, 0, -.44, -.01).put(cyl(.09, .09, .03, 8), trim, 0, -.76, -.01); // greaves
    else for (const y of [-.5, -.6, -.7]) k.put(cyl(.09 + (y + .7) * .08, .09 + (y + .7) * .08, .03, 7), hide2, 0, y, 0); // sandal laces
    return joint(k, .13 * s, .88); };
  const aL = arm(-1), aR = arm(1), lL = leg(-1), lR = leg(1);

  // cape: a cloth grid that show() bends every frame
  const css = c => '#' + new T.Color(c).getHexString(), capeTex = paint(128, 192, c => {
    const q = c.createLinearGradient(0, 0, 0, 192); q.addColorStop(0, css(dark)); q.addColorStop(1, css(shade(robe, .85))); c.fillStyle = q; c.fillRect(0, 0, 128, 192);
    for (let i = 0; i < 9; i++) { c.fillStyle = i & 1 ? '#0003' : '#fff1'; c.fillRect(i * 14 + 4, 0, 6, 192); }
    c.strokeStyle = css(trim); c.lineWidth = 7; c.strokeRect(3, -20, 122, 209); c.lineWidth = 2; c.strokeRect(12, -20, 104, 199);
    c.translate(64, 84); c.lineWidth = 3.5; c.beginPath(); for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.moveTo(0, -5); c.lineTo(9, -17); c.lineTo(0, -34); c.lineTo(-9, -17); c.closePath(); } c.fillStyle = css(trim); c.fill(); // fourfold star
  });
  if (alt) { const c = capeTex.image.getContext('2d'), P = { mage: ['#5f7a3a', '#7d9148', '#4c6a4a', '#a0803c', '#6b5a34', '#8a5a38', '#3f6058'], sword: ['#5a3a26'], bow: ['#d8452f', '#f3ead6', '#1f7f86', '#f3ead6', '#e8a22c', '#f3ead6'] }[cls]; c.setTransform(1, 0, 0, 1, 0, 0);
    if (archer) for (let i = 0; i < 12; i++) { c.fillStyle = P[i % 6]; c.fillRect(0, i * 16, 128, 16); } // signal stripes
    else if (knight) { c.fillStyle = P[0]; c.fillRect(0, 0, 128, 192); c.fillStyle = '#0002'; for (let i = 0; i < 40; i++) c.fillRect(i * 37 % 128, i * 53 % 192, 9, 5); c.strokeStyle = '#8a5c3a'; c.lineWidth = 5; c.setLineDash([9, 6]); c.strokeRect(9, 4, 110, 180); }
    else { for (let y = 0; y < 6; y++) for (let x = 0; x < 4; x++) { c.fillStyle = P[(x * 3 + y * 5 + (x * y & 1)) % 7]; c.fillRect(x * 32, y * 32, 32, 32); } c.strokeStyle = '#e4d8bea0'; c.lineWidth = 2; c.setLineDash([5, 4]); for (let i = 1; i < 6; i++) { c.strokeRect(-4, i * 32, 140, 32); if (i < 4) c.strokeRect(i * 32, -4, 32, 200); } }
    capeTex.needsUpdate = true; }
  const cape = add(new T.PlaneGeometry(1, 1, 6, 8), mat(0xffffff, { map: capeTex, side: T.DoubleSide, roughness: .85 }), 0, 1.53, .17, body); cape.frustumCulled = false;
  cape.scale.x = knight ? .62 : archer ? .7 : .98; if (cls === 'mage') cape.position.z = .27; if (alt) { cape.scale.x = knight ? .72 : archer ? .3 : .8; cape.position.z = knight ? .27 : archer ? .33 : .29; if (archer) cape.position.y = 1.12; }

  const orbs = [aL, aR].map(a => { const s = new T.Sprite(new T.SpriteMaterial({ map: softTex, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })); s.position.y = -.7; s.scale.setScalar(.6); a.add(s); return s; });
  const m = { cls, g, body, head, cape, aL, aR, lL, lR, orbs, bend: new Float32Array(9).fill(.2), sway: 0, yaw: 0, long: alt ? knight ? .5 : archer ? 1.15 : .8 : knight ? .74 : archer ? .84 : 1.2, ready: 0, blade: null, arrow: null };
  m.drop = () => { scene.remove(g); g.traverse(o => { if (o.isSprite) o.material.dispose(); else if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); capeTex.dispose(); }; // when a player changes class

  if (alt && cls === 'mage') { m.lamp = joint(new Kit().put(cyl(.075, .085, .2, 6), 0xffffff, .76, 1.89, .31, { jit: 0 }), 0, 0, 0, body, glowMat()); m.lamp.material.color.setScalar(.2); }
  if (knight) {
    m.grip = new T.Group(); m.grip.position.y = -.58; aR.add(m.grip); // the blade runs along -z of the grip
    joint(new Kit().put(cyl(.028, .032, .24, 6), hide2, 0, 0, .03, { rx: Math.PI / 2 }).put(new T.DodecahedronGeometry(.055), trim, 0, 0, .17).put(box(.06, .38, .06), trim, 0, 0, -.1), 0, 0, 0, m.grip);
    const s = new T.CylinderGeometry(.085, .1, .82, 4, 1).scale(.3, 1, 1).rotateX(-Math.PI / 2), tip = new T.ConeGeometry(.085, .24, 4).scale(.3, 1, 1).rotateX(-Math.PI / 2);
    m.blade = joint(new Kit().put(s, alt ? 0xe0a452 : 0xe4ebf2, 0, 0, -.53, { jit: 0 }).put(tip, alt ? 0xf4c878 : 0xffffff, 0, 0, -1.06, { jit: 0 }), 0, 0, 0, m.grip, glowMat());
    // scutum: a tall shield bent round the arm, with a boss and wings
    if (alt) { const d = new Kit(), Q = (p, c, z) => d.put(lathe(p, 16).rotateX(-Math.PI / 2), c, 0, 0, z); Q([[0, .16], [.1, .15], [.2, .09], [.36, .04], [.45, 0]], metal, 0); Q([[.44, .0], [.47, .035], [.49, -.02]], trim, 0); Q([[.27, .075], [.3, .085], [.32, .06]], metal2, 0); for (let i = 0; i < 8; i++) { const a = i * .7854; d.put(ball(.028), trim, Math.sin(a) * .39, Math.cos(a) * .39, -.045); } d.put(ball(.06), trim, 0, 0, -.17).put(box(.02, .3, .012), 0x3a2414, .17, .16, -.095, { rz: .5, jit: 0 }).put(box(.02, .16, .012), 0x3a2414, .22, .3, -.06, { rz: -.5, jit: 0 }); m.shield = joint(d, 0, -.42, 0, aL); return m; } // the mouth of a cracked bell
    const star = new Kit(), bend = (x, z = 0) => { const a = x / .62; return [Math.sin(a) * .62, .62 - Math.cos(a) * .62 - .1 + z, -a]; };
    for (let i = -2; i <= 2; i++) { const [x, z, ry] = bend(i * .15); star.put(box(.158, 1.02, .03), i & 1 ? robe : shade(robe, .88), x, 0, z, { ry, jit: .02 }); for (const y of [-.52, .52]) star.put(box(.165, .05, .055), trim, x, y, z, { ry }); }
    for (const s of [-1, 1]) { const [x, z, ry] = bend(s * .37); star.put(box(.045, 1.08, .055), trim, x, 0, z, { ry }); for (let i = 0; i < 3; i++) { const [u, w, r] = bend(s * (.17 + i * .055), -.022); star.put(box(.05, .34 - i * .07, .015), trim, u, .17 + i * .04, w, { ry: r, rz: -s * .5, jit: 0 }).put(box(.05, .34 - i * .07, .015), trim, u, -.17 - i * .04, w, { ry: r, rz: s * .5, jit: 0 }); } }
    star.put(new T.SphereGeometry(.105, 8, 5), metal, 0, 0, -.12).put(box(.05, .86, .02), trim, 0, 0, -.12);
    m.shield = joint(star, 0, -.42, 0, aL);
  }
  if (archer) {
    m.bow = new T.Group(); m.bow.position.y = -.58; aL.add(m.bow); // upright, shoots along -z
    const k = new Kit().put(cyl(.032, .032, .2, 6), hide2, 0, 0, -.02), P = [[.08, -.02], [.32, -.07], [.56, .03], [.76, .2], [.86, .15]];
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const [y0, z0] = P[i], [y1, z1] = P[i + 1], l = Math.hypot(y1 - y0, z1 - z0); k.put(box(.055 - i * .007, l + .02, .05 - i * .006), i === 3 ? trim : i === 0 ? metal : alt ? (i & 1 ? 0xd8452f : 0xe8a22c) : 0x8a5a30, 0, s * (y0 + y1) / 2, (z0 + z1) / 2, { rx: s * Math.atan2(z1 - z0, y1 - y0) }); }
    joint(k, 0, 0, 0, m.bow);
    const sg = new T.BufferGeometry(), v = []; for (const [y, z] of [[.77, .2], [0, .2], [-.77, .2]]) for (let j = 0; j < 3; j++) v.push(Math.sin(j * 2.094) * .009, y, z + Math.cos(j * 2.094) * .009); sg.setAttribute('position', new T.Float32BufferAttribute(v, 3)); const ix = []; for (const r of [0, 3]) for (let j = 0; j < 3; j++) { const a = r + j, b = r + (j + 1) % 3; ix.push(a, b, a + 3, b, b + 3, a + 3); } sg.setIndex(ix);
    m.string = new T.Mesh(sg, new T.MeshBasicMaterial({ color: lin(0xf4ead2), side: T.DoubleSide })); m.string.frustumCulled = false; m.bow.add(m.string);
    m.arrow = new T.Mesh(SHAPE.arrow.clone().rotateY(Math.PI).scale(.17, .17, .17).translate(0, 0, -.43), glowMat()); m.arrow.visible = false; m.bow.add(m.arrow); // its tail sits on the string
  }
  return m;
}
const POSE = { a: new T.Quaternion(), b: new T.Quaternion(), e: new T.Euler(0, 0, 0, 'YXZ'), v: V(), c: new T.Color(), off: new T.Color(0) };
const face = (m, limb, thing, pitch, yaw, roll) => { // turn something held in the hand to face a direction relative to the wearer, whatever the arm does
  POSE.a.copy(m.body.quaternion).multiply(limb.quaternion).invert(); thing.quaternion.copy(POSE.a).multiply(POSE.b.setFromEuler(POSE.e.set(pitch, yaw, roll)));
};
const lerp = (a, b, k) => a + (b - a) * k;
function charge(mesh, sel, t, dt) { // tint a blade or arrow with the chosen elements; two elements pulse into each other
  const c = mesh.material.emissive; mesh.material.color.setScalar(sel ? .22 : 1); if (!sel) { c.copy(POSE.off); return; }
  c.copy(TINT[sel[0]]); if (sel[1] && sel[1] !== sel[0]) c.lerp(TINT[sel[1]], .5 + .5 * Math.sin(t * 7)); c.multiplyScalar(1.5 + .25 * Math.sin(t * 11));
  if (Math.random() < dt * 18) { const p = mesh.localToWorld(POSE.v.set(0, 0, -rnd(.2, 1.2))); glow.emit(p.x, p.y, p.z, rnd(-.3, .3), rnd(.1, .9), rnd(-.3, .3), .35, .13, EL[sel[Math.random() * sel.length | 0]].c); }
}
/* Arms of the two weapon classes. The arms turn yaw first, then pitch: x = PI/2 is straight ahead, y > 0 is towards the left. */
function lampGlow(a, m, t) { const c = m.lamp.material.emissive, s = a.dead ? '' : a.sel; c.copy(s ? TINT[s[0]] : LAMP); if (s && s[1] && s[1] !== s[0]) c.lerp(TINT[s[1]], .5 + .5 * Math.sin(t * 7)); c.multiplyScalar(a.dead ? .15 : 1.3 + .15 * Math.sin(t * 9) + .1 * Math.sin(t * 23)); }
const LAMP = lin(0xffb040);
function swordPose(a, m, dt, t, sw, air) {
  const swT = a.swingT ?? 99, n = a.swingN || 0, pitch = clamp(a.pitch, -.9, .9), up = a.block && !a.dead ? 1 : 0; m.ready += (up - m.ready) * Math.min(1, dt * 16); const B = m.ready;
  const w = swT < .42 ? ease(0, .045, swT + .02) * (1 - ease(.25, .38, swT)) : 0, k = ease(.04, .22, swT); // w: how much the swing owns the arm, k: how far through the cut
  let x = 1.5 + pitch, y = n === 1 ? lerp(-1.25, 1.35, k) : lerp(1.45, -1.2, k), gx = -1.25, gz = Math.PI / 2; if (n === 2) { x = lerp(3.1, .55, k) + pitch * .6; y = .12; gx = lerp(-.2, -1.2, k); gz = 0; }
  const r = m.aR.rotation, l = m.aL.rotation, q = m.grip.rotation;
  r.set(lerp(.45 + sw * .4 - B * .25, x, w), lerp(0, y, w), lerp(.24 + air * .5, 0, w)); q.set(lerp(.8, gx, w), lerp(-.55, 0, w), lerp(0, gz, w)); // at rest the point is carried up and outwards, clear of the body
  l.set(lerp(.5 - sw * .35 + w * .3, 1.35 + pitch * .8, B), lerp(.1, -.62, B), lerp(-.26 - air * .5, 0, B));
  m.body.rotation.y = w * (n === 2 ? lerp(.2, -.25, k) : n === 1 ? lerp(-.55, .5, k) : lerp(.55, -.5, k)) + B * -.12; m.body.rotation.x -= w * .1 * k;
  m.body.updateMatrix(); face(m, m.aL, m.shield, lerp(-.1, pitch * .8, B), lerp(.95, 0, B), lerp(.08, 0, B)); m.shield.position.set(lerp(-.1, 0, B), -.44 - .1 * B, lerp(-.03, 0, B));
  charge(m.blade, a.dead ? '' : a.sel, t, dt);
}
function bowPose(a, m, dt, t, sw, air) {
  const d = a.dead ? 0 : clamp(a.draw || 0, 0, 1), up = d > 0 || (a.castT < .3 && !a.dead) ? 1 : 0, pitch = clamp(a.pitch, -1, 1); m.ready += (up - m.ready) * Math.min(1, dt * 18); const B = m.ready, turn = -.75 * B, r = m.aR.rotation, l = m.aL.rotation;
  const kick = a.castT < .3 && d === 0 ? 1 - a.castT / .3 : 0, pull = .06 + .5 * d, sx = .34; m.body.rotation.y = turn;
  l.set(lerp(.4 - sw * .4, Math.PI / 2 + pitch + kick * .12, B), lerp(0, -turn + .22, B), lerp(-.16 - air * .6, 0, B));
  // the right hand goes to the string: find it from the left hand, in the turned body's own axes
  const ly = l.y, hx = -sx - Math.sin(ly) * .58, hz = -Math.cos(ly) * .58, nx = hx + Math.sin(-turn) * (.2 + pull), nz = hz + Math.cos(turn) * (.2 + pull), toY = Math.atan2(-(nx - sx), -nz) - kick * 1.5;
  r.set(lerp(.3 + sw * .5, Math.PI / 2 + pitch * .55, B), lerp(0, toY, B), lerp(.16 + air * .6, 0, B));
  m.head.rotation.y = -turn; m.body.updateMatrix(); face(m, m.aL, m.bow, lerp(-.55, pitch, B), lerp(.35, 0, B), lerp(.12, -.12, B));
  const P = m.string.geometry.attributes.position, z = .2 + (d > 0 ? pull : Math.sin(a.castT * 90) * .05 * kick); for (let j = 0; j < 3; j++) P.setZ(3 + j, z + Math.cos(j * 2.094) * .009); P.needsUpdate = true;
  m.arrow.visible = d > 0; m.arrow.position.z = z; if (d > 0) charge(m.arrow, a.sel, t, dt);
}
function flow(m, t, dt, back, side, fall) { // cape: each row follows the one above it a little later. Speeds are relative to the wearer.
  const P = m.cape.geometry.attributes.position, seg = (m.long || 1.22) / 8, speed = Math.min(1, Math.hypot(back, side) / 6), a0 = clamp(.2 + back * .13 + fall * .09, .1, 1.9); let y = 0, z = 0;
  m.sway += (clamp(side * .05, -.5, .5) - m.sway) * Math.min(1, dt * 5);
  for (let r = 0; r <= 8; r++) {
    const k = r / 8, a = m.bend[r] += (a0 * (1 - k * .25) - m.bend[r]) * Math.min(1, dt * (11 - r)), w = a + Math.sin(t * (3 + speed * 6) - r * .8) * (.03 + .16 * speed) * k;
    if (r) { y -= Math.cos(w) * seg; z += Math.sin(w) * seg; }
    const half = .3 + .27 * Math.sqrt(k); for (let c = 0; c < 7; c++) { const u = c / 3 - 1, i = r * 7 + c; P.setXYZ(i, u * half - m.sway * k, y - (r === 8 ? .14 * (1 - Math.abs(u)) : 0), z - u * u * .13 * (1 - k * .4) + (c & 1 ? .035 : -.02) * k); }
  }
  P.needsUpdate = true;
}
const mySkin = { mage: 0, sword: 0, bow: 0 }; // filled from the saved choice when the menu is built
class Actor {
  constructor(kind, robe, trim) { this.kind = kind; this.cls = 'mage'; this.skin = 0; this.dress = [robe, trim]; this.m = figure(robe, trim, 'mage'); this.runes = new Runes(this.m); this.body = { mage0: [this.m, this.runes] }; this.perk = {}; this.swingT = 99; this.swingN = 0; this.block = false; this.draw = 0; this.ai = { t: 1, turn: 0, dir: 1, next: 'F', hold: 0 }; this.pos = V(); this.vel = V(); this.kb = V(); this.build = [1, 2, 2, 1]; this.name = ''; this.deaths = 0; this.sel = ''; this.castT = 9; this.walk = 0; this.acc = 0; this.accT = 0; this.reset(0); }
  setClass(c, skin = this === me ? mySkin[c] : 0) { // models are built the first time they are needed
    skin = skin === 1 ? 1 : 0; if (this.cls === c && this.skin === skin) return; const v = this.m.g.visible; this.m.g.visible = false; if (this.cls !== c) { this.sel = ''; this.draw = 0; this.block = false; } this.cls = c; this.skin = skin; const id = c + skin;
    if (!this.body[id]) { const m = figure(...this.dress, c, skin); this.body[id] = [m, new Runes(m)]; } [this.m, this.runes] = this.body[id]; this.m.g.visible = v;
  }
  reset(side) {
    this.pos.set(0, 0, side ? -SPAWN : SPAWN); this.swingT = 99; this.draw = 0; this.block = false; this.stun = 0; this.guardT = 9; this.restT = 9; this.flinch = 0; this.flash = 0; this.yaw = side ? Math.PI : 0; this.pitch = 0; this.vel.set(0, 0, 0); this.kb.set(0, 0, 0);
    this.maxAr = 40 + CLASS[this.cls].ar + 15 * this.build[3] + (this.perk.armor || 0); this.hp = 100; this.ar = this.maxAr; this.mana = 100; this.cd = 0; this.dashCd = 0; this.dashT = 0; this.hover = 0; this.burnT = 0; this.burnD = 0; this.slowT = 0; this.slowF = 1; this.wetT = 0; this.mud = 0; this.dead = false; this.ground = true; this.acc = 0; this.heals = 0;
  }
  get eye() { return V(this.pos.x, this.pos.y + 1.4, this.pos.z); }
  hurt(n, o = {}) { // steam (pierce) skips armor; lava and rock (melt) destroy it
    if (this.dead || this.kind === 'net' || phase !== 'play') return;
    const by = o.by || target(this);
    if (o.now && this.block && this.guardT < .24 && !(this.isBot && !this.ai.sharp) && o.from && o.from.x * -Math.sin(this.yaw) + o.from.z * -Math.cos(this.yaw) < -.2 * Math.hypot(o.from.x, o.from.z) && !o.pierce) { // raised at the last moment: nothing gets through
      this.mana = Math.min(100, this.mana + 20); this.parried(); if (by.pos.distanceTo(this.pos) < 5.5) { if (by.kind === 'net') tellFoe('!stun'); else by.dazed(); } else if (by.kind === 'net') tellFoe('!parry'); return;
    }
    if (o.now && this.block && o.from && o.from.x * -Math.sin(this.yaw) + o.from.z * -Math.cos(this.yaw) < -.2 * Math.hypot(o.from.x, o.from.z) && !o.pierce) { // caught on the shield
      this.mana = Math.max(0, this.mana - 3 - n * .4); n *= .2; if (o.melt) o.melt *= .25; o.push?.multiplyScalar(.35); o.burn = o.slow = o.wet = null; snd('block', this.pos); burst(this.eye.addScaledVector(fwd(this.yaw, 0), .6), 12, 0xffe2a0, 7, .3, .25);
    }
    n *= TOLL * (this.perk.ward && this.hp < 35 ? this.perk.ward : 1); if (o.melt) o.melt *= TOLL; const h0 = this.hp + this.ar;
    if (o.melt) this.ar = Math.max(0, this.ar - o.melt);
    if (!o.pierce && this.ar > 0) { const a = Math.min(this.ar, n * .6); this.ar -= a; n -= a; }
    if (o.burn && this.wetT > 0) { this.hp -= 12; this.wetT = 0; o.burn = null; burst(this.eye, 14, 0xffffff, 3, .7, .9, smoke, -1, 1, .5); } // soaked + fire = flash steam, straight through armor
    this.hp -= n; this.acc += h0 - this.hp - this.ar; if (o.now) { this.accT = 0; snd('hit', this.pos); }
    if (o.push) this.kb.add(o.push);
    if (o.wet) { this.wetT = o.wet; this.burnT = 0; }
    if (o.burn && this.wetT <= 0) { this.burnT = o.burn[1]; this.burnD = o.burn[0]; }
    if (o.slow) { this.slowF = o.slow[0]; this.slowT = o.slow[1]; }
    if (this === me) { flash = Math.min(1, flash + n / 22); if (o.now) shake = Math.max(shake, .25); }
    if (this.hp <= 0) this.die();
  }
  parried() { cheer(.5, 2); snd('parry', this.pos); label(this, 'Perfect block'); burst(this.eye.addScaledVector(fwd(this.yaw, 0), .7), 26, 0xfff0b8, 11, .4, .35); ringFx(this.pos, 2.4, 0xffe2a0); freeze = Math.max(freeze, .12); shake = Math.max(shake, .15); }
  dazed() { this.stun = 1; this.draw = 0; this.block = false; label(this, 'Stunned'); }
  die() { if (this.dead) return; this.hp = 0; this.dead = true; this.deaths++; fallen(this); }
  move(ix, iz, jump, dash, dt) { // ix, iz: world direction, length up to 1
    if (this.dead) { this.vel.x = this.vel.z = 0; }
    this.stun -= dt; if (this.stun > 0) { this.block = false; this.draw = 0; dash = jump = false; }
    if (this.block) { if (this.restT > .45) { this.guardT = 0; } this.restT = 0; this.guardT += dt; } else { this.restT += dt; } // a shield flicked up and down does not count as a perfect block
    this.cd -= dt; this.dashCd -= dt; this.wetT -= dt; this.slowT -= dt; this.mud -= dt; this.hover -= dt; if (this.block) this.mana = Math.max(0, this.mana - 5 * dt); else this.mana = Math.min(100, this.mana + 13 * (1 + .06 * this.build[0]) * (this.perk.mana || 1) * dt);
    if (this.burnT > 0) { this.burnT -= dt; this.hurt(this.burnD * dt); }
    const stuck = this.mud > 0, sp = 6.4 * CLASS[this.cls].sp * (this.perk.speed || 1) * (this.block ? .7 : 1 - .4 * Math.min(1, this.draw * 3)) * (1 + .06 * this.build[2]) * (this.slowT > 0 ? this.slowF : 1) * (stuck ? .4 : 1) * (this.stun > 0 ? .2 : this.flinch > .1 && this.cls !== 'sword' ? .55 : 1), k = 1 - Math.exp(-(this.ground ? 13 : 4) * dt);
    if (!this.dead) { this.vel.x += (ix * sp - this.vel.x) * k; this.vel.z += (iz * sp - this.vel.z) * k; }
    if (dash && this.dashCd <= 0 && !stuck && !this.dead) { if (phase === 'play' && threat(this)) { this.mana = Math.min(100, this.mana + 25); cheer(.35, 1); label(this, 'Perfect dodge'); snd('dodge', this.pos); ringFx(this.pos, 2, 0x9ff5ff); if (this === me) dodgeGlow = .5; } const l = Math.hypot(ix, iz), f = fwd(this.yaw, 0), x = l > .1 ? ix / l : f.x, z = l > .1 ? iz / l : f.z; const q = this.cls === 'sword' ? 18 : 15; this.kb.x += x * q; this.kb.z += z * q; this.dashCd = { mage: 1.6, sword: 1.3, bow: 1.2 }[this.cls] * (this.perk.dash || 1); if (this === me) W?.dashed(x, z); snd('wind', this.pos); burst(this.eye, 10, 0xe8fff4, 3, .4, .5, smoke, 0, .5, .5); }
    if (jump && this.ground && !stuck && !this.dead) { this.vel.y = 8.2; this.ground = false; }
    this.vel.y -= (this.hover > 0 && this.vel.y < 0 ? 5 : 20) * dt; if (this.hover > 0) this.vel.y = Math.max(this.vel.y, -3.5);
    this.pos.x += (this.vel.x + this.kb.x) * dt; this.pos.z += (this.vel.z + this.kb.z) * dt; this.pos.y += (this.vel.y + this.kb.y) * dt;
    const kd = Math.exp(-(this.ground ? 4 : 2.2) * dt); this.kb.multiplyScalar(kd); this.kb.y *= kd;
    for (const o of obst) { if (this.pos.y > o.h - .35 || this.pos.y < -1) continue; const dx = this.pos.x - o.x, dz = this.pos.z - o.z, d = Math.hypot(dx, dz) || .01, m = o.r + .42; if (d < m) { this.pos.x = o.x + dx / d * m; this.pos.z = o.z + dz / d * m; } }
    if (W) W.push(this); else { const d = Math.hypot(this.pos.x, this.pos.z), m = R_ISLE - .55; if (d > m && this.pos.y < WALL + 1) { this.pos.x *= m / d; this.pos.z *= m / d; } } // the arena wall
    const f = floorAt(this.pos.x, this.pos.z, this.pos.y);
    if (this.pos.y <= f && f - this.pos.y < 1.2) { this.pos.y = f; if (this.vel.y < 0) this.vel.y = 0; this.ground = true; } else if (this.pos.y > f + .05) this.ground = false;
    if (W && this.pos.y < -7) W.pit(this); else if (this.pos.y < .6 - PIT) { this.pos.y = .6 - PIT; this.vel.y = 0; this.kb.set(0, 0, 0); if (!this.dead && phase === 'play') { this.fell = true; snd('slam', this.pos); for (let i = 0; i < 14; i++) smoke.emit(this.pos.x, this.pos.y, this.pos.z, rnd(-4, 4), rnd(3), rnd(-4, 4), 1, 1.4, 0xb59a72, 1.5, 2, .6); this.die(); } }
  }
  show(dt, t) {
    const m = this.m, sp = Math.hypot(this.vel.x, this.vel.z), s = Math.sin(this.yaw), co = Math.cos(this.yaw); this.castT += dt; this.walk += sp * dt * 2.1;
    m.g.position.copy(this.pos); m.g.rotation.y = this.yaw;
    const vx = this.vel.x + this.kb.x, vz = this.vel.z + this.kb.z, ahead = -vx * s - vz * co, side = vx * co - vz * s, spin = dt > 0 ? Math.atan2(Math.sin(this.yaw - m.yaw), Math.cos(this.yaw - m.yaw)) / dt : 0; m.yaw = this.yaw;
    const sw = Math.sin(this.walk) * Math.min(1, sp / 5) * .8, air = this.ground ? 0 : 1, c = this.castT < .45 ? Math.sin(this.castT / .45 * Math.PI) : 0;
    m.lL.rotation.x = air ? .5 : sw; m.lR.rotation.x = air ? -.3 : -sw; if (m.cls === 'mage') { m.aL.rotation.x = -sw * .6 + (this.sel ? .75 : 0) + c * .5; m.aR.rotation.x = sw * .6 + (this.sel ? .9 : 0) + c * 1.2; m.aL.rotation.z = -.2 - air * .7; m.aR.rotation.z = .2 + air * .7; }
    flow(m, t, dt, this.dead ? 0 : ahead, side - spin * .6, this.ground || this.dead ? 0 : -this.vel.y); m.head.rotation.x = clamp(this.pitch, -.6, .6); m.body.position.y = Math.abs(Math.sin(this.walk)) * .06 * Math.min(1, sp / 5);
    const tilt = this.dead ? 1.5 : -clamp(ahead * .025, -.12, .2); m.body.rotation.x += (tilt - m.body.rotation.x) * Math.min(1, dt * 8); m.body.rotation.z += ((this.dead ? 0 : -clamp(side * .02, -.12, .12)) - m.body.rotation.z) * Math.min(1, dt * 8); if (this.dead) m.body.position.y = .3;
    m.orbs.forEach((o, i) => { const e = this.sel[i] || this.sel[0]; o.visible = !!e && !this.dead && m.cls === 'mage'; if (e) { o.material.color.copy(lin(EL[e].c)); o.scale.setScalar(.5 + Math.sin(t * 9 + i) * .06 + c * .5); } });
    if (m.lamp) lampGlow(this, m, t); if (m.grip) swordPose(this, m, dt, t, sw, air); if (m.bow) bowPose(this, m, dt, t, sw, air);
    this.runes.step(this, dt, t);
    this.flinch = Math.max(0, this.flinch - dt); this.flash = Math.max(0, this.flash - dt * 7); if (this.flinch > 0 && !this.dead) { m.body.rotation.x += this.flinch * 1.1; m.head.rotation.x -= this.flinch * 1.500; }
    if (!m.lit) { m.lit = new Set(); m.g.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial && o !== m.blade && o !== m.arrow && o !== m.lamp) m.lit.add(o.material); }); } for (const q of m.lit) q.emissive.setScalar(this.flash * .8);
    if (this.stun > 0) { m.head.rotation.z = Math.sin(t * 9) * .25; if (Math.random() < dt * 40) { const w = t * 7 + (Math.random() * 3 | 0) * 2.094; glow.emit(this.pos.x + Math.cos(w) * .45, this.pos.y + 2.25, this.pos.z + Math.sin(w) * .45, 0, 0, 0, .25, .35, 0xffe27a); } } else m.head.rotation.z = 0;
    const p = this.pos; if (this.burnT > 0 && Math.random() < dt * 40) glow.emit(p.x + rnd(-.3, .3), p.y + rnd(.3, 1.6), p.z + rnd(-.3, .3), 0, 1.8, 0, .5, .5, 0xff7a2a);
    if (this.wetT > 0 && Math.random() < dt * 14) smoke.emit(p.x + rnd(-.3, .3), p.y + rnd(.6, 1.6), p.z + rnd(-.3, .3), 0, -.5, 0, .5, .12, 0x7fd0ff, 0, 6);
    if (this.slowT > 0 && Math.random() < dt * 14) glow.emit(p.x + rnd(-.4, .4), p.y + rnd(.1, 1.2), p.z + rnd(-.4, .4), 0, .3, 0, .6, .2, 0x9fdcff);
    this.accT -= dt; if (this.acc >= 1 && this.accT <= 0) { number(this, this.acc); if (this !== me) mark = .15; this.acc = 0; this.accT = .5; }
  }
}
const fwd = (y, p) => V(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
function floorAt(x, z, y) { let f = ground(x, z) ? 0 : -1e9; for (const o of obst) if (o.h <= y + .36 && o.h > f && Math.hypot(x - o.x, z - o.z) < o.r + .2) f = o.h; return f; }
const solid = p => { if (W) { const w = W.solid(p); if (w) return w; } else if (p.y < WALL && Math.hypot(p.x, p.z) > R_ISLE - .1) return 'wall'; for (const o of obst) if (p.y < o.h && p.y > -.5 && Math.hypot(p.x - o.x, p.z - o.z) < o.r) return o; return p.y < 0 && p.y > -3 && ground(p.x, p.z) ? 'ground' : null; };
const clearLine = (a, b) => { const n = Math.ceil(a.distanceTo(b) / .6), p = V(); for (let i = 1; i < n; i++) if (solid(p.lerpVectors(a, b, i / n))) return false; return true; };
const touches = (a, p, r) => { if (a.dead) return false; const y = clamp(p.y, a.pos.y + .3, a.pos.y + (a.tall || 1.7)); return Math.hypot(p.x - a.pos.x, p.y - y, p.z - a.pos.z) < r + .45 + (a.fat || 0); };

/* ---------- 5. spells in the world ---------- */
const shots = [], zones = [], G = SHAPE;
const evs = []; let evId = 1, castId = 0; // castId: number of the cast that is being thrown now, so that both screens can name a shot
function cast(a, key, dir) { // local actors only
  const s = spell(key); if (!s || a.dead || a.block || a.stun > 0 || phase !== 'play' || a.cd > 0) return false;
  if (a.mana < s.cost) { if (a === me) lowMana = .6; return false; }
  a.mana -= s.cost; a.cd = s.cd;
  const o = a.eye.addScaledVector(fwd(a.yaw, 0), .6), pw = power(a.build, key) * (a.perk.power || 1), fb = 1 + .2 * a.build[1];
  if (key === 'WW') { a.hp = Math.min(100, a.hp + 26 * pw * .7 ** a.heals++); a.burnT = 0; }
  if (a === me && W) W.told([key, ...[o.x, o.y, o.z, dir.x, dir.y, dir.z, pw, fb].map(v => +v.toFixed(3))]); else if (a === me && mode === 'online' && foe.kind === 'net') { evs.push([evId++, key, ...[o.x, o.y, o.z, dir.x, dir.y, dir.z, pw, fb].map(v => +v.toFixed(3)), rd]); if (evs.length > 10) evs.shift(); netSend(); }
  if (s.leap) { const f = fwd(a.yaw, 0); a.vel.y = 7.5; a.ground = false; a.kb.addScaledVector(f, 17); } else if (s.melee && a.ground) a.kb.addScaledVector(fwd(a.yaw, 0), 3.5); // step into the swing
  if (key === 'AA') { a.vel.y = 13.5 * Math.sqrt(pw); a.ground = false; a.hover = 2.6; }
  castId = a === me ? evId - 1 : 0; conjure(a, key, o, dir, pw, fb); castId = 0; return true;
}
function conjure(a, key, o, dir, pw, fb) { // runs on both screens
  const s = spell(key), E = els(key); a.castT = 0; a.runes.flare(key, dir);
  if (s.melee) { const n = +key[1]; a.swingT = 0; a.swingN = n; snd(E ? { W: 'water', F: 'fire', A: 'wind', R: 'rock' }[E[0]] : 'swing', o); if (typeof slashFx === 'function') slashFx(a, n, E ? EL[E[0]].c : 0xfff0d0); swings.push({ a, key, s, pw, fb, t: s.leap ? .34 : .16 }); return; }
  if (key[0] === 'b') snd('bow', o);
  { const q = V().copy(o).addScaledVector(dir, .55), hx = V(-dir.z, 0, dir.x).normalize(), hy = V().crossVectors(hx, dir); if (!s.self && E) for (let i = 0; i < 10; i++) { const w = i / 10 * 6.2832, x = V().addScaledVector(hx, Math.cos(w)).addScaledVector(hy, Math.sin(w)), e = E[i % E.length]; glow.emit(q.x + x.x * .55, q.y + x.y * .55, q.z + x.z * .55, x.x * 1.600, x.y * 1.600, x.z * 1.600, .4, .22, EL[e].c); } } // sparks off the rim
  snd({ F: 'fire', FF: 'fire', AF: 'fire', FR: 'fire', W: 'water', RW: 'water', A: 'wind', AA: 'wind', FW: 'wind', R: 'rock', RR: 'rock', AR: 'rock', WW: 'heal' }[key] || (E ? 'cast' : 'none'), o);
  if (key === 'WW') { for (let i = 0; i < 26; i++) glow.emit(a.pos.x + rnd(-.8, .8), a.pos.y + rnd(.2), a.pos.z + rnd(-.8, .8), 0, rnd(1.500, 3.5), 0, rnd(.5, 1.1), .35, 0x6fd8ff); return; }
  if (key === 'AA') { for (let i = 0; i < 24; i++) smoke.emit(a.pos.x, a.pos.y + .2, a.pos.z, rnd(-5, 5), rnd(1), rnd(-5, 5), .6, .5, 0xe8fff4, 1.2, 0, .6); return; }
  if (s.wall) {
    const l = Math.hypot(dir.x, dir.z) || 1, fx = dir.x / l, fz = dir.z / l;
    for (let i = -2; i <= 2; i++) { const x = o.x + fx * 2.6 - fz * i * .95, z = o.z + fz * 2.6 + fx * i * .95; if (!ground(x * 1.01, z * 1.01)) continue; const h = 2.7 - Math.abs(i) * .25 + rnd(.2), mesh = add(pillars[(i + 2) % 3], FX.wall, x, -h / 2, z); mesh.scale.y = h; mesh.rotation.y = rnd(3); obst.push({ x, z, r: .62, h, wall: 1, hp: 24 * pw, t: 8, mesh }); burst(V(x, .2, z), 5, 0xb09070, 3, .8, .9, smoke, 2, 1, .6); }
    return;
  }
  if (s.cloud) { zones.push({ kind: 'steam', a, pos: o.clone(), v: dir.clone().multiplyScalar(16), r: 3, t: 2.5, dps: 40 * pw, left: 34 * pw }); return; }
  throwShots(a, key, s, o, dir, pw, fb);
}
function throwShots(a, key, s, o, dir, pw, fb) {
  const n = s.n3 || 1, [hex, shape] = looks(key), right = V(-dir.z, 0, dir.x).normalize(), up = V().crossVectors(right, dir);
  for (let i = 0; i < n; i++) {
    const d = dir.clone(); if (n > 1) { const q = i / n * 6.283, w = n === 3 ? (i - 1) * s.spread : 0; if (n === 3) d.addScaledVector(right, w); else d.addScaledVector(right, Math.cos(q) * s.spread * (i % 2 ? 1 : .45)).addScaledVector(up, Math.sin(q) * s.spread * (i % 2 ? 1 : .45)); d.normalize(); }
    const lit = /F/.test(key), mesh = new T.Mesh(G[shape], FX[key] || FX[shape + (els(key)[0] || '')]);
    mesh.scale.setScalar(shape === 'arrow' ? .24 : shape === 'wave' ? .6 : s.r); scene.add(mesh); shots.push({ a, key, shape, s, pos: o.clone(), v: d.multiplyScalar(s.sp), t: s.life || 3.2, pw, fb, mesh, hex, lit, id: castId });
  }
}
/* Reactions: what happens when two spells meet in the air. Against an enemy they clash, with an ally they join into the mixed spell. */
const PLAIN = s => !els(s.key), GUST = s => s.key === 'A' || s.key === 'vA', has = (s, e) => els(s.key).includes(e), weight = s => s.s.dmg * s.pw;
const puddle = (kind, a, p, pw, r = 2.7) => { if (!ground(p.x * 1.01, p.z * 1.01)) return; const m = new T.Mesh(SHAPE.pool, FX[kind]); m.rotation.x = -Math.PI / 2; m.position.set(p.x, .03 + zones.length * .004, p.z); scene.add(m); zones.push({ kind, a, pos: V(p.x, 0, p.z), r, t: 5.4, mesh: m, pw }); };
const steamAt = (a, p) => zones.push({ kind: 'steam', a, pos: p.clone(), v: V(), r: 2.6, t: 2.6, dps: 0, left: 0 });
function reshape(sh, key) { const [hex, shape] = looks(key); scene.remove(sh.mesh); sh.key = key; sh.s = spell(key); sh.shape = shape; sh.hex = hex; sh.lit = /F/.test(key); sh.mesh = new T.Mesh(G[shape], FX[key] || FX[shape + (els(key)[0] || '')]); sh.mesh.scale.setScalar(sh.s.r); scene.add(sh.mesh); sh.v.setLength(sh.s.sp); sh.t = Math.max(sh.t, sh.s.life || 2); }
const near2 = p => p.distanceTo(me.pos) < 40, note = (p, text) => { if (near2(p)) label({ eye: V(p.x, p.y - .4, p.z) }, text); };
function clash(x, y, p) { // returns true if the two reacted; a shot that is used up gets t = -1
  const spend = (...q) => { for (const s of q) s.t = -1; }, puff = (c, n = 18, k = 6) => burst(p, n, c, k, .6, .5, glow, 3), single = s => !s.s.n3 && s.key.length === 1;
  if (x.a !== y.a && !foes(x.a).includes(y.a) && !foes(y.a).includes(x.a)) { // allies: two single elements become the mixed spell
    if (!single(x) || !single(y) || x.key === y.key) return false; const [q, r] = x.key < y.key ? [x, y] : [y, x], k = mix(x.key + y.key), key = SPELLS[k] ? k : [...k].reverse().join(''), dir = q.v.clone().normalize().add(r.v.clone().normalize()); if (!SPELLS[key] || dir.lengthSq() < .5) return false;
    dir.normalize(); puff(0xfff0c0, 30, 9); ringFx(p, 1.6, EL[r.key].c); note(p, SPELLS[key].n + '!'); snd('cast', p); spend(r); q.pw *= 1.25; q.pos.copy(p); if (SPELLS[key].cloud) { spend(q); zones.push({ kind: 'steam', a: q.a, pos: p.clone(), v: dir.multiplyScalar(16), r: 3, t: 2.5, dps: 40 * q.pw, left: 34 * q.pw }); } else { spend(q); throwShots(q.a, key, SPELLS[key], p, dir, q.pw, q.fb); } return true;
  }
  for (const [g, o] of [[x, y], [y, x]]) if (GUST(g) && !GUST(o)) { // wind turns light things around, stones only lose speed, a well drawn arrow cuts through
    if (o.key[0] === 'b' && (+o.key[1] > 5 || g.key === 'vA')) return false;
    spend(g); burst(p, 16, 0xe8fff4, 8, .5, .6, smoke, 0, .8, .6); snd('wind', p); if (has(o, 'R')) { o.v.multiplyScalar(.45); note(p, 'Slowed'); return true; }
    const to = o.a.eye ? o.a : { eye: V().copy(p).sub(o.v) }, sp = Math.min(60, o.v.length() * 1.1); o.a = g.a; o.v.copy(to.eye).sub(p).setLength(sp); if (o.s.g) o.v.y += o.s.g * to.eye.distanceTo(p) / sp / 2; o.t = 2.5; o.id = -1; note(p, 'Turned back!'); return true;
  }
  if (PLAIN(x) || PLAIN(y)) { const b = PLAIN(x) ? y : x; if (PLAIN(b) || b.key !== 'FF') return false; b.pos.copy(p); land(b, null, null); spend(x, y); note(p, 'Set off!'); return true; } // an arrow sets off a fireball
  const sharp = s => s.key[0] === 'b' && +s.key[1] > 5; if (sharp(x) !== sharp(y)) { const [q, o] = sharp(x) ? [x, y] : [y, x]; if (o.key === 'FF') { o.pos.copy(p); land(o, null, null); note(p, 'Set off!'); } spend(o); puff(o.hex, 20); snd('hit', p); q.pw *= .55; return true; } // so does the magic in its way
  const many = x.s.n3 || y.s.n3;
  if (!many) for (const [f, o] of [[x, y], [y, x]]) {
    if (has(f, 'F') && !has(f, 'W') && has(o, 'W') && !has(o, 'F')) { spend(f, o); steamAt(f.a, p); burst(p, 26, 0xf4f8fa, 6, 1.1, 1.6, smoke, -1, 1.4, .6); snd('water', p); note(p, 'Steam!'); return true; }
    if (o.key === 'R' && has(f, 'F') && !has(f, 'R')) { spend(f); puff(0xff6a1a, 26, 7); o.pos.copy(p); reshape(o, 'FR'); snd('fire', p); note(p, 'Molten!'); return true; }
    if (has(o, 'R') && !has(o, 'F') && !has(o, 'W') && has(f, 'W') && !has(f, 'R')) { spend(f, o); burst(p, 22, 0x4a3018, 5, .8, .8, smoke, 10, .4, .8); puddle('mud', f.a, p, 1, 2.3); snd('rock', p); note(p, 'Mud!'); return true; }
  }
  const [s, w] = weight(x) >= weight(y) ? [x, y] : [y, x], rest = 1 - weight(w) / weight(s); spend(w); puff(s.hex, 20); puff(w.hex, 14); snd('hit', p); shake = Math.max(shake, clamp(.25 - p.distanceTo(me.pos) * .015, 0, .2)); // the heavier one flies on, weakened
  if (s.key === 'FF' && w.key !== 'FF') { s.pos.copy(p); land(s, null, null); spend(s); } else if (rest < .2) spend(s); else s.pw *= rest; return true;
}
function stepClash(dt) { // closest approach of every pair during this step
  for (let i = shots.length; i-- > 1;) for (let j = i; j--;) {
    const x = shots[i], y = shots[j]; if (x.a === y.a || x.t < 0 || y.t < 0 || x.a.kind === 'beast' && y.a.kind === 'beast') continue; const dx = x.pos.x - y.pos.x, dy = x.pos.y - y.pos.y, dz = x.pos.z - y.pos.z, vx = x.v.x - y.v.x, vy = x.v.y - y.v.y, vz = x.v.z - y.v.z, v2 = vx * vx + vy * vy + vz * vz, u = clamp(-(dx * vx + dy * vy + dz * vz) / (v2 || 1), 0, dt), ally = !foes(x.a).includes(y.a) && !foes(y.a).includes(x.a), r = x.s.r + y.s.r + (ally ? 1.1 : .45);
    if ((dx + vx * u) ** 2 + (dy + vy * u) ** 2 + (dz + vz * u) ** 2 > r * r) continue; const p = V().copy(x.pos).addScaledVector(x.v, u).add(V().copy(y.pos).addScaledVector(y.v, u)).multiplyScalar(.5), ids = [x, y].map(s => s.id), net = !W && foe.kind === 'net' && ids[0] > 0 && ids[1] > 0;
    if (clash(x, y, p) && net) { const m = x.a === me ? 0 : 1; evs.push([evId++, '!mix', f2(p.x), f2(p.y), f2(p.z), ids[m], ids[1 - m], 1, 1, 1, rd]); if (evs.length > 10) evs.shift(); netSend(); }
  }
}
function theyClashed(p, theirs, ours) { // the other screen saw two shots meet: if both still fly here, they meet here too
  const x = shots.find(s => s.a === me && s.id === ours && s.t >= 0), y = shots.find(s => s.a === rival && s.id === theirs && s.t >= 0); if (x && y && x.pos.distanceTo(p) < 12 && y.pos.distanceTo(p) < 12) { x.pos.copy(p); y.pos.copy(p); clash(x, y, p); }
}
const swings = [];
function stepSwings(dt) { // a swing lands a moment after it starts; whoever is hit decides on their own screen
  for (const a of [me, foe]) a.swingT += dt;
  for (let i = swings.length; i--;) {
    const w = swings[i]; if ((w.t -= dt) > 0) continue; swings.splice(i, 1); const { a, s } = w; if (a.dead) continue; const f = fwd(a.yaw, 0), E = els(w.key);
    if (s.ring) { ringFx(a.pos, s.ring, EL[E[0]].c); for (let k = 0; k < 26; k++) { const q = k / 26 * 6.283; glow.emit(a.pos.x + Math.sin(q), a.pos.y + .4, a.pos.z + Math.cos(q), Math.sin(q) * 11, rnd(2), Math.cos(q) * 11, .4, .8, EL[E[0]].c); } }
    for (const b of foes(a)) {
      if (b.dead) continue; const d = V(b.pos.x - a.pos.x, 0, b.pos.z - a.pos.z), far = Math.max(0, Math.hypot(d.x, d.z) - (b.fat || 0)), high = Math.abs(b.pos.y - a.pos.y);
      if (s.ring) { if (far < s.ring && high < 1.7) strike(b, w, far > .1 ? d : f); }
      else if (far < s.reach && high < 2 && (far < 1 || (d.x * f.x + d.z * f.z) / d.length() > .35) && clearLine(a.eye, b.eye)) { strike(b, w, far > .1 ? d : f); burst(V(b.pos.x, b.pos.y + 1.1, b.pos.z), 12, E ? EL[E[0]].c : 0xffe9c0, 6, .35, .35); }
    }
    W?.swung(w);
    for (const o of obst) if (o.wall) { const x = o.x - a.pos.x, z = o.z - a.pos.z, q = Math.hypot(x, z); if (q < (s.ring || s.reach) + .4 && (s.ring || (x * f.x + z * f.z) / q > .2)) { o.hp -= s.dmg * 1.2 * w.pw; if (o.hp <= 0) o.t = 0; } }
    if (s.wave) { const k = 'v' + E, v = spell(k), o = V(a.pos.x, a.pos.y + (E === 'RR' ? .75 : 1.1), a.pos.z).addScaledVector(f, 1); throwShots(a, k, v, o, f, w.pw, w.fb); }
  }
}
function attack(a, sel, dir, draw = 1) { // sword and bow: falls back to the plain weapon when mana is short
  const n = a.swingT < 1.1 ? (a.swingN + 1) % 3 : 0, pre = a.cls === 'sword' ? 's' + n : 'b' + Math.round(clamp(draw, 0, 1) * 9); let key = pre + sel; if (sel && a.mana < spell(key).cost) { key = pre; if (a === me) lowMana = .6; } return cast(a, key, dir);
}
function threat(a) { // would something hit within a third of a second if a stood still?
  for (const w of swings) if (w.a !== a && foes(w.a).includes(a) && w.a.pos.distanceTo(a.pos) < (w.s.ring || w.s.reach) + .6) return true;
  for (const sh of shots) if (sh.a !== a && foes(sh.a).includes(a)) { const d = V(a.pos.x - sh.pos.x, a.pos.y + 1 - sh.pos.y, a.pos.z - sh.pos.z), v2 = sh.v.lengthSq(), t = d.dot(sh.v) / v2; if (t > 0 && t < .34 && d.addScaledVector(sh.v, -t).length() < 1.3 + (sh.s.blast || 0) * .5) return true; }
  return false;
}
function tellFoe(word) { evs.push([evId++, word, 0, 0, 0, 0, 0, 1, 1, 1, rd]); if (evs.length > 10) evs.shift(); netSend(); } // news about a block, sent like a cast
const foes = a => W ? W.foes(a) : [target(a)]; // everyone a's attacks can hit
const target = a => a === me ? foe : me;
const strike = (b, sh, dir, f = 1) => { const s = sh.s, e = sh.pw, w = s.dmg * e * f, near = sh.a === me || b === me; // how heavy it feels
  if (!b.dead && w > 9) { b.flinch = Math.min(.34, .12 + w * .008); b.flash = 1; if (near) { freeze = Math.max(freeze, Math.min(.13, (s.melee ? .035 : .01) + w * .0028)); punch = Math.max(punch, w * .12); shake = Math.max(shake, w * (b === me ? .016 : .007)); } cheer(w * .012, w > 17 ? 1 : 0); snd(w > 17 ? 'slam' : s.melee ? 'slice' : 'thud', b.pos); if (s.melee) snd('thud', b.pos); }
  b.hurt(s.dmg * e * f, { now: 1, by: sh.a, from: dir, pierce: s.pierce, melt: (s.melt || 0) * e * f, push: V(dir.x, 0, dir.z).normalize().multiplyScalar(s.push * e * f || 0).add(V(0, s.push * f * .22 || 0, 0)), burn: s.burn && [s.burn[0] * sh.fb, s.burn[1]], slow: s.slow, wet: s.wet }); };
function land(sh, body, ob) {
  const s = sh.s, p = sh.pos; // body: whoever was hit, ob: the wall or pillar that was hit
  if (body && !s.blast) strike(body, sh, sh.v); W?.landed(sh, body, ob);
  if (/W/.test(sh.key)) for (const z of [...zones]) if (z.kind === 'lava' && z.t > .3 && p.y < 2 && Math.hypot(p.x - z.pos.x, p.z - z.pos.z) < z.r + 1) { z.t = .25; zones.push({ kind: 'steam', a: sh.a, pos: V(z.pos.x, 1, z.pos.z), v: V(), r: 2.3, t: 2.5, dps: 9 * sh.pw, left: 22 }); } // water on lava = steam
  if (p.y < 2) for (const z of zones) if (z.t > .3 && z.mesh && Math.hypot(p.x - z.pos.x, p.z - z.pos.z) < z.r + 1) { if (z.kind === 'lava' && GUST(sh) && !z.fanned) { z.fanned = 1; z.r += 1.1; z.t = 5; burst(V(z.pos.x, .4, z.pos.z), 24, 0xff8a2a, 6, .8, .5); snd('fire', z.pos); note(V(z.pos.x, 1.5, z.pos.z), 'Fanned!'); } else if (z.kind === 'mud' && has(sh, 'F')) { z.t = .25; burst(V(z.pos.x, .4, z.pos.z), 12, 0xb09070, 3, 1, 1, smoke, -.5, 1, .5); note(V(z.pos.x, 1.5, z.pos.z), 'Baked dry'); } }
  if (ob && ob.wall) { ob.hp -= s.dmg * sh.pw; if (ob.hp <= 0) { ob.t = 0; if (has(sh, 'F') && !sh.melted) { sh.melted = 1; puddle('lava', sh.a, V(ob.x, 0, ob.z), sh.pw * .7, 2); note(V(ob.x, 1.5, ob.z), 'Molten!'); } else if (has(sh, 'W') && !sh.melted) { sh.melted = 1; puddle('mud', sh.a, V(ob.x, 0, ob.z), 1, 2); note(V(ob.x, 1.5, ob.z), 'Mud!'); } } }
  if (s.blast) {
    for (const b of foes(sh.a)) { const c = V(b.pos.x, clamp(p.y, b.pos.y, b.pos.y + 1.7), b.pos.z), d = Math.max(0, c.distanceTo(p) - (b.fat || 0)); if (!b.dead && d < s.blast + .4) strike(b, sh, c.sub(p), body === b ? 1 : 1 - .55 * d / (s.blast + .4)); }
    for (const o of obst) if (o.wall && o !== ob && Math.hypot(o.x - p.x, o.z - p.z) < s.blast) { o.hp -= s.dmg * .6; if (o.hp <= 0) o.t = 0; }
    if (s.pool && ground(p.x * 1.01, p.z * 1.01) && p.y < 3) { const m = new T.Mesh(SHAPE.pool, FX[s.pool]); m.rotation.x = -Math.PI / 2; m.position.set(p.x, .03 + zones.length * .004, p.z); scene.add(m); zones.push({ kind: s.pool, a: sh.a, pos: V(p.x, 0, p.z), r: 2.7, t: 5.5, mesh: m, pw: sh.pw }); }
    if (els(sh.key) === 'FF') { burst(p, 14, 0x3c302e, 5, 1.500, 1.8, smoke, -1.5, 2, .7); burst(p, 18, 0xe03c08, 6, .7, 2.2, smoke, -1, 1.6, .9); burst(p, 10, 0xffa830, 3.5, .5, 1.9, smoke, -1, 1, .9); burst(p, 2, 0xffc060, .5, .25, 5, glow, 0, 0, .6); burst(p, 30, 0xff8a2a, 13, .8, .4); shake = Math.max(shake, clamp(.5 - p.distanceTo(me.pos) * .02, 0, .4)); snd('boom', p); }
    else { burst(p, 26, sh.hex, 7, .6, .7, sh.lit ? glow : smoke, 12); burst(p, 8, sh.lit ? 0x40302c : 0x6b4a2c, 3, 1, 1.200, smoke, -.5, 1.200, .5); snd('rock', p); }
  } else { burst(p, s.n3 ? 5 : 14, sh.hex, 5, .45, .4, sh.lit || sh.key === 'W' || sh.key === 'AW' ? glow : smoke, 8); if (ob) snd('hit', p); }
}
function stepWorld(dt, t) {
  clock.value = t; stepSwings(dt); if (typeof stepSlashes === 'function') stepSlashes(dt);
  stepClash(dt);
  for (let i = shots.length; i--;) {
    const sh = shots[i], n = Math.ceil(sh.v.length() * dt / .3) || 1, h = dt / n; let gone = (sh.t -= dt) <= 0;
    for (let k = 0; k < n && !gone; k++) { sh.v.y -= sh.s.g * h; sh.pos.addScaledVector(sh.v, h); const b = foes(sh.a).find(b => touches(b, sh.pos, sh.s.r)); if (b) { land(sh, b); gone = true; } else { const o = solid(sh.pos); if (o) { land(sh, null, o); gone = true; } } }
    if (sh.key === 'A' || (sh.key[0] === 'v' && /A/.test(sh.key))) for (const z of zones) if (z.kind === 'steam' && z.a !== sh.a && z.pos.distanceTo(sh.pos) < z.r + 1.5) { z.a = sh.a; z.v.copy(sh.v).setLength(13); z.t = Math.max(z.t, 2); } // gust turns steam around
    if (gone) { scene.remove(sh.mesh); shots.splice(i, 1); continue; }
    const p = sh.pos, big = sh.s.r; sh.mesh.position.copy(sh.pos); sh.mesh.lookAt(V().copy(sh.pos).add(sh.v)); const shape = sh.shape; if (/rock|ball|chip/.test(shape)) sh.mesh.rotation.x += t * 9; else if (shape === 'gust') sh.mesh.rotation.z = t * 14; else if (shape !== 'arrow' && shape !== 'wave') sh.mesh.scale.z = big * Math.min(1, ((sh.s.life || 3.2) - sh.t) * 9 + .1); // tails grow out of the hand
    if (shape === 'arrow' || shape === 'wave') { if (/R/.test(sh.key) && shape === 'wave') smoke.emit(p.x, .3, p.z, rnd(-1, 1), rnd(1, 3), rnd(-1, 1), .7, 1, 0xa08468, .8, 4, .8); else if (els(sh.key) || Math.random() < .5) glow.emit(p.x - sh.v.x * .012, p.y - sh.v.y * .012, p.z - sh.v.z * .012, rnd(-.4, .4), rnd(-.2, .5), rnd(-.4, .4), .3, els(sh.key) ? .45 : .14, sh.hex); }
    else if (sh.key === 'A') smoke.emit(p.x + rnd(-.5, .5), p.y + rnd(-.5, .5), p.z + rnd(-.5, .5), 0, 0, 0, .3, .5, 0xe8fff4, .6, 0, .5);
    else if (/R/.test(sh.key) && !sh.lit) { if (Math.random() < .5) smoke.emit(p.x, p.y, p.z, 0, 0, 0, .5, big * 1.6, sh.key === 'RW' ? sh.hex : 0xc0a688, .5, sh.key === 'RW' ? 6 : 0, .55); }
    else if (sh.key === 'AW') { if (Math.random() < .5) smoke.emit(p.x, p.y, p.z, rnd(-.5, .5), rnd(-.5, .5), rnd(-.5, .5), .5, .3, 0xe4f8ff, .3, 0, .6); }
    else {
      for (let k = 0; k < 2; k++) glow.emit(p.x - sh.v.x * dt * k / 2, p.y - sh.v.y * dt * k / 2, p.z - sh.v.z * dt * k / 2, rnd(-.6, .6), rnd(-.3, .9), rnd(-.6, .6), rnd(.2, .5), big * (sh.lit ? 2 : .7), sh.hex, 0, sh.lit ? 0 : 7);
      if (sh.key === 'FF') { smoke.emit(p.x, p.y, p.z, rnd(-.5, .5), rnd(.5, 1.5), rnd(-.5, .5), .45, 1.200, 0xff5a10, -.4, 0, .75); if (Math.random() < .5) smoke.emit(p.x, p.y, p.z, 0, .8, 0, 1, .8, 0x3c302e, 1.200, 0, .5); }
      else if (sh.key === 'FR' && Math.random() < .5) smoke.emit(p.x, p.y, p.z, 0, .5, 0, .8, .6, 0x33292a, .8, 0, .6);
    }
  }
  for (let i = zones.length; i--;) {
    const z = zones[i]; z.t -= dt;
    if (z.t <= 0) { if (z.mesh) { scene.remove(z.mesh); } zones.splice(i, 1); continue; }
    if (z.kind === 'steam') { z.pos.addScaledVector(z.v, dt); z.v.multiplyScalar(Math.exp(-.9 * dt)); if (z.pos.y < 1) z.pos.y = 1; for (const b of foes(z.a)) if (z.left > 0 && touches(b, z.pos, z.r - .4)) { const d = Math.min(z.left, z.dps * dt); z.left -= d; b.hurt(d, { pierce: 1, by: z.a }); } /* one cloud can only do so much */ for (let k = 0; k < 3; k++) smoke.emit(z.pos.x + rnd(-.72, .72) * z.r, z.pos.y + rnd(-1, 1.5), z.pos.z + rnd(-.72, .72) * z.r, z.v.x * .5, .5, z.v.z * .5, rnd(.6, 1.2), 1.500, z.a === me ? 0xf4f8fa : 0xffcfc4, 1.6, 0, .42); }
    else { const f = Math.min(1, z.t * 2, (5.5 - z.t) * 6); z.mesh.scale.setScalar(Math.max(.01, f) * z.r / 2.7); const lava = z.kind === 'lava';
      for (const b of W ? foes(z.a) : [me, foe]) if (!b.dead && b.pos.y < .5 && Math.hypot(b.pos.x - z.pos.x, b.pos.z - z.pos.z) < z.r) { if (lava) b.hurt(9 * dt * z.pw, { melt: 16 * dt * z.pw, by: z.a }); else { b.mud = .12; } }
      if (lava) { if (Math.random() < dt * 22) glow.emit(z.pos.x + rnd(-1.800, 1.8), .1, z.pos.z + rnd(-1.800, 1.8), 0, rnd(1, 2.6), 0, .8, .4, 0xff8a2a); } }
  }
  for (let i = obst.length; i--;) { const o = obst[i]; if (!o.wall) continue; o.t -= dt; o.mesh.position.y += (o.h / 2 - .05 - o.mesh.position.y) * Math.min(1, dt * 12); if (o.t <= 0) { burst(V(o.x, 1, o.z), 9, 0xa08468, 4, .8, .9, smoke, 6, .4, .8); snd('rock', o.mesh.position); scene.remove(o.mesh); obst.splice(i, 1); } }
  const L = [...shots.filter(s => s.lit), ...zones.filter(z => z.kind === 'lava')]; lights.forEach((l, i) => { const s = L[i]; l.intensity = s ? 2.4 : 0; if (s) { l.position.copy(s.pos); l.position.y += .7; } });
}
function clearWorld() { swings.length = 0; mendIsland(); for (const s of shots) scene.remove(s.mesh); shots.length = 0; for (const z of zones) if (z.mesh) scene.remove(z.mesh); zones.length = 0; for (let i = obst.length; i--;) if (obst[i].wall) { scene.remove(obst[i].mesh); obst.splice(i, 1); } }

/* ---------- 6. bot ---------- */
function botStep(b, dt, me = target(b)) { // plays any class against anyone
  b.isBot = true; const ai = b.ai, lvl = +$('diff').value, d = V().subVectors(me.pos, b.pos), dist = Math.hypot(d.x, d.z), dx = d.x / (dist || 1), dz = d.z / (dist || 1), cls = b.cls;
  let w = Math.atan2(-dx, -dz) - b.yaw; w = Math.atan2(Math.sin(w), Math.cos(w)); b.yaw += w * Math.min(1, dt * 7);
  ai.turn -= dt; if (ai.turn <= 0) { ai.turn = rnd(.7, 2.2); ai.dir = Math.random() < .5 ? -1 : 1; }
  const [near, far] = { mage: [7, 14], sword: [1.6, 2.2], bow: [13, 24] }[cls], seen = clearLine(b.eye, me.eye), want = dist > far || !seen ? 1 : dist < near ? -1 : 0, side = cls === 'sword' ? (dist > 6 ? .45 : .2) : .9; let ix = dx * want - dz * ai.dir * side, iz = dz * want + dx * ai.dir * side; const rr = Math.hypot(b.pos.x, b.pos.z), rim = W ? 1e9 : safeR() * .79;
  if (rr > rim) { const k = (rr - rim) / 2; ix -= b.pos.x / rr * k; iz -= b.pos.z / rr * k; }
  for (const z of zones) if (z.kind !== 'steam' || z.a === me) { const zx = b.pos.x - z.pos.x, zz = b.pos.z - z.pos.z, q = Math.hypot(zx, zz) || .1; if (q < z.r + 1) { ix += zx / q * 1.500; iz += zz / q * 1.500; } }
  for (const o of obst) { const ox = b.pos.x - o.x, oz = b.pos.z - o.z, q = Math.hypot(ox, oz) || .1; if (q < o.r + 1.3 && o.h > b.pos.y + .4 && (ox * ix + oz * iz) < 0) { ix += -oz / q * ai.dir * 1.2; iz += ox / q * ai.dir * 1.2; } } // walk round things
  const l = Math.hypot(ix, iz) || 1, danger = shots.some(s => s.a === me && s.pos.distanceTo(b.pos) < 8) || (me.cls === 'sword' && dist < 4 && me.swingT < .16), slowk = [.65, .85, 1][lvl];
  ai.guard = (ai.guard || 0) - dt; if (cls === 'sword' && danger && ai.guard < -.6 && Math.random() < dt * [1, 5, 25][lvl]) { ai.guard = rnd(.4, .9); ai.sharp = Math.random() < [.03, .12, .28][lvl]; } b.block = b.stun <= 0 && cls === 'sword' && ai.guard > 0 && b.mana > 5 && b.swingT > .38;
  const dodge = danger && !b.block && Math.random() < dt * [.6, 2.500, 6][lvl], rush = (cls === 'sword' && dist > 5 && dist < 16 && Math.random() < dt * [.5, 1.2, 4][lvl]) || (cls === 'bow' && dist < 5 && Math.random() < dt * [1, 4, 5][lvl]), out = !b.ground && b.pos.y < 0;
  if (out && cls === 'mage' && b.mana > 18 && b.cd <= 0 && b.pos.y < 0 && b.pos.y > -8 && lvl) cast(b, 'AA', V(0, 1, 0));
  const open = seen;
  b.move(ix / l * slowk, iz / l * slowk, (dodge && Math.random() < .5) || (cls === 'sword' && !open && Math.random() < dt), ((dodge || rush) && rr < rim + 2) || (out && b.dashCd <= 0), dt);
  ai.t -= dt; b.sel = cls === 'mage' || ai.next.length < 3 ? ai.next : ''; if (phase !== 'play' || (!W && phaseT < 1.200)) { b.draw = 0; return; }
  const aim = s => {
    const pt = me.eye; pt.y -= s.blast ? 1 : .25; if (s.sp) { const tt = dist / s.sp, ld = [.2, .6, .95][lvl]; pt.x += me.vel.x * tt * ld; pt.z += me.vel.z * tt * ld; pt.y += .5 * s.g * tt * tt; }
    const er = [1.5, .7, .25][lvl] * Math.max(.6, dist / 14); pt.add(V(rnd(-er, er), rnd(-er, er) * .4, rnd(-er, er))); const v = pt.sub(b.eye).normalize(); b.pitch = Math.asin(v.y); return v;
  };
  const choose = l => ai.next = l[Math.random() * l.length | 0];
  if (cls === 'sword') { if (dist < (ai.next === 'FF' || ai.next === 'WW' ? 4 : 2.9) || (ai.next === 'AA' && dist < 8 && dist > 4) || (ai.next === 'RR' && dist < 13)) { if (ai.t <= 0 && !b.block && attack(b, ai.next, fwd(b.yaw, 0))) { ai.t = [.5, .15, 0][lvl]; choose(dist > 5 ? ['AA', 'RR'] : ['', '', 'F', 'R', 'W', 'FR', 'FW', 'FF', 'WW', 'A']); } } else if (Math.random() < dt * .8) choose(dist > 5 ? ['AA', 'RR', 'F'] : ['', 'F', 'R']); return; }
  if (cls === 'bow') { if (!open && b.draw > .9) return; if (ai.t <= 0) { b.draw = Math.min(1, b.draw + dt / DRAW); if (b.draw >= (dist < 7 ? .45 : ai.hold)) { const dir = aim(spell('b' + Math.round(b.draw * 9) + ai.next)); if (attack(b, ai.next, dir, b.draw)) { b.draw = 0; ai.hold = rnd(.75, 1); ai.t = [rnd(.8, 1.6), rnd(.3, .8), rnd(0, .25)][lvl]; choose(dist < 9 ? ['WW', 'W', 'WW', 'FF', 'AA'] : ['', '', 'F', 'A', 'R', 'W', 'AF', 'FF', 'AA', me.ar > 30 ? 'RR' : 'WW']); } } } return; }
  if (!open && !/^(FW|WW|FF)$/.test(ai.next)) return; if (ai.t <= 0 && cast(b, ai.next, aim(SPELLS[ai.next] || SPELLS[ai.next = 'F']))) {
    const pool = ['F', 'W', 'R', 'AW', 'AF', 'F']; if (me.ar > 25) pool.push('FR', 'FW', 'FR'); if (dist < 8) pool.push('AR', 'A', 'AR', 'A'); if (b.hp < 50) pool.push('WW', 'RR'); if (lvl) pool.push('FF', 'FW', 'RW');
    if (Math.hypot(me.pos.x, me.pos.z) > rim) pool.push('A', 'A', 'W'); choose(pool); ai.t = [rnd(1.8, 2.8), rnd(1, 1.7), rnd(.55, 1)][lvl];
  }
}

/* ---------- crumbling island: colliders, dust, sound ---------- */
const cheer = (n, loud = 0) => { if (W) return; crowd.value = Math.min(1, crowd.value + n); if (loud) snd(loud > 1 ? 'roar' : 'ooh'); };
let rumble = 0, murmur = null; const fallenObst = [];
function stepCrowd(dt) { // the stands calm down by themselves; their murmur follows how excited they are
  crowd.value = Math.max(.12, crowd.value - dt * .16); if (!ac || ac.state !== 'running') return;
  if (!murmur) { const n = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = n.getChannelData(0); let a = 0; for (let i = 0; i < d.length; i++) { a = a * .97 + rnd(-1, 1) * .03; d[i] = a * 5 * (.75 + .25 * Math.sin(i / ac.sampleRate * 6.283185 * 5 / 3) * Math.sin(i / ac.sampleRate * 6.283185 * 7 / 3)); } const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = n; s.loop = true; f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = .5; g.gain.value = 0; s.connect(f).connect(g).connect(ac.destination); s.start(); murmur = { f, g }; }
  murmur.g.gain.setTargetAtTime(mute || paused || mode === 'menu' || W ? 0 : .025 + crowd.value * .16, ac.currentTime, .15); murmur.f.frequency.setTargetAtTime(450 + crowd.value * 650, ac.currentTime, .2);
}
function stepIsland(dt) {
  const t0 = quake.value, t = quake.value += dt;
  BANDS.forEach((b, j) => {
    if (t0 < b.at - WARN && t >= b.at - WARN) { cheer(.3); snd('crack'); if (phase === 'play') say('The floor is breaking', 'Move to the middle', 1800); }
    if (t > b.at - WARN && t < b.at + 1.5) { rumble = Math.max(rumble, .1); for (let i = 0; i < 2; i++) { const a = rnd(6.283), d = rnd(b.r0, b.r1); smoke.emit(Math.cos(a) * d, .1, Math.sin(a) * d, 0, rnd(.5, 1.5), 0, .9, 1, 0x9a8468, 1.2, 0, .45); } }
    for (const c of CHUNKS[j]) if (t0 < c.at && t >= c.at) { snd('rock', V(c.x, 0, c.z)); for (let i = 0; i < 6; i++) smoke.emit(c.x + rnd(-2.5, 2.5), rnd(.3), c.z + rnd(-2.5, 2.5), rnd(-1, 1), rnd(-3, 1), rnd(-1, 1), 1.4, 1.8, 0x8a735a, 2.4, 1, .6); shake = Math.max(shake, clamp(.3 - Math.hypot(c.x - me.pos.x, c.z - me.pos.z) * .012, 0, .3)); }
  });
  for (let i = obst.length; i--;) { const o = obst[i]; if (o.wall) { if (!ground(o.x, o.z)) o.t = 0; } else if (o.c && t >= o.c.at) { fallenObst.push(o); obst.splice(i, 1); } }
  for (const z of zones) if (z.mesh && !ground(z.pos.x, z.pos.z)) z.t = 0;
  rumble = Math.max(0, rumble - dt * .4); if (rumble > .02) shake = Math.max(shake, rumble);
}
function mendIsland() { quake.value = 0; rumble = 0; obst.push(...fallenObst.splice(0)); }

/* ---------- 7. match ---------- */
let mode = 'menu', phase = 'idle', phaseT = 0, side = 0, matchNo = 0, ready = 0, flash = 0, mark = 0, lowMana = 0, paused = false;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('ffd.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('ffd.' + k, JSON.stringify(v)); } catch { } } };
let build = store.get('build', [1, 2, 2, 1]); if (!Array.isArray(build) || build.length !== 4 || build.some(v => !(v >= 0 && v <= 3)) || build.reduce((a, b) => a + b) > PTS) build = [1, 2, 2, 1];
let myClass = store.get('cls', 'mage'); if (!Object.prototype.hasOwnProperty.call(CLASS, myClass)) myClass = 'mage';
const me = new Actor('me', 0x1f7f8c, 0xffc65c), bot = new Actor('bot', 0x8e2f45, 0xe9d6c0), rival = new Actor('net', 0x8e2f45, 0xe9d6c0); let foe = bot;
rival.m.g.visible = false;
const say = (a, b = '', ms = 1600) => { $('bigt').textContent = a; $('bigs').textContent = b; $('big').style.opacity = 1; clearTimeout(say.t); if (ms) say.t = setTimeout(() => $('big').style.opacity = 0, ms); };
function startMatch(kind) {
  foe = kind === 'net' ? rival : bot; if (foe === bot) { const c = $('bcls').value; bot.setClass(CLASS[c] ? c : Object.keys(CLASS)[Math.random() * 3 | 0]); } bot.m.g.visible = foe === bot; rival.m.g.visible = foe === rival;
  bot.name = 'Training bot, ' + CLASS[bot.cls].n.toLowerCase(); me.deaths = foe.deaths = 0; if (foe === bot) side = 0; startRound();
}
function startRound() {
  clearWorld(); me.build = [...build]; if (me.cls !== myClass) sel = []; me.setClass(myClass); deck(); me.sel = sel.join(''); me.reset(side); me.fell = foe.fell = false; look.yaw = me.yaw; look.pitch = -.05; if (foe === bot) { bot.build = [1, 2, 1, 2]; bot.reset(1 - side); Object.assign(bot.ai, { t: 1.500, next: bot.cls === 'mage' ? 'F' : '', hold: .9 }); } else { rd++; foe.pos.set(0, 0, side ? SPAWN : -SPAWN); foe.dead = false; foe.hp = 100; foe.ar = foe.maxAr; foe.acc = 0; }
  phase = 'play'; phaseT = 0; say('Round ' + (me.deaths + foe.deaths + 1), foe.name, 1300);
}
function fallen(a) { // called on whichever screen sees it first
  if (W) return W.fallen(a);
  burst(a.eye, 40, a === me ? 0x57d0de : 0xff6a7a, 8, 1, .7); cheer(1, 2); snd('die', a.pos); if (phase !== 'play') return;
  phase = 'over'; phaseT = 0; if (a !== me) snd('win'); if (me.deaths >= WIN || foe.deaths >= WIN) { say(a === me ? 'Defeat' : 'Victory', '', 2600); } else say(a === me ? 'You fell' : 'Round won', a.fell ? 'Into the pit' : '', 2200); if (mode === 'online') netSend();
}
function matchStep(dt) {
  phaseT += dt; if (phase === 'play' || phase === 'over') stepIsland(dt);
  if (phase === 'over' && phaseT > 2.8 && (foe !== rival || agreed())) { if (me.deaths >= WIN || foe.deaths >= WIN) { phase = 'match'; openMenu('match'); } else startRound(); }
}

/* ---------- 8. online ----------
   Each player owns their position, health and deaths, and shares them through room presence (latest wins, may drop).
   Pairing: vs = who I duel, k = random key of this pairing, pk = the key I heard from them. Live once both keys are echoed,
   so a reload or a quick leave and rejoin always starts clean. rd = round number: old news never leaks into a new round.
   t = a clock that only grows: it is the heartbeat, and it lets us ignore updates that arrive out of order. */
let room = null, vs = null, live = false, key = 0, heardKey = 0, rd = 0, seen = 0, tick = 0, lastNet = 0, lastStep = 0, bg = false, netNote = '';
const STALE = 5000, GONE = 2500, track = new Map(), title0 = document.title; // ms without news before a player counts as lost; GONE when the room no longer lists them
const num = (v, a, b, d = 0) => typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : d;
const netMsg = t => { if ($('net').textContent !== t) $('net').textContent = t; };
const myPeer = () => room?.peers().find(p => p.sameTab)?.peer;
const f2 = v => Math.round(v * 100) / 100;
const share = o => { try { Promise.resolve(room.presence(o)).catch(() => { }); } catch { } };
const beat = () => tick = Math.max(tick + 1, Date.now());
function netSend() {
  if (!room || mode !== 'online') return; lastNet = performance.now(); const a = me;
  share({ on: 1, t: beat(), aw: bg && !live ? 1 : 0, n: a.name, vs, k: key, pk: heardKey, rd, m: matchNo, rdy: ready, d: a.deaths, fd: live ? rival.deaths : 0, hp: Math.ceil(a.hp * 10) / 10, ar: f2(a.ar), mx: a.maxAr, p: [f2(a.pos.x), f2(a.pos.y), f2(a.pos.z)], v: [f2(a.vel.x + a.kb.x), f2(a.vel.y), f2(a.vel.z + a.kb.z)], y: f2(a.yaw), pt: f2(a.pitch), el: a.sel, cl: a.cls, sk: a.skin, bl: a.block ? 1 : 0, dr: f2(a.draw), g: a.ground ? 1 : 0, fl: (a.burnT > 0 ? 1 : 0) + (a.slowT > 0 ? 2 : 0) + (a.wetT > 0 ? 4 : 0) + (a.stun > 0 ? 8 : 0), fell: a.fell ? 1 : 0, ev: evs.slice() });
}
function netBye() { // said a few times, because one update can get lost
  const bye = () => { if (room && mode !== 'online') share({ on: null, vs: null, k: null, pk: null, ev: null, t: beat() }); }; bye(); setTimeout(bye, 250); setTimeout(bye, 900);
}
function pair(p) { vs = p; live = false; key = 1 + Math.random() * 1e9 | 0; heardKey = 0; rd = 0; seen = 0; matchNo = 0; ready = 0; if (foe === rival) me.deaths = 0; evs.length = 0; netSend(); }
function unpair(title, sub) { const was = live; pair(null); if (was) { closeMenu(); startMatch('bot'); say(title, sub, 2500); } }
function listen() { // keep the newest state of every other player, and when it came
  if (!room) return; const now = performance.now(), here = new Set();
  for (const q of room.peers()) {
    if (q.sameTab || q.kind !== 'viewer') continue; here.add(q.peer); const p = q.presence || {}, t = num(p.t, 0, 1e15); let r = track.get(q.peer);
    if (!r) track.set(q.peer, r = { peer: q.peer, p, t, at: now, n: 1 }); else if (t > r.t || t < r.t - 1e4) Object.assign(r, { p, t, at: now, n: r.n + 1 }); r.here = true;
  }
  for (const [id, r] of track) if (!here.has(id)) { r.here = false; if (now - r.at > STALE) track.delete(id); }
}
const agreed = () => { const p = track.get(vs)?.p; return !!p && p.m === matchNo && p.d === rival.deaths && p.fd === me.deaths; }; // both screens know the same score
function netStep(dt) {
  if (mode !== 'online' || !room) return; const now = performance.now(), gap = now - lastStep; lastStep = now;
  if (gap > 2000) for (const r of track.values()) r.at += gap; // it was this computer that stopped, not them
  listen(); const mine = myPeer(); if (!mine) { netNote = 'Reconnecting.'; return; }
  const o = vs && track.get(vs), p = o?.p, quiet = o ? now - o.at : 0;
  netNote = live ? quiet > 1200 ? 'Your friend\'s connection is slow.' : '' : 'Waiting for your friend. The bot will keep you busy.';
  if (vs) {
    if (!o || quiet > (o.here ? STALE : GONE)) unpair('Connection lost', 'Sparring with the bot until your friend is back');
    else if (p.on !== 1 || (p.vs && p.vs !== mine) || (live && (p.vs !== mine || p.pk !== key || p.k !== heardKey)) || (!live && (bg || p.aw === 1))) unpair('Friend left', 'Sparring with the bot until someone joins');
    else if (live) hear(p, dt);
    else if (p.vs === mine) { heardKey = num(p.k, 0, 1e10); if (heardKey && p.pk === key) { live = true; side = mine < vs ? 0 : 1; closeMenu(); startMatch('net'); netSend(); hear(p, dt); } }
  } else {
    const all = [...track.values()].filter(r => r.p.on === 1 && r.n > 1 && now - r.at < 2500), free = all.filter(r => r.p.vs === mine || !r.p.vs && r.p.aw !== 1).sort((a, b) => (b.p.vs === mine) - (a.p.vs === mine) || (a.peer < b.peer ? -1 : 1));
    if (bg) document.title = free.length ? 'Your friend is here! ' + title0 : title0; else if (free[0]) pair(free[0].peer); else if (all.some(r => r.p.vs)) netNote = 'Two players are dueling. You are next. The bot will keep you busy.'; else if (all.length) netNote = 'Your friend has the game open in a hidden tab. The bot will keep you busy.';
  }
  if (performance.now() - lastNet > 40) netSend();
}
const lead = () => clamp((window.p2p?.ping ?? 140) / 2000, .02, .16); // how old news is when it arrives, in seconds
function glide(a, to, at, dt) { // moves another player along the last known course instead of from one update to the next
  const age = Math.min((performance.now() - at) / 1000, .22) + lead(), x = to.x + a.vel.x * age, z = to.z + a.vel.z * age, y = to.y + (a.ground ? 0 : a.vel.y * Math.min(age, .12));
  if (Math.hypot(x - a.pos.x, y - a.pos.y, z - a.pos.z) > 7) { a.pos.set(x, y, z); return; } const k = 1 - Math.exp(-10 * dt); a.pos.x += a.vel.x * dt; a.pos.z += a.vel.z * dt; a.pos.x += (x - a.pos.x) * k; a.pos.z += (z - a.pos.z) * k; a.pos.y += (y - a.pos.y) * (1 - Math.exp(-16 * dt));
}
function hear(p, dt) { // everything here came from another computer: check it
  const a = rival; a.name = String(p.n || 'Friend').slice(0, 16); if (Object.prototype.hasOwnProperty.call(CLASS, p.cl)) a.setClass(p.cl, p.sk);
  if (p.m === matchNo && p.rd === rd) {
    const P = Array.isArray(p.p) ? p.p : [], W = Array.isArray(p.v) ? p.v : []; a.vel.set(num(W[0], -40, 40), num(W[1], -60, 40), num(W[2], -40, 40));
    glide(a, V(num(P[0], -90, 90), num(P[1], -60, 60), num(P[2], -90, 90)), track.get(vs)?.at || 0, dt);
    let w = num(p.y, -1e4, 1e4) - a.yaw; a.yaw += Math.atan2(Math.sin(w), Math.cos(w)) * Math.min(1, dt * 16); a.pitch = num(p.pt, -1.6, 1.6); a.ground = p.g === 1; a.sel = String(p.el || '').replace(/[^WFAR]/g, '').slice(0, 2);
    const fl = num(p.fl, 0, 15); a.burnT = fl & 1; a.slowT = fl & 2; a.wetT = fl & 4; a.stun = fl & 8; a.maxAr = num(p.mx, 30, 150, 55); a.block = p.bl === 1; a.draw = num(p.dr, 0, 1); a.fell = p.fell === 1;
    const hp = num(p.hp, 0, 100), ar = num(p.ar, 0, 150), was = a.hp + a.ar; if (hp + ar < was && !a.dead) a.acc += was - hp - ar; a.hp = hp; a.ar = ar; a.dead = hp <= 0;
    const d = num(p.d, 0, WIN); if (d > a.deaths) { const both = phase === 'over'; a.deaths = d; fallen(a); if (both) say(d >= WIN && me.deaths >= WIN ? 'Draw' : 'Both fell', '', 2200); }
  }
  if (phase === 'over' && p.m === matchNo && num(p.rd, 0, 1e6) === rd + 1 && agreed() && me.deaths < WIN && a.deaths < WIN) startRound(); // they are already in the next round
  if (Array.isArray(p.ev)) for (const e of p.ev) {
    if (!Array.isArray(e) || !(num(e[0], 0, 1e9) > seen)) continue; const r = num(e[10], 0, 1e6); if (r > rd) break; // cast in a round we have not started yet: keep for later
    seen = e[0]; if (e[1] === '!mix') { if (r === rd && phase === 'play') theyClashed(V(num(e[2], -90, 90), num(e[3], -60, 60), num(e[4], -90, 90)), num(e[5], 0, 1e9), num(e[6], 0, 1e9)); continue; } if (r === rd && (e[1] === '!stun' || e[1] === '!parry')) { rival.parried(); if (e[1] === '!stun') me.dazed(); continue; } if (r !== rd || phase !== 'play' || typeof e[1] !== 'string' || e[1][0] === 'v' || !spell(e[1])) continue; const q = e.slice(2, 10).map(v => num(v, -60, 60)); if (q.length < 8) continue; const dir = V(q[3], q[4], q[5]); if (dir.lengthSq() < .1) continue; castId = e[0]; conjure(rival, e[1], V(q[0], q[1], q[2]), dir.normalize(), clamp(q[6], .8, 1.25), clamp(q[7], 1, 1.6)); castId = 0;
  }
  if (ready > matchNo && num(p.rdy, 0, 1e6) > matchNo) { matchNo++; closeMenu(); startMatch('net'); netSend(); }
}
(async () => {
  let r = null; try { r = window.claude?.use ? await window.claude.use('room') : null; } catch { }
  room = r; if (!r) { netMsg('Online play is not available in this view. Both players need to be signed in to Claude and invited to this page.'); return; }
  r.onPeers(() => { listen(); if (mode === 'menu') { const on = r.peers().filter(p => !p.sameTab && p.presence?.on === 1); netMsg(!on.length ? r.hint || 'Invite your friends, then all press Duel online or Enter the dungeon.' : on.every(p => p.presence.vs) ? 'A duel is running. Press Duel online to wait for a place.' : 'Someone is in the arena. Press Duel online to face them.'); } }, () => { const m = 'The online connection closed. Reload the page to reconnect.'; if (mode === 'online') unpair('Connection closed', 'Reload the page to reconnect'); room = null; netNote = m; netMsg(m); });
  if (mode === 'online') netSend();
})();
addEventListener('pagehide', () => { if (room && mode === 'online') share({ on: null, vs: null, k: null, pk: null, ev: null, t: beat() }); });
// Browsers stop drawing hidden tabs. A running duel goes on without pictures, so hiding the tab is not a free pause.
let simT = 0;
setInterval(() => {
  const now = performance.now(); if ((mode !== 'online' && !W) || !room || now - last < 400) return; if (!bg) { bg = true; simT = last; }
  let left = Math.min(2, (now - simT) / 1000); simT = now; if (!live && !W) { netStep(.05); return; }
  for (; left > 0 && (live || W); left -= .05) step(Math.min(.05, left), now / 1000 - left);
}, 250);

/* ---------- 9. input ---------- */
const keys = {}, look = { yaw: 0, pitch: -.05 }; let dashQ = false, jumpQ = false, sel = [], fresh = true, locked = false, noLock = coarse, drag = null;
const pick = e => { if (sel.length >= 2 || !fresh) sel = []; sel.push(e); fresh = true; me.sel = sel.join(''); snd('pick'); deck(); };
function aimDir() { // where the crosshair points, seen from the mage's hands
  const d = fwd(look.yaw, look.pitch), p = cam.position.clone(), o = me.eye.addScaledVector(fwd(look.yaw, 0), .6); let s = Math.max(2, V().subVectors(o, p).dot(d) + .6); p.addScaledVector(d, s);
  for (; s < 70; s += .35) { if (foes(me).some(b => touches(b, p, .1)) || solid(p)) break; p.addScaledVector(d, .35); } return p.sub(o).normalize();
}
const fire = () => { if (paused || mode === 'menu') return; if (me.cls !== 'mage') { held = true; return; } if (!sel.length) return; me.yaw = look.yaw; if (cast(me, mix(sel), aimDir())) { fresh = false; } };
const clearSel = () => { sel = []; me.sel = ''; deck(); };
let guard = false; // right button: shield or aim
function weaponStep(dt, act) { me.isBot = false; // every frame for swordsman and bowman
  me.block = act && me.stun <= 0 && me.cls === 'sword' && guard && me.mana > 1 && me.swingT > .38 && !me.dead;
  if (me.cls === 'sword' && act && held && me.cd <= 0 && !me.block) { if (attack(me, mix(sel), fwd(look.yaw, 0))) fresh = false; }
  if (me.cls === 'bow') { if (act && held && phase === 'play' && !me.dead && me.stun <= 0) { if (me.cd <= 0) me.draw = Math.min(1, me.draw + dt / DRAW); } else if (me.draw > 0) { if (act && me.draw > .12) { if (attack(me, mix(sel), aimDir(), me.draw)) fresh = false; } me.draw = 0; } }
}
const playing = () => mode !== 'menu' && $('menu').hidden;
function lock() { if (noLock) return; try { const p = canvas.requestPointerLock(); p?.catch?.(() => { if (!locked) noLock = true; }); } catch { noLock = true; } }
document.addEventListener('pointerlockerror', () => { noLock = true; });
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvas; if (!locked && playing() && !noLock) openMenu('pause'); });
addEventListener('keydown', e => {
  if (!playing()) return; if (['Space', 'Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); if (e.repeat) return; keys[e.code] = true;
  if (W && W.key(e.code)) return; if (e.code === 'KeyC') clearSel(); if (e.code === 'Space') jumpQ = true; if (e.code.startsWith('Shift')) dashQ = true; if (e.code === 'KeyM') mute = !mute; if (e.code === 'Escape') openMenu('pause');
  const i = ['KeyQ', 'KeyE', 'KeyR', 'KeyF'].indexOf(e.code), j = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code); if (i >= 0 || j >= 0) pick(ELS[Math.max(i, j)]);
});
addEventListener('keyup', e => { keys[e.code] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; held = guard = false; });
const turn = (dx, dy, k = .0023) => { k *= cam.fov / 62; look.yaw -= dx * k; look.pitch = clamp(look.pitch - dy * k, -1.2, 1.1); };
let held = false;
canvas.addEventListener('mousedown', e => { if (!playing() || coarse) return; if (!locked && !noLock) { lock(); return; } if (e.button === 2) { if (me.cls === 'mage') clearSel(); else guard = true; return; } if (locked) { held = true; fire(); } else { drag = { m: 0 }; if (me.cls !== 'mage') held = true; } });
addEventListener('mouseup', e => { if (e.button === 2) { guard = false; return; } held = false; if (drag && drag.m < 6 && playing() && me.cls === 'mage') fire(); drag = null; });
addEventListener('mousemove', e => { if (!playing() || coarse) return; if (locked) turn(e.movementX, e.movementY); else if (drag) { drag.m += Math.abs(e.movementX) + Math.abs(e.movementY); turn(e.movementX, e.movementY, .005); } });
canvas.addEventListener('contextmenu', e => e.preventDefault());
const stick = { id: null, x: 0, y: 0, dx: 0, dy: 0 }, swipe = { id: null, x: 0, y: 0 };
canvas.addEventListener('touchstart', e => { for (const t of e.changedTouches) if (t.clientX < innerWidth * .45 && stick.id === null) { Object.assign(stick, { id: t.identifier, x: t.clientX, y: t.clientY, dx: 0, dy: 0 }); $('stick').hidden = false; $('stick').style.left = t.clientX + 'px'; $('stick').style.top = t.clientY + 'px'; $('stick').firstElementChild.style.transform = ''; } else if (swipe.id === null) Object.assign(swipe, { id: t.identifier, x: t.clientX, y: t.clientY }); e.preventDefault(); }, { passive: false });
canvas.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === stick.id) { let x = (t.clientX - stick.x) / 50, y = (t.clientY - stick.y) / 50; const l = Math.max(1, Math.hypot(x, y)); stick.dx = x / l; stick.dy = y / l; $('stick').firstElementChild.style.transform = `translate(${stick.dx * 40}px,${stick.dy * 40}px)`; } else if (t.identifier === swipe.id) { turn(t.clientX - swipe.x, t.clientY - swipe.y, .006); swipe.x = t.clientX; swipe.y = t.clientY; } e.preventDefault(); }, { passive: false });
const tend = e => { for (const t of e.changedTouches) if (t.identifier === stick.id) { stick.id = null; stick.dx = stick.dy = 0; $('stick').hidden = true; } else if (t.identifier === swipe.id) swipe.id = null; };
canvas.addEventListener('touchend', tend); canvas.addEventListener('touchcancel', tend);
$('tcast').addEventListener('pointerdown', fire); for (const k of ['pointerup', 'pointercancel']) { $('tcast').addEventListener(k, () => held = false); $('tguard').addEventListener(k, () => guard = false); } $('tguard').addEventListener('pointerdown', () => guard = true); $('tjump').addEventListener('pointerdown', () => jumpQ = true); $('tdash').addEventListener('pointerdown', () => dashQ = true); $('tmenu').addEventListener('click', () => openMenu('pause'));

/* ---------- 10. hud and menu ---------- */
$('els').innerHTML = ELS.map((e, i) => `<button class="el" id="el-${e}" style="--k:var(--${e})">${icon(e)}<b>${EL[e].n}${coarse ? '' : ` (${EL[e].key})`}</b><small></small></button>`).join('');
for (const e of ELS) $('el-' + e).addEventListener('pointerdown', () => pick(e));
const pre = { mage: '', sword: 's0', bow: 'b9' };
function deck() {
  const P = pre[me.cls], key = P + mix(sel), s = spell(key); $('spell').textContent = s ? s.n : 'Choose an element'; $('sdesc').textContent = s ? s.t + (s.cost ? ' ' + s.cost + ' mana' : '') : 'Press one for a basic spell, two to mix them.';
  for (const e of ELS) { const b = $('el-' + e), n = sel.filter(x => x === e).length; b.classList.toggle('on', n > 0); b.classList.toggle('two', n > 1); b.lastElementChild.textContent = spell(P + (sel.length === 1 && fresh ? mix([sel[0], e]) : e)).n; }
  $('keys').innerHTML = 'WASD move, Space jump, Shift dash<br>' + { mage: 'Click cast, C or right click clear', sword: 'Click swing, hold right click to block', bow: 'Hold click to draw, right click to aim' }[me.cls] + (W ? '<br><b>X open, turn, lift a friend</b>' : '') + '<br>C no element, M sound, Esc menu'; $('tguard').hidden = me.cls === 'mage'; $('tguard').textContent = me.cls === 'sword' ? 'Block' : 'Aim'; $('tcast').textContent = { mage: 'Cast', sword: 'Swing', bow: 'Draw' }[me.cls];
}
let statT = 0, statAt = 0; const numbers = []; function label(a, text) { number(a, 0, text); }
function number(a, n, text) { const d = document.createElement('div'); d.className = 'num'; d.textContent = text || Math.round(n); d.style.fontSize = text ? '26px' : clamp(17 + n * .55, 19, 40) + 'px'; if (text) { d.style.whiteSpace = 'nowrap'; d.style.marginLeft = '-50px'; } if (text) d.style.color = '#fff0b8'; else if (a === me) d.style.color = '#ff9d8c'; $('nums').append(d); numbers.push({ d, p: a.eye.add(V(rnd(-.3, .3), text ? 1.1 : .7, 0)), t: text ? 1.3 : .9 }); }
const bar = (id, v) => { $(id).style.transform = `scaleX(${clamp(v, 0, 1).toFixed(3)})`; }, txt = (id, v) => { if ($(id).textContent !== v) $(id).textContent = v; };
function hud(dt) {
  bar('mhp', me.hp / 100); bar('mar', me.ar / me.maxAr); bar('mmp', me.mana / 100); txt('hpn', '' + Math.ceil(me.hp)); txt('arn', '' + Math.ceil(me.ar)); txt('mpn', '' + Math.floor(me.mana)); bar('fhp', foe.hp / 100); bar('far', foe.ar / foe.maxAr);
  if ((statT += 1) >= 30) { const q = performance.now(), n = window.p2p, v = n?.ping !== undefined && (live || W); txt('stat', v || mode === 'online' || W ? `${v ? (n.via === 'relay' ? 'Relay ' : 'Direct ') + Math.round(n.ping / 2) + ' ms, ' : ''}${Math.round(statT * 1000 / Math.max(1, q - statAt))} fps` : ''); statT = 0; statAt = q; }
  txt('fname', foe.name); txt('score', `You ${Math.min(foe.deaths, WIN)} : ${Math.min(me.deaths, WIN)}`); txt('note', mode === 'online' ? window.p2p?.status || netNote : '');
  lowMana -= dt; txt('state', lowMana > 0 ? 'Not enough mana' : [me.burnT > 0 && 'Burning', me.block && 'Blocking', me.stun > 0 && 'Stunned', me.mud > 0 && 'Stuck in mud', me.slowT > 0 && 'Slowed', me.wetT > 0 && 'Soaked'].filter(Boolean).join(', '));
  flash = Math.max(0, flash - dt * 1.8); $('hurt').style.opacity = (flash * .8).toFixed(2); mark -= dt; $('cross').style.transform = me.cls === 'bow' ? `scale(${(1.7 - me.draw).toFixed(2)})` : ''; $('cross').style.borderColor = me.draw >= 1 ? 'var(--gold)' : ''; $('cross').classList.toggle('hit', mark > 0);
  for (let i = numbers.length; i--;) { const n = numbers[i]; n.t -= dt; n.p.y += dt * 1.2; if (n.t <= 0) { n.d.remove(); numbers.splice(i, 1); continue; } const q = n.p.clone().project(cam); n.d.style.transform = `translate(${(q.x + 1) / 2 * innerWidth}px,${(1 - q.y) / 2 * innerHeight}px)`; n.d.style.opacity = q.z < 1 ? Math.min(1, n.t * 2) : 0; }
}
function book() { // class buttons and the spellbook of the chosen class
  for (const c in CLASS) $('c-' + c).setAttribute('aria-pressed', c === myClass); $('cinfo').textContent = CLASS[myClass].t; const P = pre[myClass];
  const rows = myClass === 'mage' ? Object.keys(SPELLS) : ['', ...ELS, ...ELS.map(e => e + e), 'AF']; $('bookt').textContent = { mage: 'Spellbook', sword: 'Sword skills', bow: 'Bow skills' }[myClass];
  const REACT = [['FW', 'Steam', 'Fire meets water: both vanish in a thick cloud. Hide in it.'], ['A', 'Turned back', 'A gust sends fire, water and weak arrows back to whoever sent them. Stones only slow down. A well drawn arrow cuts through wind and any spell in its way.'], ['RF', 'Molten', 'Fire that meets a stone turns it into lava, still flying the stone\'s way.'], ['RW', 'Mud', 'Water that meets a stone drops as a sticky pool. A wall broken by fire leaves lava, by water mud.'], ['AF', 'Fanned', 'Wind on a lava pool makes it bigger. Fire bakes mud dry.'], ['F', 'Set off', 'An arrow or a stronger spell makes a fireball explode in the air.']];
  $('sp').innerHTML = rows.map(k => { const s = spell(P + k), mixed = myClass !== 'mage' && k === 'AF'; return `<div class="s"><div>${[...k].map(icon).join('')}</div><div><b>${mixed ? 'Any two elements' : s.n}</b>${s.cost ? ', ' + (mixed ? 'both costs' : s.cost + ' mana') : ''}<br>${mixed ? 'Mix two different ones to get both effects.' : s.t}</div></div>`; }).join('') + '<div class="s"><div></div><div><b>Perfect dodge</b><br>Dash (Shift) just before something hits you to get 25 mana back.</div></div>' + { mage: '', sword: '<div class="s"><div></div><div><b>Shield</b><br>Hold right click. Stops most damage from the front and drains mana. Raise it just before a hit for a perfect block: no damage, mana back, and a nearby attacker is stunned.</div></div>', bow: '<div class="s"><div></div><div><b>Aim</b><br>Hold right click to zoom. You walk slower while the bow is drawn.</div></div>' }[myClass] + '<h2 style="grid-column:1/-1;margin:10px 0 0">When spells meet</h2>' + REACT.map(([k, n, t]) => `<div class="s"><div>${[...k].map(icon).join('')}</div><div><b>${n}</b><br>${t}</div></div>`).join('') + '<div class="s"><div></div><div><b>Joining</b><br>In the dungeon, single elements from two friends that touch in the air become the mixed spell, 25% stronger. Otherwise the heavier spell breaks through, weakened.</div></div>';
}
$('train').innerHTML = ELS.map((e, i) => `<div class="train" style="--k:var(--${e})">${icon(e)}<b>${EL[e].n}</b><button id="m${i}" aria-label="Less ${EL[e].n}">&minus;</button><span class="pips"><i></i><i></i><i></i></span><button id="p${i}" aria-label="More ${EL[e].n}">+</button><span id="k${i}"></span></div>`).join('');
function drawBuild() {
  const left = PTS - build.reduce((a, b) => a + b); $('pts').innerHTML = `Your build <span>${left} of ${PTS} training points left</span>`;
  build.forEach((v, i) => { $('m' + i).disabled = v < 1; $('p' + i).disabled = v > 2 || !left;[...$('m' + i).nextElementSibling.children].forEach((x, j) => x.className = j < v ? 'on' : ''); $('k' + i).textContent = ['+' + 6 * v + '% ', '+' + 20 * v + '% ', '+' + 6 * v + '% ', 40 + CLASS[myClass].ar + 15 * v + ' '][i] + EL[ELS[i]].perk; }); store.set('build', build);
}
for (const c in mySkin) mySkin[c] = +(store.get('skin-' + c, 0) === 1);
const drawSkin = () => { $('skin').innerHTML = ['Classic', SKINS[myClass].n].map((n, i) => `<button aria-pressed="${mySkin[myClass] === i}">${n}</button>`).join('');[...$('skin').children].forEach((b, i) => b.onclick = () => { mySkin[myClass] = i; store.set('skin-' + myClass, i); if (mode === 'menu') me.setClass(myClass); drawSkin(); }); };
for (const c in CLASS) $('c-' + c).onclick = () => { myClass = c; store.set('cls', c); if (mode === 'menu') me.setClass(c); book(); drawBuild(); drawSkin(); };
me.setClass(myClass); book(); drawSkin(); $('bcls').value = store.get('bcls', 'any'); $('bcls').onchange = () => store.set('bcls', $('bcls').value);
ELS.forEach((e, i) => { $('m' + i).onclick = () => { build[i]--; drawBuild(); }; $('p' + i).onclick = () => { build[i]++; drawBuild(); }; }); drawBuild(); deck();
$('nick').value = store.get('name', ''); $('diff').value = store.get('diff', '1'); $('diff').onchange = () => store.set('diff', $('diff').value);
const vis = (...on) => { for (const b of ['online', 'solo', 'delve', 'resume', 'again', 'leave']) $(b).hidden = !on.includes(b); };
function openMenu(k) {
  $('menu').hidden = false; $('touch').hidden = true; for (const c in keys) keys[c] = false; held = guard = false; if (locked) document.exitPointerLock();
  if (k === 'match' && W) k = 'pause'; paused = (W && W.alone()) || mode === 'solo' || (mode === 'online' && !live);
  if (k === 'home') { $('title').textContent = 'Fourfold Duel'; $('lead').textContent = "Pick a fighter, mix the elements, and break your friend's armor or throw them into the pit. Or go down into the dungeon together."; vis('online', 'solo', 'delve'); $('hud').hidden = true; }
  if (k === 'pause') { $('title').textContent = paused ? 'Paused' : 'Duel running'; $('lead').textContent = 'Class and build changes start next round.' + (live ? ' Your friend can still hit you.' : ''); vis('resume', 'leave'); if (mode === 'online') netMsg(live ? '' : 'Waiting for your friend to press Duel online.'); }
  if (k === 'match') { $('title').textContent = me.deaths >= WIN && foe.deaths >= WIN ? 'Draw' : me.deaths >= WIN ? 'Defeat' : 'Victory'; $('lead').textContent = `Final score ${foe.deaths} : ${me.deaths} against ${foe.name}. Change your build and go again.`; vis('again', 'leave'); netMsg(''); }
}
function closeMenu() { $('menu').hidden = true; $('hud').hidden = false; $('touch').hidden = !coarse; paused = false; document.activeElement?.blur(); }
function enter(m) { audio(); me.name = $('nick').value.trim() || CLASS[myClass].n; store.set('name', $('nick').value.trim()); mode = m; closeMenu(); lock(); sel = []; me.sel = ''; deck(); startMatch('bot'); }
$('solo').onclick = () => enter('solo');
$('online').onclick = () => { if (!room) { netMsg('Still connecting to online play. If this stays, check that you are signed in to Claude, then reload.'); return; } enter('online'); pair(null); };
$('resume').onclick = () => { closeMenu(); lock(); };
$('again').onclick = () => { if (mode === 'online' && live) { ready = matchNo + 1; netSend(); vis('leave'); netMsg('Waiting for your friend to accept the rematch.'); lock(); } else { closeMenu(); lock(); startMatch('bot'); } };
$('leave').onclick = () => { if (W) W.leave(); const on = mode === 'online'; vs = null; live = false; mode = 'menu'; me.setClass(myClass); if (on) netBye(); phase = 'idle'; clearWorld(); me.reset(0); foe = bot; bot.m.g.visible = true; rival.m.g.visible = false; bot.reset(1); openMenu('home'); netMsg(room ? 'Ready for online play.' : ''); };

/* ---------- 11. loop ---------- */
let last = performance.now(), slowN = 0, frames = 0;
function step(dt, t) {
  scene.userData.crystals.forEach((c, i) => { c.rotation.y = t * .7; const q = quake.value - c.userData.c.at; c.position.y = 3.6 + Math.sin(t * 1.500 + i) * .2 - (q > 0 ? 1.5 * q + 5.5 * q * q : 0); }); if (!calm) for (const c of clouds) { c.position.x += dt * .8; if (c.position.x > 190) c.position.x = -190; }
  if (mode === 'menu') { const a = calm ? .8 : t * .07 + .8; cam.position.set(Math.cos(a) * 13, 4.2, Math.sin(a) * 13 + 4); cam.lookAt(0, 2.2, 4); me.pos.set(-1.6, 0, 4); bot.pos.set(2.2, 0, 3); me.yaw = -1.1; bot.yaw = 1.6; me.sel = me.cls === 'mage' ? 'WA' : 'F'; bot.sel = 'FR'; me.show(dt, t); bot.show(dt, t); smoke.step(dt); glow.step(dt); return; }
  netStep(dt); stepCrowd(dt);
  if (!paused) {
    if (!W) matchStep(dt); const act = playing() && !(W && W.busy);
    let x = 0, z = 0; if (act) { x = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + stick.dx; z = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) - stick.dy; if (auto) look.yaw = me.yaw; look.yaw += ((keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0)) * dt * 2.2; look.pitch = clamp(look.pitch + ((keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0)) * dt * 1.4, -1.2, 1.1); }
    const l = Math.max(1, Math.hypot(x, z)), s = Math.sin(look.yaw), c = Math.cos(look.yaw); me.yaw = look.yaw; me.pitch = look.pitch; x /= l; z /= l;
    if (auto) { const q = W?.prey(); if (!W || q) botStep(me, dt, q); else me.move(0, 0, false, false, dt); } else if (me.cls !== 'mage') weaponStep(dt, act); else if (held && act) fire(); if (!auto) me.move(x * c - z * s, -x * s - z * c, act && (jumpQ || keys.Space), act && dashQ, dt); jumpQ = dashQ = false;
    if (W) W.step(dt, t); else if (foe === bot && mode !== 'menu') botStep(bot, dt);
    stepWorld(dt, t); me.show(dt, t); if (W) W.show(dt, t); else foe.show(dt, t); smoke.step(dt); glow.step(dt);
  }
  // camera: high over the right shoulder, so the mage stands left of the crosshair; pulled in by anything solid
  const f = fwd(look.yaw, look.pitch), right = V(Math.cos(look.yaw), 0, -Math.sin(look.yaw)), piv = V(me.pos.x, me.pos.y + 2.05, me.pos.z), want = clamp(cam.aspect * .85, .75, 1.45); // less offset on narrow phones
  let o = .4; for (; o < want; o += .15) if (solid(V().copy(piv).addScaledVector(right, o + .3))) break; camO += (Math.min(o, want) - camO) * Math.min(1, dt * 10); piv.addScaledVector(right, camO); let d = .4; const q = V(); for (; d < 5.7; d += .2) { q.copy(piv).addScaledVector(f, -d); if (solid(q) || (q.y < .25 && ground(q.x, q.z))) break; }
  const td = Math.max(.4, d - .25); camD += (td - camD) * (td < camD ? 1 : Math.min(1, dt * 6)); cam.position.copy(piv).addScaledVector(f, -camD); if (me.pos.y < -4) cam.position.y = Math.max(cam.position.y, me.pos.y + 6);
  punch = Math.max(0, punch - dt * 22); dodgeGlow = Math.max(0, dodgeGlow - dt); const fov = (guard && me.cls === 'bow' ? 36 : 62) - (calm ? 0 : Math.min(4, punch)) + (calm ? 0 : dodgeGlow * 10); if (Math.abs(cam.fov - fov) > .1) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 12); cam.updateProjectionMatrix(); }
  shake = Math.max(0, shake - dt * 1.2); if (!calm) { cam.position.x += rnd(-1, 1) * shake * .3; cam.position.y += rnd(-1, 1) * shake * .3; } cam.rotation.set(look.pitch, look.yaw, 0); cam.updateMatrixWorld(); hud(dt); W?.hud(dt);
}
let camD = 5, camO = 1.4, auto = false; // auto: the bot plays for you, used by the balance test
function frame(now) {
  requestAnimationFrame(frame); if (bg) { bg = false; document.title = title0; } const raw = (now - last) / 1000; last = now; if (window.__stop) return; let dt = Math.min(.05, Math.max(0, raw)); if (freeze > 0) { freeze -= dt; if (!calm) dt *= .06; } step(dt, now / 1000); ren.render(scene, cam);
  if (raw < .5) { frames++; if (raw > .0195) slowN++; if (frames >= 60) { if (slowN > 36 && pr > .55) { pr = Math.max(.55, pr * .85); resize(); } frames = slowN = 0; } } // drop resolution on slow machines
}
document.body.dataset.ready = 1; requestAnimationFrame(frame);
const arenaThings = scene.children.filter(o => o !== me.m.g && o !== bot.m.g && o !== rival.m.g && !o.isPoints && !POOL.slash.some(s => s.o === o) && !POOL.ring.some(s => s.o === o) && !lights.includes(o));
/* Everything dungeon.js needs. Functions and tables are shared as they are; things that change are read and set through here. */
window.engine = { T, V, glide, SKINS, rnd, clamp, lin, mat, add, paint, Kit, scene, cam, ren, canvas, softTex, puffTex, stoneTex, stoneMat, smoke, glow, burst, ringFx, slashFx, lights, clock, NOISE, FX, SHAPE, SEAL, TINT, EL, ELS, icon, SPELLS, CLASS, spell, els, looks, Actor, Runes, figure, me, bot, rival, fwd, clearLine, touches, floorAt, obst, shots, zones, swings, throwShots, conjure, strike, snd, number, label, say, look, keys, clearWorld, closeMenu, openMenu, lock, audio, f2, num, store, deck, book, coarse, calm, arenaThings, $,
  get W() { return W; }, set W(v) { W = v; }, get mode() { return mode; }, set mode(v) { mode = v; }, get phase() { return phase; }, set phase(v) { phase = v; }, get room() { return room; }, get paused() { return paused; }, get myClass() { return myClass; }, get build() { return build; },
  set shake(v) { shake = Math.max(shake, v); }, set freeze(v) { freeze = Math.max(freeze, v); }, set flash(v) { flash = v; }, resetSel() { sel = []; fresh = true; me.sel = ''; deck(); }, sceneOf(a) { return a.m.g; } };
window.duel = { me, bot, rival, step, look, pick, fire, cast, obst, shots, zones, render: () => ren.render(scene, cam), swings, spell, attack, setAuto: v => auto = v, quake, ground, chunkAt, safeR, crowd, get freeze() { return freeze; }, get foe() { return foe; }, get phase() { return phase; }, get live() { return live; }, get phaseT() { return phaseT; }, set phaseT(v) { phaseT = v; } }; // for tests and tinkering in the console
}

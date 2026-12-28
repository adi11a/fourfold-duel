'use strict';
/* ============================================================
   THE UNDERWORLD: co-op dungeon for 1 to 4 players
   1 items   2 map   3 monsters   4 rooms: fights, puzzles, traps
   5 players and network   6 loot and interface   7 start and stop
   Who decides what: every player owns their own health, position and hits.
   The leader (whoever started first) runs the monsters and the state of the rooms.
   If the leader leaves, the next player carries on from the last known state.
   ============================================================ */
{
const E = window.engine, { T, V, rnd, clamp, scene, smoke, glow, burst, ringFx, EL, ELS, icon, spell, els, Actor, me, fwd, clearLine, obst, shots, zones, throwShots, conjure, strike, snd, label, say, look, f2, num, store, $ } = E;
const art = window.dungeonArt(E), TILE = 2, HIGH = 6;
const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/* ---------- 1. items ---------- */
const ITEMS = { // q 0 common, 1 rare, 2 legendary. Three can be worn at once
  laurel:  { n: 'Laurel of Mars', q: 0, t: 'You deal 12% more damage.' },
  greaves: { n: 'Greaves of the Legion', q: 0, t: '30 more armor.' },
  pearl:   { n: 'Pearl of Neptune', q: 0, t: 'Mana returns 30% faster.' },
  feather: { n: 'Feather of Mercury', q: 0, t: 'Run 10% faster and dash 30% more often.' },
  eye:     { n: 'Eye of the Augur', q: 0, t: 'Hidden walls shimmer and traps warn you earlier.' },
  fang:    { n: 'Fang of the She-Wolf', q: 1, t: 'Heals you for 6% of the damage you deal.' },
  chain:   { n: 'Frost of Boreas', q: 1, t: 'Your hits slow monsters.' },
  sandals: { n: 'Ember Sandals', q: 1, t: 'Your dash leaves a trail of fire.' },
  spark:   { n: 'Spark of Jupiter', q: 1, t: 'Every fifth hit calls down lightning.' },
  mask:    { n: 'Mask of the Gorgon', q: 1, t: 'Below a third of your health you take 40% less damage.' },
  aegis:   { n: 'Aegis of Minerva', q: 2, t: 'One arrow in three turns around in the air.' },
  plume:   { n: 'Plume of the Phoenix', q: 2, t: 'Once per run you rise again by yourself.' },
  thread:  { n: 'Thread of Ariadne', q: 2, ending: 1, t: 'The abyss cannot hurt you, and hearts heal more. For those who broke the curse.' },
  horns:   { n: 'Horns of Asterion', q: 2, ending: 1, t: 'You deal 25% more damage. For the new lord of the Labyrinth.' }
};
const gear = store.get('gear', { own: [], on: [] }); gear.own = (Array.isArray(gear.own) ? gear.own : []).filter(i => ITEMS[i]); gear.on = (Array.isArray(gear.on) ? gear.on : []).filter(i => gear.own.includes(i)).slice(0, 3);
const wears = i => gear.on.includes(i); let blessing = 0;
function wear() { // turn worn items into numbers the engine understands
  me.perk = { power: (wears('laurel') ? 1.12 : 1) * (wears('horns') ? 1.25 : 1) * (fate[0] === '1' ? 1.1 : 1) * (E.myClass === 'bow' ? 1.3 : 1) * (1 + blessing * .05), armor: wears('greaves') ? 30 : 0, mana: wears('pearl') ? 1.3 : 1, speed: wears('feather') ? 1.1 : 1, dash: wears('feather') ? .7 : 1, ward: wears('mask') ? .6 : 0 }; store.set('gear', gear);
}

/* ---------- the gods: four Ways, four choices ----------
   fate has one letter per god: 0 undecided, 1 helped, 2 robbed. It changes the world, the Minotaur and the ending. */
const GODS = [
  { n: 'Vulcan', way: 'The Way of Vulcan', c: '#ff7a3c', rooms: ['furnace', 'fight'], sign: 'Fire and iron. In chains, the smith forged the axe of the Minotaur.', help: 'break the chains of Vulcan', helpT: "The Minotaur's axe will shatter, and your weapons grow sharper.", rob: 'take the treasure of the forge', robT: "A relic for each of you. But the Minotaur's axe will burn.", did: ['The axe of the Minotaur is broken', 'The axe of the Minotaur is burning'] },
  { n: 'the Oracle', way: 'The Way of the Oracle', c: '#c9a6ff', rooms: ['statues', 'light'], sign: 'Riddles and light. She sees every path, and what sleeps in the dark.', help: 'give the Oracle back her sight', helpT: 'You will see the whole map, and the Minotaur will be stunned for longer.', rob: "take the Oracle's eyes", robT: 'A relic for each of you. But the city goes dark, and something will hunt you there.', did: ['The Oracle shows you every path', 'The lights of the city go out'] },
  { n: 'Neptune', way: 'The Way of Neptune', c: '#5fd6d0', rooms: ['bridge', 'fight'], sign: 'The deep remembers. All the water of the city comes from him.', help: 'let the water of Neptune flow', helpT: 'The fountain never runs dry, and you gain another laurel.', rob: 'take the pearls of Neptune', robT: 'A relic for each of you. But the fountain dries up, and the fallen leave less life behind.', did: ['The water flows again', 'The fountain is dry'] },
  { n: 'Proserpina', way: 'The Way of Proserpina', c: '#ffe08a', rooms: ['blades', 'fight'], sign: 'The queen of the dead keeps three gladiators who never lost a fight.', help: 'free the three gladiators', helpT: 'They will fight at your side in the Labyrinth.', rob: 'plunder the graves of the gladiators', robT: 'A relic for each of you. But the dead will no longer stay down.', did: ['Three gladiators will fight for you', 'The dead no longer rest'] }
];
let fate = '0000', fateSeen = '0000', spared = 0, dark = 0; const chose = v => [...fate].filter(c => c === v).length, danger = () => 4 - chose('0'), deep = () => danger() / 4; // every decision makes the monsters stronger

/* ---------- 2. map ---------- */
let run = null, grid = null, G0 = { x: 0, z: 0, w: 0, h: 0 }; // tiles in one flat array
const cell = (ix, iz) => (ix < G0.x || iz < G0.z || ix >= G0.x + G0.w || iz >= G0.z + G0.h) ? -1 : (iz - G0.z) * G0.w + ix - G0.x;
const ti = v => Math.round(v / TILE), at = (x, z) => { const c = cell(ti(x), ti(z)); return c < 0 ? 0 : grid.t[c]; }; // 0 nothing 1 wall 2 floor 3 pit 4 closed gate 5 floor over a pit
const roomAt = p => { const c = cell(ti(p.x), ti(p.z)); return c < 0 ? null : run.rooms[grid.o[c]] || null; };
function plan(seed) { // an open city in the middle, four Ways leading off it, and the Labyrinth
  const R = rng(seed), pick = a => a[R() * a.length | 0], shuffle = a => { for (let i = a.length; --i > 0;) { const j = R() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };
  const rooms = [], out = (d, s, k) => [DIR[d][0] * s - DIR[d][1] * k, DIR[d][1] * s + DIR[d][0] * k], mk = (kind, [x, z], n, dir, o = {}) => { const r = { id: rooms.length, kind, cx: x * 2, cz: z * 2, w: n, h: n, in: dir, out: -1, doors: [], props: [], state: 0, pz: '', ...o }; rooms.push(r); return r; };
  const lair = R() * 4 | 0, sides = shuffle([0, 1, 2, 3].filter(d => d !== lair)), slots = shuffle([[sides[0], -11], [sides[0], 11], [sides[1], pick([-11, 0, 11])], [sides[2], pick([-11, 0, 11])]]), hub = mk('hub', [0, 0], 35, lair, { state: 2, shown: 1, pz: '0000' });
  slots.forEach(([d, k], god) => { const a = mk(GODS[god].rooms[0], out(d, 34, k), 11, d, { god, out: d }), b = mk(GODS[god].rooms[1], out(d, 51, k), 11, d, { god, out: d }), c = mk('shrine', out(d, 61, k), 7, d, { god }); a.next = b.id; b.next = c.id; hub.doors.push({ dir: d, k, kind: 'arch', god, to: a.id }); });
  const boss = mk('boss', out(lair, 34, 0), 15, lair, { god: 4 }); hub.doors.push({ dir: lair, k: 0, kind: 'arch', god: 4, to: boss.id });
  const xs = rooms.map(r => r.cx / 2), zs = rooms.map(r => r.cz / 2), b = { x0: Math.min(-20, ...xs.map(x => x - 14)), z0: Math.min(-20, ...zs.map(z => z - 14)), x1: Math.max(20, ...xs.map(x => x + 14)), z1: Math.max(20, ...zs.map(z => z + 14)) };
  G0 = { x: b.x0, z: b.z0, w: b.x1 - b.x0 + 1, h: b.z1 - b.z0 + 1 }; grid = { t: new Uint8Array(G0.w * G0.h), o: new Int16Array(G0.w * G0.h).fill(-1) };
  const put = (ix, iz, t, o) => { const c = cell(ix, iz); grid.t[c] = t; if (o !== undefined) grid.o[c] = o; };
  const carve = r => {
    const X = r.cx / 2, Z = r.cz / 2, n = (r.w - 1) / 2, [fx, fz] = DIR[r.in], [lx, lz] = [-fz, fx]; r.f = [fx, fz]; r.l = [lx, lz]; r.at = (row, col) => V(r.cx + (fx * row + lx * col) * 2, 0, r.cz + (fz * row + lz * col) * 2); // row: along the way you come in, col: sideways
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) put(X + i, Z + j, 2, r.id);
    if (r.kind === 'bridge' || r.kind === 'blades') for (let row = -3; row <= 3; row++) for (let col = -5; col <= 5; col++) { const keep = r.kind === 'blades' && (col === 0 || (Math.abs(row) < 2 && Math.abs(col - 4) < 2)); if (!keep) put(X + fx * row + lx * col, Z + fz * row + lz * col, 3); }
    r.entry = r.kind === 'hub' ? r.at(-2, 0) : r.kind === 'secret' ? V(r.cx, 0, r.cz) : r.at(-n + .4, 0);
  };
  rooms.forEach(carve);
  for (const d of hub.doors) { const t = rooms[d.to], [x, z] = out(d.dir, 18, d.k), n = (t.w - 1) / 2; d.x = x * 2; d.z = z * 2; for (let s = 18; s <= 33 - n; s++) for (let w = -1; w <= 1; w++) put(...out(d.dir, s, d.k + w), 2, 0); d.line = [d.x, d.z, t.cx, t.cz]; }
  for (const r of rooms) if (r.next !== undefined) { const t = rooms[r.next], [dx, dz] = DIR[r.out], gap = Math.round(Math.hypot(t.cx - r.cx, t.cz - r.cz) / 2) - (t.w - 1) / 2 - 1; for (let s = 6; s <= gap; s++) for (let w = -1; w <= 1; w++) put(r.cx / 2 + dx * s - dz * w, r.cz / 2 + dz * s + dx * w, 2, r.id); r.doors.push({ x: r.cx + dx * 12, z: r.cz + dz * 12, dir: r.out, kind: 'gate', line: [r.cx, r.cz, t.cx, t.cz] }); }
  for (const r of rooms.filter(r => r.kind === 'fight')) for (const d of shuffle([(r.in + 1) % 4, (r.in + 3) % 4])) { // hidden chamber behind a cracked wall
    const x = r.cx / 2 + DIR[d][0] * 9, z = r.cz / 2 + DIR[d][1] * 9; let free = true; for (let i = -4; i <= 4; i++) for (let j = -3; j <= 3; j++) { const u = x + (DIR[d][0] ? j : i), v = z + (DIR[d][0] ? i : j), c = cell(u, v); if (c < 0 || grid.t[c]) free = false; } if (!free) continue;
    const q = mk('secret', [x, z], 5, d, { from: r.id, god: r.god }); carve(q); r.crack = { d, to: q.id }; const [dx, dz] = DIR[d]; for (let w = -1; w <= 1; w++) put(r.cx / 2 + dx * 6 - dz * w, r.cz / 2 + dz * 6 + dx * w, 2, r.id); r.doors.push({ x: r.cx + dx * 12, z: r.cz + dz * 12, dir: d, kind: 'crack', line: [r.cx, r.cz, q.cx, q.cz] }); break;
  }
  // the four quarters of the city, each with its own danger and its own chest
  const put3 = (kind, x, z, rad, h) => hub.props.push({ kind, x: x * 2, z: z * 2, r: rad, h, ry: R() * 6 }); hub.quads = shuffle(['house', 'chasm', R() < .5 ? 'graves' : 'house', 'market']).map((kind, i) => {
    const sx = i & 1 ? 1 : -1, sz = i & 2 ? 1 : -1, x = sx * 9, z = sz * 9, q = { kind, x: x * 2, z: z * 2, rare: kind === 'chasm' || kind === 'market' };
    if (kind === 'house') { const side = R() < .5; for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) if (Math.max(Math.abs(a), Math.abs(c)) === 3) { const door = (Math.abs(c) < 2 && a === -3 * sx) || (Math.abs(a) < 2 && c === (side ? -3 : 3) * sz); if (!door) put(x + a, z + c, 1, 0); } q.camp = ['skeleton', 'skeleton', 'archer']; }
    if (kind === 'chasm') { for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) if (Math.max(Math.abs(a), Math.abs(c)) > 1) put(x + a, z + c, 3, 0); q.camp = ['archer', 'hound']; }
    if (kind === 'graves') { for (const [a, c] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) put3('sarcophagus', x + a, z + c, 1.1, 1.2); put3('broken', x - 3, z, .9, 2.4); put3('broken', x + 3, z, .9, 2.4); q.camp = ['skeleton', 'skeleton', 'hound', 'hound']; }
    if (kind === 'market') { for (const [a, c, h] of [[-2.500, -1, 1.3], [2.5, 1, 1.3], [-1, 2.5, 1.3], [1.5, -2.5, 1.3]]) put3('block', x + a, z + c, 1.1, h); put3('pillar', x - 3, z - 3, .9, 6); put3('pillar', x + 3, z + 3, .9, 6); q.camp = ['brute', 'archer']; }
    return q;
  });
  for (const [a, c] of [[-4.5, 0], [4.5, 0], [0, -4.5], [0, 4.5]]) if (R() < .6) put3('broken', a + (c ? 2.4 : 0), c + (a ? 2.4 : 0), .9, 2.4);
  for (let iz = b.z0; iz <= b.z1; iz++) for (let ix = b.x0; ix <= b.x1; ix++) if (!grid.t[cell(ix, iz)]) { let o = -1; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = cell(ix + i, iz + j); if (c >= 0 && grid.t[c] > 1) o = grid.o[c]; } if (o >= 0) put(ix, iz, 1, o); }
  // furniture
  const prop = (r, kind, row, col, rad, h) => { const p = r.at(row, col); r.props.push({ kind, x: p.x, z: p.z, r: rad, h, ry: R() * 6 }); };
  for (const r of rooms) {
    if (r.kind === 'fight') { const v = R() * 3 | 0; if (v === 0) for (const [a, c] of [[-2, -2], [2, 2], [-2, 2], [2, -2]]) prop(r, 'pillar', a, c, .9, 6); if (v === 1) { prop(r, 'sarcophagus', 0, -2.5, 1.1, 1.2); prop(r, 'sarcophagus', 0, 2.5, 1.1, 1.2); prop(r, 'pillar', -2.5, 0, .9, 6); prop(r, 'pillar', 2.5, 0, .9, 6); } if (v === 2) { prop(r, 'block', -1.5, -2.5, 1.1, 1.3); prop(r, 'block', 1.5, 2.5, 1.1, 1.3); prop(r, 'broken', 1.5, -2.5, .9, 2.4); prop(r, 'broken', -1.5, 2.5, .9, 2.4); } }
    if (r.kind === 'boss') for (const [a, c] of [[-3, -3.5], [3, 3.5], [-3, 3.5], [3, -3.5]]) prop(r, 'pillar', a, c, 1.1, 6);
    if (r.kind === 'statues') { // four statues, one order, clues that leave exactly one answer
      const order = shuffle([...ELS]), all = []; const perms = []; (function go(a, left) { left.length ? left.forEach((e, i) => go([...a, e], left.filter((_, j) => j !== i))) : perms.push(a); })([], ELS);
      const N = e => EL[e].n, clue = [];
      for (const a of ELS) for (const c of ELS) if (a !== c) { clue.push([`${N(a)} woke before ${N(c)}.`, p => p.indexOf(a) < p.indexOf(c), 1]); clue.push([`As soon as ${N(a)} fell silent, ${N(c)} spoke.`, p => p.indexOf(c) === p.indexOf(a) + 1, 2]); }
      for (const a of ELS) { clue.push([`${N(a)} was neither the first nor the last.`, p => p.indexOf(a) > 0 && p.indexOf(a) < 3, 1]); clue.push([`${N(a)} never opened the dance.`, p => p[0] !== a, 1]); clue.push([`Two stood between ${N(a)} and the end.`, p => p[1] === a, 3]); }
      let left = perms; const text = []; for (const [t, f] of shuffle(clue)) { if (!f(order)) continue; const l = left.filter(f); if (l.length < left.length && (text.length < 2 || l.length === 1)) { left = l; text.push(t); } if (left.length === 1) break; }
      if (left.length > 1) text.push(`${N(order[0])} began, and ${N(order[3])} closed the circle.`, `${N(order[1])} came second.`);
      r.order = order.join(''); r.clues = text; r.spots = shuffle([[-2, -3.5], [-2, 3.5], [2.500, -3.5], [2.5, 3.5]]);
    }
    if (r.kind === 'light') for (let tries = 0; tries < 400; tries++) { // a path of light over four mirrors, plus one that only misleads
      const a = pick([-3, -2, 2, 3]), x1 = pick([-2, -1, 0]), c = pick([-4, -3, 3, 4]), x2 = pick([2, 3]), e = pick([-2, -1, 0, 1]); if (a === c || c === e || Math.abs(a - c) < 2 || Math.abs(c - e) < 2) continue;
      const M = [[x1, a], [x1, c], [x2, c], [x2, e]], extra = [pick([-3, 0, 1]), pick([-1, 0, 1])], turn = (p, q) => q[0] > p[0] ? 0 : q[1] > p[1] ? 1 : q[0] < p[0] ? 2 : 3; if (M.some(m => Math.abs(m[0] - extra[0]) + Math.abs(m[1] - extra[1]) < 2)) continue;
      r.lamp = [-5, a]; r.eye = [5, e]; r.mirrors = [...M, extra]; r.answer = [turn(M[0], M[1]), turn(M[1], M[2]), turn(M[2], M[3]), 0]; const test = beamPath(r, [...r.answer, 1]); if (!test.hit || test.used < 4) continue; r.pz = r.mirrors.map(() => R() * 4 | 0).join(''); if (beamPath(r, [...r.pz].map(Number)).hit) continue; break;
    }
    if (r.kind === 'bridge') { let col = (R() * 3 | 0) - 1; r.path = []; for (let row = -3; row <= 3; row++) { r.path.push([row, col]); if (row < 3 && R() < .75) { const s = R() < .5 ? -1 : 1, n = 1 + (R() * 2 | 0); for (let i = 0; i < n; i++) if (Math.abs(col + s) <= 2) { col += s; r.path.push([row, col]); } } } r.safe = new Set(r.path.map(p => p.join())); r.gone = {}; r.walked = new Set(); }
  }
  return { seed, rooms, bounds: b, tile: (ix, iz) => { const c = cell(ix, iz); return ' #.o..'[c < 0 ? 0 : grid.t[c]]; }, owner: (ix, iz) => { const c = cell(ix, iz); return c < 0 ? -1 : grid.o[c]; } };
}
function beamPath(r, dirs) { // follows the light in room coordinates. dirs: where each mirror faces, 0 +row 1 +col 2 -row 3 -col
  let [x, y] = r.lamp, d = 0, used = 0; const pts = [[x, y]], lit = new Set();
  for (let n = 0; n < 12; n++) {
    const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][d]; let hit = -1, k = 0; for (k = 1; k < 12; k++) { const nx = x + dx * k, ny = y + dy * k; if (Math.abs(nx) > 5 || Math.abs(ny) > 5) { k--; break; } if (nx === r.eye[0] && ny === r.eye[1] && d === 0) return { pts: [...pts, [nx, ny]], hit: true, used, lit }; hit = r.mirrors.findIndex(m => m[0] === nx && m[1] === ny); if (hit >= 0) break; }
    x += dx * k; y += dy * k; pts.push([x + (hit < 0 ? dx * .5 : 0), y + (hit < 0 ? dy * .5 : 0)]); if (hit < 0 || lit.has(hit) || dirs[hit] === (d + 2) % 4) break; lit.add(hit); used++; d = dirs[hit];
  }
  return { pts, hit: false, used, lit };
}

/* ---------- 3. monsters ---------- */
const TYPES = ['skeleton', 'archer', 'brute', 'hound', 'minotaur'], ACTS = ['idle', 'walk', 'wind', 'hit', 'charge', 'stun', 'rise', 'dead', 'kneel'];
const BEAST = {
  skeleton: { n: 'Skeleton', hp: 46, sp: 3.5, reach: 2, wind: .6, dmg: 11, push: 4, rest: 1.7, mass: 1, tall: 1.7, fat: 0 },
  archer:   { n: 'Bone archer', hp: 34, sp: 2.8, reach: 17, wind: .9, dmg: 0, rest: 2.4, mass: 1, tall: 1.7, fat: 0 },
  brute:    { n: 'Fallen champion', hp: 105, armor: 90, sp: 2.3, reach: 2.9, wind: 1, dmg: 27, push: 13, rest: 2, mass: 2.5, tall: 2.5, fat: .35 },
  hound:    { n: 'Hellhound', hp: 36, sp: 7.2, reach: 5, wind: .5, dmg: 10, push: 5, rest: 2.3, mass: 1, tall: 1, fat: .2 },
  minotaur: { n: 'The Minotaur', hp: 880, armor: 0, sp: 3.7, reach: 4.8, wind: .9, dmg: 30, push: 16, rest: 1.500, mass: 12, tall: 4, fat: .9 }
};
let beasts = [], nextId = 1; const bodies = {}; // bodies: models waiting to be used again
class Beast {
  constructor(id, type, x, z, scale = 1) {
    const b = BEAST[type]; Object.assign(this, { id, type, b, kind: 'beast', cls: 'beast', pos: V(x, 0, z), vel: V(), kb: V(), yaw: 0, hp: b.hp * scale, armor: (b.armor || 0) * scale, act: 'rise', at: 0, dur: .9, kind2: 0, rest: .6, dead: false, fat: b.fat, tall: b.tall, flash: 0, flinch: 0, slowT: 0, slowF: 1, burnT: 0, burnD: 0, wetT: 0, mud: 0, stun: 0, spd: 0, acc: 0, accT: 0, owe: null, build: [0, 0, 0, 0], perk: {} }); this.max = this.hp; this.maxArmor = this.armor || 1;
    this.v = bodies[type]?.pop() || art.beast(type); scene.add(this.v.g); this.v.g.visible = true; this.to = V(x, 0, z); this.toYaw = 0;
  }
  get eye() { return V(this.pos.x, Math.min(1.4, this.tall * .7), this.pos.z); }
  set(act, dur = 0, k = 0) { this.act = act; this.at = 0; this.dur = dur; this.kind2 = k; }
  get might() { return this.type !== 'minotaur' ? 1 : fate[0] === '1' ? .6 : fate[0] === '2' ? 1.1 : 1; } // Vulcan's doing
  hurt(n, o = {}) { // only my own hits count here; everyone reports their own to the leader
    if (this.dead || this.friend || (o.by && o.by !== me)) return; if (this.act === 'rise') n *= .5; const fx = (o.burn ? 1 : 0) + (o.slow || wears('chain') ? 2 : 0) + (o.wet ? 4 : 0) + (o.pierce ? 8 : 0); this.acc += n;
    if (wears('fang')) me.hp = Math.min(100, me.hp + n * .06); if (o.now && wears('spark') && ++sparks % 5 === 0) { bolt(this.pos); this.hurt(20, { by: me, pierce: 1 }); }
    if (leads()) this.take(n, o.melt || 0, o.push?.x || 0, o.push?.z || 0, fx, o.burn?.[0] || 0); else { const q = this.owe ||= { n: 0, m: 0, x: 0, z: 0, f: 0, b: 0 }; q.n += n; q.m += o.melt || 0; q.x += o.push?.x || 0; q.z += o.push?.z || 0; q.f |= fx; q.b = Math.max(q.b, o.burn?.[0] || 0); this.hp -= Math.max(0, n - (this.armor > 0 && !(fx & 8) ? n * .7 : 0)); this.hp = Math.max(1, this.hp); }
  }
  take(n, melt, x, z, fx, burn) { // leader only
    if (this.dead || (this.act === 'kneel' && this.at < 3)) return; const b = this.b; if (melt) this.armor = Math.max(0, this.armor - melt); if (this.armor > 0 && !(fx & 8)) { const a = Math.min(this.armor, n * .7); this.armor -= a; n -= a; }
    if (fx & 1 && this.wetT > 0) { n += 14; this.wetT = 0; fx &= ~1; burst(this.eye, 14, 0xffffff, 3, .7, .9, smoke, -1, 1, .5); }
    if (fx & 1) { this.burnT = 3; this.burnD = Math.max(4, burn); } if (fx & 2) { this.slowT = 2.2; this.slowF = this.type === 'minotaur' ? .75 : .5; } if (fx & 4) { this.wetT = 3; this.burnT = 0; }
    this.kb.x += x / b.mass; this.kb.z += z / b.mass; this.hp -= n; if (n > 17 && b.mass < 2 && this.act === 'wind') this.set('stun', .35); if (this.type === 'minotaur' && chose('1') >= 3 && this.act !== 'kneel' && this.hp < this.max * .12) { this.hp = this.max * .12; this.burnT = 0; this.set('kneel', 9); for (const m of beasts) if (m !== this && !m.friend && !m.dead) m.die(); } if (this.hp <= 0) this.die();
  }
  die() { if (this.dead) return; this.hp = 0; this.dead = true; this.set('dead'); }
  dazed() { label(this, 'Stunned'); if (leads()) this.set('stun', this.type === 'minotaur' ? 1 : 1.8); else tell('daze', this.id); }
  think(dt) { // leader only
    const b = this.b; this.rest -= dt; if (this.act === 'kneel') { this.vel.set(0, 0, 0); return; } if (this.burnT > 0) { this.burnT -= dt; this.hp -= this.burnD * dt; this.acc += this.burnD * dt; if (this.hp <= 0) return this.die(); }
    this.slowT -= dt; this.wetT -= dt; this.mud -= dt; let vx = 0, vz = 0; const slow = (this.slowT > 0 ? this.slowF : 1) * (this.mud > 0 ? .4 : 1);
    const prey = (this.friend ? beasts.filter(m => !m.friend) : players()).filter(p => !p.dead && p.act !== 'kneel' && p.pos.distanceToSquared(this.pos) < 1800).sort((p, q) => p.pos.distanceToSquared(this.pos) - q.pos.distanceToSquared(this.pos))[0], d = prey ? V().subVectors(prey.pos, this.pos).setY(0) : V(), dist = d.length() || 1;
    if (this.act === 'rise' || this.act === 'stun') { if (this.at >= this.dur) this.set('idle'); }
    else if (this.act === 'wind') { if (this.at < this.dur * .6 && prey) this.face(d, dt * 6); if (this.at >= this.dur) { if (this.kind2 === 2 && this.type === 'minotaur') this.set('charge', 1.7, 2); else { this.set('hit', .4, this.kind2); this.rest = b.rest * rnd(.8, 1.3); } } }
    else if (this.act === 'hit') { if (this.type === 'hound' && this.at < .28) { const f = fwd(this.yaw, 0); vx = f.x * 14; vz = f.z * 14; } if (this.at >= this.dur) this.set('idle'); }
    else if (this.act === 'charge') { const f = fwd(this.yaw, 0); vx = f.x * 15; vz = f.z * 15; const o = obst.find(o => o.h > 2 && Math.hypot(o.x - this.pos.x - f.x, o.z - this.pos.z - f.z) < o.r + 1.3); if (o) { this.set('stun', fate[1] === '1' ? 6.5 : 3.6); if (o.prop) { room(this.room).pz += o.i; } } else if (this.at > .15 && E.W.solid(V(this.pos.x + f.x * 1.8, 1, this.pos.z + f.z * 1.8))) this.set('stun', 1.8); else if (this.at >= this.dur) this.set('idle'); }
    else if (prey) {
      this.face(d, dt * 7); const see = clearLine(this.eye, prey.eye), far = dist - (this.fat || 0) - (prey.fat || 0);
      if (this.type === 'archer') { const want = !see || far > 14 ? 1 : far < 7 ? -1 : 0, s = (this.id % 2 ? 1 : -1) * .5; vx = (d.x * want - d.z * s * (see ? 1 : 0)) / dist * b.sp; vz = (d.z * want + d.x * s * (see ? 1 : 0)) / dist * b.sp; if (see && far < b.reach && this.rest <= 0) this.set('wind', b.wind); }
      else if (this.type === 'minotaur') { vx = d.x / dist * b.sp; vz = d.z / dist * b.sp; if (this.hp < this.max * .5 && !this.called) { this.called = 1; for (let i = 0; i < 2 + players().length; i++) spawn('skeleton', room(this.room)); } const mad = this.hp < this.max * .5 ? .85 : 1; if (this.rest <= 0) { if (far > 8 && see) this.set('wind', 1.05 * mad, 2); else if (far < 4.4) this.set('wind', (Math.random() < .45 ? 1.15 : .85) * mad, Math.random() < .45 ? 1 : 0); if (this.act === 'wind' && this.kind2 === 1) this.dur = 1.15 * mad; } if (far < 2.2) vx = vz = 0; }
      else { const k = far > b.reach * .8 ? 1 : 0; vx = d.x / dist * b.sp * k; vz = d.z / dist * b.sp * k; if (this.type === 'hound' && far < 7 && this.rest > .3) { vx = -d.z / dist * b.sp * .7 * (this.id % 2 ? 1 : -1); vz = d.x / dist * b.sp * .7 * (this.id % 2 ? 1 : -1); } if (far < b.reach && see && this.rest <= 0 && (this.friend || turnFree())) this.set('wind', b.wind * rnd(.95, 1.15)); }
      if (!see) { const r = room(this.room); if (r && roomAt(prey.pos) !== r) { const e = r.entry, q = V().subVectors(e, this.pos).setY(0); if (q.length() > 2) { vx = q.x / q.length() * b.sp; vz = q.z / q.length() * b.sp; } } }
      for (const o of beasts) if (o !== this && !o.dead) { const x = this.pos.x - o.pos.x, z = this.pos.z - o.pos.z, q = Math.hypot(x, z) || .1, m = 1.1 + this.fat + o.fat; if (q < m) { vx += x / q * 2.5; vz += z / q * 2.5; } }
      for (const o of obst) { const x = this.pos.x - o.x, z = this.pos.z - o.z, q = Math.hypot(x, z) || .1; if (q < o.r + 1 + this.fat && x * vx + z * vz < 0) { const s = this.id % 2 ? 1 : -1; vx += -z / q * s * 3; vz += x / q * s * 3; } }
      if (this.act === 'idle' || this.act === 'walk') { const w = Math.hypot(vx, vz) > .3 ? 'walk' : 'idle'; if (w !== this.act) this.set(w); }
    } else if (this.act === 'walk') this.set('idle');
    vx *= slow; vz *= slow; this.vel.set(vx, 0, vz); this.kb.multiplyScalar(Math.exp(-4 * dt)); const kx = this.kb.x + vx, kz = this.kb.z + vz, nx = this.pos.x + kx * dt, nz = this.pos.z + kz * dt, hard = Math.hypot(this.kb.x, this.kb.z) > 5; // monsters mind the edge unless they are thrown
    if (hard || at(nx, nz) !== 3) { this.pos.x = nx; this.pos.z = nz; } if (at(this.pos.x, this.pos.z) === 3 && !E.W.ground(this.pos.x, this.pos.z)) { this.falling = 1; this.die(); }
    E.W.push(this, .42 + this.fat);
    for (const o of obst) { const x = this.pos.x - o.x, z = this.pos.z - o.z, q = Math.hypot(x, z) || .01, m = o.r + .42 + this.fat; if (q < m) { this.pos.x = o.x + x / q * m; this.pos.z = o.z + z / q * m; } }
  }
  face(d, k) { const w = Math.atan2(-d.x, -d.z) - this.yaw; this.yaw += Math.atan2(Math.sin(w), Math.cos(w)) * Math.min(1, k); }
  land() { // the blow falls: every player checks only for themselves
    const b = this.b, f = fwd(this.yaw, 0), d = V().subVectors(me.pos, this.pos).setY(0), dist = Math.max(0, d.length() - this.fat), front = d.length() < .5 || d.dot(f) / d.length() > .3, hit = (n, push) => me.hurt(n * this.might * (1 + .25 * deep()), { now: 1, by: this, burn: this.type === 'minotaur' && fate[0] === '2' ? [6, 3] : null, from: d.lengthSq() ? d.clone() : f, push: d.clone().normalize().multiplyScalar(push).setY(2.5) });
    if (this.friend) { snd('swing', this.pos); if (leads()) for (const m of beasts) if (!m.friend && !m.dead && m.pos.distanceTo(this.pos) - m.fat - this.fat < Math.min(b.reach, 3.2) + .6) { m.take(Math.max(20, b.dmg * 1.9), 4, f.x * 4, f.z * 4, 0, 0); m.acc += 14; break; } return; }
    if (this.type === 'archer') { if (this.pos.distanceTo(cam.position) < 60) snd('bow', this.pos); const o = this.eye.addScaledVector(f, .7), near = players().filter(p => !p.dead).sort((p, q) => Math.abs(ang(this, p)) - Math.abs(ang(this, q)))[0], dir = near ? near.eye.sub(o) : f; dir.y -= .2; throwShots(this, 'b6', spell('b6'), o, dir.normalize(), 1 + .3 * deep(), 1); return; }
    if (this.type === 'minotaur' && this.kind2 === 1) { ringFx(this.pos, 9, 0xffb060); E.shake = .5; snd('boom', this.pos); burst(V(this.pos.x, .2, this.pos.z), 24, 0x9a8468, 9, .9, 1.2, smoke, 6, 1, .7); if (!me.dead && dist < 9 && me.pos.y < .7) hit(30, 9); return; }
    snd(b.mass > 2 ? 'slam' : 'swing', this.pos); if (b.mass > 2) { E.shake = clamp(.35 - me.pos.distanceTo(this.pos) * .02, 0, .3); burst(V(this.pos.x + f.x * 2, .2, this.pos.z + f.z * 2), 10, 0x9a8468, 5, .6, .8, smoke, 5, .6, .6); }
    if (this.type === 'hound') { this.bite = .3; return; } if (!me.dead && dist < b.reach + .35 && front && Math.abs(me.pos.y) < 2) hit(b.dmg, b.push);
  }
  tick(dt) { // on every screen
    if (this.act === 'wind' && this.at < this.dur && this.at + dt >= this.dur) { this.at += dt; if (!(this.type === 'minotaur' && this.kind2 === 2)) this.land(); } else this.at += dt;
    const near = V().subVectors(me.pos, this.pos).setY(0), dist = near.length() - this.fat;
    if (this.bite > 0) { this.bite -= dt; if (!me.dead && dist < 1.300 && me.pos.y < 1.3) { this.bite = 0; me.hurt(this.b.dmg * (1 + .25 * deep()), { now: 1, by: this, from: near.clone(), push: near.clone().normalize().multiplyScalar(5) }); } }
    if (this.act === 'charge') { this.gore = this.gore ?? 1; if (this.gore && !me.dead && dist < 1.2 && me.pos.y < 2.5) { this.gore = 0; me.hurt(36 * this.might, { now: 1, by: this, from: near.clone(), push: near.clone().normalize().multiplyScalar(20).setY(5) }); } if (Math.random() < .6) smoke.emit(this.pos.x, .2, this.pos.z, rnd(-1, 1), 1, rnd(-1, 1), .7, 1.200, 0x9a8468, 1, 0, .5); E.shake = .08; } else this.gore = 1;
    this.flash = Math.max(0, this.flash - dt * 7); this.flinch = Math.max(0, this.flinch - dt); this.accT -= dt; if (this.acc >= 1 && this.accT <= 0) { E.number(this, this.acc); this.acc = 0; this.accT = .3; }
    if (this.falling) this.pos.y -= dt * (6 + this.at * 20);
  }
  show(dt, t) { const s = Math.hypot(this.pos.x - (this.lx ?? this.pos.x), this.pos.z - (this.lz ?? this.pos.z)) / (dt || 1); this.lx = this.pos.x; this.lz = this.pos.z; this.spd += (Math.min(16, s) - this.spd) * Math.min(1, dt * 12); this.v.g.position.copy(this.pos); this.v.g.rotation.y = this.yaw; view.friend = !!this.friend; view.broken = fate[0] === '1'; view.rage = this.type === 'minotaur' && fate[0] === '2' ? 1 : 0; view.spd = this.spd; view.act = this.act; view.at = this.at; view.dur = this.dur; view.kind2 = this.kind2; view.flash = this.flash; view.flinch = this.flinch; view.slowT = this.slowT; view.burnT = this.burnT; view.wetT = this.wetT; view.armor = this.b.armor ? this.armor / this.maxArmor : 0; this.v.step(view, dt, t); if (this.burnT > 0 && Math.random() < dt * 30) glow.emit(this.pos.x + rnd(-.3, .3), rnd(.3, this.tall), this.pos.z + rnd(-.3, .3), 0, 1.8, 0, .5, .5, 0xff7a2a); }
  gone() { scene.remove(this.v.g); this.v.g.visible = false; (bodies[this.type] ||= []).push(this.v); }
}
const view = {}, ang = (m, p) => { const w = Math.atan2(-(p.pos.x - m.pos.x), -(p.pos.z - m.pos.z)) - m.yaw; return Math.atan2(Math.sin(w), Math.cos(w)); };
const cam = E.cam; let sparks = 0;
function bolt(p) { snd('boom', p); for (let i = 0; i < 26; i++) glow.emit(p.x + Math.sin(i * 1.9) * .25, i * .28, p.z + Math.cos(i * 2.3) * .25, 0, 0, 0, .3, .7, 0xbfe0ff); ringFx(p, 2, 0xbfe0ff); }
const heads = () => players().length, power = () => .72 + .5 * (heads() - 1); // monsters get tougher with every player
const turnFree = () => beasts.filter(m => m.act === 'wind' && m.type !== 'archer' && !m.friend).length < 1 + Math.ceil(heads() / 2); // they take turns, so a crowd is never an unavoidable wall of blows
function spot(x, z, n) { for (let i = 0; i < 40; i++) { const q = V(x + rnd(-n, n) * 2, 0, z + rnd(-n, n) * 2); if (at(q.x, q.z) === 2 && players().every(p => p.pos.distanceTo(q) > 6) && !obst.some(o => Math.hypot(o.x - q.x, o.z - q.z) < o.r + 1.2)) return q; } return null; }
function spawn(type, r, x, z) {
  if (x === undefined) for (let i = 0; i < 30; i++) { const n = (r.w - 1) / 2 - 1, q = V(r.cx + rnd(-n, n) * 2, 0, r.cz + rnd(-n, n) * 2); if (at(q.x, q.z) === 2 && players().every(p => p.pos.distanceTo(q) > 5) && !obst.some(o => Math.hypot(o.x - q.x, o.z - q.z) < o.r + 1.2)) { x = q.x; z = q.z; break; } } if (x === undefined) { x = r.cx; z = r.cz; }
  const m = new Beast(nextId++, type, x, z, power() * (1 + .5 * deep()) * (type === 'minotaur' ? 1 + .1 * chose('2') : 1)); m.room = r.id; beasts.push(m); return m;
}

/* ---------- 4. rooms ---------- */
const room = i => run.rooms[i], things = []; // things: moving objects of the dungeon
const thing = (kind, opts, x, z, ry = 0) => { const o = art.make(kind, opts); o.kind = kind; o.x = x; o.z = z; o.g.position.set(x, 0, z); o.g.rotation.y = ry; scene.add(o.g); things.push(o); return o; };
const faceDir = d => Math.atan2(-DIR[d][0], -DIR[d][1]); // turns an object's front (-z) towards a direction
const solidThing = (o, r, h, ref) => { const c = { x: o.x, z: o.z, r, h, ref }; obst.push(c); o.hull = c; return o; };
let trail = 0, embers = [];
const WAVES = [[['skeleton', 'skeleton', 'skeleton'], ['skeleton', 'archer', 'skeleton']], [['hound', 'hound', 'archer'], ['brute', 'skeleton', 'skeleton']], [['brute', 'archer', 'archer'], ['hound', 'hound', 'skeleton'], ['brute', 'brute']]];
function furnish() {
  for (const r of run.rooms) {
    for (const [i, p] of r.props.entries()) obst.push({ x: p.x, z: p.z, r: p.r, h: p.h, prop: p, i, room: r.id });
    for (const d of r.doors) { d.o = thing(d.kind, { god: d.god }, d.x, d.z, faceDir(d.dir)); d.o.dir = d.dir; d.open = d.kind === 'arch' ? 1 : 0; d.hurt = 0; if (d.kind !== 'arch') block(d, true); }
    if (r.kind === 'hub') { r.say = 'Every road leads somewhere. Choose yours.'; const p = r.at(-3.4, 3.4); r.fountain = solidThing(thing('fountain', {}, p.x, p.z), 1.2, 1); r.fountain.left = 5; r.fountain.full = 5; r.rope = thing('rope', {}, r.cx, r.cz); for (const q of r.quads) q.chest = chest(r, q.x, q.z, q.rare, Math.abs(q.x) > 0 ? (q.x > 0 ? 2 : 0) : 1); }
    if (r.kind === 'fight') { r.say = 'Defeat everything that moves.'; r.prize = 1; }
    if (r.kind === 'shrine') { const g = GODS[r.god], p = r.at(.5, -2), q = r.at(.5, 2); r.say = 'Help, or rob. You can only choose once.'; r.altar = solidThing(thing('altar', { god: r.god }, p.x, p.z, faceDir((r.in + 2) % 4)), .8, 1); r.hoard = solidThing(thing('hoard', { god: r.god }, q.x, q.z, faceDir((r.in + 2) % 4)), .8, 1); }
    if (r.kind === 'secret') { chest(r, r.cx + r.f[0] * 2, r.cz + r.f[1] * 2, true, (r.in + 2) % 4); r.state = 2; r.say = 'A hidden chamber.'; }
    if (r.kind === 'statues') { r.say = 'Read the tablets. Strike each statue with its own element, in the right order.'; r.statues = [...'WFAR'].map((e, i) => { const p = r.at(...r.spots[i]), o = thing('statue', { el: e }, p.x, p.z, Math.atan2(p.x - r.cx, p.z - r.cz)); o.el = e; return solidThing(o, .95, 3, { r, e }); }); r.tablets = r.clues.map((t, i) => { const p = r.at(i === 2 ? 0 : -4.4, i === 0 ? -3 : i === 1 ? 3 : i === 2 ? 0 : 4.5), o = thing('tablet', { n: i + 1 }, p.x, p.z, faceDir((r.in + 2) % 4)); o.text = t; return solidThing(o, .55, 1.8); }); }
    if (r.kind === 'light') { r.say = 'Turn the mirrors until the light finds the eye.'; const p = r.at(...r.lamp), q = r.at(...r.eye); r.lampO = solidThing(thing('lamp', {}, p.x, p.z, faceDir(r.in)), .6, 2); r.eyeO = thing('eye', {}, q.x, q.z, faceDir((r.in + 2) % 4)); r.mirrorO = r.mirrors.map((m, i) => { const c = r.at(...m), o = thing('mirror', {}, c.x, c.z); o.i = i; o.a = +r.pz[i]; return solidThing(o, .7, 1.8); }); r.beam = art.make('beam', {}); scene.add(r.beam.g); things.push(r.beam); r.beam.kind = 'beam'; r.beamKey = ''; }
    if (r.kind === 'bridge') { r.say = 'The spirit knows the way. Watch it, then follow its steps.'; r.slabs = {}; for (let row = -3; row <= 3; row++) for (let col = -2; col <= 2; col++) { const p = r.at(row, col), o = thing('slab', {}, p.x, p.z); o.key = row + ',' + col; r.slabs[o.key] = o; o.set('state', 'idle'); } r.wisp = thing('wisp', {}, r.cx, r.cz); }
    if (r.kind === 'blades') { r.say = 'Three axes, three rhythms. Do not stop on the bridge.'; r.axes = [-2, 0, 2].map((row, i) => { const p = r.at(row, 0), o = thing('axe', {}, p.x, p.z, Math.atan2(-r.l[1], r.l[0])); o.row = row; o.sp = [2.1, 2.6, 1.9][i]; o.ph = i * 1.3; return o; }); const c = r.at(0, 4); chest(r, c.x, c.z, true, (r.in + 3) % 4); }
    if (r.kind === 'furnace') { r.say = 'The floor breathes. Move when it exhales.'; r.spikes = []; for (let row = -3; row <= 3; row++) for (let col = -5; col <= 5; col++) if ((row + col) % 2 === 0 || Math.abs(row) === 2) { const p = r.at(row, col), o = thing('spikes', {}, p.x, p.z); o.row = row; o.ph = Math.abs(row) === 2 ? row * .2 : row * .37 + (col & 1) * 1.3; r.spikes.push(o); } r.flames = [[-1, -5, 1], [1, 5, 3]].map(([row, col, d], i) => { const p = r.at(row, col * 1.02), o = thing('flame', {}, p.x, p.z, faceDir((r.in + d) % 4)); o.dir = DIR[(r.in + d) % 4]; o.ph = i * 2; return o; }); }
    if (r.kind === 'boss') { r.say = 'Lure his charge into a pillar.'; }
  }
}
function block(d, on) { const [dx, dz] = DIR[d.dir]; for (let w = -1; w <= 1; w++) { const c = cell(ti(d.x) - dz * w, ti(d.z) + dx * w); grid.t[c] = on ? 4 : 2; } }
function chest(r, x, z, rare, dir) { const o = thing('chest', { rare }, x, z, faceDir(dir)); solidThing(o, .8, .9); o.rare = rare; o.room = r.id; o.chest = 1; return o; }
function finish(r) { if (r.state === 2) return; r.state = 2; if (leads()) for (const m of beasts) if (m.room === r.id && !m.dead) m.die(); }
function opened(r) { // runs once on every screen when a room is solved
  r.shown = 1; const g = r.doors.find(d => d.kind === 'gate'); if (g) { g.want = 1; snd('rock', V(g.x, 1, g.z)); } if (r.kind !== 'shrine' && r.kind !== 'secret') { say(r.kind === 'boss' ? spared ? 'The curse is broken' : 'The Labyrinth is silent' : 'The way is open', '', 1800); snd('win'); }
  if (r.prize) { const p = r.at(3.8, -3.3), ok = !obst.some(o => Math.hypot(o.x - p.x, o.z - p.z) < o.r + .8); chest(r, ok ? p.x : r.cx, ok ? p.z : r.cz, danger() > 1, (r.in + 2) % 4); }
  if (r.kind === 'shrine') { const p = r.at(-1.500, 0); r.exit = thing('exit', {}, p.x, p.z, faceDir((r.in + 2) % 4)); r.exit.back = 1; r.exit.set('on', 1); }
  if (r.kind === 'boss') { const n = chose('2') >= 3 ? 2 : 1; for (let i = 0; i < n; i++) { const c = chest(r, r.cx + r.l[0] * (i ? -5 : 5), r.cz + r.l[1] * (i ? -5 : 5), true, r.in); c.boss = 1; } r.exit = thing('exit', {}, r.at(5, 0).x, r.at(5, 0).z, faceDir((r.in + 2) % 4)); r.exit.set('on', 1); }
  if (me.dead) rise(.5);
}
function decided(g, v) { // a choice was made: every screen lets the world change
  const G = GODS[g], r = run.rooms.find(r => r.kind === 'shrine' && r.god === g), help = v === '1'; say(G.did[help ? 0 : 1], help ? 'The gods remember' : 'You will pay for this', 3600); snd(help ? 'win' : 'die'); E.shake = help ? .15 : .5; wear();
  r.altar.set('used', help ? 1 : 2); r.hoard.set('used', help ? 2 : 1); burst(V((help ? r.altar : r.hoard).x, 1.5, (help ? r.altar : r.hoard).z), 60, help ? 0xffe2a0 : 0xff4020, 7, 1.200, .6); run.rooms[0].doors.find(d => d.god === g).o.set('done', help ? 1 : 2);
  if (!help) { const p = r.at(-1, 2.6), c = chest(r, p.x, p.z, true, (r.in + 2) % 4); c.hoard = 1; } if (g === 1 && help) for (const q of run.rooms) q.told = 1;
  if (g === 2) { const f = run.rooms[0].fountain; f.left = help ? 1e9 : 0; f.set('full', help ? 1 : 0); }
}
function solve(r, what, i) { // leader only: somebody touched something
  if ((what === 'mercy' || what === 'greed') && r.kind === 'shrine' && fate[r.god] === '0') { fate = fate.slice(0, r.god) + (what === 'mercy' ? '1' : '2') + fate.slice(r.god + 1); if (r.god === 2 && what === 'mercy') laurels++; finish(r); return; }
  if (what === 'spare') { const m = beasts.find(m => m.act === 'kneel'); if (m) { spared = 1; m.die(); } return; }
  if (what === 'crack') { r.crackHp = Math.max(0, (r.crackHp ?? 60) - i); return; } if (r.state === 2) return;
  if (what === 'statue' && r.kind === 'statues') { const e = ELS[i]; if (r.pz.includes(e)) return; if (r.order[r.pz.length] === e) { r.pz += e; if (r.pz.length === 4) finish(r); } else { r.pz = ''; r.wrong = (r.wrong || 0) + 1; for (let k = 0; k < Math.min(3, heads() + 1); k++) spawn('skeleton', r); } }
  if (what === 'mirror' && r.kind === 'light') { const a = [...r.pz]; a[i] = (+a[i] + 1) % 4; r.pz = a.join(''); if (beamPath(r, a.map(Number)).hit) finish(r); }
}
function touch(r, what, i) { if (leads()) solve(r, what, i); else tell('use', r.id, what, i); }
function stepRooms(dt, t) {
  const here = roomAt(me.pos), eye = wears('eye'), warnMore = eye ? .35 : 0;
  for (const r of run.rooms) {
    r.near = r === here || Math.max(Math.abs(me.pos.x - r.cx) - r.w, Math.abs(me.pos.z - r.cz) - r.h) < (r.kind === 'hub' ? 24 : 21); if (r.view) r.view.visible = !!r.near; if (r.state === 2 && !r.shown) opened(r);
    for (const d of r.doors) { if (d.kind === 'crack') { const h = 1 - (r.crackHp ?? 60) / 60; if (h !== d.hurt) { d.hurt = h; d.o.set('hurt', h); if (h >= 1) { d.o.set('open', 1); block(d, false); d.open = 1; snd('boom', V(d.x, 1, d.z)); for (let i = 0; i < 26; i++) smoke.emit(d.x + rnd(-2, 2), rnd(3), d.z + rnd(-2, 2), rnd(-3, 3), rnd(3), rnd(-3, 3), 1.200, 1.600, 0x9a8468, 1.5, 3, .7); say('A hidden chamber', '', 1500); } } if (eye && !d.open && Math.random() < dt * 8) glow.emit(d.x + rnd(-2.5, 2.5), rnd(4), d.z + rnd(-2.5, 2.5), 0, .3, 0, .8, .25, 0xffe27a); }
      else if (d.kind === 'arch') { const a = Math.hypot(d.x - me.pos.x, d.z - me.pos.z); if (a < 7) tablet = d.god === 4 ? 'The Labyrinth. He is waiting. ' + (chose('1') ? 'Weaker than he was.' : chose('2') ? 'Angrier than he was.' : 'At his full strength.') : fate[d.god] === '0' ? GODS[d.god].way + '. ' + GODS[d.god].sign : GODS[d.god].did[fate[d.god] - 1] + '.'; }
      else if (d.want && d.open < 1) { d.open = Math.min(1, d.open + dt * .7); d.o.set('open', d.open); if (d.open > .55 && !d.free) { d.free = 1; block(d, false); } } }
    if (leads() && r.state < 2) { const inside = players().filter(p => !p.dead && roomAt(p.pos) === r && Math.max(Math.abs(p.pos.x - r.cx), Math.abs(p.pos.z - r.cz)) < r.w + .5), row = p => ((p.pos.x - r.cx) * r.f[0] + (p.pos.z - r.cz) * r.f[1]) / 2;
      if (r.kind === 'fight') { if (r.state === 0 && inside.some(p => row(p) > -3.8)) { r.state = 1; r.wave = 0; r.waves = WAVES[Math.min(2, danger())]; r.waves[0].forEach(k => spawn(k, r)); if (heads() > 2) spawn('skeleton', r); } else if (r.state === 1 && !beasts.some(m => m.room === r.id && !m.dead && !m.friend)) { r.waves ||= WAVES[Math.min(2, danger())]; r.wave = (r.wave || 0) + 1; if (r.wave < r.waves.length) { r.waves[r.wave].forEach(k => spawn(k, r)); if (heads() > 2) spawn('archer', r); } else finish(r); } }
      if (/bridge|blades|furnace/.test(r.kind) && inside.some(p => row(p) > 3.7 && p.ground !== false)) finish(r);
      if (r.kind === 'boss') { if (r.state === 0 && inside.some(p => row(p) > -5.5)) { r.state = 1; const p = r.at(4, 0), m = spawn('minotaur', r, p.x, p.z); m.rest = 1.500; if (fate[3] === '1') for (const [k, c] of [['skeleton', -2], ['brute', 0], ['skeleton', 2]]) { const q = r.at(-4, c), a = spawn(k, r, q.x, q.z); a.friend = 1; } } else if (r.state === 1 && !beasts.some(m => m.type === 'minotaur' && !m.dead)) finish(r); }
    }
    if (r.kind === 'hub' && leads()) { r.quads.forEach((q, i) => { if (r.pz[i] === '0' && players().some(p => !p.dead && Math.hypot(p.pos.x - q.x, p.pos.z - q.z) < 13)) { r.pz = r.pz.slice(0, i) + '1' + r.pz.slice(i + 1); for (const k of [...q.camp, ...(heads() > 2 || danger() > 2 ? ['skeleton'] : [])]) { const p = spot(q.x, q.z, 6); if (p) spawn(k, r, p.x, p.z); } } }); if (fate[1] === '2' && here?.id === 0 && (huntT -= dt) < 0) { huntT = 50; const p = spot(me.pos.x, me.pos.z, 8); if (p) { spawn('hound', r, p.x, p.z); spawn('hound', r, p.x + 1, p.z); } } }
    if (!r.near) continue;
    if (r.kind === 'boss') for (const i of r.pz) { const k = obst.findIndex(o => o.room === r.id && o.i === +i); if (k >= 0) { const o = obst[k]; obst.splice(k, 1); art.breakProp?.(r, +i); burst(V(o.x, 2, o.z), 30, 0x9a8468, 8, 1.1, 1.300, smoke, 6, 1, .8); snd('boom', V(o.x, 1, o.z)); } }
    if (r.kind === 'statues') { for (const s of r.statues) { s.lv = (s.lv || 0) + ((r.pz.includes(s.el) || r.state === 2 ? 1 : 0) - (s.lv || 0)) * Math.min(1, dt * 5); s.set('lit', s.lv); s.bad = Math.max(0, (s.bad || 0) - dt); s.set('wrong', s.bad); } if ((r.wrong || 0) !== (r.wrongSeen || 0)) { r.wrongSeen = r.wrong || 0; for (const s of r.statues) s.bad = 1; snd('die'); say('The statues are angry', 'Read the tablets again', 1800); } for (const o of r.tablets) { const d = Math.hypot(o.x - me.pos.x, o.z - me.pos.z); o.set('read', clamp(3.4 - d, 0, 1)); if (d < 2.6) tablet = o.text; } }
    if (r.kind === 'light') { const dirs = [...r.pz].map(Number); r.mirrorO.forEach((o, i) => { let w = dirs[i] - o.a; w -= Math.round(w / 4) * 4; o.a += w * Math.min(1, dt * 7); const base = Math.atan2(-r.f[0], -r.f[1]); o.set('angle', base - o.a * Math.PI / 2); }); const k = r.pz + r.mirrorO.every((o, i) => Math.abs(((o.a - dirs[i]) % 4 + 4) % 4) < .08 || Math.abs(((o.a - dirs[i]) % 4 + 4) % 4) > 3.92); if (k !== r.beamKey) { r.beamKey = k; const b = beamPath(r, dirs); r.beam.set('points', b.pts.map(p => r.at(...p).setY(1.4))); r.mirrorO.forEach((o, i) => o.set('lit', b.lit.has(i) ? 1 : 0)); r.eyeO.set('lit', b.hit ? 1 : 0); } }
    if (r.kind === 'bridge') { const all = players(), done = r.state === 2; for (const k in r.slabs) { const s = r.slabs[k], on = all.some(p => !p.dead && p.pos.y > -.4 && p.pos.y < .5 && Math.abs(p.pos.x - s.x) < 1 && Math.abs(p.pos.z - s.z) < 1); let st = 'idle'; if (r.safe.has(k)) { if (on && !r.walked.has(k)) { r.walked.add(k); if (here === r) snd('pick'); } if (r.walked.has(k)) st = 'ok'; } else if (done) st = 'ok'; else { if (on && !(r.gone[k] > 0)) { r.gone[k] = 5.4; snd('rock', V(s.x, 0, s.z)); } if (r.gone[k] > 0) { r.gone[k] -= dt; st = r.gone[k] > 5 ? 'glow' : 'gone'; } } if (st === 'idle' && r.lit === k) st = 'glow'; if (s.st !== st) { s.st = st; s.set('state', st); } }
      const span = r.path.length * .42 + 2.5, u = (t0 % span) / .42 - 1, i = clamp(Math.floor(u), 0, r.path.length - 1), a = r.at(...r.path[i]), b = r.at(...r.path[Math.min(i + 1, r.path.length - 1)]), k = clamp(u - i, 0, 1), show = u > -1 && u < r.path.length && !done; r.lit = show && u >= 0 ? r.path[i].join() : ''; r.wisp.g.visible = show; r.wisp.g.position.set(a.x + (b.x - a.x) * k, 1.1 + Math.sin(k * 3.14) * .35, a.z + (b.z - a.z) * k); }
    if (r.kind === 'blades') for (const o of r.axes) { const a = Math.sin(t0 * o.sp + o.ph) * 1.15; o.set('angle', a); const side = ((me.pos.x - o.x) * r.l[0] + (me.pos.z - o.z) * r.l[1]), along = Math.abs((me.pos.x - o.x) * r.f[0] + (me.pos.z - o.z) * r.f[1]), tip = Math.sin(a) * 5.6; o.cd = (o.cd || 0) - dt; if (!me.dead && o.cd <= 0 && along < .75 && Math.abs(side - tip) < .85 && 7 - Math.cos(a) * 5.6 < me.pos.y + 1.7) { o.cd = .8; const s = Math.sign(Math.cos(t0 * o.sp + o.ph)); me.hurt(24, { now: 1, by: TRAP, push: V(r.l[0] * s * 13, 3, r.l[1] * s * 13) }); } if (Math.abs(a) < .12 && !o.w) { o.w = 1; if (here === r) snd('swing', V(o.x, 1, o.z)); } else if (Math.abs(a) > .5) o.w = 0; }
    if (r.kind === 'furnace') { const calmNow = r.state === 2 && r.quiet > 1; r.quiet = r.state === 2 ? (r.quiet || 0) + dt : 0;
      for (const o of r.spikes) { const c = ((t0 + o.ph) % 2.9 + 2.9) % 2.9, up = calmNow ? 0 : c < .75 ? Math.min(1, c * 10) * Math.min(1, (.75 - c) * 6) : 0, warn = calmNow ? 0 : c > 2.3 - warnMore ? 1 : 0; o.set('up', up); o.set('warn', warn); if (up > .5 && !me.dead && me.pos.y < .5 && !(spikeCd > 0) && Math.abs(me.pos.x - o.x) < .95 && Math.abs(me.pos.z - o.z) < .95) { spikeCd = .7; me.hurt(19, { now: 1, by: TRAP, push: V(0, 6, 0) }); } }
      for (const o of r.flames) { const c = (t0 + o.ph) % 4, on = calmNow ? 0 : c < 1.5 ? 1 : 0; o.set('on', on); o.set('warn', calmNow ? 0 : c > 3.3 - warnMore ? 1 : 0); if (on) { const dx = me.pos.x - o.x, dz = me.pos.z - o.z, al = dx * o.dir[0] + dz * o.dir[1], si = Math.abs(dx * o.dir[1] - dz * o.dir[0]); if (!me.dead && al > 0 && al < 8.5 && si < .6 + al * .1 && me.pos.y < 2) { me.hurt(20 * dt, { burn: [6, 2], by: TRAP }); } } } }
  }
  spikeCd -= dt;
}
const TRAP = { pos: V(0, -99, 0), kind: 'trap' }; let spikeCd = 0, huntT = 15, tablet = '', t0 = 0; // t0: the dungeon's clock, the same for everyone

/* ---------- 5. players and network ---------- */
const party = new Map(); let born = 0, evs = [], evId = 1, lastNet = 0, laurels = 2, wipes = 0, over = '', peerId = '', holdT = 0, downT = 0, plumeUsed = false, looted = 0, slain = 0, safe = V();
const LIVERY = [[0x8e2f45, 0xe9d6c0], [0x5b3a9e, 0xd0d4e4], [0x3f7d3a, 0xd98a4a]];
const unshade = q => { const i = art.casters?.indexOf(q.shade) ?? -1; if (i >= 0) art.casters.splice(i, 1); };
const mates = () => [...party.values()].filter(q => q.a && q.same), players = () => [me, ...mates().map(q => q.a)];
const rank = () => [{ b: born, p: peerId || 'zzz' }, ...[...party.values()].filter(q => q.born).map(q => ({ b: q.born, p: q.peer }))].sort((a, b) => a.b - b.b || (a.p < b.p ? -1 : 1));
const leads = () => { const r = rank()[0]; return r.b === born && r.p === (peerId || 'zzz'); };
const tell = (...e) => { evs.push([evId++, ...e]); if (evs.length > 16) evs.shift(); };
function send() {
  if (!E.room) return; lastNet = performance.now(); const a = me; for (const m of beasts) if (m.owe) { const q = m.owe; m.owe = null; tell('hit', m.id, f2(q.n), f2(q.m), f2(q.x), f2(q.z), q.f, f2(q.b)); }
  const o = { dg: 1, on: null, t: Date.now(), n: a.name, b: born, sd: run.seed, wi: wipes, cl: a.cls, hp: Math.ceil(a.hp), ar: Math.round(a.ar), mx: a.maxAr, p: [f2(a.pos.x), f2(a.pos.y), f2(a.pos.z)], v: [f2(a.vel.x + a.kb.x), f2(a.vel.z + a.kb.z)], y: f2(a.yaw), pt: f2(a.pitch), el: a.sel, g: a.ground ? 1 : 0, bl: a.block ? 1 : 0, dr: f2(a.draw), fl: (a.burnT > 0 ? 1 : 0) + (a.slowT > 0 ? 2 : 0) + (a.wetT > 0 ? 4 : 0) + (a.stun > 0 ? 8 : 0), dn: a.dead ? 1 : 0, ev: evs.slice() };
  o.w = leads() ? { t: f2(t0), lv: laurels, wi: wipes, ov: over === 'fled' ? '' : over, ft: fate, sp: spared, rs: run.rooms.map(r => [r.state, r.pz, r.wrong || 0, r.crackHp ?? 60]), ms: beasts.map(m => [m.id, TYPES.indexOf(m.type), f2(m.pos.x), f2(m.pos.z), f2(m.yaw), Math.ceil(m.hp), Math.ceil(m.armor), ACTS.indexOf(m.act), m.kind2, f2(m.at), f2(m.dur), (m.burnT > 0 ? 1 : 0) + (m.slowT > 0 ? 2 : 0) + (m.wetT > 0 ? 4 : 0) + (m.falling ? 8 : 0) + (m.friend ? 16 : 0), m.room, Math.ceil(m.max), Math.ceil(m.maxArmor)]) } : null;
  try { Promise.resolve(E.room.presence(o)).catch(() => { }); } catch { }
}
function hear(dt) { // everything here came from other computers: check it
  if (!E.room) return; const now = performance.now(), list = E.room.peers(); peerId = list.find(p => p.sameTab)?.peer || peerId; const here = new Set();
  for (const q of list) { if (q.sameTab || q.kind !== 'viewer' || q.presence?.dg !== 1) continue; here.add(q.peer); let r = party.get(q.peer); if (!r) { if (party.size >= 3) continue; party.set(q.peer, r = { peer: q.peer, t: 0, at: now, seen: -1, fresh: 1 }); } const p = q.presence, t = num(p.t, 0, 1e15); if (t !== r.t) { r.t = t; r.at = now; r.p = p; } }
  const gone = new Set(list.filter(q => q.presence && !q.presence.dg).map(q => q.peer)); // still connected but no longer in the dungeon
  for (const [id, r] of party) if (gone.has(id) || !here.has(id) && now - r.at > 1500 || now - r.at > 6000) { if (r.a) { scene.remove(r.a.m.g); unshade(r); say(r.a.name + ' left', '', 1500); } party.delete(id); }
  for (const r of party.values()) {
    const p = r.p; if (!p) continue; r.born = num(p.b, 1, 1e15); r.same = p.sd === run.seed;
    if (!r.same) { if (leads() || rank()[0].p !== r.peer) continue; join(r, num(p.sd, 0, 4e9)); return; } // somebody was here first: go to their dungeon
    if (!r.a) { const n = [0, 1, 2].find(i => ![...party.values()].some(q => q !== r && q.col === i)) ?? 0; r.col = n; r.a = new Actor('net', ...LIVERY[n]); r.a.name = String(p.n || 'Friend').slice(0, 16); { const a = r.a; art.casters?.push(r.shade = { get g() { return a.m.g; }, r: .5 }); } say(r.a.name + ' joined you', '', 1800); }
    const a = r.a, P = Array.isArray(p.p) ? p.p : [], W = Array.isArray(p.v) ? p.v : []; a.name = String(p.n || 'Friend').slice(0, 16); if (p.cl !== a.cls && Object.prototype.hasOwnProperty.call(E.CLASS, p.cl)) a.setClass(p.cl);
    a.vel.set(num(W[0], -40, 40), 0, num(W[1], -40, 40)); const to = V(num(P[0], -2e3, 2e3), num(P[1], -60, 60), num(P[2], -2e3, 2e3)); if (now - r.at < 300) to.addScaledVector(a.vel, .07); if (to.distanceTo(a.pos) > 7) a.pos.copy(to); else a.pos.lerp(to, 1 - Math.exp(-16 * dt));
    const w = num(p.y, -1e4, 1e4) - a.yaw; a.yaw += Math.atan2(Math.sin(w), Math.cos(w)) * Math.min(1, dt * 16); a.pitch = num(p.pt, -1.6, 1.6); a.ground = p.g === 1; a.sel = String(p.el || '').replace(/[^WFAR]/g, '').slice(0, 2); a.block = p.bl === 1; a.draw = num(p.dr, 0, 1); const fl = num(p.fl, 0, 15); a.burnT = fl & 1; a.slowT = fl & 2; a.wetT = fl & 4; a.stun = fl & 8; a.hp = num(p.hp, 0, 100); a.maxAr = num(p.mx, 30, 200, 55); a.ar = num(p.ar, 0, 200); a.dead = p.dn === 1;
    if (Array.isArray(p.ev)) for (const e of p.ev) { if (!Array.isArray(e)) continue; const id = num(e[0], 0, 1e12); if (r.fresh) { r.seen = Math.max(r.seen, id); continue; } if (!(id > r.seen)) continue; r.seen = id; heard(r, e.slice(1)); } r.fresh = 0;
    if (rank()[0].p === r.peer && !leads() && p.w && typeof p.w === 'object') follow(p.w, dt);
  }
}
function heard(r, e) {
  const n = (i, a, b, d) => num(e[i], a, b, d);
  if (e[0] === 'c') { if (typeof e[1] !== 'string' || e[1][0] === 'v' || !spell(e[1])) return; const dir = V(n(5, -1, 1), n(6, -1, 1), n(7, -1, 1)); if (dir.lengthSq() < .1) return; const o = V(n(2, -2e3, 2e3), n(3, -20, 20), n(4, -2e3, 2e3)); conjure(r.a, e[1], o, dir.normalize(), clamp(n(8, 0, 2, 1), .8, 2), clamp(n(9, 0, 2, 1), 1, 1.6)); if (e[1] === 'WW' && !me.dead && me.pos.distanceTo(r.a.pos) < 6) { me.hp = Math.min(100, me.hp + 15); label(me, '+15'); } return; }
  if (e[0] === 'up' && e[1] === peerId && me.dead) { rise(.45); return; }
  if (!leads()) return; const m = () => beasts.find(m => m.id === e[1]);
  if (e[0] === 'hit') m()?.take(n(2, 0, 400), n(3, 0, 200), n(4, -60, 60), n(5, -60, 60), n(6, 0, 15), n(7, 0, 20)); if (e[0] === 'daze') { const q = m(); if (q && !q.dead) q.set('stun', q.type === 'minotaur' ? 1 : 1.8); }
  if (e[0] === 'use' && room(e[1])) { const q = room(e[1]); if (e[2] === 'crack') solve(q, 'crack', n(3, 0, 60)); else if (['mercy', 'greed', 'spare'].includes(e[2])) solve(q, e[2]); else if (e[2] === 'statue' || e[2] === 'mirror') solve(q, e[2], Math.floor(n(3, 0, 4))); }
}
function follow(w, dt) { // take over the leader's world
  const c = num(w.t, 0, 1e7); if (Math.abs(c - t0) > .25) t0 = c; else t0 += (c - t0) * Math.min(1, dt * 2); laurels = num(w.lv, -1, 9); if (typeof w.ov === 'string' && w.ov && !over) over = w.ov.slice(0, 4); if (/^[012]{4}$/.test(w.ft)) fate = w.ft; spared = w.sp ? 1 : 0;
  if (Array.isArray(w.rs)) w.rs.forEach((q, i) => { const r = run.rooms[i]; if (!r || !Array.isArray(q)) return; r.state = num(q[0], 0, 2); r.pz = String(q[1] ?? '').slice(0, 12); r.wrong = num(q[2], 0, 1e4); r.crackHp = num(q[3], 0, 60, 60); if (r.kind === 'light' && !/^[0-3]{5}$/.test(r.pz)) r.pz = '00000'; });
  if (num(w.wi, 0, 1e6) !== wipes) { wipes = num(w.wi, 0, 1e6); respawn(); }
  if (!Array.isArray(w.ms)) return; const ids = new Set();
  for (const q of w.ms.slice(0, 40)) {
    if (!Array.isArray(q) || !TYPES[q[1]]) continue; const id = num(q[0], 0, 1e9); ids.add(id); let m = beasts.find(m => m.id === id); if (!m) { m = new Beast(id, TYPES[q[1]], num(q[2], -2e3, 2e3), num(q[3], -2e3, 2e3)); m.room = num(q[12], 0, 99); beasts.push(m); nextId = Math.max(nextId, id + 1); }
    m.to.set(num(q[2], -2e3, 2e3), m.pos.y, num(q[3], -2e3, 2e3)); m.toYaw = num(q[4], -1e4, 1e4); if (!m.owe) m.hp = num(q[5], 0, 1e5); m.armor = num(q[6], 0, 1e4); m.max = num(q[13], 1, 1e5, 1); m.maxArmor = num(q[14], 1, 1e4, 1); const act = ACTS[q[7]] || 'idle', fl = num(q[11], 0, 31); m.friend = fl & 16; m.burnT = fl & 1; m.slowT = fl & 2; m.wetT = fl & 4; m.falling = fl & 8;
    if (act !== m.act || (act === 'wind' && num(q[9], 0, 99) + .4 < m.at)) { if (m.act === 'wind' && m.at < m.dur && (act === 'hit')) m.land(); m.act = act; m.at = num(q[9], 0, 99); m.dur = num(q[10], 0, 9); m.kind2 = num(q[8], 0, 2); m.dead = act === 'dead'; }
  }
  for (const m of beasts) if (!ids.has(m.id)) m.out = 1;
}
function rise(k) { me.dead = false; me.hp = Math.max(1, 100 * k); me.ar = Math.max(me.ar, me.maxAr * .3); me.stun = 0; me.burnT = 0; downT = 0; ringFx(me.pos, 3, 0xffe2a0); burst(me.eye, 30, 0xffe2a0, 6, 1, .5); snd('heal'); if (me.pos.y < -.5) backToSafe(); }
function backToSafe() { me.pos.copy(safe); me.vel.set(0, 0, 0); me.kb.set(0, 0, 0); }
function respawn() { const r = roomAt(safe) || run.rooms[0]; safe.copy(r.entry); backToSafe(); me.dead = false; me.hp = 100; me.ar = me.maxAr; me.mana = 100; me.burnT = 0; downT = 0; look.yaw = Math.atan2(-r.f[0], -r.f[1]); say('A laurel burns away', laurels > 0 ? laurels + ' left' : 'This is your last chance', 2400); snd('heal'); }

const W = {
  busy: false, ground: (x, z) => { const c = at(x, z); if (c === 2 || c === 5 || c === 4) return true; if (c !== 3) return false; const cc = run.rooms[grid.o[cell(ti(x), ti(z))]]; if (cc?.kind !== 'bridge') return false; const row = Math.round(((x - cc.cx) * cc.f[0] + (z - cc.cz) * cc.f[1]) / 2), col = Math.round(((x - cc.cx) * cc.l[0] + (z - cc.cz) * cc.l[1]) / 2); return Math.abs(col) <= 2 && Math.abs(row) <= 3 && !(cc.gone[row + ',' + col] > 0 && cc.gone[row + ',' + col] < 5); },
  solid: p => { if (p.y > HIGH) return null; const c = at(p.x, p.z); return c === 1 || c === 4 || c === 0 ? 'wall' : null; },
  push(a, r = .42) { const blocked = (x, z) => { const t = at(x, z); return t === 1 || t === 4 || t === 0; }; if (a.okX === undefined || Math.hypot(a.okX - a.pos.x, a.okZ - a.pos.z) > 4) { a.okX = a.pos.x; a.okZ = a.pos.z; } // never let anyone end up inside a wall, however fast they are thrown
    if (blocked(a.pos.x, a.pos.z)) { if (!blocked(a.pos.x, a.okZ)) a.pos.z = a.okZ; else if (!blocked(a.okX, a.pos.z)) a.pos.x = a.okX; else { a.pos.x = a.okX; a.pos.z = a.okZ; } } a.okX = a.pos.x; a.okZ = a.pos.z; const X = ti(a.pos.x), Z = ti(a.pos.z); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = cell(X + i, Z + j), t = c < 0 ? 1 : grid.t[c]; if (t !== 1 && t !== 4 && t !== 0) continue; const x0 = (X + i) * 2, z0 = (Z + j) * 2, nx = clamp(a.pos.x, x0 - 1, x0 + 1), nz = clamp(a.pos.z, z0 - 1, z0 + 1), dx = a.pos.x - nx, dz = a.pos.z - nz, d = Math.hypot(dx, dz); if (d >= r) continue; if (d > 1e-4) { a.pos.x = nx + dx / d * r; a.pos.z = nz + dz / d * r; } } },
  pit(a) { if (a !== me) return; if (me.dead) { backToSafe(); return; } backToSafe(); if (!wears('thread')) me.hurt(24, { by: TRAP }); say('The abyss spits you out', '', 1300); snd('die'); },
  foes: a => a.kind === 'beast' ? a.friend ? [] : players() : a === TRAP ? [me] : beasts.filter(m => !m.friend), fallen(a) { if (a !== me) return; snd('die', me.pos); burst(me.eye, 40, 0x57d0de, 8, 1, .7); if (wears('plume') && !plumeUsed) { plumeUsed = true; setTimeout(() => { if (E.W === W && me.dead) { rise(.5); say('The Phoenix lifts you', '', 1800); } }, 900); } else say('You are down', mates().some(q => !q.a.dead) ? 'A friend can lift you up' : '', 2200); },
  told: e => { tell('c', ...e); send(); }, dashed() { if (wears('sandals')) trail = .45; },
  landed(sh, body, ob) { if (sh.a !== me) return; if (ob?.ref && els(sh.key).includes(ob.ref.e)) this.struck(ob.ref); this.chip(sh.pos, sh.s.dmg * sh.pw * (/R/.test(sh.key) || sh.s.blast ? 1.6 : 1), 2 + (sh.s.blast || 0)); },
  swung(w) { if (w.a !== me) return; const f = fwd(me.yaw, 0), reach = w.s.ring || w.s.reach; for (const o of obst) if (o.ref && els(w.key).includes(o.ref.e)) { const x = o.x - me.pos.x, z = o.z - me.pos.z, d = Math.hypot(x, z); if (d < reach + o.r && (w.s.ring || (x * f.x + z * f.z) / d > .3)) this.struck(o.ref); } this.chip(me.pos.clone().addScaledVector(f, 1.6), w.s.dmg * w.pw * (/R/.test(w.key) ? 1.6 : 1), 2.4); },
  struck({ r, e }) { const s = r.statues.find(s => s.el === e); if (r.state === 2 || s.hot > performance.now()) return; s.hot = performance.now() + 900; burst(V(s.x, 2.4, s.z), 24, EL[e].c, 6, .8, .5); snd('heal', V(s.x, 1, s.z)); touch(r, 'statue', ELS.indexOf(e)); },
  chip(p, n, reach) { for (const r of run.rooms) if (r.crack && r.near && (r.crackHp ?? 60) > 0) { const d = r.doors.find(d => d.kind === 'crack'); if (Math.hypot(d.x - p.x, d.z - p.z) < reach + 2) { touch(r, 'crack', clamp(n, 0, 60)); for (let i = 0; i < 6; i++) smoke.emit(p.x, 1 + rnd(1.5), p.z, rnd(-2, 2), rnd(2), rnd(-2, 2), .7, .8, 0x9a8468, .8, 4, .7); snd('rock', p); } } },
  alone: () => !mates().length, prey: () => beasts.filter(m => !m.dead && !m.friend && m.act !== 'rise' && m.act !== 'kneel').sort((a, b) => a.pos.distanceToSquared(me.pos) - b.pos.distanceToSquared(me.pos))[0], /* for the test player */ key(c) { if (c === 'KeyX' || c === 'KeyT') { using = true; return true; } return false; },
  step(dt, t) {
    t0 += dt; tablet = ''; hear(dt); if (E.W !== W) return; const lead = leads(); clockT += dt;
    const now = roomAt(me.pos); if (now && now !== was) { was = now; if (!now.met) { now.met = 1; say(title(now), now.say, 2800); } }
    if (now && me.ground && !me.dead) { if (/bridge|blades/.test(now.kind)) { const row = ((me.pos.x - now.cx) * now.f[0] + (me.pos.z - now.cz) * now.f[1]) / 2; if (row < -3.7) safe.copy(now.at(-4.6, 0)); if (row > 3.7) safe.copy(now.at(4.5, 0)); } else { let ok = true; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (at(me.pos.x + i * 1.8, me.pos.z + j * 1.8) !== 2) ok = false; if (ok) safe.copy(me.pos).setY(0); } } // where you come back to after a fall
    for (let g = 0; g < 4; g++) if (fate[g] !== fateSeen[g]) { fateSeen = fateSeen.slice(0, g) + fate[g] + fateSeen.slice(g + 1); decided(g, fate[g]); } const dw = fate[1] === '2' ? 1 : 0; if (dark !== dw) { dark = dw > dark ? Math.min(1, dark + dt * .4) : dw; art.dim?.(dark); }
    stepRooms(dt, t); for (const m of beasts) { if (lead) { if (!m.dead) m.think(dt); } else { m.pos.lerp(m.to.setY(m.pos.y), 1 - Math.exp(-10 * dt)); const w = m.toYaw - m.yaw; m.yaw += Math.atan2(Math.sin(w), Math.cos(w)) * Math.min(1, dt * 14); } m.tick(dt); }
    for (let i = beasts.length; i--;) { const m = beasts[i]; if (m.dead && !m.counted) { m.counted = 1; slain++; snd('rock', m.pos); burst(m.eye, 18, 0xcfc0a0, 5, .8, .5, smoke, 6, .3, .8); if (!m.friend && Math.random() < (m.type === 'brute' ? .9 : .34) * (fate[2] === '2' ? .5 : 1)) hearts.push(Object.assign(thing('heart', {}, m.pos.x, m.pos.z), { heart: 1 })); } if (lead && m.dead && fate[3] === '2' && !m.again && !m.friend && !m.falling && m.type !== 'minotaur' && m.at > 1.300) { m.again = 1; if (Math.random() < .4) { m.dead = false; m.hp = m.max * .5; m.set('rise', .9); label(m, 'Rises again'); } } if ((lead && m.dead && m.at > 2.2) || (!lead && m.out)) { m.gone(); beasts.splice(i, 1); } }
    for (let i = hearts.length; i--;) { const h = hearts[i]; if (!me.dead && me.hp < 100 && Math.hypot(h.x - me.pos.x, h.z - me.pos.z) < 1.3) { const n = wears('thread') ? 32 : 22; me.hp = Math.min(100, me.hp + n); snd('heal'); label(me, '+' + n); remove(h); hearts.splice(i, 1); } }
    if (trail > 0) { trail -= dt; embers.push({ p: me.pos.clone(), t: 2.4 }); } for (let i = embers.length; i--;) { const e = embers[i]; if ((e.t -= dt) <= 0) { embers.splice(i, 1); continue; } if (Math.random() < dt * 14) glow.emit(e.p.x + rnd(-.4, .4), .1, e.p.z + rnd(-.4, .4), 0, 1.600, 0, .5, .6, 0xff7a2a); for (const m of beasts) if (!m.dead && Math.hypot(m.pos.x - e.p.x, m.pos.z - e.p.z) < .9 + m.fat) m.hurt(3.5 * dt, { by: me, burn: [5, 2] }); }
    if (wears('aegis')) for (const s of shots) if (s.a.kind === 'beast' && !s.rolled && s.pos.distanceTo(me.eye) < 2.2) { s.rolled = 1; if (Math.random() < .34) { s.a = me; s.v.negate(); s.t = 3; label(me, 'Turned'); snd('parry', me.pos); } }
    if (!me.dead && !beasts.some(m => !m.dead && m.pos.distanceTo(me.pos) < 18)) me.ar = Math.min(me.maxAr, me.ar + 5 * dt);
    if (me.dead) { downT += dt; } if (lead && !over) { const all = players(); if (all.every(p => p.dead)) { wipeT += dt; if (wipeT > (wears('plume') && !plumeUsed ? 3 : 2.4)) { wipeT = 0; if (laurels > 0) { laurels--; wipes++; for (const m of beasts) m.gone(); beasts = []; for (const r of run.rooms) if (r.state === 1) { r.state = 0; r.wave = 0; if (r.kind === 'statues') r.pz = ''; } respawn(); } else over = 'lost'; } } else wipeT = 0; }
    if (over && !ended) { ended = 1; summary(); }
    interact(dt); if (performance.now() - lastNet > 40) send(); using = false;
  },
  show(dt, t) { for (const q of mates()) q.a.show(dt, t); for (const m of beasts) m.show(dt, t); for (const o of things) if (o.g.visible !== false) { const near = Math.hypot((o.x ?? me.pos.x) - me.pos.x, (o.z ?? me.pos.z) - me.pos.z) < 46; if (o.kind !== 'wisp') o.g.visible = near || o.kind === 'beam'; if (near) o.step?.(dt, t); } else if (o.kind !== 'wisp' && Math.hypot(o.x - me.pos.x, o.z - me.pos.z) < 46) o.g.visible = true; art.step(dt, t, me.pos); },
  hud, leave
};
let using = false, wipeT = 0, ended = 0, clockT = 0, hearts = [];
let was = null; const title = r => r.kind === 'shrine' ? 'The Shrine of ' + GODS[r.god].n : NAMES[r.kind];
const NAMES = { hub: 'The Buried City', fight: 'The Barracks of the Dead', statues: 'The Four Statues', light: 'The Blind Oracle', bridge: 'The Bridge of Memory', blades: 'The Hall of Blades', furnace: 'The Furnace', boss: 'The Labyrinth', secret: 'A hidden chamber' };
const remove = o => { scene.remove(o.g); const i = things.indexOf(o); if (i >= 0) things.splice(i, 1); o.drop?.(); if (o.hull) { const k = obst.indexOf(o.hull); if (k >= 0) obst.splice(k, 1); } };

/* ---------- 6. loot and interface ---------- */
function interact(dt) { // what X does here
  let best = null, bd = 2.7; prompt = ''; if (me.dead) { prompt = mates().some(q => !q.a.dead) ? 'A friend can lift you up' : ''; return; } const near = (x, z) => Math.hypot(x - me.pos.x, z - me.pos.z);
  for (const q of mates()) if (q.a.dead && q.a.pos.distanceTo(me.pos) < 2.8) { prompt = `Hold X to lift ${q.a.name}`; if (E.keys.KeyX || E.keys.KeyT || touchUse) { holdT += dt; prompt = `Lifting ${q.a.name} ${Math.round(clamp(holdT / 2, 0, 1) * 100)}%`; if (holdT > 2) { holdT = 0; tell('up', q.peer); snd('heal'); } } else holdT = 0; return; } holdT = 0;
  const hold = (id, text, secs, done) => { prompt = 'Hold X to ' + text; if (E.keys.KeyX || E.keys.KeyT || touchUse) { if (held !== id) { held = id; heldT = 0; } heldT += dt; prompt = `${text[0].toUpperCase() + text.slice(1)} ${Math.round(clamp(heldT / secs, 0, 1) * 100)}%`; if (heldT > secs) { heldT = -1e3; done(); } } else { held = ''; heldT = 0; } };
  const bull = beasts.find(m => m.act === 'kneel' && !m.dead); if (bull && bull.pos.distanceTo(me.pos) < 5) { tablet = 'He was a prince once. Break his curse, or finish him.'; hold('spare', 'break the curse', 1.800, () => touch(here(), 'spare')); return; }
  for (const o of things) { const d = near(o.x, o.z); if (d < bd && ((o.chest && !o.taken) || o.kind === 'mirror' || (o.kind === 'fountain' && o.left > 0 && me.hp < 100) || o.kind === 'exit' || o.kind === 'rope' || ((o.kind === 'altar' || o.kind === 'hoard') && here()?.kind === 'shrine' && fate[here().god] === '0'))) { bd = d; best = o; } }
  if (!best) return; const g = GODS[here()?.god];
  if (best.kind === 'rope') { hold('rope', 'climb out with your treasure', 1.800, () => { over = 'fled'; }); return; }
  if (best.kind === 'altar') { tablet = g.helpT; hold('altar', g.help, 1.500, () => touch(here(), 'mercy')); return; }
  if (best.kind === 'hoard') { tablet = g.robT; hold('hoard', g.rob, 1.500, () => touch(here(), 'greed')); return; }
  prompt = { chest: 'X  Open the chest', mirror: 'X  Turn the mirror', fountain: 'X  Drink and heal', exit: best.back ? 'X  Return to the city' : 'X  Leave the Underworld' }[best.kind]; if (best.kind === 'mirror' && here()?.state === 2) { prompt = ''; return; } if (!using) return;
  if (best.kind === 'mirror') { touch(here(), 'mirror', best.i); snd('rock', me.pos); } if (best.kind === 'fountain') { if (best.left < 1e8) { best.left--; best.set('full', best.left / best.full); } me.hp = 100; snd('heal'); burst(me.eye, 24, 0x6fd8ff, 4, 1, .4); }
  if (best.chest) { best.taken = 1; best.lid = 0; snd('win'); loot(best); } if (best.kind === 'exit') { if (best.back) { me.pos.copy(run.rooms[0].entry); me.kb.set(0, 0, 0); ringFx(me.pos, 3, 0xffe2a0); snd('heal'); } else over = spared ? 'spar' : chose('2') >= 3 ? 'king' : 'slew'; }
}
const here = () => roomAt(me.pos); let prompt = '', touchUse = false, held = '', heldT = 0;
function loot(c) {
  looted++; if (!c.boss && !c.hoard && Math.random() > (c.rare ? .75 : .4)) { me.hp = 100; me.ar = me.maxAr; me.mana = 100; card('Bread, wine and bandages', 'Health, armor and mana restored.', 0); return; }
  const r = Math.random(), q = c.boss ? (r < .5 ? 2 : 1) : c.hoard ? (r < .3 ? 2 : 1) : c.rare ? (r < .12 ? 2 : r < .75 ? 1 : 0) : (r < .02 ? 2 : r < .25 ? 1 : 0); let pool = Object.keys(ITEMS).filter(i => ITEMS[i].q === q && !ITEMS[i].ending && !gear.own.includes(i)); if (!pool.length && (c.rare || c.boss)) pool = Object.keys(ITEMS).filter(i => !ITEMS[i].ending && !gear.own.includes(i));
  const o = thing('relic', { rare: q }, c.x, c.z); o.g.position.y = 1.300; setTimeout(() => { if (things.includes(o)) remove(o); }, 3800); burst(V(c.x, 1, c.z), 40, [0xe8e0c8, 0x6fb8ff, 0xffc65c][q], 6, 1.200, .5);
  if (pool.length) { const i = pool[Math.random() * pool.length | 0]; gear.own.push(i); if (gear.on.length < 3) gear.on.push(i); const old = me.maxAr; wear(); me.maxAr = 40 + E.CLASS[me.cls].ar + 15 * me.build[3] + me.perk.armor; me.ar += Math.max(0, me.maxAr - old); card(ITEMS[i].n, ITEMS[i].t + (gear.on.includes(i) ? ' You are wearing it.' : ' Open the menu to wear it.'), ITEMS[i].q); }
  else { blessing++; wear(); me.hp = 100; me.ar = me.maxAr; card('Blessing of the gods', 'Fully healed, and 5% more damage until the end of this run.', 0); } relics();
}
document.body.insertAdjacentHTML('beforeend', `<style>
#dg{position:fixed;inset:0;pointer-events:none;text-shadow:0 1px 4px #000c}
#dgparty{position:absolute;left:18px;top:14px;width:210px}#dgparty div.p{margin-bottom:8px;font-weight:700}#dgparty .bar{height:8px}
#dgmap{position:absolute;right:16px;top:14px;width:190px;height:190px}#dgfate{margin-top:8px;font-size:15px;font-weight:700}#dgfate i{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:7px;border:2px solid var(--g)}
#dgboss{position:absolute;top:14px;left:50%;transform:translateX(-50%);width:min(520px,60vw);text-align:center;font-size:24px}
#dgmid{position:absolute;left:50%;top:60%;transform:translateX(-50%);text-align:center;width:min(560px,88vw)}
#dgprompt{display:inline-block;padding:9px 18px;border-radius:6px;background:#0a2c35e6;font-weight:800;font-size:18px;pointer-events:auto;border:0;min-height:44px}
#dgtext{font:400 24px "Germania One",serif;color:#ffe6b0;margin-bottom:12px}
#dgcard{position:absolute;left:50%;top:20%;transform:translateX(-50%);width:min(400px,88vw);padding:18px 22px;border-radius:10px;background:#0b2630f2;text-align:center;border:2px solid var(--q)}#dgcard b{display:block;font:400 28px "Germania One",serif;color:var(--q)}
#dglives{margin-top:4px;color:var(--gold);font-weight:700}
.tabs{display:flex;gap:8px;margin-bottom:12px}.tabs button{padding:0 16px;background:#1c5560;font-weight:800}.tabs button[aria-pressed=true]{background:var(--ink);color:#0b2e38}
#relics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 18px}#relics button{display:block;text-align:left;background:#0a2c35;border:2px solid #2b5a64;padding:8px 12px;line-height:1.25;font-size:15px}#relics button b{color:var(--q);font-size:16px;display:block}#relics button[aria-pressed=true]{border-color:var(--q);background:#143f49}#relics button:disabled{opacity:.45;cursor:default}
@media(max-width:820px){#dgmap{width:96px;height:96px;top:72px}#dgparty{width:140px;top:250px;left:12px}#relics{grid-template-columns:minmax(0,1fr)}}
@media(max-height:520px){#mine{bottom:auto;top:12px;left:12px;width:140px}#dgparty{width:130px;top:12px;left:168px;font-size:14px}#dgmap{width:92px;height:92px;top:8px;right:86px}#sdesc,#keys{display:none}#deck{width:auto}#deck .el{width:74px}#touch #tcast{bottom:26px}#touch #tjump{bottom:14px}#touch #tdash{bottom:112px}#touch #tguard{bottom:84px}#top{left:50%;transform:translateX(-50%);width:300px}}
</style><div id="dg" hidden><div id="dgparty"></div><div id="dgboss" class="disp" hidden><span></span><div class="bar hp"><i></i></div></div><svg id="dgmap" aria-hidden="true"></svg><div id="dgmid"><div id="dgtext"></div><button id="dgprompt" hidden></button></div><div id="dgcard" role="status" hidden><b></b><span></span></div></div>`);
const Q = ['#e8e0c8', '#7cc4ff', '#ffc65c'], RARE = ['Common', 'Rare', 'Legendary'];
function card(n, t, q) { const c = $('dgcard'); c.style.setProperty('--q', Q[q]); c.firstElementChild.textContent = n; c.lastElementChild.textContent = t; c.hidden = false; clearTimeout(card.t); card.t = setTimeout(() => c.hidden = true, 5200); }
$('dgprompt').addEventListener('pointerdown', () => { using = true; touchUse = true; setTimeout(() => using = true, 0); }); for (const k of ['pointerup', 'pointercancel', 'pointerleave']) $('dgprompt').addEventListener(k, () => touchUse = false);
function relics() { // the Relics page of the menu
  $('relics').innerHTML = Object.entries(ITEMS).map(([i, o]) => { const own = gear.own.includes(i); return `<button data-i="${i}" style="--q:${Q[o.q]}" aria-pressed="${wears(i)}" ${own ? '' : 'disabled'}><b>${own ? o.n : 'Not found yet'}</b>${own ? o.t : o.ending ? 'Earned by one ending' : RARE[o.q] + ' relic'}</button>`; }).join(''); $('t-relics').textContent = `Relics ${gear.own.length}/${Object.keys(ITEMS).length}`; $('endings').textContent = `Endings found: ${(Array.isArray(gear.ends) ? gear.ends : []).length} of 4.`;
}
$('bookt').insertAdjacentHTML('beforebegin', '<div class="tabs"><button id="t-skills" aria-pressed="true">Skills</button><button id="t-relics" aria-pressed="false">Relics</button></div>'); $('sp').insertAdjacentHTML('afterend', '<div id="relpage" hidden><p style="margin:0 0 10px">Found in the dungeon. Wear up to three. They work in the dungeon, not in duels yet. <b id="endings"></b></p><div id="relics"></div></div>');
for (const k of ['skills', 'relics']) $('t-' + k).onclick = () => { $('t-skills').setAttribute('aria-pressed', k === 'skills'); $('t-relics').setAttribute('aria-pressed', k === 'relics'); $('sp').hidden = $('bookt').hidden = k !== 'skills'; $('relpage').hidden = k !== 'relics'; };
$('relics').onclick = e => { const i = e.target.closest('button')?.dataset.i; if (!i) return; if (wears(i)) gear.on = gear.on.filter(k => k !== i); else { gear.on.push(i); if (gear.on.length > 3) gear.on.shift(); } if (E.W === W) wear(); else store.set('gear', gear); relics(); }; relics();
let hudT = 0;
function hud(dt) {
  for (const o of things) if (o.chest && o.taken && o.lid < 1) { o.lid = Math.min(1, o.lid + dt * 2); o.set('open', o.lid); }
  const p = $('dgprompt'); p.hidden = !prompt; if (p.textContent !== prompt) p.textContent = prompt; if ($('dgtext').textContent !== tablet) $('dgtext').textContent = tablet; $('top').hidden = true; if ((hudT -= dt) > 0) return; hudT = .15;
  $('dgparty').replaceChildren(...mates().map(q => { const d = document.createElement('div'); d.className = 'p'; d.append(q.a.name + (q.a.dead ? ' is down' : '')); d.insertAdjacentHTML('beforeend', `<div class="bar hp"><i style="transform:scaleX(${clamp(q.a.hp / 100, 0, 1)})"></i></div>`); return d; }), Object.assign(document.createElement('div'), { id: 'dglives', textContent: `${laurels} ${laurels === 1 ? 'laurel' : 'laurels'} left` }), Object.assign(document.createElement('div'), { id: 'dgfate', innerHTML: GODS.map((g, i) => `<div style="--g:${g.c}"><i style="background:${fate[i] === '0' ? 'none' : fate[i] === '1' ? '#ffe2a0' : '#d9361e'}"></i>${g.n[0].toUpperCase() + g.n.slice(1)}${['', ', helped', ', robbed'][fate[i]]}</div>`).join('') }), ...(window.p2p?.status && !mates().length ? [Object.assign(document.createElement('div'), { textContent: window.p2p.status.replace('The bot will keep you busy.', '') })] : []));
  const boss = beasts.find(m => m.type === 'minotaur' && !m.dead); $('dgboss').hidden = !boss; if (boss) { $('dgboss').firstElementChild.textContent = boss.b.n; $('dgboss').querySelector('i').style.transform = `scaleX(${clamp(boss.hp / boss.max, 0, 1)})`; }
  const cur = here(); if (cur) cur.been = 1; const lines = run.rooms.filter(r => r.been || r.told).flatMap(r => r.doors.filter(d => (d.kind === 'arch') || (d.kind === 'gate' && (r.state === 2 || r.told)) || (d.kind === 'crack' && (d.open || r.told))).map(d => d.line)), ends = new Set(lines.map(l => l[2] + ',' + l[3])), known = run.rooms.filter(r => r.been || r.told || ends.has(r.cx + ',' + r.cz)); // the map grows as you explore
  const xs = known.flatMap(r => [r.cx - r.w, r.cx + r.w]), zs = known.flatMap(r => [r.cz - r.h, r.cz + r.h]), f = n => n.toFixed(1), size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) + 16, mx = (Math.max(...xs) + Math.min(...xs) - size) / 2, mz = (Math.max(...zs) + Math.min(...zs) - size) / 2, k = size / 110, hue = r => r.god === 4 ? '#ff3b20' : r.god === undefined ? '#d9c79a' : GODS[r.god].c;
  $('dgmap').setAttribute('viewBox', `${f(mx)} ${f(mz)} ${f(size)} ${f(size)}`);
  $('dgmap').innerHTML = lines.map(l => `<line x1="${l[0]}" y1="${l[1]}" x2="${l[2]}" y2="${l[3]}" stroke="#d9c79a" stroke-width="5"/>`).join('') + known.map(r => `<rect x="${r.cx - r.w}" y="${r.cz - r.h}" width="${r.w * 2}" height="${r.h * 2}" rx="2" fill="${r.kind === 'shrine' && r.state === 2 ? (fate[r.god] === '1' ? '#ffe2a0' : '#a3200f') : r.kind === 'hub' ? '#2d5058' : r.state === 2 ? '#8fb7b0' : r.been ? '#d97a4a' : '#3a4a4e'}" stroke="${r === cur ? '#fff' : hue(r)}" stroke-width="${f(r === cur ? k * 3 : k * 2)}"/>`).join('') + players().map(q => `<path d="M0-6 4 5 0 2.500-4 5Z" transform="translate(${f(q.pos.x)} ${f(q.pos.z)}) rotate(${f(q.yaw * -57.3)}) scale(${f(k * 1.3)})" fill="${q === me ? '#fff' : '#3aa0ff'}" stroke="#000"/>`).join('');
}
const ENDS = { fled: ['You climb back into the light', 'The Minotaur still walks below.'], slew: ['The Minotaur is slain', 'The city can sleep.'], spar: ['The curse is broken', 'A prince walks out of the dark beside you.'], king: ['The throne was empty. Now it is yours', 'A new lord of the Labyrinth.'], lost: ['The Underworld keeps you', ''] };
function summary() { const m = Math.floor(clockT / 60), s = Math.floor(clockT % 60), [a, b] = ENDS[over] || ENDS.slew, bonus = { spar: 'thread', king: 'horns' }[over]; snd(over === 'lost' ? 'die' : 'win'); let extra = ''; if (bonus && !gear.own.includes(bonus)) { gear.own.push(bonus); if (gear.on.length < 3) gear.on.push(bonus); extra = 'You earned the ' + ITEMS[bonus].n + '.'; } if (over !== 'lost' && ENDS[over]) { gear.ends = [...new Set([...(Array.isArray(gear.ends) ? gear.ends : []), over])]; } store.set('gear', gear); relics(); say(a, `${b} ${extra} ${m} min ${s} s, ${slain} monsters, ${looted} ${looted === 1 ? 'chest' : 'chests'}`, 7000); setTimeout(() => { if (E.W === W) $('leave').click(); }, 7200); }

/* ---------- 7. start and stop ---------- */
let kept = [];
function open(seed) { // build the world for this seed and put me in it
  close(); run = plan(seed); art.build(run); furnish(); beasts = []; nextId = 1; hearts = []; embers = []; t0 = 0; over = ''; ended = 0; wipeT = 0; fate = fateSeen = '0000'; spared = 0; dark = 0; art.dim?.(0); huntT = 15; was = null; safe.copy(run.rooms[0].entry);
}
function close() { for (const m of beasts) m.gone(); beasts = []; for (const o of [...things]) { scene.remove(o.g); o.drop?.(); } things.length = 0; hearts = []; obst.length = 0; if (run) art.clear(); run = null; }
function place() { wear(); me.setClass(E.myClass); me.build = [...E.build]; me.reset(0); me.pos.copy(safe); const r = roomAt(safe); look.yaw = me.yaw = Math.atan2(-r.f[0], -r.f[1]); look.pitch = -.12; }
function join(r, seed) { open(seed); born = Math.max(born, r.born + 1); say('Joining your friends', '', 1800); const p = r.p?.p, rm = Array.isArray(p) && roomAt({ x: num(p[0], -2e3, 2e3), z: num(p[2], -2e3, 2e3) }); if (rm) safe.copy(rm.entry); for (const q of party.values()) { q.fresh = 1; } wipes = num(r.p?.w?.wi, 0, 1e6); place(); }
function enter() {
  E.audio(); me.name = $('nick').value.trim() || E.CLASS[E.myClass].n; store.set('name', $('nick').value.trim()); E.clearWorld(); kept = obst.splice(0); E.sceneOf(E.bot).visible = E.sceneOf(E.rival).visible = false; party.clear(); born = Date.now(); evs = []; laurels = 2; wipes = 0; blessing = 0; plumeUsed = false; looted = slain = 0; clockT = 0;
  art.enter(); E.W = W; E.mode = 'dungeon'; E.phase = 'play'; open((Math.random() * 4e9) >>> 0); place(); E.resetSel(); E.closeMenu(); E.lock(); $('dg').hidden = false; send();
}
function leave() {
  if (E.W !== W) return; E.W = null; close(); E.clearWorld(); obst.length = 0; obst.push(...kept); kept = []; for (const q of party.values()) if (q.a) { scene.remove(q.a.m.g); unshade(q); } party.clear(); art.leave(); me.perk = {}; me.dead = false; $('dg').hidden = true; $('top').hidden = false; const bye = () => { if (E.W || !E.room) return; try { E.room.presence({ dg: null, w: null, ev: null, b: null, sd: null, t: Date.now() })?.catch?.(() => { }); } catch { } }; bye(); setTimeout(bye, 250);
}
$('delve').onclick = enter;
window.dungeon = { get fate() { return fate; }, set fate(v) { fate = v; }, danger, GODS, get run() { return run; }, get beasts() { return beasts; }, things, party, W, gear, ITEMS, plan, beamPath, spawn, solve, finish, leads, enter, open, place, loot, at, roomAt, get t0() { return t0; }, set t0(v) { t0 = v; }, get over() { return over; }, get laurels() { return laurels; }, set safe(v) { safe.copy(v); }, wear, state: () => ({ room: roomAt(me.pos)?.kind, id: roomAt(me.pos)?.id, st: run.rooms.map(r => r.state).join(''), fate, over, n: beasts.length, hp: Math.round(me.hp), lead: leads(), mates: mates().length, prompt, tablet }) };
}

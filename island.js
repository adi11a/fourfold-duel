'use strict';
/* ============================================================
   THE ISLAND: open world for 1 to 4 players. STARTING POINT ONLY.
   What is here: a flat test island you can walk, jump, swim-reset and cast on, and leave again.
   It shows the "world" contract (const W) that game.js calls. Read dev/BRIEF.md before building on it.
   The button is hidden for players: open the page with ?island to see it.
   ============================================================ */
{
const E = window.engine, { T, V, scene, obst, me, say, look, snd, store, $ } = E, SIZE = 60;
const land = new T.Group(); land.visible = false; scene.add(land); let kept = [], saved = null; const safe = V(0, 0, 0);
{ const m = new T.Mesh(new T.CircleGeometry(SIZE, 64), new T.MeshLambertMaterial({ color: E.lin(0x6f8f4a) })); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; land.add(m); const s = new T.Mesh(new T.CircleGeometry(400, 48), new T.MeshLambertMaterial({ color: E.lin(0x2a6f86) })); s.rotation.x = -Math.PI / 2; s.position.y = -1.2; land.add(s); }

const W = { // game.js calls all of these
  busy: false,                                                     // true: ignore movement and attacks (a menu is open)
  ground: (x, z) => Math.hypot(x, z) < SIZE,                       // is there floor here? outside it you fall
  solid: p => null,                                                // point inside something that is not in obst? return a word such as 'wall'
  push(a) { },                                                     // keep an actor out of walls; called every step for every actor
  pit(a) { if (a !== me) return; me.pos.copy(safe); me.vel.set(0, 0, 0); me.kb.set(0, 0, 0); say('The sea carries you back', '', 1300); }, // fell below -7
  foes: a => [],                                                   // everyone that a's attacks can hit
  fallen(a) { if (a === me) setTimeout(() => { if (E.W !== W) return; me.dead = false; me.hp = 100; me.ar = me.maxAr; W.pit(me); }, 1500); },
  told(e) { },                                                     // I cast something: [key, ox,oy,oz, dx,dy,dz, power, fire]; tell friends here
  dashed() { }, landed(shot, body, thing) { }, swung(swing) { },   // I dashed / a shot landed (sh.a === me: mine) / a sword swing landed
  alone: () => true,                                               // true: opening the menu may pause the world
  prey: () => null,                                                // nearest enemy, for the automatic test player
  key: code => false,                                              // a key was pressed; return true if you used it (dungeon uses KeyX, KeyT)
  step(dt, t) { if (me.ground && !me.dead && Math.hypot(me.pos.x, me.pos.z) < SIZE - 3) safe.copy(me.pos); }, // game logic
  show(dt, t) { }, hud(dt) { },                                    // drawing of creatures and friends / interface
  leave
};
function enter() {
  if (E.W) return; E.audio(); me.name = $('nick').value.trim() || E.CLASS[E.myClass].n; E.clearWorld(); kept = obst.splice(0); E.sceneOf(E.bot).visible = E.sceneOf(E.rival).visible = false;
  saved = E.arenaThings.map(o => o.visible); for (const o of E.arenaThings) if (!o.isLight) o.visible = false; land.visible = true;
  E.W = W; E.mode = 'island'; E.phase = 'play'; me.setClass(E.myClass); me.build = [...E.build]; me.reset(0); me.pos.set(0, 0, 0); look.yaw = me.yaw = 0; $('top').hidden = true; E.resetSel(); E.closeMenu(); E.lock(); say('The Island', 'Nothing here yet but grass', 2500);
}
function leave() { if (E.W !== W) return; E.W = null; E.clearWorld(); obst.length = 0; obst.push(...kept); kept = []; land.visible = false; E.arenaThings.forEach((o, i) => { o.visible = saved[i]; }); me.dead = false; $('top').hidden = false; }
const b = document.createElement('button'); b.id = 'isle'; b.textContent = 'Explore the island'; b.hidden = !new URLSearchParams(location.search).has('island'); b.onclick = enter; $('delve').after(b);
window.island = { W, enter, leave, state: () => ({ on: E.W === W, pos: me.pos.toArray().map(v => +v.toFixed(2)), hp: me.hp }) };
}

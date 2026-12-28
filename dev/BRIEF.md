# Brief: the island (stage one)

An open world for 1 to 4 friends that is also good alone. One dense island, not a big empty one. The world reacts to the four elements, so every problem has several answers.

## What stage one contains

1. **The island**, about 600 x 600 m, about a minute and a half to run across. Something worth finding every 10 to 15 seconds of walking. Day and night. Five regions are visible from far away (harbour town and grassland, volcano, frozen mountain, haunted forest, sunken coast), but only the first is filled in.
2. **Harbour town and grassland, finished**: a small Roman harbour, three bandit camps, three or four hidden caves with a chest, one roaming giant.
3. **The Colosseum and the Buried City as places**: an arena on the horizon and a well. Walking in and pressing X starts the mode that already exists (`$('solo').click()`, `$('delve').click()` after leaving the island). Coming back to the same spot is a bonus.
4. **A rival**: a named wandering duelist. Remembers whether you won or lost, comes back stronger with one new trick. Reuse the bot's fighting brain (`botStep` in game.js, section 6).

The world reacts:
- **Fire** spreads through dry grass, burns wooden camp things, and is put out by rain or water.
- **Ice shards or frost arrows** on water make a floe to stand on for a while; fire melts it.
- **Wind** lifts a glide (the Updraft spell) and pushes fire along.
- **Stone walls** can be used as steps.

A camp must be solvable in at least three ways: burn it, sneak in from above, or fight the leader. If a camp has only one good answer, redesign it.

**Not in stage one:** the other four regions, quests with long text, crafting, inventory screens. If the first region is not fun for an hour, four more will not help.

## Where the code goes

| File | Yours? |
|---|---|
| `island.js` | yes. World rules, creatures, saving, network. A working flat test island is already there |
| `island_art.js` | yes, new. How it looks. Decides nothing: no colliders, no damage. Add its script tag before `island.js` in `dev/index.src.html`, and its name in the two lists in `dev/build.py` |
| `game.js` | only the hooks below. It is shared by every mode |
| `dungeon.js`, `dungeon_art.js`, `p2p.js` | leave alone; read them as examples |

Open the page with `?island` to see the button. Keep it hidden until stage one is approved.

## How a world plugs in

`window.engine` (called `E`) shares the game's tools: actors, spells, particles, sounds, labels. Setting `E.W = W` hands the world over to you; `game.js` then calls the functions in `W`. Every one is listed with a comment in `island.js`. The dungeon's `W` in `dungeon.js` is the complete example, including monsters (class with `think`, `tick`, `show`) and friends (`party`, `send`, `hear`).

Useful: `obst` is the list of round colliders `{x, z, r, h}`; `burst`, `ringFx`, `smoke.emit`, `glow.emit` for effects; `say(title, line, ms)`; `label(actor, text)`; `snd(name, position)`; `store` for saving; `Kit` for building one cheap merged mesh out of many parts.

## Do this first: ground that is not flat

The engine assumes the floor is at height 0. Hills need a hook, `W.height(x, z)` (default 0), used in these places in `game.js`:
- `floorAt`: the floor is `height(x, z)` instead of 0. Colliders count their `h` from the local ground.
- `Actor.move`: the collider test (`pos.y > o.h - .35`, `pos.y < -1`) must be measured from the local ground; the fall limit (`-7`) from sea level.
- `solid`: the ground test (`p.y < 0 && p.y > -3`) and the collider heights. Shots must stop at hillsides.
- `land`, `stepWorld`, `puddle`, `conjure`: pools, walls and steam sit at height 0 now; the reach of a pool (`b.pos.y < .5`) too.
- The camera must not go under a hill (`camD` near the end of `step`).

Too steep to walk (more than about 45 degrees): treat as a wall in `W.push`. With `W.height` missing nothing may change: run `smoke.py`, `reactions.py` and `dungeon.py` before and after.

## Budget: it must run on a laptop with an Intel UHD chip

- Whole frame at most **100 draw calls and 120,000 triangles**. `smoke.py` prints both. The duel uses about 80,000.
- Cut the terrain into tiles of about 50 m, with a coarse version for far ones. Merge static things per tile. Use `InstancedMesh` for grass and trees. Fade with fog, but keep the landmarks visible.
- Building a tile may not take more than about 8 ms in one frame; spread the work.
- No new shadow lights. The sun's shadow must follow the player.

## Online

- The host's `room` is a presence board: each player has one small state, only the newest counts. Keep a player's state **below 3 KB**, and send about 16 times a second, because some friends play through a slow relay (about 100 ms).
- The world comes from a seed, so it is never sent. Send only what changed: opened chests, burned things, and creatures within about 80 m of any player.
- Each player decides about their own health and position. The leader (whoever started first) runs the creatures; if the leader leaves, the next one carries on. Copy this from `dungeon.js`.
- Use `E.glide` to draw friends smoothly.
- Players are a team. A duel happens only when one challenges and the other accepts.
- It is fine to finish the single player version first, as long as the state is kept in this shape from the beginning.

## Saving

In the player's own browser with `store` (it handles blocked storage): found places, opened chests, the rival's memory, last position. Relics live in `store.get('gear')`, shared with the dungeon.

## How it should look

Same hand as the rest: low poly with painted colour variation, warm late sun, deep teal shadows, Roman stone. Look at the pictures from `smoke.py` before starting. Original designs only: nothing recognisable from other games or films.

## Working economically

1. Order: height hook, terrain and camera, walking around with landmarks, one camp, the reactions, giant, rival, caves, network. Open a pull request after each of these steps, not one at the end.
2. Test logic without drawing: `window.__stop = 1`, then call `duel.step(.016, t)` in a loop. This is hundreds of times faster than watching it run.
3. Look at few pictures, at 900 x 540, and only after a visual change.
4. Start a new session for each step. A long conversation costs more with every message; this file is the memory.
5. Avoid running several helpers at once.

## Done means

- `smoke.py`, `reactions.py`, `dungeon.py`, `friends.py` pass, and a new `dev/test/island.py` walks to every place in the first region, solves a camp in three ways and proves nobody can get stuck.
- The pull request says what was tested, what was not, and shows two or three pictures.

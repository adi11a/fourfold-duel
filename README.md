# Fourfold Duel

A 3D gladiator duel for two players in the browser. Pick a swordsman, bowman or mage, mix water, fire, wind and rock, and throw your rival into the pit under the arena.

**Play:** open the page, press *Copy invite link*, send it to a friend, then both press *Play online*. Or go down into the dungeon under the arena with up to three friends: monsters, traps, puzzles, hidden chambers and relics.

Runs as plain files, with no build step and no server. Up to four players connect directly to each other (WebRTC); the public PeerJS server only introduces them. If two networks refuse a direct link, the game data goes through a public MQTT relay, encrypted with a key made from the room code. A direct connection means the two browsers see each other's IP address, so share invite links with people you know.

| File | What it is |
|---|---|
| `game.js` | the arena, the fighters and their moves, in numbered sections |
| `dungeon.js` | the co-op dungeon: map, monsters, puzzles, traps, loot |
| `dungeon_art.js` | how the dungeon and its monsters look |
| `island.js` | the open world, in progress (open the page with `?island`) |
| `p2p.js` | the connection between players: direct, or through a relay |
| `index.html` | menu, display and styles. Generated: edit `dev/index.src.html` and run `python3 dev/build.py` |
| `dev/` | build script, tests and the brief for contributors |

Uses [three.js](https://threejs.org) and [PeerJS](https://peerjs.com) (both MIT), and the fonts Germania One and Alegreya Sans (SIL Open Font License).

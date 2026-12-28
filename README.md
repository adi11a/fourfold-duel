# Fourfold Duel

A 3D gladiator duel for two players in the browser. Pick a swordsman, bowman or mage, mix water, fire, wind and rock, and throw your rival into the pit under the arena.

**Play:** open the page, press *Copy invite link*, send it to a friend, then both press *Play online*. Or train against the bot.

Runs as plain files, with no build step and no server. Players connect directly to each other (WebRTC); the public PeerJS server only introduces them. A direct connection means the two browsers see each other's IP address, so share invite links with people you know.

| File | What it is |
|---|---|
| `game.js` | the whole game, in numbered sections |
| `p2p.js` | the direct connection between two players |
| `index.html` | menu, display and styles |

Uses [three.js](https://threejs.org) and [PeerJS](https://peerjs.com) (both MIT), and the fonts Germania One and Alegreya Sans (SIL Open Font License).

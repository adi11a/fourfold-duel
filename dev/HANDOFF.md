# Handoff

State of the project on 29 December 2026. Read `CLAUDE.md` first (how to build and test), then this. The island has its own brief in `dev/BRIEF.md`.

## What is live (`main`, https://adi11a.github.io/fourfold-duel/)

- Duel for two online or against a bot: mage, swordsman, bowman; water, fire, wind and rock; the arena crumbles.
- Dungeon for 1 to 4: an open buried city, four gods to help or rob, consequences, four endings, 14 relics.
- Spells that meet react (steam, lava, mud, turned back). In the dungeon two friends' single elements join into the mixed spell.
- Online: direct link first; after 4 seconds without one, an encrypted public relay. Bottom left shows delay and frames per second.
- A flat test island, hidden. Open the page with `?island`.

## What is on the branch `skins`, not released

Three original looks, one per class, clothes only, no advantage: Lamplighter (mage), Bell-Founder (swordsman), Kite Runner (bowman). Picked in the menu, remembered, seen by friends in the duel and the dungeon. The owner has not yet said to release them.

- Code: `SKINS`, `OUTFIT`, `figure(robe, trim, cls, alt)` and `Actor.setClass(cls, skin)` in `game.js`. Sent to friends as `sk`.
- A new look for a class needs an entry in `SKINS` and `OUTFIT`. There is room for one extra look per class now; for more, `skin` must become a number above 1 in `setClass`, `drawSkin` and `figure`.
- Each look keeps a sash in the player's own colour, so that two players with the same look can be told apart.

## Open questions, most important first

1. **Is the lag gone?** Version 9 smooths friends' movement and sends spells at once. It was measured only in a simulation, never confirmed by two people playing. Ask for the line at the bottom left from both computers. Under 40 fps: lighten the graphics. Over 150 ms: the next step is an own relay, for example on Cloudflare's free plan.
2. Release the skins?
3. Has anybody started the island? Check branches and pull requests before touching `game.js`.

## Ideas agreed on, not started

- **Bell-Breaker**, a fourth class with a two-handed sword: slow, wide, chargeable swings, no block, light hits do not interrupt him, swings knock spells out of the air, slow to recover. Balance with `dev/test/balance.py`.
- **A character of the owner's own**: start from who the character is and why they fight; the look comes after, and the owner decides. All characters in the game are original designs.
- **Island**, stage one: see `dev/BRIEF.md`.
- Smaller: relics usable in duels as a switch, a daily city with one twist.

## Known limits

- Nobody has tested four real people on four real networks.
- The relay is a free public service without guarantees. The second one drops about half the messages and is only used when the first does not answer.
- Full screen on an Intel UHD laptop is heavier than the window that was measured (about 15 ms a frame at 1024 x 768). The game lowers its sharpness by itself.
- Robbing all four gods alone is meant to be nearly impossible.
- Online versions must match. After a change to the network messages, the city generator or damage rules, raise the number in the room name in `p2p.js` (now `fourfold-duel-v9-`) and in its two messages.

## Releasing

Merge into `main`, run `python3 dev/build.py`, push. The page updates in about a minute; browsers may keep the old one for up to ten. Only the owner decides when.

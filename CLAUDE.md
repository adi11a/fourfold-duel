# Fourfold Duel

Browser game, plain scripts, no framework, three.js r128 as the global `THREE`. Everything (models, textures, sounds) is made in code.

- Current state, open questions and ideas: `dev/HANDOFF.md`.
- If the task is the island, read `dev/BRIEF.md` first. It answers most questions, so do not read whole source files: `game.js` and `dungeon.js` have very long lines. Search for a name and read only those lines (`grep -n "floorAt" game.js | cut -c1-400`).
- `index.html` is generated. Edit `dev/index.src.html`, then run `python3 dev/build.py`. Run it after changing any `.js` file too, or players keep the old cached copy.
- Tests: `cd dev/test && npm install && pip install playwright pillow && playwright install chromium`, then run from the repository root:
  - `python3 dev/test/smoke.py` every mode starts, runs and closes; pictures in `dev/test/out/` (fast, run it often)
  - `python3 dev/test/reactions.py` what happens when two spells meet
  - `python3 dev/test/dungeon.py` 400 random cities and four complete stories
  - `python3 dev/test/friends.py` three players over a direct link; `python3 dev/test/relay.py` the same without one
  - `python3 dev/test/balance.py 40` win rate of each class, bot against bot
- Contributors work on a branch and open a pull request. `main` is the live game and only the owner releases to it.
- Everything that arrives from another player is untrusted: check type and range (`num(value, min, max, fallback)`), never put it into `innerHTML`.

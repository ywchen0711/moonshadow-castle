# 月影城：夜之狂想曲 · Moonshadow Castle

A gothic exploration action game in the spirit of *Castlevania: Symphony of the Night*. Play it in the browser: Chinese and English, keyboard or touch.

Every hundred years the moon turns black above Moonshadow Castle, and Count Vorlath awakens to make the night endless. He has taken Elise, the last moon priestess. Her brother Lucien walks in alone.

## Features

- **A castle the size of Symphony of the Night's.** It has 339 rooms in 20 areas. The original five areas are joined by the Alchemy Lab, Abandoned Mine, Marble Gallery, Moonlit Garden, Outer Wall, Forge, Duke's Quarters, Belfry, Royal Chapel, Colosseum, Crystal Caverns, Frozen Vault, Treasury, Underground Waterway and the Abyss. There are warp rooms, extra shops, secret walls and hidden upgrades in dead ends.
- **The Reversed Castle:** the Eye of the Moon turns the whole castle upside down. That is 339 more rooms with tougher monsters (+25 levels, −40% resistances), better loot, and the true final boss behind the true ending.
- **8 relics that open new paths:**
  - Leap Stone (double jump), Shadow Cloak (slide) and Bat Wing (flight);
  - the Echo Bat (shows warp rooms on the map) and a Faerie companion who heals you;
  - Mist Form, to drift through grates;
  - the Snorkel, to swim in deep water;
  - the Eye of the Moon.
- **Diablo II style loot:**
  - **100 base items in 20 classes.** Daggers, swords, rapiers, greatswords, axes, maces, hammers, spears, katanas, whips, shields, helms, armour, cloaks, gloves, boots, amulets, rings and **12 sub-weapons**. The sub-weapons are throwing knives, axes, holy water, the cross, the Bible, a boomerang, a javelin, fire bombs, shuriken, a stopwatch, a lightning orb and a crystal.
  - **Six qualities:** normal, superior, magic (blue), rare (yellow), set (green) and unique (gold). Item level, required level, and prefix/suffix affixes in tiers. Elemental damage, resistances, life/mana steal, crit, block, magic find, faster run, thorns and more.
  - **62 uniques** and **8 sets (34 pieces)** with 2-piece, 3-piece and full-set bonuses.
  - **Sockets and gems.** 7 gems × 4 grades, with different effects in weapons and armour. Combine 3 gems into the next grade at the shop.
  - **Special effects on weapons:** Deadly Strike (double damage), Crushing Blow (a quarter of the enemy's life), Open Wounds (bleeding), Paralysis, Freezing, Ignore Defense, Knockback, poison and life/mana steal. They come as affixes and on 8 uniques built around them, such as Skullsplitter, Bloodthirster, Viperfang and Earthshaker. Enemies show their state: paralysis stars, an ice block, dripping blood, green poison.
  - **Monster drops:** every species has a normal drop (6%) and a rare drop (2%: a rare item of one base).
  - **Elite forms (強敵):** now and then one monster in a room is its species' elite form: 25% bigger, red aura, 6× life, one random power, 8× EXP. It has two more drops of its own: an elite normal drop (50%, a gem matching the monster) and an elite rare drop (12%, a unique that is different for every species). Magic find raises the rare chances.
  - **Champion and unique monsters** with random modifiers and better drops.
- **RPG growth:** levels to 99, and 3 stat points per level for STR / CON / INT / LCK. Equip 11 slots on a paper doll: weapon, shield, helm, armour, cloak, gloves, boots, amulet, two rings and a sub-weapon. You get a 300-slot bag, a 120-slot stash in save rooms, and an item card that compares each item with what you wear.
- **Shops:** buy potions and rolled gear, sell, **gamble** for mystery items, and combine gems.
- **Gallery (圖鑑):** open it from the title screen or the pause menu.
  - Every monster (39) and boss (21), with its real sprite, stats, element and resistances, and where it lives. Each monster also shows its four drops (normal, rare, elite normal, elite rare) with their chances, and its elite form.
  - Every base item (100), unique (56) and set piece (34), plus relics, potions and all 28 gems.
  - Things you have defeated or found are marked and counted. Anything not met or found yet is shown only as a shadow (？？？).
- **39 monster types and 21 bosses**, each boss with its own pattern. Examples: the Chimera, Spider Queen, Doppelganger, Treant, Minotaur, Scylla, Frost Wyrm, Mimic King, Kraken, Reaper and the Moon Sovereign.
- **Boss art from open-licence pixel art:** every boss is an animated sprite (idle or walk, attack, and hurt or death where the sheet has them) from CC0 and CC-BY packs on OpenGameArt.org and itch.io, recoloured for its element and scaled by whole pixels to its hitbox. Attacks are timed to the drawing: the wind-up is the warning and the blow lands on the frame where it hits. Bosses glow with their element and burn brighter below half health. The Bone Golem is a two-screen-tall giant whose ground slam shakes the room and throws up bone and dust.
- **Save rooms** fully heal you and save your progress, which syncs to the cloud through the Pixel Playground account. There is a full story with dialogue, an ending and a true ending.
- **Monster art:** every monster is an animated sprite. Twelve come from CC0 and CC-BY packs: the Calciumtrice skeleton; Gothicvania spiders, wolves and skeleton priests; Emcee Flesher's Dark Fantasy Platformer Bestiary; and more. The other 27 are pixel art drawn for the game in the same style (`tools/draw_monsters.py`): 4-tone shading, a dark outline, and posed idle, walk and attack frames. That covers the knights, the golems of molten rock and gold, a flapping grimoire, a big-eyed owl, a stone gargoyle, a translucent shock jelly, a frogman with a tongue lash, the imp, bat, slime, demon and the rest. Each is drawn at its true pixel size over its hitbox, attacks on its attack frames, and plays its death where it has one. Elites keep their 25% bigger hitbox and are drawn whole-pixel with a glowing red rim and wash.
- **Look and sound:** procedural pixel art for the castle, sprite art for the bosses and most monsters, a parallax moonlit sky, and a synthesized soundtrack for each area.
- **Credits** (製作群與授權, on the title screen) list every art pack with its author and licence. The full list, file by file, is in [`assets/art/CREDITS.md`](assets/art/CREDITS.md).

## Controls

| | Keyboard | Gamepad (Xbox / PS / Switch Pro) | Touch |
|---|---|---|---|
| Move / crouch | ← → / ↓ | d-pad / left stick | stick |
| Jump (again in the air: double jump) | Z / Space | A / ✕ | 跳 / Jump |
| Attack | X | X / □ | 攻 / Atk |
| Sub-weapon | ↑ + X, or C | Y / △ (or ↑ + X) | 副 / Sub |
| Backdash | A | B / ○ | 退 / Dash |
| Bat form | S | LB | 蝠 / Bat |
| Mist form (with the relic) | D | RB | 霧 / Mist |
| Drop through a ledge / slide | ↓ + jump | ↓ + A | |
| Menu / map | Enter / M | Start / Back | ☰ / 🗺 |

In the menus, shop, gallery and title screen, the arrow keys or d-pad move the highlight to the nearest item in that direction. For example, ↓ goes from the equipment slots straight into the bag list. Z / Space / gamepad A chooses, and X / Backspace / gamepad B goes back. Taking damage makes the controller rumble (Chrome / Edge).

## Development

Plain ES modules: no build step. Serve the folder and open `index.html`.

```
npm test        # node tools/check.mjs && node tools/test.mjs && node tools/audit.mjs
```

- `tools/check.mjs` stitches every room into one tile grid and checks progression. It tests each relic set with both cautious and generous jump numbers. Each relic must be reachable with the relics found before it, every gate must hold, and there must be no dead ends.
- `tools/test.mjs` drives the real game logic. It checks:
  - jump heights;
  - every gate (double jump, slide, bat flight) and climbing back out of the catacombs;
  - combat and levelling, items, the shop and saving;
  - that every boss can be beaten;
  - loot rolls, equipping, sockets and gems, gambling and the stash;
  - deep water, warp rooms, the Reversed Castle portal and the true ending;
  - gallery tracking and saving (including migration of version 1 saves).

Boss art:

```
python tools/build_sprites.py [preview]   # assets/art packs -> assets/sprites/*.png + js/spritedata.js (needs Pillow)
node tools/bossshots.mjs <tag> [kind:state ...]   # headless shots of every boss fight -> shots/bosses_<tag>.png
```

- `tools/build_sprites.py` cuts each boss's animations from its pack, recolours them (per-boss hue, ramp or shift rules), trims and anchors them between the feet, and records the frame where each attack lands.
- `js/sprites.js` loads the sheets and draws frames at whole-pixel scales. A boss's `sc` in `js/data.js` / `js/monsters.js` is its scale, and `w` / `h` is its hitbox, sized to the sprite's body. Until the sheets load (or if one fails), the boss is drawn the old procedural way.
- `python tools/draw_monsters.py [preview]` draws the hand-made monster sheets into `assets/art/handdrawn/` (shapes at one pixel per pixel, then shaded and outlined); run it before `build_sprites.py`. Monster sheets are built by the same script (keys `m_<kind>`), and `node tools/monstershots.mjs <tag>` draws all 39 (normal and elite) into `shots/monsters_<tag>.png`, plus a room from each of several areas.
- `tools/test.mjs` also checks that every monster, elites included, spawns in open space in every room it lives in, and that after two seconds no ground monster is inside a wall and no flyer has left its room. Flyers pass through walls by design. It checks too that the tallest elite stays smaller than the smallest boss.
- `node tools/rendercheck.mjs` draws every room of both castles at a desktop and a phone size, with the camera at each corner and the screen shake at its extremes. It fails if the sky shows past a ceiling or wall, if the canvas state is left changed after a frame, or if prerendered room canvases pile up. It guards against the old "garbled ceiling" bug: the shake moved the room off the screen's edge and showed the sky behind it.
- `node tools/ingameshots.mjs` draws, with the game's own renderer at 1x in a real room, every monster from every room's enemy list (both castles, normal and elite), every boss summon, the hanging and disguised forms and every enemy projectile, into `shots/ingame_monsters.png`. It fails on anything drawn from its old code template or so flat it reads as a square.
- **Deploying:** run `node tools/stamp.mjs` before every commit (`npm test` checks it). It versions every module and the stylesheet by content hash through an import map in `index.html`, with a guard that offers a reload if old cached code fails to load. `build_sprites.py` puts each sprite sheet's hash in its URL. So a returning player can never mix new code with old cached sheets, which once showed monsters cut from the wrong sheet. `node tools/stalecache.mjs <old-rev> [.]` replays an upgrade on a warm cache, with GitHub Pages' caching in a persistent Chrome profile; `--live <url>` does it against the site. The game waits for the sprite sheets before play starts, and a sheet that fails is retried once, then reported in the console.
- `tools/bossshots.mjs` needs puppeteer-core and Chrome. `golem:slam+9` shoots the golem nine frames after its slam lands; `kraken:half` shows the second phase and `arachne:dead+25` the death.

`tools/audit.mjs` runs the real game physics through the whole castle:
- climbs every stairwell and shaft (with the relic each one needs);
- drops through every hole;
- walks through every door both ways, including the slide, breakable-wall, grate, deep-water and boss-seal gates;
- flags any place where standing would put you in the next room;
- checks that every item, relic, candle, save statue and the shop is in open space and within reach.

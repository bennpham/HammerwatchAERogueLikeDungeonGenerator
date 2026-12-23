# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **Eleven more Hammerwatch 2 lobbies**, offered while Hammerwatch 2 is loaded: the Black Tear Altar, Wayne's hideout, the thieves' basement, Petersons' cellar, the pirates' hideout, Aridara's altar, the bandit camp, Summer Shore, Mistdeep, Aventurine and the ruins of Sild.

### Changed

- **Hammerwatch 2 presets:** each of the **Classic: Tiers** and each act of the **Hammerwatch 2 Campaign** now has lobbies that suit what it fights, in place of the same two rooms throughout.

### Fixed

- A Hammerwatch 2 file with a space in its name is now copied into the scenario.
- A texture both games share is now copied when a Hammerwatch 2 piece looks for it beside itself. Without it, the level stopped on "Couldn't find texture".
- Dace Arden's skull bombs and the thief bandits' throwing knives (Hammerwatch 2) now work. Their projectiles were never copied, so those attacks did nothing.
- Units that share a template but each set their own projectile now all get it (Doombringer's rock shooters).

## [1.0.0] - 2026-12-01

The 1.0 release. A campaign can now leave the dungeon for open islands (the new **World** tab), the stock campaigns can be played in acts, the Players tab can add upgrade tiers past stock, and the app packs its own `.h1c`, so installing needs neither `PACKAGER.exe` nor Steam. **Load custom** adds content the game doesn't ship with: Steam workshop class mods, and **Hammerwatch 2's** themes, monsters, bosses, music, biomes, lobbies and presets. The Hammerwatch 2 content is **experimental** (see Notes).

Campaigns that use only stock content generate and play on plain AE, as before.

### Added

- **World mode: open islands.** A campaign can hold **worlds** (`W1`, `W2`…, up to 20) beside its floors, lobbies and arenas, set up on the new **World** tab and placed on the **Floor order** tab as green **W** chips. A world is one open island instead of rooms and passages: a cliff coast over water, the biome's trees and rocks, and a portal at the centre.
  - **Objectives:** floor buttons and bosses round the island count down "N objectives remain" until the portal comes alive. Bosses are spread round the island, the Wraith with its statue. A world with no buttons and no bosses is **free roam**: the portal is open from the start. When a world comes last in the campaign, the victory orb appears instead, three tiles north of the start.
  - **Ten biomes:** grassland, woods, desert, mudlands, snowfield, beach, autumn forest, ashland, marsh and crystal frost, all from AE's own tiles and doodads, with their own lighting that the **Brightness** setting lifts as it does a floor's.
  - **Terrain:** raised plateaus ringed by cliffs and climbed by stairs, with their own ground on top. **Flat**, **Hills** and **Highlands** fill in the count and sizes, which stay editable.
  - **Size:** islands from 96 to 2048 tiles a side. Above 512 is warned as untested in game, above 1024 as slow to generate.
  - **Start:** a camp (tent, campfire, props), a bare portal frame, or a **village** (a fountain or well and a ring of tents and market stalls, on islands of 128 tiles and up). One save plate lies beside the arrival.
  - **Landmarks** beside each objective: a pyramid or palm oasis in the desert, a shrine, ruins, a graveyard, a stone circle on snow, a pond in the mud, and more, picked to suit the biome.
  - **Monsters:** roaming packs drawn from the world's pool, with one-click **monster themes** (Castle acts 1–4, Temple of the Sun, Shaftlocke, Wilds, Frost, Bonus, Mixed) and the Dungeon tab's full pool picker.
  - **Ambushes:** tripwires on the way to the sites spring a ring of monsters round the party, and a button can spring one too. **Off / Light / Normal / Heavy** shortcuts, or exact **ambush types** picked by weight.
  - **Mystery plates and loot:** a world can scatter the campaign's mystery plates and coin caches. **Treasure hunt** disguises the real portal buttons as mystery plates. Trap plates fire across open ground, since an island has no walls.
  - **Whole-world presets:** Explorer, Treasure hunt, Monster island and Speedrun, each a starting point that stays editable.
  - **Timer and music** per world, as floors have. Dirt trails to the sites are off by default and can be painted on.
  - The preview draws the island tile by tile with the start, bosses, buttons, ambushes, packs and loot marked, and says how many plateaus fit.
  - A campaign of worlds alone is valid: 0 floors now needs an arena **or** a world.
- **Campaign Mode presets.** A new preset group plays each stock campaign in acts: three floors, a town, then the act's boss, the run ending when the last boss dies. Each town sells one more tier of skills and items than the last.
  - **Castle Campaign:** four acts (prison, armory, archives, chambers) against the queen, the knight, the lich and the dragon, shopping on the castle bridge.
  - **Shaftlocke Campaign:** four acts from the prison to the battlements, the warden first and then a different Shaftlocke boss each act, shopping in Shaftlocke's town.
  - **Desert Campaign:** a desert island with three buttons opens the way down, then three acts (the caves, the ice caves, the pyramid) against the worm, Krilith and Anubis, shopping in the sun bazaar.
- **Claude Generated Open World presets**, six campaigns built round islands:
  - **The Lost Entrance:** four real buttons hidden among eight mystery plates open the way down three floors to a Shaftlocke boss.
  - **Breakout:** two prison floors with no town, an ambush-heavy wooded island on a ten-minute storm, then the escape floor.
  - **Manhunt:** three islands with one named boss each (the warden, the wraith, the golem), then the vampire in his crypt.
  - **Archipelago:** four small islands, each its own biome and monsters, with a town halfway.
  - **Surface and Depths:** island, floor, island, floor, island, floor, then the only town and a two-boss finale.
  - **Storm Front:** three small islands on shrinking 5-, 4- and 3-minute storms, then a two-minute survival arena.
- **Upgrade tiers past stock.**
  - On the Players tab, every skill upgrade with more than one tier has a **− / + / Reset** stepper. You can take tiers away, or add them past stock up to 999 (AE itself has no cap; the app stops there so a scenario stays a sensible size).
  - An added tier copies the last one and carries on its step: health, damage, radius, buff strength and price. A chance (dodge, crit, block) closes in on 99% and never reaches it. Every added tier is editable like a stock one, and any number can be **held** flat so it stops growing (a bow's damage climbs while its arrow speed doesn't).
  - Upgrades that work through a buff (combo heal and mana, poison, chill, nova slow and the rest) get a new buff level for each added tier.
  - The quick setup's **Upgrade tiers** row sets every upgrade to the same count in one go.
  - Added tiers sell from the upgrade's tier-5 shop column, so a lobby needs those columns to sell them; the app warns when none does.
  - **Fully upgraded** owns every tier, added ones included. Tiers added after pressing it stay for sale: the skill shop script is patched so it lists the right next tier when some are owned from the start.
- **Load custom: workshop class mods.** The blue **Load custom** button, beside **Generate**, lists every class mod it finds: in the Steam workshop, in `<AE>/mods/`, and in folders you add.
  - Tick a mod and the campaign carries it. The scenario ships the whole mod, so its classes are offered to every player with no mod enabled, and the scenario's copy wins over an enabled one.
  - The Players tab edits a mod's classes and skills like AE's own, under **Custom classes** after the Warlock, and the quick setup and player presets cover them too. Settings for a mod that isn't loaded are kept, and generating names the missing mod.
  - A mod's unpacked `.tif` sprite sheets are compiled on install, since AE draws a raw one in a scenario as nothing.
- **Load custom: Hammerwatch 2 (experimental).** Point **Load custom** at a Hammerwatch 2 install and its content joins the pickers in its own **Hammerwatch 2** groups. Nothing from Hammerwatch 2 ships with the app: the install copies the files a campaign uses from your own copy of the game, rewritten for AE, into the scenario, so people playing it don't need Hammerwatch 2.
  - **8 themes:** crypt, sewer, prison, obsidian, two caves, thieves tower and throne room, with their own lighting (and AE's stairs and doors).
  - **79 monsters** in four picker groups (beasts, humans, undead, other), with their own sound effects.
  - **8 bosses**, kept simple: mechanics that need their own Hammerwatch 2 arena are taken out, so each fights in a generated arena with a boss bar. Commodore Sinkage, Shock Widow, Malgar, Dace Arden, Judge Supreme and Barrington can also hold a dungeon floor or a World island; Blight the Horrible waits for the party on floors and islands; Doombringer perches on an arena's or island's side wall. The boss pickers list them weakest to strongest.
  - **41 music tracks**, converted from Hammerwatch 2's music bank.
  - **3 World biomes:** Highlands, Palm coast and Night woods.
  - **2 lobbies:** the Restored Throne Room and Hammer Island's village.
  - **Campaign presets**, in a Hammerwatch 2 group: **Classic: Tiers** (the Hammerwatch 2 dungeon on each Hammerwatch 2 player preset, levels 1, 10, 25 and 50), the four classics with a Hammerwatch 2 twist, the **Hammerwatch 2 Campaign** (five acts, Sinkage to Blight or Doombringer) and throwbacks to the Castle, Shaftlocke and Desert campaigns, and Claude-generated Boss Hunt, Empire Siege, Pirate Cove, The Rot, Coastal Raid, Highlands Expedition and Night Woods.
- **Campaign description file.** A tickbox on the install panel writes `dungeon_<seed>_description.txt` beside the scenario (or at the root of an exported `.zip`): a plain-text summary of every level's theme, size, monsters, gates, bosses, worlds and lobbies. It's never packed into the scenario.
- **Open-folder buttons.** **Open scenario folder** opens `<AE>/scenarios`; **Open editor folder** opens `<AE>/editor/generated`, where kept scenario sources go.
- **Cancel generation.** Generating runs off the window's thread, so the app stays responsive on a big island, and **Generate** becomes **Cancel** while it runs.
- **Threat badges.** The monster picker shows a I–V threat rating per monster, on each game's own ladder.
- **Workshop showcase** (`npm run showcase`, for developers). Builds every stock-only campaign preset on *Dungeon Rebalanced* into one scenario behind a hub: a grass field with a portal per campaign and an NPC beside each that names it. `--install` packs it into the game.

### Changed

- **Install packs the `.h1c` itself.** The app no longer runs the game's `PACKAGER.exe`, which stops with "Steam must be running" whenever it can't reach a Steam client: on Linux under wine or Proton, and on Windows with Steam closed. Install now works the same on Windows, Linux and macOS, with or without Steam running. With **Delete the scenario source after packing** unticked, the editable copy is written straight to `<AE>/editor/generated/`. The AE folder only needs `HW1A.exe`. If packing ever fails, the scenario is installed unpacked as `<AE>/scenarios/dungeon_<seed>/`, which the game also loads.
- **Stock files come from the game's own `res/assets.bin`.** The power-shop fix (no extra life for sale) and the Players tab's patches used to need an `unpacked_assets_*` folder, which most installs don't have. They're now read from the game's asset pack, with an `unpacked_assets_*` folder as a fallback.
- **Hammerwatch 2 player presets** (levels 1, 10, 25 and 50) now own each class's skills 2 and 3 from the start, and sell the upgrades that make a character tougher or hit harder (health, mana, armor, regen, damage, healing, the combo) up to tier 99. Chances, counts, speeds and reach stay at the stock top. The player presets tab warns that the level-50 bodies outclass every campaign preset.
- **Campaign presets rebalanced:**
  - **Beat the Clock** and **Shell Game:** the last floor's boss hunt gets ten minutes instead of five. The hazard after it is unchanged.
  - **Pandemonium** and **Arena Marathon:** the multi-boss finales draw from the mobile bosses only, so one seed can no longer stack both dragons and the queen.
  - **The Long Haul:** a town after floor 9, so no stretch runs longer than three floors; its first arena is the lich alone (the knight already holds floor 3); floor 8's heat hazard shows its countdown.
  - **Boss Rush, Pandemonium, Double or Nothing, Shell Game and The Long Haul:** at least three monster types on every floor, each taken from the preset's own roster.
  - **Shaftlocke Siege:** the chambers' wall traps are thinned. Floor 6 had ten spewers and no safe lane; it now has six, floor 5 eight, both firing more slowly.
  - The classic presets' descriptions count the floors before the boss and name the escape floor after it.
- **Long countdowns warn later.** A floor timer's file-size warning starts past 10 minutes instead of 5.
- Dependencies updated for security advisories (`npm audit fix`).

### Fixed

- **No way round a boss seal before a lobby.** A floor whose way on is the blue teleporter (before a lobby, or a locked floor without a boss) was never seal-checked, and its exit was never proven reachable. Frozen Descent seed 1428135045 shipped a floor 5 whose corridor walked round the boss seal. Every way on is now checked, and vertical seal pieces are read at the cell they close.
- **`parameters.txt` round-trips** a campaign with no floors or with its arena off: no phantom arena slot in the floor order, an empty `themes=` reads as no themes, and a file with no monster pools no longer inherits the castle's eight.

### Removed

- The wine and Proton lookup for running `PACKAGER.exe` off Windows (`HWAE_WINE`). It could never pack, since PACKAGER needs Steam.

### Notes

- **Hammerwatch 2 content is experimental.** It needs a Hammerwatch 2 install on the machine that generates the campaign, and it's carried into AE by converting another game's files: scripts, sprites, sounds and music. Its themes, monsters, sounds, music, bosses, lobbies and the Highlands biome have each been played in AE, but expect rough edges: Hammerwatch 2 monsters and bosses may behave differently from their own game, scenarios that use them are larger (all 79 monsters' sounds come to about 12 MB), and a Hammerwatch 2 update could stop a file from converting. Archibald Steelwill is left out, since his fight needs his own arena. Most of the Hammerwatch 2 campaign presets haven't been played start to finish yet.
- **Exports and compiled textures.** **Export folder…** and **Export .zip…** leave out textures that only exist compiled (Hammerwatch 2's from its `assets.bin`, a workshop pack's), and say so. **Install** carries them.
- **Verified in game:** World mode's coast, portal, orb, encounters, camp and timer; upgrade tiers bought past tier 5; the app's own `.h1c` with Steam closed; every Hammerwatch 2 boss offered, its monsters, sounds, music, biome and both lobbies; and workshop class mods carried in a scenario.
- **Not yet played:** most of the later World features (monster themes, plates, ambush types, presets, village, landmarks, plateaus, the new biomes, very large islands), the Campaign Mode and Open World presets, the description file and folder buttons, the Linux install, the class mods picked from the app, and the showcase. They're rows #90–#183 of `docs/BOOT-CHECKLIST.md`.

## [0.1.0] - 2026-10-21

The first official release. This is a port of the [Hammerwatch 1 remake](https://github.com/bennpham/HammerwatchRogueLikeDungeonGeneratorRemake), forked from its 0.9.5, to **Hammerwatch Anniversary Edition**. It makes the same kind of campaigns (floors, lobbies, boss and survival arenas, and the floor order between them), but builds them out of AE's own levels, assets, scripts and player files. It has no Hammerwatch 1 output. The entries below describe what's different from the remake.

### Added

- **AE scenarios.** A campaign is written as an AE scenario: one `.lvl` per slot, `info.xml` and `logos.png`. It shows in the scenario list as **Dungeon #&lt;seed&gt;**. Level files are numbered in play order (`01_lobby1.lvl`, `02_floor1.lvl`, …).
- **Install into Hammerwatch AE.** One button writes the scenario into `<AE>/scenarios`, packs it into a `.h1c` with the game's own `PACKAGER.exe` and removes the unpacked folder. The app finds the AE install on first run, in the usual Steam folders and in every Steam library. **Export folder…** and **Export .zip…** are still there for packing by hand. On Linux and macOS, `PACKAGER.exe` runs through `wine`.
- **AE themes.** 22 wall sets in five groups:
  - Castle Hammerwatch: prison, armory, archives, chambers.
  - Shaftlocke Tower: prison2, crypt, armory2, archives2, chambers2, battlements, mines, challenge.
  - Temple of the Sun: pyramid, pyramid fancy.
  - Caves: desert, crystal, dark.
  - Bonus: bonus1–bonus5, with their own flat walls, entrance and exit pads, and keyed bars.
- **AE monsters and bosses.** The roster covers AE's actors, including the Shaftlocke Tower and Temple of the Sun monsters, their bosses (golem, warden, wraith, eye, vampire, frost dragon, worm, Krilith, Anubis) and the boss adds. Shaftlocke brings three mini-bosses of its own: its skeleton wizard (fireball bursts, glyph traps, blink), the blue-coated skeleton guard and the maggot that spawns grubs. The boss pickers group bosses by campaign.
- **The house lobby.** The default lobby is a hand-made AE editor level, the **house**. Its diamonds and upgrades lie where they were placed in the editor. More lobbies can be imported from the AE editor (`docs/LOBBY-AUTHORING.md`). The classic presets shop in their own campaign's stock room: Castle on the Castle Hammerwatch bridge, Desert in the Temple of the Sun bazaar, Shaftlocke Tower in Shaftlocke's town. Each stock room lays its gold and free upgrades on fixed spots, stacking the diamonds however big the purse: the bazaar under its stall, Shaftlocke in two houses by the square. A large purse no longer spills onto the bazaar's hills or into Shaftlocke's trees. The bazaar's way on is the pad on the sun circle in its temple courtyard, not the square's teleporter. The **Crystal Mines shop** is survival's shop rebuilt round a red room: glass walkways leave its four doorways for the stall islands over the void, and the way on is the teleporter on the east walkway. Every lobby's teleporter is blue before a dungeon floor and red before a boss or survival arena, as a floor's portal is.
- **Item vendor.** A sixth vendor sells AE equipment from AE's five item tiers. Each tier is 5 random items: tier 1 is all common, tiers 2–3 are common and uncommon, tier 4 adds rares, and tier 5 always has one epic. The Lobby tab shows each tier as five slot pips coloured by rarity, with its price range and a list of every item by rarity. A new lobby sells tiers 2–3, and a boss-prep lobby also sells tier 4. Floor shop rooms roll the item vendor along with the skill vendors (the **Shop room vendors** section on the Dungeon tab). Its tier is random: common/uncommon 70, rare 20, epic 10 by default. The stand shows its tier number. A lobby vendor with no columns ticked is removed from the room.
- **Items on mystery plates.** A plate can drop a unique item by name, a **random unique** (the *Lucky find* button), or a random rare or epic item. Uniques are never sold in shops.
- **Speed pickups.** AE's speed and attack-speed upgrades (I and II) and the speed potion (double move, attack and cast speed for 10 seconds) can drop from boss wave tiers, survival rounds and mystery plates. The starter plate set has a button for each.
- **The Wraith's statue.** The Wraith is immortal until its statue breaks, as in stock. Every Wraith, on a floor or in an arena, now stands with its own statue (1200 hp, novas when hit), within 6 tiles of it. Breaking the statue makes that Wraith mortal, and keeps it mortal until it's been hurt, however far away the statue was broken from. Before this the Wraith was placed alone and could never die, so its floor never opened.
- **Shaftlocke Tower**, a classic preset: Castle's shape on Shaftlocke's tilesets, music and monsters. Seven floors up the tower (prison, crypt, the gold-beetle mines, archives, chambers), then a random Shaftlocke boss in a chambers arena and an escape back through the chambers. It shops in Shaftlocke's town and pools every enemy the stock tower places.
- **Shaftlocke Siege**, a Claude preset built only from Shaftlocke's own content: six floors from the prison to the chambers, the town lobby and the tower music. The Wraith holds the crypt (smash its statue first) and the Golem the mines. Light bolts, dark beams and ballista bolts fire from the walls, bannermen, trappers and battlemages fill the upper floors, and the campaign ends on the Eye, the Vampire, the frost dragon or the Seeress.
- **Players tab for AE.** It edits AE's `players/` data: each class's base stats, and every skill's prices and numbers tier by tier (binds, cooldowns, cast speed, move speed while attacking, the ranger bow's heat).
  - **Quick setup:** multipliers for prices, damage, health, mana and armor.
  - **Move speed:** set for everyone, for melee and ranged separately, or per class.
  - **Everything free:** every skill, potion and item costs 0.
  - **Fully upgraded:** every class owns every skill and upgrade at its top level from the start, combo included.
  - **Potions and items:** their prices are their own section.
  - **Combo and lightning:** the combo's mana and health regen and the warlock's lightning reach can be edited.
- **Original Hammerwatch feel.** Switches on the Players tab bring back the original game's ranger bow (never overheats), its movement while attacking, the paladin's swing speed, the combo rewards, the priest's beam mana cost and the warlock's chain lightning.
- **Player presets.** *Dungeon Rebalanced*, *Original Hammerwatch* (and a rebalanced version), and Hammerwatch 2 bodies at level 1, 10, 25 and 50.
- **Wall-top cover.** Floors and boss arenas are capped with the wall set's colour over the solid rock, as stock levels are, so south walls no longer show their faces from behind. The bonus sets have no cover.
- **Lighting.** Floors get wall torches on their north walls (**Wall torches**: none, sparse, normal, dense). **Brightness** (AE stock, Brighter, Bright, Daylight) lifts the themes' lighting; the default, Brighter, keeps enemies visible away from torches.
- **The game's files stay out of the repo.** Player balance, prices, lighting and the shop fix are line patches. The install applies them to a copy of your own game files and ships that copy inside the scenario.

### Changed

- **Always 0 lives.** `info.xml` forces AE's *No lives* modifier, and it can't be turned off. A player who dies arrives on the next level as a gravestone, and a living player has to revive them. The power shop no longer sells an extra life.
- **Exits are press-F and need the whole party.** Stairs, portals and pads all show the "gather the party" message to a player on their own.
- **Theme ids use AE names** (`prison`, `crypt`, `mines`…) instead of `a`, `b`, `c`.
- **Old `parameters.txt` files still import.** HW1 monster, theme and music ids are translated to their AE counterparts. Old HW1 player keys are reported as unknown.
- **Trap lanes spare stationary bosses.** AE bosses take trap damage, which they never did in the original, so no trap is aimed straight at the queen or either dragon.
- **One dragon per fight.** A boss lineup naming both the dragon and the frost dragon shows an error; random picks never roll both.
- **Announcements keep their place.** A timed floor's countdown no longer wipes the "final room opened" and "N buttons remain" lines.
- **Colosseum lobbies** each have a potion vendor and an item vendor, with the item tier rising over the run.
- **Claude presets retuned for AE.** They were tuned in the HW1 remake.
  - **Boss hunts:** Beat the Clock and Shell Game give five minutes instead of three. The boss is drawn from the ones with 2500 HP or less (the Knight, Krilith, the Worm, the Wraith and the Golem), because AE attacks are slower than the original's.
  - **Fixes:** Double or Nothing's extra-life prize did nothing under *No lives*; it's now the *Heirloom*, a unique item and a red diamond. The Long Haul escape floor fires at the classic presets' AE rate (1.5 s).
  - **Boss pools:** Pandemonium's first two floors draw from the lighter bosses.
  - **New content:** Shaftlocke, Temple of the Sun and AE-only monsters, traps and plates in the presets they suit. Boss Rush meets the Warden, Trap Gauntlet fires poison darts, light bolts, flame jets, dark beams and ballista bolts, and Frozen Descent ends on the frost dragon after Krilith. The Long Haul's desert act has scorpions, the temple skeletons and the desert archers.
- **Nothing hides behind south walls.** An AE south wall draws over the room's last two floor rows, so lock buttons, keys, lock powerups and mystery plates are no longer placed there.
- **Escape floors fire every 1.5 seconds**, not every second. Each wall still fires 8 fireballs.
- **Long countdowns warn later.** A floor timer's countdown warns about file size past 5 minutes instead of 200 seconds.

### Removed

- **Hammerwatch 1 output.** The app makes AE scenarios only.
- **Boss checkpoints.** AE doesn't need them: co-op players revive each other, and a dead party chooses to restart at the previous lobby or at the fight. Old `Checkpoints` lines are read and dropped.
- **Lobby save points.** AE saves on arriving at a level. Old `lobbySaves` lines are read and dropped.
- **The HW1 tweak editor**, replaced by the AE Players tab.
- **The generated lobby room.** Every lobby is now an AE editor level. Old files that name it (`lobbyNPreset=standin`) load the house.
- **The Anniversary Edition player preset**, which made the original game play like AE. *Original Hammerwatch* does the reverse here.

### Notes

- **Verified in game.** 82 of the 89 rows of `docs/BOOT-CHECKLIST.md` have been confirmed in play, from the scenario loading to the boss fights, the player patches, the Colosseum survival rounds, every stock lobby and both Shaftlocke presets.
- **Not yet played:** the Lucky find unique on a plate (#59), the speed pickups (#64), the five-minute boss hunts (#65), Frozen Descent's finale (#67), the Wraith statue's timer (#82), the bazaar's courtyard exit (#84) and the red lobby portal outside the Castle bridge (#85). The Wraith's statue was played on a floor, not in an arena or with two Wraiths.
- **Still a guess:** the names given to Shaftlocke Tower's music modes 20 and 21. The music plays either way.

[1.0.0]: https://github.com/bennpham/HammerwatchAERogueLikeDungeonGenerator/releases/tag/v1.0.0
[0.1.0]: https://github.com/bennpham/HammerwatchAERogueLikeDungeonGenerator/releases/tag/v0.1.0

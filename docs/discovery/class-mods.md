# Workshop class mods: what only the game can answer

The plan is for Load custom to read AE workshop class mods (Dragonslayer, Druid, Sam and any
later ones), let the Players tab edit them like the stock classes, and carry each whole mod
inside the installed `.h1c`, so nobody has to enable the mod in game. That only works if AE
offers a class that just the scenario carries. Nothing in the files settles it, hence these
spikes. Report each as `CONFIRMED` or `BROKEN: what happened`, with the relevant lines of
`<AE>/HW1A.exe.log`.

## First play (2026-11-30)

- **S1 CONFIRMED:** with every class mod unticked, `dungeon_11300001` offers Dragonslayer. A
  scenario can carry a whole class mod, so a host needs no mod and players need nothing.
- **S2 CONFIRMED:** with Dragonslayer ticked as well, it has 150 health: the scenario's copy wins.
- **S3 CONFIRMED:** Sam, carried by `dungeon_11300002`, plays (his scripts compile from a scenario).
- **S5 BROKEN → fixed:** Dragonslayer and the Druid from the unpacked folders were invisible. AE
  draws nothing from a raw `.tif` sheet in a scenario; Sam was fine because his sheets are
  `.png`. An unpacked sheet is RGBA plus one mask channel per colorize slot, written by the
  extract as floor(sRGB(packed) × 255); AE's packed form is a 12-byte header (width, height,
  slots) and 4 bytes a pixel, the same as HW2's. `compileRawTif` (`src/main/custom/layeredTif.ts`)
  turns one into the other: 44 of AE's 45 player sheets come out byte-identical to
  `assets.bin`'s, the last one pixel off (two packed values extract to the same raw one). The
  spike now ships unpacked sheets compiled (flag 3), which keeps the player-colour tinting a baked
  `.png` would lose. Retest with `--mods <dir>`. Against the mods' own workshop packs, the
  compiled Dragonslayer and Druid sheets match the packed ones except for a few pixels one level
  apart (the same extract ambiguity); Druid's three sheets are byte-identical.
- **S1b, S4 CONFIRMED:** "01 is completely fine" (2026-11-30, second play).
- The first retest of `dungeon_11300002` was still the old build (raw sheets): the rebuild had no
  unpacked folder to read. Rebuilt 2026-11-30 from the files recovered out of the old pack, with
  the sheets compiled (flag 3). **S5 CONFIRMED** on the rebuild ("02 works now").
- **AE also loads unpacked mods from `<AE>/mods/<name>/`** (the modifiers list showed each class
  twice while the workshop copies were subscribed too). So that folder is AE's own non-Steam way
  to install a mod, and the app should look there as well as in the workshop.

## What the files say [VERIFIED by reading them]

- A workshop mod is `<steamapps>/workshop/content/1905530/<item>/<mod>.bin`. AE logs it as
  `Resource mod: class-dragonslayer.bin: .mod.dragonslayer.title (class-dragonslayer)`, and a
  host ticks mods per game in the campaign config's modifiers tab
  (`scripts/GUI/Menus/CampaignConfigModifiersTab.as`). A scenario can't declare that it needs one.
- The `.bin` is `assets.bin`'s layout: `HW1R`, version, hash, then a u32 info length that is 0
  in assets.bin but here holds the mod's `info.xml` as binary SVAL, then the file count and
  entries (no logo). `readHw1rIndex` now skips the info, so `packSource(file, 'HW1R')` reads it.
  Text files are plain (flag 1) and byte-identical to the unpacked copies in `<AE>/mods/`;
  textures and levels are compiled (flag 3).
- Each mod adds its class through its own `players/classes_<x>.sval`
  (`PlayerClass::LoadMultiple`, the stock fields and order) and colours through
  `players/colors_<x>.sval`; nothing touches stock `players/classes.sval`. All three list stock
  `players/shared/skills/shared_speed_melee.sval` and `shared_combo.sval`.
- Sam also replaces two stock scripts for every class: `scripts/Behaviors/Actors/Skills/PlayerSkill.as`
  (adds `anim2`/`anim-walk2`) and `scripts/Behaviors/GoreSpawner.as`, and adds 17 new ones.
- Dragonslayer is built on the paladin: `dra_sword` is `pal_sword` with cooldown and castpoint
  840 (paladin 200) and a 720 ms swing (paladin 540). Since its castpoint is past the end of its
  swing, `PlayerSkillDirectional` may never start its cooldown [UNVERIFIED].

## Ready to play (installed 2026-11-30)

`node scripts/run-ts.mjs scripts/dev/classmod-spikes.ts` built both with the app's own generate
and install path; `--remove` deletes them. Each is a default campaign plus whole mods in its pack.

| Scenario | Spikes | What's in it |
|---|---|---|
| `dungeon_11300001` | S1, S1b, S2, S4 | Dragonslayer from the workshop pack (textures as it compiled them). Its `base-health` is 150 (mod: 100), and its class line points at its own copy of `shared_speed_melee` with move speed 1.5 (stock melee: 1.2). |
| `dungeon_11300002` | S1, S3, S5 | Dragonslayer, Druid and Sam from the unpacked `<AE>/mods/` folders, every file plain. Dragonslayer `base-health` 150 again. |

**Untick the three class mods in the campaign's modifiers first** (for S1–S5), then retick
Dragonslayer for S2.

- **S1, a class only the scenario has:** start `dungeon_11300001` with the mods off. Is
  Dragonslayer offered at character creation? Does it draw, do its skills work, and does it start
  with 150 health?
- **S1b, after leaving:** back at the main menu, do the menu and the character list still work
  (no crash over a character whose class the menu doesn't know)?
- **S2, mod on as well:** tick Dragonslayer and start `dungeon_11300001` again. One Dragonslayer
  or two? 150 health (the scenario's copy wins) or 100?
- **S4, a class's own speed copy:** in `dungeon_11300001`, does Dragonslayer run clearly faster
  than a paladin (1.5 against 1.2)?
- **S3, Sam's scripts from a scenario:** start `dungeon_11300002` with the mods off. Does
  `HW1A.exe.log` show the scripts compiling with no error (doors open, monsters move)? Does Sam
  play and fire?
- **S5, plain textures:** in `dungeon_11300002`, do Dragonslayer and the Druid draw from the
  unpacked `.tif` sheets (no magenta, no invisible player)?

If S1 or S1b fails, the fallback is "the mod must be enabled": the scenario ships only the
patched mod files, and the app warns that every player needs the mod ticked.

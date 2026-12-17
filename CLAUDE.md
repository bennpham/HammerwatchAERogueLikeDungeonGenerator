# Hammerwatch AE Dungeon Generator

An Electron app that generates rogue-like campaigns for **Hammerwatch Anniversary Edition only**. It writes AE `.lvl` levels, `info.xml` and `logos.png`, and packs them into a `.h1c` itself (`src/main/h1c/write.ts`), with no `PACKAGER.exe` and no Steam.

It's a fork of the HW1 remake (`HammerwatchRogueLikeDungeonGeneratorRemake`), and there's no HW1 output and no HW1 parity. The remake's notes are in `docs/reference/hw1-remake/` for history only.

## Gate

```sh
npm run typecheck && npm test
```

Both must pass before every commit. `HWAE_PACK=1 npm test -- tests/packer.test.ts` also installs real scenarios into the local game, then removes them. On Windows it also compares the app's pack with the local `PACKAGER.exe`'s, which needs a Steam client it can reach: run it from your own terminal, not a sandboxed one.

## Layout

- `src/generator/`: the pure generator. No `fs`, `path`, `process`, Electron or DOM.
  - `ae/`: SVAL reader and writer, the `AeLevel` model, tiles (RLE), `info.xml`, and `emit.ts`, which turns context objects into units and scripts.
  - `catalog/`:
    - `aeAssets.generated.ts`: a snapshot of every unit, tileset, environment and prefab. Regenerate it with `node scripts/scan-ae-assets.mjs`.
    - `substitutions.ts`: HW1 id → AE id. Old `parameters.txt` files are translated on load.
  - `map/`: rooms, passages, AE walls (`aeWalls.ts`), reachability and the seal check.
  - `objects/`: the AE script vocabulary (`nodes.ts`), doodads, items, and the monster, projectile and buff rosters.
  - `lighting/`: wall torches and the brightness setting. The brightness setting patches the theme lighting environments, from a snapshot (`envs.generated.ts`; regenerate it with `node scripts/run-ts.mjs scripts/scan-ae-lighting.ts`).
  - `players/`: the Players tab. A snapshot of AE's `players/` balance (`stock.generated.ts`; regenerate it with `node scripts/run-ts.mjs scripts/scan-ae-players.ts`), the `player.*` keys, the quick setup, move speed, presets, tier counts (`ladder.ts` values the tiers added past stock, `levels.ts` turns them into `clone`/`drop` edits), and `playerOverrides`, which turns edits into line patches the install applies to the game's own files. Everything reads a `PlayerData` (`fields.ts` `buildPlayerData`; `STOCK_DATA` is AE's, the default). `mods.ts` folds workshop class mods in: their classes, files and keys live under `<modId>~` (`player.class.sam~sam.base-health`, `player.sam~sam_smg.2.cost`), so two mods never share a key and a mod that isn't loaded keeps its settings. `content.ts` `playerDataFor` builds it from the `ContentContext`. Plan: `docs/plans/class-mods.md`.
  - `boss/`, `dungeonBoss/`, `survival/`, `traps/`, `timer/`, `buffs/`, `mystery/`, `music/`, `lobby/`: the rigs.
  - `world/`: the World tab's open islands (`W1`…), built from terrain, not rooms: the island mask, the cliff ring and its fence (`coast.ts`), raised plateaus climbed by stairs (`plateau.ts`), sites and trails, objectives, encounters and scatter. Biomes are plain data (`biomes.ts`). Plan: `docs/plans/world-mode.md`.
  - `custom/` (experimental branch): "Load custom" content from other games. `sources.ts` tells it apart by id (`hw2_crypt`) and path (`hw2/…`). Whether a source is loaded is a `ContentContext` that only gates validation (`validate.ts`), never output. The one exception is class mods: the context carries the loaded mods' snapshots, and generation reads those the `classMods` parameter names. `classModOmit` leaves single classes of a carried mod out (a Hammerwatch 2 build): the Players patch drops their dicts from the shipped class file, by the line range `parseClasses` records with `blocks`. `hw2/` holds the curated Hammerwatch 2 themes, monsters, biomes and music, appended to the stock registries. `hw2/classes/` turns HW2's five classes into class mods of four builds each (`variants.ts`). Their numbers are AE's, from a twin table (`table.ts`; every number site, `sites.ts`, must be in it or marked `keep`). They also get an AE-shaped shop (`shop.ts`), selection-screen text (`text.ts`), and HW2's number lines after each shop entry in AE's numbers (`numbers.ts`). Skills AE has no way to run as HW2 did are rewritten (`redesign.ts`: Crusader, Smoke Screen, Shadow Step, the Frost Barrier, the Poisoner, the wolf's talents). Summons, stacks and danger areas that read binds get copies with the numbers written in, and a talent that sets a summon the ranks set mutates it under every rank (`summons.ts`). HW2's poison is AE's poison buff (`poison.ts`): AE never takes poison damage off health. Plan: `docs/plans/hw2-classes-balance.md`. `catalog/hw2Assets.generated.ts` snapshots HW2's paths (`node scripts/scan-hw2-assets.mjs`). Plan: `docs/plans/hammerwatch-2-content.md`.
- `src/main/`: Electron main. `packer.ts` does the install and AE detection. `h1c/` reads and writes AE's packs (`.h1c` scenarios, the game's `res/assets.bin`). `stockAssets.ts` reads the game's own files for the patches a scenario ships, from `res/assets.bin`. `custom/` copies another game's files into a scenario: `hw2/detect.ts` finds HW2, `copyPlan.ts` plans and rewrites a unit's whole closure under `hw2/`, and `vorbis/` turns HW2's FSB5 music into `.ogg`. `classMods/` finds workshop class mods (`detect.ts`: the workshop's `.bin` packs, `<AE>/mods/`, folders the user adds), reads each into its snapshot (`snapshot.ts`), and gives the install every file of the mods a campaign carries (`files.ts`). `layeredTif.ts` `compileRawTif` compiles an unpacked `.tif` sheet. `aeRuntime.generated.ts` holds AE's script classes and sound events (`node scripts/scan-ae-runtime.mjs`).
- `src/renderer/`: React UI.
- `tests/`: the suites read emitted levels back through `tests/ae.ts`. `sealProbe.ts` flood-fills levels.
- `scripts/`: the lobby importers `import-ae-lobby.mjs` (hand-made levels) and `import-stock-towns.ts` (the cleaned stock rooms: Shaftlocke's town, the Temple of the Sun bazaar, the Castle Hammerwatch bridge, survival's crystal mines shop in `lobby/crystalShop.ts`), the asset scanner, `render-level.mjs` (a level to PNG, with `--collision`), `unpack-h1c.ts` (reads a packed scenario with `src/main/h1c/read.ts`; survival ships only packed), and one-off probes in `scripts/dev/` (`probe-h1c.ts` compares packs with PACKAGER's; `probe-hw2-actors.ts` says which HW2 units a scenario can carry; `hw2-spikes.ts` installs the HW2 spike scenarios).

## Invariants

1. **Pure and deterministic.** The same parameters and seed always produce byte-identical files (with class mods, the same mod files too).
2. **Seven RNG streams:** `rand` (layout), `cosmeticRand`, `bossRand`, `trapRand`, `floorBossRand`, `mysteryRand`, `worldRand`. A feature draws only from its own stream. An optional layer that's switched off draws nothing and allocates no id.
3. **Bounded loops.** Never raise a bound to make bad input work; add a validation rule instead.
4. **Validate, don't crash.** A new parameter needs a validation rule and a test.
5. **Every floor is finishable.** The exit is reachable and every seal opens; `sealCheck` and the reachability check enforce this.
6. **Every emitted asset path exists** in the snapshot (`aeAssetExists`).
7. **Ids are one counter per level**, shared by units and scripts. Wall units take theirs at emit time, after every object (a world's cliffs and fence too).

## AE facts that bit us

The full record is `.claude/skills/hammerwatch-ae-modding/references/DISCOVERY-LOG.md`.

- **There are no engine boss events.** Tier and death triggers are `ActorHealthTrigger` / `UnitDestroyedTrigger` over unit ids. `NodeGlobalEventTrigger` reads `ctx.bossActors` when it's constructed, so register the bosses first.
- **Toggles:** `ToggleScripts.State` is 1 enable, 2 disable. Use `NodeToggleElement.action`, never a number.
- **Exits** are press-F: `UseTrigger` → `AllPlayersArea` → `SetRespawnPoint` + `LevelExit`. AE has no `RespawnPlayers`.
- **Lives:** always 0. `info.xml` forces the `NO_LIVES` modifier; never offer lives back.
- **A scenario can carry a whole class mod.** Its `players/classes_<x>.sval` and files in the `.h1c` offer the class with no mod enabled, and the scenario's copy wins over an enabled mod's. A workshop mod is an `HW1R` pack with its `info.xml` after the hash. AE draws a raw (unpacked) `.tif` sheet in a scenario as nothing: ship it compiled. Record: `docs/discovery/class-mods.md`.
- **Player balance** is in `players/` (`classes.sval` plus a `.sval` per skill), not HW1's `tweak/*.xml`. Move speed is two shared skills (melee/ranged), not a class stat. The game's files are never stored in the repo: only line numbers and stock values are.
- **Walls:** vertical pieces anchor one row above their cell, and `h_32`/`v_32` span two cells.
- **Wall-top cover** (`__color_N`, `map/aeCover.ts`) draws over walls and actors. Its squares often anchor on floor cells, so never read them as wall pieces (`isWallPiece` in `tests/ae.ts`). It takes its ids after the walls and before the torches.
- **`PACKAGER.exe` needs Steam.** It stops on "Steam must be running" when it can't reach a Steam client: under wine or Proton, on Windows with Steam closed, and from a sandboxed shell. So the install packs `.h1c` files itself. Its compiled levels match PACKAGER's byte for byte, except for dict key order and its three hashes, which aren't known hashes of anything. PACKAGER is only a reference in tests now, and it exits 127 even on success.
- **Lobbies** are hand-made AE editor levels: `docs/LOBBY-AUTHORING.md`. The user's `house` is the default.
- **Hidden units:** a unit placed with `hidden: t` is shown by `HideUnit` State 2 (`NodeHideUnit`, action `show`), as Castle `level_12` reveals its portal. Hidden, it doesn't react to F.
- **No timer with Malgar or Doombringer.** Malgar opens invisible and untargetable, and Doombringer is a long, high-health grind, so a floor or island clock runs out before either dies. Never time a floor, island or preset that may hold them (`docs/plans/hammerwatch-2-presets.md`).
- **Collision comes from units alone.** Tiles block nothing, so a room cut out of a stock level must be closed by its own colliders; `tests/closure.ts` flood-fills it.

## Working here

- On this machine, Git Bash heredocs lose backslashes and `node -e` loses backticks. Write edit scripts with the Write tool, or use Edit.
- Things only playing can prove go on `docs/BOOT-CHECKLIST.md`. Facts go in the discovery log with `[VERIFIED]` / `[EMITTED]` / `[UNVERIFIED]`.
- When blocked on something the user must find out in game, write `docs/discovery/<topic>.md`.
- The AE install is at `D:\Program Files (x86)\Steam\steamapps\common\Hammerwatch Anniversary Edition`, with assets unpacked in `unpacked_assets_66/` (a dev-machine extract; players' installs have only `res/assets.bin`). Tests that need it skip without it (`tests/aeInstall.ts`). Hammerwatch 2 (the experimental Load custom source) is at `D:\Program Files (x86)\Steam\steamapps\common\Hammerwatch 2`, extract `unpacked_assets_137/`; its tests skip without it (`tests/hw2Install.ts`, `HW2_ROOT`).
- Run the gate from an uppercase `D:` path (`cd "D:/Users/…"`): from a lowercase `d:` working directory vitest loads its runner twice and every suite fails with "reading 'config'".
- Commit in small, area-sized steps, each passing the gate.

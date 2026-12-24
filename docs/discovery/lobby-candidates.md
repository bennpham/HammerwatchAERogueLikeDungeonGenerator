# Lobby candidates: AE and Hammerwatch 2 rooms for later

Surveyed on 2026-11-30 for future lobbies. The eleven Hammerwatch 2 rooms were built on 2026-12-23 (to play: BOOT-CHECKLIST #204, #205); the Anniversary Edition ones aren't built. "Cost" is the relative work to add a room, measured against the two HW2 rooms already built: the Throne Room was **low**, and Hammer Island's village was **high**.

## What we have

| Id | Room | Source | Kind |
|---|---|---|---|
| `house` | The user's hand-made house (default) | AE editor level | interior |
| `shaftlocke_town` | Shaftlocke's town, The Outlook | AE `shaftlocke_tower/levels/hwr/town.lvl` | stock town |
| `sun_bazaar` | Temple of the Sun bazaar | AE `sun_temple/levels/sun_temple/level_hub.lvl` | stock town |
| `castle_bridge` | Castle Hammerwatch's opening bridge | AE `castle_hammerwatch/levels/level_1.lvl`, cropped | cut-out |
| `crystal_shop` | Survival's crystal mines shop | AE `survival.h1c:levels/crystal_mines_shops.lvl` | cut-out |
| `hw2_throne_room` | Restored Throne Room (HW2 only) | HW2 `levels/fallowfields/superbia/restored_throne_room.lvl` | interior, confirmed 2026-11-30 |
| `hw2_hammer_village` | Hammer Island's village (HW2 only) | HW2 `levels/hammer_island/_region.lvl`, cropped | outdoor town, confirmed 2026-11-30 |

## Anniversary Edition candidates

AE's stock levels are under `<AE>/scenarios/<campaign>/levels/`. Survival ships only packed (`survival.h1c`); read it with `scripts/unpack-h1c.ts`.

| Pick | Level | What it is | Cost | Notes |
|---|---|---|---|---|
| ★ | `survival.h1c:levels/desert_caves_shops.lvl` (4 KB) | Survival's desert shop: a sandy plateau above the clouds, four vendors already standing, a teleporter frame | low | A ready-made shop room, like the crystal shop. It needs two more stalls, the closure check and the payout spots. |
| ★ | `sun_temple/levels/sun_temple/level_temple_entrance.lvl` (43 KB) | A compact sandstone hall with a pool, at the temple's door | low | Closed already. Suits the desert campaigns. |
| | `shaftlocke_tower/levels/hwr/challenge_prison.lvl` / `challenge_archives.lvl` / `challenge_armory.lvl` / `challenge_chambers.lvl` (25 KB each) | Shaftlocke's challenge rooms: a closed diamond-shaped hall with pillars | low | Plain but clean. The four share one layout in each act's tiles, so one cleanup could serve all four. |
| | `sun_temple/levels/sun_temple/level_library.lvl` (70 KB) | The temple's library, a long hall | low–medium | Not readable at survey scale: render it closer first. |
| | `shaftlocke_tower/levels/hwr/bridge.lvl` (88 KB) | A narrow walkway up a tower in the clouds | medium | Dramatic, but narrow. It would need the castle bridge's treatment: rails, a crop and stalls along it. |
| ✗ | `shaftlocke_tower/levels/hwr/town_ending.lvl`, `survival.h1c:levels/shaftlocke_mountains_shops.lvl` | The Outlook again: the after-ending town, and survival's copy of it | none | Near-duplicates of `shaftlocke_town`. |
| ✗ | `castle_hammerwatch/levels/level_bonus_*.lvl` | The bonus mazes | none | Mazes, with no central space. |
| ✗ | Boss levels, `level_boss_*` and `hwr/boss_*` | Arenas | none | The generator already builds arenas. |
| ✗ | `<AE>/scenarios/mistdeep` | A 37 MB swamp level | none | Not a stock AE campaign; don't ship it. |

## Hammerwatch 2 candidates (offered only while HW2 is loaded)

These are in HW2's campaign pack, `scenarios/hammerwatch2.hsc`: an `HW2S` pack in the `.h1c` layout with 146 levels. `scripts/import-hw2-lobbies.ts` reads it.

| Pick | Level | What it is | Cost | Notes |
|---|---|---|---|---|
| ★ | `levels/fallowfields/crypt/black_tear_altar.lvl` | An ornate octagonal crypt shrine reached by a long bridge | low | **built 2026-12-23** as `hw2_black_tear_altar`. The most striking room. |
| ★ | `levels/fallowfields/caves/waynes_hideout.lvl` | A grassy cave grotto with trees and a pond | low–medium | **built 2026-12-23** as `hw2_waynes_hideout`. |
| ★ | `levels/fallowfields/thievestower/floor_-2.lvl` | The Thieves' Tower basement: a round hall with four corridors | low | **built 2026-12-23** as `hw2_thieves_basement`. |
| | `levels/fallowfields/caves/cellar_petersons.lvl` | A storage cellar with a blue tiled floor, crates and barrels | low | **built 2026-12-23** as `hw2_petersons_cellar`. |
| | `levels/hammer_island/hideout_-2.lvl` | A sandy smugglers' cave with wooden scaffolds | medium | **built 2026-12-23** as `hw2_hammer_hideout`. |
| | `levels/aridara/altar.lvl` | A small round sun platform in the desert | low–medium | **built 2026-12-23** as `hw2_aridara_altar`. |
| | `levels/fallowfields/_region.lvl` (3.7 MB) | Fallowfields, HW2's main hub town | high | **built 2026-12-23** as `hw2_aventurine`: the plaza of Aventurine, its town. |
| | `levels/blackbarrow/_region.lvl` (1.8 MB) | Blackbarrow, the second town | high | **built 2026-12-23** as `hw2_sild`: its town Sild, in ruins. |
| | `levels/lockdey/bandcamp.lvl` (116 KB) | A bandit camp behind its own palisade | medium | **built 2026-12-23** as `hw2_bandit_camp`. |
| | `levels/summer_shore/_region.lvl`, `levels/mistdeep/_region.lvl` | A beach region; a foggy region | medium–high | **built 2026-12-23** as `hw2_summer_shore` and `hw2_mistdeep`. |
| ✗ | `cellar_jyn`, `hammer_island/cellar`, `superbia/superbia_-1`, `astral_heights/cave`, `aridara/prelude` | A tiny bedroom, cellars, corridors of cells, winding caves | none | Too small, or no central space. |
| ✗ | `astral_heights/observatory.lvl` | A tiny platform over a painted snowy backdrop | none | Beautiful but cramped. |

## Plan for adding one

1. **Look first.** Render it with `node scripts/render-level.mjs <level> <out.png> --crop x y w h --collision`.
   - Read `hw2/` paths from HW2's extract.
   - For an HW2 level, extract it first. The scratchpad scripts did this with `levelText` from `src/main/h1c/read.ts`; see `scripts/import-hw2-lobbies.ts`.
2. **Write the cleanup.**
   - An AE room is a `StockTown` in `src/generator/lobby/stockTown.ts`, imported with `scripts/import-stock-towns.ts`.
   - An HW2 room is an `Hw2Room` in `src/generator/custom/hw2/lobbyInteriors.ts` or `lobbyOutdoors.ts` (shared steps in `lobbyKit.ts`), imported with `scripts/import-hw2-lobbies.ts`.
   - Both get:
     - a crop box;
     - the arrival (`LevelStart`);
     - six stalls (`addStall` in the HW2 file);
     - the teleporter;
     - 12 diamond and 12 upgrade spots, on open floor where they can stack.
   - **Interiors:** seal each doorway, either with the room's own closed gate (the Throne Room's inner gate) or with a block and a solid rectangle (the castle bridge).
   - **Outdoor towns:** reuse the village's tools:
     - `fenceH`/`fenceV` lines, routed against the map's own fences;
     - `clearTreesOffFences`;
     - 320 px of scenery past the fence, with `fillVoid` for void.
   - **HW2 rooms only:** expand prefabs (`expandPrefabs`), and check the copy plan ships no `scripts/` file. Drop or file-patch what would carry one, as with `GiveItem` crops and the oak's `WeatherEffect`.
3. **Import.** The importer refuses a room that isn't closed. `--editor` (HW2) writes a copy to `<AE>/editor/lobbies/`.
4. **Test.**
   - The lobby contract in `tests/lobby.test.ts` and `tests/stockTown.test.ts` runs on every template by itself.
   - HW2 rooms also go through `tests/hw2Lobbies.test.ts`.
   - Add room-specific checks where the user asked for something, like the village's trees and scenery.
5. **Spike.** Install a short run with the room as both lobbies, with source kept, so it can be edited: `hw2-spikes.ts --lobbies` for HW2 rooms. Add a row to `docs/BOOT-CHECKLIST.md`.
6. **Play.** The user plays it, and rearranges it in the AE editor if needed. Re-import an edited room with `node scripts/import-ae-lobby.mjs <file> --id <id> --label "…" [--source hw2]`.

**Batching:** build several interiors in one session. The gate, spikes and docs then run once, and three quick interiors cost less than the village did.

## Open questions for the user

- Which Anniversary Edition rooms, if any?
- Should the challenge rooms be one lobby or four, one per act's tiles?

## Decided

- 2026-12-23: every Hammerwatch 2 room gets built. The Classic Tiers and the Hammerwatch 2 Campaign each use rooms that suit what they fight (`docs/plans/hammerwatch-2-presets.md`, "Rooms"). The Claude Generated presets keep theirs.

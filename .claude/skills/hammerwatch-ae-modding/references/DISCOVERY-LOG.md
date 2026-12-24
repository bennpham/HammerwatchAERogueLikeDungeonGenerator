# Discovery log — Hammerwatch Anniversary Edition

Append-only record of what we learned about AE's formats, scripting and assets,
with how each fact was established. Newest at the bottom. Promote anything
`[VERIFIED]` and load-bearing into `ASSET-REGISTRY.md`.

Tags:

- `[VERIFIED]` — confirmed against stock AE data (levels, `.unit`/`.as` files) or in game.
  The entry says which.
- `[EMITTED]` — the generator writes it and the output loads/validates, but nobody has
  watched it work in game yet. The matching row in `docs/BOOT-CHECKLIST.md` is
  `UNCONFIRMED` until someone plays it.
- `[UNVERIFIED]` — inferred or carried over (e.g. from hw2ae or the HW1 remake); do not
  build on it without checking.

Paths: `<AE>` = `D:\Program Files (x86)\Steam\steamapps\common\Hammerwatch Anniversary Edition`,
`<assets>` = `<AE>\unpacked_assets_66`.

---

## 2026-10-09 — Port kickoff: format, wiring, walls

### Level file format `[VERIFIED]` (stock Castle level_1 round-trip, tests/aeFormat.test.ts)

- `.lvl` is SVAL text, LF, tab-indented. Tags: `dict`, `array`, `string`, `int`, `float`,
  `bool` (`t`/`f`), `vec2`, `vec3`, `bytes`, `null`. Dict children carry `name=`.
- Root key order: `game-mode{Class=DungeonGameMode}`, `version`=1,
  `lighting{environment=effects/...env}`, `tiles`, `units`, `scripts`, `prefabs`.
- Coordinates are AE pixels. The generator's 16-px tile (x, y) maps to pixel (16x, 16y).

### Tiles `[VERIFIED]`

- `tiles` is a list of 512-px chunks. `pos` is the chunk CENTRE and is a multiple of 512.
  Each chunk has `datasets: [{tileset, data-rle}]`, painted bottom first.
- `data-rle` holds signed byte runs over a `(512/size)²` row-major presence grid.
  `size` is the `.tileset`'s `size="N"` attribute (4, 8, 16 or 32). Runs are capped at
  ±126. A fully painted 16-px chunk is `7e×8 10`. Every chunk in Castle level_1 sums to
  its grid size (test).
- AE auto-picks variants and borders; the data only says "painted here".
- Stock levels paint the floor under the walls as well. Helper tilesets `__black` and
  `____minimap_*` are layered in too.

### Units `[VERIFIED]`

- `units` is a dict of arrays named by asset path. Entries are either a flat `vec2, int`
  pair, or a wrapped `[vec2, int, (null, null,) dict state]` when the unit carries
  per-instance state.
- Sensors are pseudo-units `:Physics_Rectangle` (`vec2 size`) and `:Physics_Circle`
  (`float radius`), with bools `active/jam-through/sensor/shot-through/aim-through` = t.
- **Rectangles are centred on their position.** The stock exit sensor is 32×16 at
  `exit_up` anchor + (32, 8) — Castle level_2, unit 4052.
- Ids are unique per level across units AND scripts; script arrays (`Areas`, `Units`,
  `Doors`, `OnTrue`…) reference both.

### Scripts `[VERIFIED]`

- Each script is
  `[Class, id, vec3 pos, enabled, trigger-times(-1 = ∞), execute-on-start, (label string), ({params}), ([targetId, delayMs]…)]`.
  `pos` is editor placement only.
- A feed from another script's output is `<array name="#X"><int>id</int><string>Event</string></array>`,
  e.g. `#PlayerTarget = [useTriggerId, "User"]` or `#Units = [spawnId, "AllSpawned"]`.
  Several feeds are written as alternating int/string pairs.
- Survey of every class used in Castle, Shaftlocke and Sun Temple, with param names and
  shapes: `scripts/dev/script-shapes.ts`. Its output is summarised in ASSET-REGISTRY.md
  §Scripts.
- Enums, read from `<assets>/scripts/WorldScript/**/*.as`:
  - `ToggleScripts.State` and `ToggleImmortality.State`: 1 Enable, 2 Disable, 3 Toggle.
  - `HideUnit.State`: 1 Hide, 2 Show, 3 Toggle.
  - `AreaTrigger.Event`: 1 OnEnter (default), 2 OnExit.
  - `AreaTrigger.Filter` (flags, default 2): 1 neutral, 2 player, 4 enemy,
    8 player projectile, 16 enemy projectile, 32 trap projectile, 64 other.
  - `ChangeVariables.Function`: 1 Set, 2 Add, 3 Subtract (10+ arithmetic, 20+ bitwise).
  - `CheckVariables.Function`: 1 Equal (default), 2 Greater, 3 Less, 4 ≥, 5 ≤, 6 ≠.
  - `ActorHealthTrigger.Function` (FloatCompareFunc): 1 Greater, 2 Less (default), 3 ≥, 4 ≤.
    `Value` is a fraction, e.g. 0.75.
  - `UsableIcon` (`scripts/Behaviors/IUsable.as`): 0 None, 1 Generic, 2 Cross, 3 Key,
    4 Shop, 5 Speech, 6 Exit, 7 Question, 8 Revive, 9 Light, 10 Lockpick, 11 Button,
    12 NoKey, 13 Talk.

### Floor exits: press F with the whole party `[VERIFIED]` (Castle level_1/level_2; test in tests/aeFormat.test.ts)

```
:Physics_Rectangle sensor (32×16 centred at exit_up anchor + (32, 8))
UseTrigger "Exit"  Icon=6  Areas=[sensor]           ── connection ──▶ AllPlayersArea
AllPlayersArea     OnlyAlivePlayers=f  Area=[sensor]
                   OnTrue  = [SetRespawnPoint(SpawnId=X), LevelExit(Level=levels/…/next.lvl, StartID=X)]
                   OnFalse = [AnnounceText(Text=".meta.info.gatherparty")]
next level:        LevelStart(StartID=X), placed at its own exit_up anchor + (32, 16)
```

- "Use" is bound to `f` / `gp_a` (`<AE>/res/controls_default.cfg`).
- `.meta.info.gatherparty` reads "You must gather your party before venturing forth."
- A new game spawns at the start level's `LevelStart` that has **no** StartID (label it
  "default spawn"). Without one, players spawn at 0,0 (hw2ae).
- Converted HW1 levels (hw2ae, piratecove, dungeon_*) use a walk-in `AreaTrigger` instead.
  **The user wants press-F**, so we follow Castle.

### No RespawnPlayers in AE `[VERIFIED]`

- There is no `RespawnPlayers` WorldScript. The closest equivalents are `SetRespawnPoint`
  (SpawnId) and `SuperCheckPoint` (checkpoint save). Dead players come back through AE's
  lives system. The HW1 generator's "revive on arrival" rig therefore has no AE equivalent
  and is dropped.

### Walls `[VERIFIED]` (render of stock levels + scripts/render-level.mjs; in-game: UNCONFIRMED)

- Wall units live under `doodads/walls/<set>/`. A piece's file is a one-line
  `%include "doodads/walls/<piece>.inc"`; the art comes from `./base.png` in the set's
  folder.
- **The collision rect is the piece's footprint, and the sprite is that footprint drawn
  32 px higher.**
  - Horizontal pieces (`h_16`, `h_32`, corners, T's, caps): collision `0 0 16 16`
    (`h_32` is 32 wide) at the anchor. The sprite has origin `0 32`, so a 48-px face
    piece covers anchor−32 … anchor+16.
  - Vertical pieces (`v_16`, `v_32`): collision `0 16 16 32`. Their footprint therefore
    starts ONE CELL BELOW the anchor: anchor a vertical run one row above its first
    footprint cell.
- Which directions a piece connects is encoded by the 2-px extensions of its collision
  rects:

  | piece | connects | art |
  |---|---|---|
  | `h_16` / `h_32` | W+E | face |
  | `v_16` / `v_32` | N+S | cap strip |
  | `crn_nw` | E+S | cap only |
  | `crn_ne` | W+S | cap only |
  | `crn_sw` | E+N | face |
  | `crn_se` | W+N | face |
  | `x_n` | W+E+S | cap |
  | `x_s` | W+E+N | face |
  | `x_e` | W+N+S | cap |
  | `x_w` | E+N+S | cap |
  | `x_x` | all four | cap |
  | `cap_h_w` | E | face |
  | `cap_h_e` | W | face |
  | `cap_v_n` | S | cap |
  | `cap_v_s` | N | face |
  | `h_single` / `single` | none | face |

- Stock runs chain `h_32` every 32 px and `v_32` every 32 px, using `_16` for odd
  lengths. Every structural piece sits on the 16-px grid (mod 0,0).
- `__color_N` pieces are flat cover (black for the set) with origin `0 16`.
- A ring of pieces around a rectangular room (corners plus h/v runs, verticals anchored
  one row up) renders like a stock room. Checked by rendering
  `scripts/dev/wall-experiment.ts`.
- South walls show their full face over the two floor rows behind them (walk-behind with
  x-ray, the usual Hammerwatch look). The collision is only the footprint row.
- Converter warning (user report, 2026-10-09): hw2ae's piratecove port is beatable but
  has bleeding and overlapping walls. Its HW1→AE piece offsets (e.g. `v_16`→`v_32` dy −16,
  `crn_l_up`→`crn_nw` dy +16) are **not** to be trusted. We derive placement from stock
  levels instead.

### Exits in the wall `[VERIFIED]` (Castle level_2 exit_up at −432,−112)

- `exit_up` is 64 px wide (4 cells). Its anchor row is the wall row. Its collision
  `0 −16 64 16` is recessed one row above the anchor. The 4 cells in front of it, on the
  wall row, are walkable doorway.
- Arrival `LevelStart` is at anchor + (32, 16). The exit's sensor is centred at
  anchor + (32, 8).

### Scenario packaging `[VERIFIED]` for the folder layout, `[UNVERIFIED]` for our PACKAGER run

- A scenario folder holds `info.xml`, `logos.png` (128×128) and
  `levels/<scenario-id>/*.lvl`. Level paths share ONE namespace with every scenario and
  the base game, so each scenario keeps its own subfolder.
- `info.xml` matches the stock layout. Modifiers are the Shaftlocke/Sun Temple list;
  Castle adds `LEGACY`, which only its own levels check. Do NOT write `info.sval`:
  PACKAGER compiles it, and a stray one would be packed as a plain file.
- `.h1c` magic is `HW1S` (checked on stock files). Pack with `PACKAGER.exe -l <id>` and
  cwd at `<AE>`. It packs `<AE>/scenarios/<id>/` into `<AE>/scenarios/<id>.h1c`. Then
  remove the folder or the scenario is listed twice (hw2ae `pack.py`).
- The game also loads an unpacked folder directly from `<AE>/scenarios/` (HW1A log).

### Shops `[VERIFIED]` (stock levels)

- Shop unit `doodads/generic/shop_{offense,defense,combo,health,potion}.unit`, plus
  optional deco `deco_vendor_carpet_1`, `deco_vendor_cart`.
- Wiring: `UseTrigger(Icon=4, Areas=[:Physics_Circle r16])`, then
  `ShopArea(#PlayerTarget=[useId,"User"], Categories="off1 def1 …", Type=0 skills | 1 power | 2 equipment)`.
- Categories: `off1-5`, `def1-5`, `misc1-5`, `combo1-5`, `power` (Type 1),
  `equipment_N` (Type 2).
- Avoid the stock `prefabs/shop_*.pfb` and `prefabs/shops/shop_dungeon_*`: their stock
  is gated by campaign progression flags (hw2ae; `[UNVERIFIED]` by us).

### Warlock gargoyle `[VERIFIED]` (`<assets>/players/warlock/skills/warlock_gargoyle.sval`)

- In AE the gargoyle is a purchasable skill, not a class unlock: category `def2`, cost
  900, mana 35. Upgrades are in `def3`/`def4` (2000 and 3000).
- A warlock can only buy it from a skill `ShopArea` whose `Categories` include `def2`.
  The generator's "gargoyle purchasable" option guarantees that.

### Doors and keys `[VERIFIED]` (stock levels)

- Door art: `doodads/doors/door_{h|v}_{mid|cap_l|cap_r|cap_u|cap_d}_{bronze|silver|gold|ace|boss}_{prison|armory|archives|chambers}.unit`.
- Doors open only through `DoorController(Doors=[ids], Collectable=key_bronze|key_silver|key_gold|key_ace|key_bonus)`.
- Keys are `items/pickups/key_*.unit`.

### Persistent counters `[VERIFIED]` (stock usage; hw2ae note)

- Use `Variable(Value)` with `ChangeVariables(Variables, Function, Value)` and
  `CheckVariables(Variable, Function, Value, OnTrue, OnFalse)`. Stock `Counter` keeps no
  saved state.

### Themes (AE ids) `[VERIFIED]` (environment / walls / tilesets per stock level, Castle + Shaftlocke + Sun Temple)

See ASSET-REGISTRY.md §Themes. Shaftlocke's "armory" floors are the `crypt` wall set with
crypt tiles.

### Out of scope

- Custom/workshop content (Mistdeep, the `swamp` walls) and scenario-local custom art.
  We use stock `unpacked_assets_66` only.

### Carried over, unverified by us

- AE fixes starting lives at 2. A scenario-local `scripts/Modules/PartyRecord.as`
  (`m_lives = N;`) changes that (hw2ae; the dungeon_129790047 output shipped one).
- AE player collision radius is 5.5 px (HW1: 3.5) (hw2ae).
- Scenario-local overrides: a file in the scenario folder at a stock path replaces the
  stock file for that scenario only (hw2ae; dungeon_129790047 shipped
  `PowerShopMenuContent.as`).
- The hw1-ported `trigger_button_floor.unit` logs "no scenes in set 'pressed'". Use stock
  AE button units.

---

## 2026-10-10 — Test migration, lives, packing, the user's lobby

### Script enums `[VERIFIED]` (`<assets>/scripts/WorldScript/*.as`)

- `ToggleScripts.State`: 1 enable, 2 disable, 3 toggle. The HW1 rigs used 0 = enable,
  1 = disable; ported literally, every "disable" became an enable. `NodeToggleElement`
  now takes a named `action`.
- `ChangeVariables`: `Function` (ChangeFunc: 1 Set, 2 Add, 3 Subtract, 10 Multiply…),
  `Value`, `Variables` (plural). `CheckVariables` (file `CheckVariable.as`): `Function`
  (CompareFunc: 1 Equal default, 2 Greater, 3 Less, 4 GreaterOrEqual…), `Value`,
  `Variable` (singular, max 1), `OnTrue`, `OnFalse`. `Variable`: `Value`.
- `SetUnitScene`: `Units`, `State` (scene name), `ResetTime` (default true).
  Stock example: castle level_1 id 4425 drives a plate to `on`.
- `PlayMusic`: `Music` int (FMOD mode). Castle level_1 id 4803 sets `Music = 6`.
- `ProjectileSpewer`: `Projectile` (unit path), `Direction` (int, degrees; Castle
  level_10's flame turrets fire west at 180), `Spread` (float, degrees), `Frequency`
  (int ms, default 50), `SoundLoop`.

### There are no engine-wide boss events `[VERIFIED]` (generator bug found by tests)

- Every tier/death trigger is an `ActorHealthTrigger` / `UnitDestroyedTrigger` over
  explicit boss unit ids. A dungeon-floor boss rig built before its bosses were
  registered watched nothing, so the floor's seal could never open. Fixed: the floor
  rig sets `ctx.bossActors` first. Arena and floor both raise a `CreateBossBar`.

### Lives `[VERIFIED in assets]`, forcing them `[UNVERIFIED in game]`

- `scripts/Modules/PartyRecord.as`: `%if MOD_NO_LIVES m_lives = 0 %else m_lives = 2`.
  The HUD (`HUDResourceBar.as`), the power shop and the extra-life pickups all honour
  `MOD_NO_LIVES`. It is defined by the scenario modifier `NO_LIVES` (info.xml).
- HW1A.exe's info.xml modifier attributes: `name`, `id`, `tooltip`, `locked-by`,
  `forced`, `default-on`, `radio`, `header` (strings in the exe). The generator writes
  `<modifier … id="NO_LIVES" forced="true" />` and drops INFINITE_LIVES/DOUBLE_LIVES.
  Whether `"true"` is the accepted value is on the boot checklist. This replaces the
  scenario-local PartyRecord.as override (which would copy game code).

### PACKAGER.exe `[VERIFIED]` (local install, tests/packer.test.ts with HWAE_PACK=1)

- `PACKAGER.exe -l <id>` from `<AE>` packs `scenarios/<id>/` into
  `scenarios/<id>.h1c` (magic `HW1S`) — and exits **127** even on success.
- It logs `[ERR] Failed to parse XML tree: "" (source: scenarios/<id>/resources.xml)`:
  an optional file no stock scenario has. Harmless.
- It also lists every scenario, warning about duplicates (a folder beside its `.h1c`).

### Hand-made lobby (`<AE>/editor/lobbies/lobby.lvl`) `[VERIFIED]` by reading it

- Saved by the editor with `game-mode Class = MainMenu`; the generator writes the copy
  as `DungeonGameMode`. No `lighting` block.
- Its six `UseTrigger`s (Icon 4) had no `Areas` — the editor leaves the use area to be
  drawn. The generator adds a circle sensor on the nearest `shop_*` stand.
- The item vendor is `ShopArea { Categories = "item", Type = 2 }` on `shop_item.unit`.
- Doors `_door_1b_h` / `_door_1c_h|v` are behavior `Door`, collision 32x16 from the
  anchor, no controller. Whether they open for the party unassisted: boot checklist.

### Asset snapshot

- `scripts/scan-ae-assets.mjs` now records every `doodads/**.unit` (6273 units): a
  hand-made lobby may use any prop or decorative wall piece (`_deco_shelf_books_32`).

### `statics` section `[VERIFIED]` (user's lobby.lvl, 2026-10-10)

- Between `units` and `scripts` the editor writes `<dict name="statics">`: one array per
  unit path of bare `<vec2>` positions, each optionally followed by a state `<dict>`
  (e.g. `layer`). No ids — units no script refers to (hand-placed pickups, deco).
  Stock scenario levels have none, so the stock round-trip tests never saw it; the
  reader and writer ignored it and the lobby lost every hand-placed diamond, upgrade
  and stove deco. Now read into `AeLevel.statics` and written back.
- AE ships twelve upgrade pickups: damage, defense, health, mana, speed, attackspeed,
  each plain and `_2`.
- The equipment (item) shop's `Categories` are loot tables from
  `tweak/shops/equipment.sval`: `equipment_1`–`equipment_5` (common → epic),
  `st_equipment_1`–`3` (Sun Temple). `item` is not one; the shop came up empty.
- `PowerShopMenuContent.as` offers "extra life" under `%if !MOD_INFINITE_LIVES | !MOD_NO_LIVES`
  (true unless both are on), and `PartyRecord.GiveLife` is a no-op under NO_LIVES.
  The installer ships a patched copy (nested %ifs) as a scenario-local override.

### Shops need the UseTrigger to fire the ShopArea `[VERIFIED]` (user's lobby.lvl; play-test 2026-10-10)

- The house's working vendors connect `UseTrigger → ShopArea` (connection array), on top of
  the ShopArea's `#PlayerTarget = [useId, "User"]`. The feed only names who pressed. The
  generated floor shops had the feed and no connection: F showed the shop prompt and
  nothing opened.

### AnnounceText styles `[VERIFIED]` source, `[EMITTED]` region_enter / info_event (2026-10-10)

- `scripts/WorldScript/GUI/AnnounceText.as`: `Title`, `Text`, `Style` (default
  `hint_announce`), `TimeOverride`, `FinishTrigger`, `PlayerTarget`. There is no text type.
- Styles live in `gui/variable/announce/announcestyles.sval`:
  - `ui_error`: red, at 0.25 height, replace.
  - `region_enter`: top centre, title font arial24, 2.5 s, replace.
  - `hint_announce`: at 0.75 height, 2 s, replace.
  - `info_event`: top right, green, queue.
  - `countdown`: plays a sword-swing sound, cover.
  - The quest and pickup notification styles.
- `replace` drops whatever is showing in the same style or category. A timed floor ticks
  `hint_announce` once a second, which wiped the seal's "final room opened" line on
  Shell Game. HW1 text types now map to styles: 0/1 → `region_enter`, 2 → default,
  3 → `info_event`. Stock levels never set `Style`; the gather-party line stays default.

### Boss checkpoints removed (user, 2026-10-11)

- AE needs none: co-op players revive each other, and a dead party chooses to respawn
  at the previous lobby or right at the boss fight. The arena and floor-boss
  respawn/save rigs and their settings are gone; old `boss<f>Checkpoints` /
  `bossFloor<i>Checkpoints` lines are read and dropped silently.

### Lighting `[VERIFIED]` stock data, `[EMITTED]` generated (2026-10-10)

- A level's `lighting.environment` (`effects/lighting/*.env`) holds an ambient colour
  (`<ambient value="r g b a">`) and one directional light. Stock themes are very dark:
  `prison_1` is `10 10 30`, `mine_granite_3` is `5 0 0`. The armory envs carry two
  ambients, one per `%if` branch.
- Stock levels are lit by lamps. Castle's level 1 has 69 `doodads/generic/lamps/torch.unit`,
  all in the default scene `n` (or `n-off`): hung on a north wall, light falling south,
  275–300 px. Each sits 16 px below its horizontal wall piece's anchor
  (330 of 338 measured, `scripts/dev/torch-survey.ts`), at x offset 0 or 8 in the cell.
- The generator placed no lamps, so floors were nearly black. Now there are torches along
  every north-wall run (`lighting/torches.ts`, no RNG, ids after the walls), and the
  brightness setting ships scenario copies of the used envs with the ambient lifted
  toward grey (`lighting/envs.ts`; snapshot `scripts/scan-ae-lighting.ts`).
  `[UNVERIFIED]` that a scenario env copy replaces the stock one (checklist #30).

### Player balance lives in `players/`, not `tweak/` `[VERIFIED]` (unpacked_assets_66, 2026-10-10)

- `players/classes.sval` (loader `PlayerClass::LoadMultiple`, order 1): per class `id`,
  `unit`, the list of skill files, `base-health`/`base-mana`/`base-*-regen` (regen in
  points per second). The `level-*` twins are all 0 and `base-str/dex/int` are 0: AE has
  no character levels.
- One file per skill, `players/<class>/skills/*.sval`: a root skill (`starting-level` →
  owned; else `category` + `cost` → bought), its `upgrades` array, and
  `modifier-skills` each with their own `category`/`cost`/`binds` and `upgrades`.
  Numbers sit in `binds` (int/float; string binds are buff refs). Upgrades **set** a
  value (`Modifiers::AttribSet`, `player-max-health-set`), they do not add.
- Move speed is not a class stat: two shared passive skills,
  `shared_speed` (wizard, ranger, sorcerer, priest: 1.0, shop 1.1/1.2/1.3) and
  `shared_speed_melee` (paladin, thief, warlock: 1.2, shop 1.3/1.4/1.5), both bind
  `movespeed-mul` and share the skill id `shared_misc_speed_base`. `shared_combo` is
  owned by every class; the combo window is in ms (1000 → 2250).
- Shop descriptions carry the numbers as arguments named the HW1 way
  (`.hp-udesc?curr-max-health=75&max-health=90`), not after the bind.
- 67 skill files, 369 prices, 843 editable values: `src/generator/players/stock.generated.ts`
  (`scripts/scan-ae-players.ts`).

### Player overrides as scenario files `[EMITTED]` (2026-10-10)

- The Players tab's edits become line edits on the install's own `players/` files, written
  into the scenario at the stock path (like the power shop). A class with its own move
  speed gets `players/shared/skills/shared_speed(_melee)_<class>.sval` and its line in a
  patched `players/classes.sval`.
- `[VERIFIED 2026-10-10]` a scenario copy of a skill `.sval` replaces the stock one, and a
  scenario copy of `classes.sval` is read too. On the HW2 Endgame preset the HUD showed
  384 health (the patched first health tier; stock max is 300) and 366 mana (no stock
  class gets past 200 without it). Per-class move speed (checklist #28) rides on the same
  classes.sval and is still to be seen.

### Unlocking bought skills, and potion and item prices `[EMITTED]` (2026-10-10)

- A class owns a skill at the start when the skill file's root has `starting-level`
  (`PlayerClass.as` reads it per skill and per modifier; `PlayerRecord.as` adds it to the
  picked level, and `SkillShopMenuContent.as` lists a skill with `starting-level > 0` by its
  upgrades instead of selling it). Only the first skills carry it in stock. The Players
  tab's **Owned from the start** (`player.<stem>.1.starting-level`) writes
  `<int name="starting-level">1</int>` onto the root's `cost` line in the scenario copy.
  Checklist #31.
- Potion and item prices are not in `players/`: the power shop's offers are literals in
  `scripts/GUI/Shop/PowerShopMenuContent.as` (`AddItemToShop(id, name, desc, cost)`:
  rejuvenation 175, damage potion 1000, the other three potions 300; the extra life is a
  formula and is left alone), and every item vendor prices by quality from
  `Tweak::Equipment{Common,Uncommon,Rare,Epic,Unique}BaseCost` (200/350/750/1200/1500) in
  `scripts/Data/Misc.as`. Every shop multiplies by `GetPriceMultiplier()` (0.995 per
  vendor coin). The tab's `player.shop.<id>.cost` keys patch those lines; the potion
  edits go into the same power shop copy as the life guard, before it, by stock line.
  Checklist #32.

### Skill-level params, bow heat and the original's attack feel (2026-10-11)

- `[VERIFIED]` (read off the original `Hammerwatch.exe` IL with a reflection-only
  disassembler, no game run needed) The original hard-codes movement while attacking in
  each `Player<Class>ActorBehavior.DoUpdate`: velocity = input × `speedMul` × `speed` ×
  0.005, then × 0 while `actor.Attacking` for the knight, wizard and warlock, × 0.5 for the
  ranger (× 0 during flurry waves), × 0.33 for the sorcerer (× 0 while `castingComet`),
  × `smite-speed` for the priest and + `knives-speed-mod` for the thief. The wizard is also
  × 0 while `meteorCounter > 0` (the whole volley) and × 0.33 while spraying. Only the
  primary attack (and the sorcerer's skills, the ranger's growth, the priest's area/aura)
  sets `Attacking`; wizard fire nova and warlock lightning/gargoyle don't stop you.
  `speedMul` = (1 + 0.25 × run-time ramp over 15–30 s) × 1.4 in combo × buffs.
- `[VERIFIED]` The original's attack is gated on `!Attacking`, deals its damage inside
  `Attack()` at once, and sets `Attacking` to the attack sprite's length; held autofire
  repeats every `attackLength` × 1.25 (`west-attack`). The knight's attack sprite is
  2 × 50 ms (`editor/assetsExtract/actors/player/knight_a.xml`).
- `[EMITTED]` AE: `PlayerSkill` reads `move-speed-mul` and applies it while
  `move-speed.x ≤ castingT < move-speed.y`; `castingT` runs at the skill's cast speed
  (`cast-speed-mul` × attack-speed mods), and a directional cast lasts
  `max(anim, timeline)` (meteor ≈ 1000 ms at every meteor tier, while its window ends at
  260). `Whirlnova`/`SpewProjectiles` use `speed-mul` instead. `Player.as` halves every
  slow under 1 while combo is on.
- `[EMITTED]` AE's `RangerShoot` heat: +1 per arrow, capped at `overheating-max`, drains at
  `overheating-recovery`/1000 per ms when not shooting; above `cooldown-heating.x` (2) it
  lerps `cooldown-add` (0–300 ms) into the cooldown, above `spread-heating.x` (3) it lerps
  `spread` (0–15°). Nothing else reads it (no HUD). `overheating-max` 0 pins heat at 0.
- The Players tab now edits these skill-level numbers (`SKILL_PARAMS` in
  `players/parse.ts`; the window as `move-speed-until`, patched as `<start> <end>`), and
  `players/original.ts` bundles the original's values as three switches. Checklist
  #33–35.
- The repo's SVAL reader treated `ivec2` as a container and dropped its text; `ivec2/3/4`
  are scalars now.

### Why the warlock, priest and sorcerer feel weaker than the original (2026-10-12)

- Context: the Steam thread "Wizard is OP" (Oct 2025) ranks wizard S, thief/paladin/ranger A,
  sorcerer B (mana), warlock C (mana, weak), priest "useless". A developer says AE's balance is
  meant to match the original. The tweak numbers do match (regen, mana ladders, costs,
  lightning and beam damage); the differences are mechanics.
- `[VERIFIED]` (original IL) Combo: `PlayerActorBehavior.Update` adds `comboMana` mana and
  `comboHeal` health every 500 ms while `comboActive`. AE `[EMITTED]`: `PlayerBase.as`
  re-applies the combo effects every 1000 ms, and the mana/health effect is a 1000 ms
  `AttribAdd` regen buff of the same number (`tweak/buffs/buffs.sval`), so half the amount.
- `[VERIFIED]` (original IL) Priest beam: 5 parallel rays, damage tick every 200 ms
  (`beamCounter`), `beamCost` (3) taken per tick, stops at the first enemy, heals players it
  crosses. AE `[EMITTED]`: `ShootBeam` damages every `interval` 200 ms but
  `PlayerSkillDirectionalChannelling` takes `mana-cost` every `castpoint` (100 ms), so 30
  mana/s against the original's 15. `castpoint` 200 restores the original's drain.
- `[VERIFIED]` (original IL) Warlock lightning: `WarlockLightningStrike.Update` every 50 ms
  picks a random already-hit target, queries ±2 tiles around it for the best next one, hits
  everything in ±0.65 tiles of that one for `lightningDmg / (1 + times already hit)`. AE
  `[EMITTED]`: the orb (10 flat damage on hit) spawns a `BoltShooter` that fires
  `proj-bolts` bolts over 500 ms from the impact point at random enemies within `range` 50,
  one each, `consecutive-mul` 0.75 on a repeat. No travel, no splash.
- `[VERIFIED]` Attack sprites (`editor/assetsExtract/actors/player/*_a.xml`, `west-attack`):
  knight 100, warlock 120, wizard/priest/ranger 200, thief 201, sorcerer 240 ms. AE's primary
  cycles are 1.1–4.7× longer (see the comparison doc).
- AE data bug: `priest_smite_speed` tier 5 `smite-speed-pen` 0.4 (ladder 0.2–0.5; text says 40).
- The generator now patches `tweak/buffs/buffs.sval` and
  `players/warlock/projectiles/lightning_bolt.unit` (`player.extra.*`). Whether the game reads
  scenario copies of those two files is checklist #36–37.

### Level file names and StartIDs are independent (2026-10-12)

- `[EMITTED]` A level's file is now named by play order (`03_floor2.lvl`, `04_arena_boss1.lvl`)
  while its `LevelStart` StartID stays the stem (`floor1`, `boss0`). `LevelExit` takes `Level`
  (the scenario-relative file path) and `StartID` as separate parameters, and info.xml's start
  level is a path, so nothing requires them to match. `[VERIFIED]` stock does the same:
  castle `level_1.lvl` exits to `levels/level_2.lvl` with StartIDs `level_2a` / `level_3b`.
  Our own files in game: checklist #39.

### Narrow stair art leaves a hole beside the stairs (2026-10-14)

- `[VERIFIED]` (unit files) The shared `doodads/walls/exit_up.inc` / `exit_dn.inc` collide
  `0 -16 64 16` (four cells from the anchor). Three sets ship their own, two cells wide:
  cave_desert and cave_crystal `exit_up`/`exit_dn` collide `0 0 32 -24` (anchor cell and
  the next), battlement `exit_up` collides `-16 -16 32 16` (centred on the anchor).
  cave_dark borrows cave_desert's stairs.
- The generator reserved a four-cell doorway for every stair, so these themes left two or
  three wall cells open next to the art and players walked off the map (user report,
  `dungeon_441147059` floor 5). `[EMITTED]` `exitDoorway` now reserves the middle two cells
  for a narrow set, the art is anchored over them, and the wall placer fills the rest.
  `tests/themes.test.ts` checks every theme's stair rect against the reserve.

### Owning skills from the start: starting-level and the shop (2026-10-14)

- `[VERIFIED]` (`PlayerClass.as`) `starting-level` is read on a root skill *and* on each
  `modifier-skills` entry. A skill's level is `picked + starting-level`
  (`PlayerRecord.GetSkillLevel`); `SkillUp` refuses once that reaches the level count.
- `[VERIFIED]` (`PlayerBase.LoadSkills`) A skill's binds come from level 1 and the current
  level only: `[mod level N, mod level 1, …, root level N, root level 1]`, first match wins.
  A modifier only counts once its root's level is above 0.
- `[VERIFIED]` (`SkillShopMenuContent.BuildList`) A root with `starting-level` > 0 lists only
  its next upgrade (none at the top). But `AddModifiersToShop` lists any modifier nobody has
  *picked*, whatever its `starting-level`, at its level-1 price, and buying one at its top
  does nothing. So a maxed modifier has to leave the shop by `category`.
- The old "Fully upgraded" copied each bind's top value into level 1 and only unlocked the
  roots. Every modifier stayed on sale, and combo broke: the root got `combo-nova-parts` 22
  with an empty `combo-nova-projectile` (a string, never copied). `[EMITTED]` It now sets
  each chain's `starting-level` to its level count and moves maxed modifiers to the
  `owned` column, which no ShopArea sells. In game: checklist #31.

### In game: Fully upgraded, and the dead across an exit (2026-10-14)

- `[VERIFIED]` (user, checklist #31) Fully upgraded works: every skill and modifier is owned
  at its top level, the skill vendors list nothing, and combo works. So AE reads
  `starting-level` above 1 and on modifier skills from a scenario copy, and a modifier in
  the `owned` column is listed by no vendor.
- `[VERIFIED]` (user, checklist #25) A player still dead when the party exits arrives on the
  next level as a gravestone. AE has revive, not respawn: a living player must revive them.
  `SetRespawnPoint` in the exit rig does not bring them back by itself.
- `[VERIFIED]` (user) Also confirmed in game: the final-room button (#13), Everything free
  for potions and items, so a scenario copy of `scripts/Data/Misc.as` is read (#32), original
  attack movement (#34), the warlock lightning reach, so a scenario copy of a projectile unit
  is read (#37), closed lobby vendors losing their sign (#40), the Colosseum's vendors (#41)
  and the narrow-stair walls (#42). The bonus themes still have wall holes everywhere.

### The bonus sets: flat walls with their own anchors, and floor pads (2026-10-14)

- `[VERIFIED]` (unit files, `base.png`) bonus1–5 are flat 16-px tiles, and they do ship
  corners, T-junctions and caps under their own names: `crn_l_up` NW, `crn_r_up` NE,
  `crn_l_dn` SW, `crn_r_dn` SE; `x_t_dn` (stem down), `x_t_up`, `x_t_l`, `x_t_r`; `h_cap_r`
  is a *west* end and `v_cap_dn` a *top* end (named for the way the wall runs on). Each
  collides over one cell: its anchor (`0 0 16 16`) or the cell above it (`0 -16 16 16`:
  `v_16`, `x_x`, `x_t_up/l/r`, `crn_*_up`, `v_cap_up`; `v` is `0 -16 16 32`). So those are
  anchored a row *below* their footprint, the opposite of the other sets' vertical pieces.
- The generator treated the bonus sets as having no corners or junctions (falling back to
  `x_x`) and anchored their vertical pieces a row up. Most pieces landed one or two rows
  off, leaving holes everywhere (user report). `[EMITTED]` `FLAT_CANDIDATES` in aeWalls.ts.
- `[VERIFIED]` (castle `level_bonus_1..4`, sun temple `level_bonus_5`) Stock bonus levels
  have no stairs: the way in is `doodads/special/bonus_entrance.unit` and the way out is
  `bonus_exit.unit`, 24-px floor pads with no collision (the exit's first scene is
  `inactive`; `active` shows it lit). The exit has the same press-F `UseTrigger` →
  `AllPlayersArea` → `LevelExit` rig as ours. `[EMITTED]` Bonus themes now use the pads
  inside the room, under an unbroken wall, the exit started `active`; previously they
  borrowed prison stairs. Their doors are button doors (`door_*_32_bonus`) with no key
  tiers, so locked doors stay prison art.
- `tests/themes.test.ts` "walls hold" checks every theme against the game's own collision
  rects: every solid cell beside the floor must be covered.
- **Correction:** the bonus doors *are* keyed. `[VERIFIED]` Every stock bonus level locks its
  `door_h_32_bonus` / `door_v_32_bonus` doors with `DoorController(Collectable=key_bonus)`.
  They are 32×8 (8×32) bars that collide and draw at the anchor (`origin 0 0`), so one closes
  two cells, unlike the one-cell `door_*_mid_*` pieces anchored a row below. `[EMITTED]` The
  bonus themes now use them (door style `bonus`), one per two cells anchored 4 px into the
  row or column they close; an odd count ends with one shifted back a cell. Keys stay
  bronze/silver/gold (the lock tiers), so the bonus doors open with those. The prison doors
  had looked shifted up on bonus floors because their art is drawn ~32 px above their
  collision, like prison walls, while bonus walls are flat.

### Combo owned from the start never counts a kill (2026-10-14)

- `[VERIFIED]` (user) With Fully upgraded, combo never started. `[VERIFIED]` (scripts) AE's
  only two "has combo" checks read `pickedSkills["shared_misc_combo"]`, the times the combo
  was *bought*, not `GetSkillLevel` (which adds `starting-level`):
  `Player.as:183` (`KilledActor` counts combo kills) and `GiveCombo.as:38` (`CanApply`). No
  other skill is checked that way.
- `[EMITTED]` When combo is owned from the start, the scenario ships both scripts with the
  check rewritten to `GetSkillLevel(...)` (`COMBO_OWNED_FIXES`). In game: checklist #44.

### In game: bonus themes, owned combo, buff fields (2026-10-14)

- `[VERIFIED]` (user, #43) Bonus floors: whole walls, the entrance and exit pads, and the
  bonus doors lined up and opened by the tier keys (a DoorController opens bonus doors
  whatever its Collectable).
- `[VERIFIED]` (user, #44) Combo owned from the start works with the patched `Player.as` and
  `GiveCombo.as`, so a scenario copy of a core player script is read.
- `[VERIFIED]` (user, #17) Buff fields apply to the targets they name, players and monsters.

### Priest cripple aura stops mana regen (2026-10-14)

- `[VERIFIED]` (stock files) `priest_cripple_aura` is a `ToggleableSkill` with a
  `ConvertStat ManaRegen→ManaRegen mul 0` modifier, active only while the aura is on
  (`ToggleableSkill.GetModifiers`): the priest regenerates no mana while it runs. The top
  upgrade (`mana-drain` 0) removes the aura's drain, not the regen block. Fully upgraded
  owns the aura from the start, which is how a "no mana regen" priest showed up (user
  report). Stock AE, not a generator bug. `docs/discovery/priest-mana-regen.md`.

### Every boot-checklist row verified (2026-10-14)

- `[VERIFIED]` (user, #28) Per-class move speed works: each class's own copy of the speed
  skill, pointed to through the scenario's `classes.sval`, is read.
- `[VERIFIED]` (user, #38) The original beam mana cost (`castpoint` 200) halves the priest
  beam's drain, judged with cripple aura off.
- No row of `docs/BOOT-CHECKLIST.md` is left UNCONFIRMED.

### AE bosses take trap damage; no trap lane aims at a stationary boss (2026-10-14)

- `[VERIFIED]` (user) In AE, bosses take damage from trap projectiles; in the original
  Hammerwatch they never did. A trap aimed at the queen or a dragon, which can't move,
  wears it down on its own for the whole fight.
- `[EMITTED]` `boss/traps.ts` `wallSlots` drops every slot whose straight lane (through the
  tile centre) passes within a stationary boss's collision circle plus 0.5 tile, with the
  boss ahead of the spewer. The circles come from `arena.ts` (actor position, art nudge
  and collision offsets; the queen's circle sits 15 px left, `collisionOffsetX`). Spread
  may still clip a stationary boss now and then; mobile bosses are fair game. Validation's
  over-asked-wall warning says a queen or dragon takes lanes too.
- **Correction (user, in game):** left and right traps still hit the red dragon. A boss's
  hittable shape is not one circle: `[VERIFIED]` (unit files) every scene lists several
  `<collision>` circles, body plus head sensors (`shoot-through="false"`) that move
  between animations. The dragon's reach 53 px below its anchor and 45 px to each side,
  the frost dragon's 121 px below, and the queen has a second circle (`20 -35 r50`).
  `[EMITTED]` `BossDef.hitCircles` holds the union over all scenes for the three stationary
  bosses (a test holds it to the unit files), and every trap lane keeps off all of them.

### Traps verified; frost dragon seated 16 px higher (2026-10-14)

- `[VERIFIED]` (user, #45) Trap lanes now spare the queen and both dragons.
- `[EMITTED]` The frost dragon (`boss_dragon_hwr`) gets `artNudgeY` −16 px, from the user's
  hand edit of `04_arena_boss3.lvl` (y 32 against the generator's 48: north wall line at
  y −16, `topWallBossY` row 3). Art only, like the red dragon's −24 px. In game: checklist #46.
- `[EMITTED]` Validation: a boss lineup naming both dragons is an error (the arena has one
  top-wall slot, so they would spawn on top of each other). Random picks never roll both.
- `[VERIFIED]` (user) The frost dragon's 16 px seat (#46), Bonus Gauntlet without wall
  torches (#47), and the both-dragons lineup error (#48).

### Post-port sweep: open entries closed (2026-10-15)

- `[VERIFIED]` (checklist #2) Forcing lives: `forced="true"` on `NO_LIVES` is the value the
  engine accepts; "No lives" is locked on. Closes "Lives ... forcing them [UNVERIFIED in game]".
- `[VERIFIED]` (user, #49) `LevelLoaded` (a `ScriptLink` with `ExecuteOnStart`) fires on
  arrival: Colosseum survival rounds run, played several times in co-op.
- `[VERIFIED]` (user, #50) A floor boss's tier 0 wave arms on `LevelLoaded`.
- `[VERIFIED]` (user, #51) Monster and boss projectiles fire from wall spewers, not only
  the ten stock trap projectiles.
- `[VERIFIED]` (user, #52) Mystery plates spawn `valuable_diamond_small`,
  `valuable_diamond_small_red` and `valuable_diamond` through `SpawnObject`.
- `[VERIFIED]` (#25) Dead players are not respawned: they arrive as gravestones and a
  living player revives them (AE's revive system).
- Still `[UNVERIFIED]`: the names given to music modes 20/21 (`music/tracks.ts`).

### Shaftlocke roster sweep against the stock levels (2026-10-15)

Every `actors/...unit` placed in `scenarios/shaftlocke_tower/levels/hwr/*.lvl` (219 paths)
checked against the roster.

- `[VERIFIED]` (unit files) `shaftlocke/skeleton_wizard.unit` is not the castle wizard:
  `Miniboss` behaviour, 1750 hp (castle 1200), `evade-magical` 0.25, a `BossScatterBurstSkill`
  of `skeleton_wizard_fireball`, glyph traps and a `BlinkSkill`. Only it fires that fireball;
  the battlemage throws `battlemage_lurker(_seeking)`. Added as `mb_shaftlocke_wizard`.
- `[VERIFIED]` (unit files) `shaftlocke/skeleton_guard.unit` differs from the castle guard only
  in its coat colours (blue); `beasts/maggots/shaftlocke/maggot_mb.unit` spawns the Shaftlocke
  grubs and halves `mp-scale-fact`. Added as `mb_shaftlocke_guard` / `mb_shaftlocke_maggot`.
- `[VERIFIED]` (unit files) Every `challenge/` unit keeps its original's hp and skills; they
  differ only in `loot` emptied, aggro range ×100 (map-wide) and a higher `mp-scale-fact`.
  Not separate enemies.
- Not roster material: NPCs, boss parts and effects, the eye boss's `add_eye_*_boss`
  (they suicide without the boss), the golem arena's map-aggro bats, the armory ghost-key
  statues (`ghosts/statue_*`), and razed spawners.

### Shaftlocke campaign census and the Shaftlocke Tower preset (2026-10-15)

Read from `scenarios/shaftlocke_tower/levels/hwr/*.lvl`. Units are grouped by path in a
level (`<array name="actors/...unit">` then `<vec2>`/`<int>` pairs per instance, sometimes
all on one line), so instance counts are the pairs, not the path's occurrences. Scripted
spawns are `UnitType` strings on spawn scripts (the battlements' trolls are all scripted).

- `[VERIFIED]` (level files) Act order from the `LevelExit` targets: Prison 1–3 → Warden →
  Armory 1–3 (crypt tilesets) → Wraith → Archives 1–3 → Eye → Chambers 1–2 → Vampire →
  Battlements 1–2 → bridge → frost Dragon. The Mines branch off Prison 1 and end at the Golem.
- `[VERIFIED]` (level files) No gold beetles anywhere; the mines' treasure is ore deposits.
  The mines carry almost no traps (2–8 spikes and arrow shooters per level, against 250+
  fire traps in Chambers 1).
- `[VERIFIED]` (level files) Every music cue is `PlayMusic` mode 20, the dragon's level
  adds 21. The battlements also write `Music` = `event:/music/battlements`, a string in
  `PlayMusic`'s int field (`scripts/WorldScript/Sound/PlayMusic.as`), so it is dead data.
- `[VERIFIED]` (unit files, resolved with `scripts/lib/aeunit.mjs`; melee damage is the
  `DMG` argument of `%block SkillMelee CD CP DMG`) Stat twins: prison and armory warriors =
  castle warriors (10/40/120 hp, 15/20/25), their archers = castle archers, footmen = soldiers
  (20/40/210 hp, 15/25/40), Shaftlocke maggots = castle maggots. The sentry is the ranger
  (40 hp) firing every 450 ms instead of 750. The Shaftlocke lich ladder starts at
  `spawner_lich` and its sorcerer has 250 hp (castle 75). Shaftlocke-only: lancer 45 hp
  (40/30), defender 210 hp (35/25), guardian 150 hp (30 + charge-jump), battlemage 275 hp
  (40-damage seeking bolts), trapper 70 hp (root bolas), crawler 15 hp (explodes for 40).
- `[EMITTED]` The **Shaftlocke Tower** classic preset: Castle's shape on prison2, crypt,
  mine_granite (the gold-beetle floor), archives2, chambers2 and a battlement escape floor;
  music 20 everywhere but the arena (21); a random Shaftlocke boss in a chambers2 arena.
  Caps lowered from the stats above: footman 100, sentry 20, lancer 30, defender 12,
  Shaftlocke lich 20. In game: checklist #53–#55.
- A bare `spider` in `parameters.txt` is read as the HW1 id (the poison spider, `spider#0`),
  so a preset that means the white one writes `spider#1`.

### Shaftlocke Tower playtest: escape floor and bannermen (2026-10-16)

- `[VERIFIED]` (user) The Shaftlocke Tower preset plays balanced from floor 3 on; floors 1–2
  played too easy with a vermin-only opening.
- `[VERIFIED]` (user) The Battlements theme's snow tiles (`outlook_snow_16`) hide the lock
  buttons. The Shaftlocke escape floor moved to `chambers2`; the theme itself is unchanged.
- `[VERIFIED]` (user) The classic escape rig (`shooter_fireball` ×8 per wall at 1000 ms, the
  HW1 070 set's) is far too dense in AE. Stock AE never runs an always-on fireball spewer, so
  there is no stock rate to copy. `[EMITTED]` Every classic preset now fires it at 2000 ms
  (`ESCAPE_TRAP_RATE_MS`), still 8 per wall. In game: checklist #56.
- `[VERIFIED]` (user) Bannermen are welcome in numbers: they carry a banner's buff and have
  no attack. `[EMITTED]` Caps 6 → 10 (each and the family). They now join the crypt, archives
  and chambers pools and one pair rides each arena tier from 75% to 25%.
- `[EMITTED]` (2026-10-16, second pass) The Shaftlocke preset pools every enemy the stock acts
  place: castle elite archer (prison, crypt), bat mini-boss (mines), sharpshooter, the Eye's
  adds and ghosts (archives), sharpshooter t2, thralls and doomspawners (chambers). The mines
  pool `tick_gold` 3 times in 9: over 60 seeds floor 5 averages 23 golden ticks (Castle 11)
  and 2 runs in 60 have none (Castle 8). At one entry in 6 both presets averaged 11–16 and
  about one run in eight had none, which is what playtested as "fewer beetles".
- `[VERIFIED]` (user, 2026-10-16) After the second pass the Shaftlocke preset plays fair through
  to the arena. The escape floor (chambers, slower fireballs, checklist #56) is still
  unplayed: the run stopped at the Warden, which plays hard.

### Equipment: item tiers, the item stand's badge, SpawnEquipment (2026-10-16)

- `[VERIFIED]` (files) An item vendor (`ShopArea` Type 2) sells AE's loot tables from
  `tweak/shops/equipment.sval`. Each `equipment_<n>` table is 5 pools; each pool rolls a
  quality, then an unsold item of it (`unique-in-pool`, `ignore-shop-blocked` false). Tier 1
  is 5 common. Tier 2 is 3 common, 1 common/uncommon, 1 uncommon. Tier 3 is 3 common/uncommon
  and 2 uncommon. Tier 4 is 2 common/uncommon, 1 uncommon, 1 uncommon/rare and 1 rare. Tier 5
  is 2 common/uncommon/rare, 1 uncommon, 1 rare and 1 epic. No table rolls `unique`.
  `specific_1` and `st_equipment_1..3` also exist and are unused here. Snapshot:
  `catalog/equipment.generated.ts` (`scripts/scan-ae-equipment.ts`).
- `[VERIFIED]` (files) The items: `tweak/items/{common,uncommon,rare,epic,unique}.sval`
  (7/10/11/7/5). Names and effects come from `res/language/english/items.lang` (outside
  `unpacked_assets`). Prices are per quality in `scripts/Data/Misc.as`: 200/350/750/1200/1500.
  4 of the 5 uniques are `shop-blocked` (all but `summoner_book`).
- `[VERIFIED]` (files) Stock dungeon vendors pair an item stand with a potion stand
  (`prefabs/shops/shop_dungeonvendor_*.pfb`): mines t1, prison t2, armory t3, archives t4,
  chambers t5.
- `[EMITTED]` The item stand's tier badge: `shop_item.unit` has scenes `none` and `1`–`5`,
  and the stock `prefabs/shop_item_t<n>.pfb` set `start="<n>"`. The generator sets `start` to
  the highest tier a stand sells, in lobbies and floor shops. In game: checklist #57–#58.
- `[VERIFIED]` (played, 2026-10-20, checklist #57) A floor shop room's item vendor shows its
  tier number and sells 5 items matching that tier's rarities from the Lobby tab, at the
  Players tab's item prices.
- `[VERIFIED]` (files) `Item::Quality` is a flag enum: Common 1, Uncommon 2, Rare 4, Epic 8,
  Legendary 16, Quest 32, Unique 64 (`scripts/Items/Item.as`). `GetRandomQualityEquipment`
  skips shop-blocked items, so a random unique by quality can only give `summoner_book`.
- `[EMITTED]` `SpawnEquipment` (`scripts/WorldScript/SpawnEquipment.as`) on a mystery plate:
  `ID` for a named item (`Item::Get`, which ignores shop-blocking) or `Quality` for a random
  one, serialised like `prefabs/puzzles/bullsandcows.pfb`. A "random unique" is picked by the
  generator from `mysteryRand` and emitted by `ID`. In game: checklist #59.

### Hidden lock buttons: the south wall's art covers a room's last two rows (2026-10-16)

- `[VERIFIED]` (user, dungeon_336053618, Shaftlocke) Floor 7's lock button could not be found.
  It stood at tile y 24.5 in a room whose floor ends on row 25. The south wall's pieces
  (`chambers2/h.unit`, anchored at row 26) collide on their own row but draw 32 px up, over
  rows 24–25. That floor is walkable (the party goes behind the wall) but nothing on it can
  be seen. Reproduced byte-identically from the preset and seed.
- Cause: lock buttons, keys and lock powerups drew y with the HW1 original's
  `fRand(y + 2, y + height)`. In HW1 wall art hangs *down* over the north rows (hence the
  `+ 2`), so the south end was safe; in AE it reaches *up* over the south rows.
  `[EMITTED]` `room.ts visibleDropY` keeps a plate's whole tile above `y + height - 1`, with
  the same single draw. Mystery plates skip tiles below `y + height - 3`. Test:
  `tests/visiblePlates.test.ts` (failed on Castle and Shaftlocke seeds before the fix).
  In game: checklist #60.
- `[UNVERIFIED]` The earlier "Battlements snow tiles hide the lock buttons" (Shaftlocke
  playtest, same day) was probably this bug, not the snow: `outlook_snow_16` draws at layer
  −25 and `boss_door_button`'s sprites at −9/−1, so the snow cannot cover a button. The
  Battlements theme may be fine for an escape floor after all.

### Visible plates confirmed; escape fireballs at 1.5 s (2026-10-17)

- `[VERIFIED]` (user) Reinstalled Shaftlocke seed 336053618: floor 7's lock button stands in
  plain sight and the run finishes (checklist #60). The user puts the earlier "impossible"
  escape floor down to the fast fireballs together with a hidden mystery plate.
- `[VERIFIED]` (user) Escape fireballs at 2000 ms play fair but "a bit slow". `[EMITTED]`
  `ESCAPE_TRAP_RATE_MS` 2000 → 1500, still 8 per wall. In game: checklist #56.

### Shaftlocke's town as a lobby (2026-10-17)

- `[VERIFIED]` (read) `scenarios/shaftlocke_tower/levels/hwr/town.lvl` (The Outlook,
  `outlook.env`): 6,941 units, 660 scripts, about 209×110 tiles. The game mode carries
  `SlideShow intro_hwr`, which `readLevel` drops. Thirteen `LevelExit`s lead to
  `levels/hwr/*.lvl`. The north gate (`UseTrigger "Exit"`) goes to `mines_1`, and the
  central `teleport_mt` (start `closed`, opened by `SetUnitScene "open"`) goes to the other
  twelve, which are chosen with `exit_teleport_switch_outlook_*` and `hub_teleport_*` flags.
- `[VERIFIED]` (read) Its stalls are tiered. Each vendor `UseTrigger` names 4–6 `ShopArea`s
  (`off0`, `off1`, `off1 off2`, … `off1..off5`), and town upgrades switch between them:
  `GlobalEventTrigger shop_<kind>_<n>` → `SetFlag` + `SetUnitScene "<n>"` on the stand,
  plus `CheckFlag` → `ToggleScripts` when the vendor is used. The stands' scenes are `1`–`5`
  (`shop_offense`, `shop_health`, `shop_combo`, `shop_item_hwr`) and `hwr1`–`hwr5`
  (`shop_defense`). `shop_item_hwr` has the same `none`/`1`–`5` badge scenes as
  `shop_item`. `ShopArea Type 3`, category `shaftlocke`, is the town-upgrade shop. The
  power stall (`shop_potion`) is only spawned by a quest (`SpawnUnit`). The defense, misc
  and item stands start with an NPC actor standing on them, which a `TEMP` `AreaTrigger`
  removes.
- `[VERIFIED]` (read) The rest of the scripts are story: dialogs, tutorials, player voice
  lines, guard rotations, prisoner and elevator counters, Steam stats (`PlatformStat`
  `HWRShop`, `HWRElevator`, `HWRQuest*`), and five `gui/fonts/arial14.fnt` units (the
  editor's debug labels, which aren't in the asset snapshot).
- `[EMITTED]` `src/generator/lobby/stockTown.ts` keeps the map and these scripts: the
  StartID-less `LevelStart`, each vendor `UseTrigger` with its widest `ShopArea` (labelled
  `lobby:vendor:<id>`, moved onto its stand) and its `PlaySound`, `ExploreMinimap`, and
  `RegionArea "town"`. It bakes every scripted scene at its top tier (stalls `5`/`hwr5`,
  fountain `tier-2`, teleporter `open`) and places the quest-spawned power stand. It drops
  actors, the portal selectors, pickups, the debug labels and orphaned sensors. The lobby
  builder lays its press-F exit on `teleport_mt`. The importer is
  `scripts/import-shaftlocke-town.ts`, and it's the `shaftlocke_town` lobby option
  (479 KB). In game: checklist #61–#63.

### Boss hp, attack speed and the clock presets' hunts (2026-10-18)

- `[VERIFIED]` (unit files and their `.inc`s) Boss `hp` / `mp-scale-fact`: Krilith 850 / 0.5,
  worm 750 and 1000 / 0.5, wraith 1200 / 1.25, golem 1600 / 1.25, knight 2500 / 0.65, queen
  2500 / 0.5, warden 3000 / 1.25, seeress (`bat_mb_boss`) 3750 / 0.85, lich 4000 / 0.65, eye
  8000 / 1.5, Anubis 12000 and 9000 / 0.5, vampire 14000 / 1.25, both dragons 15000 / 0.65
  and 1.35. The Shaftlocke bosses scale up per extra co-op player about twice as hard as the
  Castle and Temple ones.
- `[VERIFIED]` (user) In AE, stock attacks are slower than the original's: the archer and
  paladin can't rapid-fire or rapid-slash the way they did. A paladin and archer party (the
  paladin built for tanking) couldn't kill a plain knight inside the old 180 s hunt. The
  Original Hammerwatch attack switches or a mage make it easier, but the presets are tuned
  for stock.
- `[EMITTED]` The clock presets hunt for 300 s and draw the boss from `HUNT_BOSS_IDS`
  (claudePresets.ts): every mobile boss with 2500 hp or less. The floor timer's countdown
  warning moved from 200 s to 300 s. Measured on Beat the Clock seed 4242, 300 ticks cost
  about 35 KB more than 180 on a 105 KB floor. In game: checklist #65.
- `[VERIFIED]` (`PartyRecord.GiveLife`, see the Lives entry) An extra-life pickup is a no-op
  under forced No Lives, so Double or Nothing's top prize is now the Heirloom (random unique
  plus a red diamond). A preset test holds every Claude preset to no life drops.
- `[VERIFIED]` (unit files) AE-only pickups: `upgrade_speed(_2)` and
  `upgrade_attackspeed(_2)` give `speed_1/2` and `attackspeed_1/2`, shown as +5 % and
  +10 %. `powerup_potion_4_spd` is the `potion_speed` usable potion: `tweak/buffs/buffs.sval`
  gives it `speed-mul`, `cast-speed` and `attack-speed` 2 for 10000 ms. `[EMITTED]` as pickups
  `upgrade_speed(_2)`, `upgrade_attackspeed(_2)` and `potion_4`, and as five starter plate
  buttons appended last. In game: checklist #64.
- `[VERIFIED]` (unit files) The wraith is a `TransferDamageActor` with `immortal` true and
  the golem a `CompositeActorBehavior`. Both died to the party in an arena (checklist #54),
  so both are hunt bosses. **Wrong for the wraith** (2026-10-20): placed alone it is immortal
  for good and cannot have died. See "The wraith's statue" below.

### Start-scene lists; the Temple of the Sun bazaar as a lobby (2026-10-18)

- `[VERIFIED]` (stock levels) A unit's `start` can be an array of scenes shown at once:
  `<array name="start"><string>vendor7</string><string>icon-combo</string><string>1</string></array>`.
  Shaftlocke's town has 13 single-scene lists (`window_1a-white`, `window_1a-white_inside`
  on `stone_5/h_32` walls); the Sun hub's 8 shopkeepers are `[body, icon, tier]`. The level
  reader used to turn these into an empty string, so the `shaftlocke_town` embed lost its
  window scenes. `[EMITTED]` `StateValue` `strings` round-trips them; the town was re-imported
  and the 13 walls are the only change. In game: checklist #71.
- `[VERIFIED]` (played, 2026-10-20, checklist #71) The Shaftlocke town's 13 windowed walls
  show their white windows again, so the round-tripped single-scene lists draw in game.
- `[VERIFIED]` (`scripts/WorldScript/Units/SetUnitScene.as`) `SetUnitScene` *replaces* a
  unit's scene (`SetUnitScene(set[id])`, one scene). Baking a scripted tier into a list start
  must replace only the matching element, not the whole list.
- `[VERIFIED]` (read) The Sun hub (`sun_temple/levels/sun_temple/level_hub.lvl`, the campaign's
  start level; env `cityofstone.env`): the arrival is the StartID-less `LevelStart` at the SE
  road gate (tile 34.5, 42.5). Vendors are `doodads/generic/npc_dungeonvendor_desert.unit`
  shopkeepers, not `shop_*` stands; its scenes are bodies `vendor1`–`7`, icons `icon-off`,
  `icon-def`, `icon-vit` (misc), `icon-combo`, `icon-item`, `icon-pow`, a quest `puzzle`
  marker, tier numerals `0`–`5`, and empty `none*`. Each vendor's `UseTrigger` (Icon 4) has
  its `Areas` circle on the shopkeeper. Tiers: `off0`/`def0`… to `…5`, `misc1..`, `combo1..`,
  raised by depositing vendor coins (`collectable_2_vendor_coin`, key `ore`) in the
  `deco_vendor_basket` beside each stall. The power vendor is `ShopArea Type 1` behind a
  quest (`puzzle` → `icon-pow`). The equipment shop is `Type 2`, categories
  `st_equipment_1/2/3`, reached from its `UseTrigger` only through `CheckFlag boss_2_killed`.
  The square's `teleport_mt` (start `closed`) sits under the portal selector
  `exit_teleport_switch_desert`; a `teleport_red` boss pad stands in the guard-boss courtyard.
- `[EMITTED]` `stockTown.ts` now holds both towns (`STOCK_TOWNS`), cleaned by one routine:
  it also wires each kept vendor `UseTrigger` straight to its `ShopArea`, and bakes a list
  start by scene kind (tier numeral, `icon-*`/`puzzle`). The Sun bazaar drops `teleport_red`.
  The builder treats `npc_dungeonvendor_desert` as a stand (`VENDOR_STAND`), sets a
  shopkeeper's tier numeral to the highest column the stall sells, and removes the
  shopkeeper of a stall that sells nothing. `st_equipment_*` maps to the item vendor. The
  importer is now `scripts/import-stock-towns.ts`; the `sun_bazaar` lobby is 190 KB
  (3072 → 2982 units, 691 → 14 scripts). In game: checklist #68–#70.
- `[VERIFIED]` (played, 2026-10-18, checklist #68–#70) The `sun_bazaar` lobby boots, and the
  party walks from the south-east gate into the square. The shopkeepers show body, icon and
  tier numeral, so AE accepts a `strings` start list written by our level writer, not just
  stock's. Each stall sells the Lobby tab's columns, and press F on `teleport_mt` moves the
  party to the first floor.

### Castle level_1's bridge; the castle bridge as a lobby (2026-10-20)

- `[VERIFIED]` (read, `castle_hammerwatch/levels/level_1.lvl`, env `prison_1.env`) AE's opening
  bridge doesn't keep HW1's layout or coordinates. The deck is a row of eight
  `doodads/walls/prison/hw_bridge.unit` pieces at y 162, x −896…−448 px (floor material,
  unit layer −29, no collider). The piece at −448 starts in scene `2`, the broken gap with a
  stub east of it; scenes `1` and `3` are whole 64-px pieces. The planks are rows 0–37 of the
  110-px frame (deck y 162–199); the rest is supports. The default spawn (no StartID) is on
  the walkway east of the gap at (−320, 176). There is no separate collapse set piece: the
  "collapse" on arrival is an `AreaTrigger` at the spawn firing dust effects, a screen shake
  and the heroes' dialogs, and the heroes, campfire and fire are hidden and shown by
  `HideUnit` scripts. The level is also the campaign's ending (`ShowGameOver`, the plank
  puzzle spawning `glasswalk` across the gap).
- `[VERIFIED]` (read) The rails are walls: a prison `h_32` line at y 144 (north) and y 240
  (south), the north one broken by sealed one-tile alcoves and by two corridors north, one
  at x −432…−400 over the gap and a 16-px one at −544…−528 between two `v_32` tower walls.
  A row of `doodads/ledges/prison/_ext_*` ledges at y 152 collides over y 158–168; some
  have `physics-active` false.
- `[VERIFIED]` (read) AE takes collision from units alone: tiles block nothing. level_1
  fences the deck's south edge over the void with an invisible solid `:Physics_Rectangle`
  (`sensor` false, 264×16 at y 192–208) and walls off the cutscene stretch with more of them.
  Without those, the void beside the deck would be walkable.
- `[VERIFIED]` (read) Lights are units whose path is the light texture:
  `effects/lights/light_L.png` with state `color` (`"r g b a"` floats), `size`,
  `overbright`, `cast-shadows`, `overlay`. Two blue ones (`0.0144438 0.287441 0.55834 0`,
  size 200/300) light the bridge's east end. The asset snapshot now lists
  `effects/lights/*_L.png`.
- `[VERIFIED]` (read) The castle has its own roof colour: `doodads/walls/prison/__color_N`
  (`colors.mats:prison`, `#26333e`, layer 10, an N×N square above-right of its anchor).
  level_1's only `PlayMusic` is mode 6 (the boss track, at the ending); Castle's act levels
  use 2–5, so act 1 is 2.
- `[VERIFIED]` (`players/player.inc`) The player's body is a 5.5-px circle.
- `[EMITTED]` `castle_bridge` lobby (`lobby/castleBridge.ts`, a `StockTown`): crops to the
  bridge and the walkway, mends the gap (scene `1`, plus a scene-`3` piece over the stub),
  closes the room with a full-length south rail, a west stop, and a stone block plus a solid
  rectangle in each north corridor and across the walkway's east end, stands six stalls
  along the north rail, a `teleport_mt` with a blue `light_L` at the deck's west end, the
  payout on the walkway, `PlayMusic` 2 labelled `lobby:music`, and the prison roof over the
  crop outside the visible room. The importer flood-fills it (`tests/closure.ts`) and fails
  on a leak. 4329 → 252 units, 603 → 15 scripts, 29 KB. The builder swaps its teleporter
  for `teleport_red` when a fight follows (template flag `redBeforeFight`). In game:
  checklist #72–#79.
- `[VERIFIED]` (tooling) `scripts/render-level.mjs` used to misread stock levels: the editor
  writes a one-unit group on a single line, and the group regex ran on into the next group,
  so units got the wrong path (the castle's rail walls drew as bridge posts). It also drew
  every unit in its default scene, sorted floor sprites without their unit layer (ledges
  over the bridge), and missed `<rect shoot-through>`, polygon and circle colliders. All
  fixed; it now honours `start`, `hidden` and `physics-active`, draws `:Physics_*` shapes
  and `__color` roofs.
- `[VERIFIED]` (stock levels; the AE editor, 2026-10-20) A light's colour is
  `<vec4 name="color">r g b a</vec4>`, not a string. The level reader used to read any state
  tag it didn't model as a string, so the `castle_bridge` embed wrote its three lights'
  colours as `<string name="color">`. The editor read those as white (`1 1 1 0`) on re-save,
  and the game likely does too. `[EMITTED]` `StateValue` `raw` keeps any other scalar with
  its tag (`vec4` here) and writes it back verbatim; the two towns re-import byte-identical.
- `[EMITTED]` (the user, in the editor, 2026-10-20) The bridge's background cover: the roof
  now fills x −1344…352, y −288…568 outside the room, so the screen around it is the
  castle's wall colour rather than black, and covers the south rail's face below y 224 (the
  visible room is one box, x −896…−32, y 120…224). The user also deleted the rail stub west
  of the deck and the barrel past the walkway; the cleanup's sideways unit margin is now
  16 px, which leaves both out. The roof is now about 50 large squares (overlapping at the
  rectangles' edges; the cover is opaque) instead of a mosaic.
- `[VERIFIED]` (played, 2026-10-20, checklist #72–#79) The `castle_bridge` lobby works end to
  end: the party arrives on the walkway with no cutscene, the six stalls sell the Lobby
  tab's columns, the deck is walkable over the mended gap and can't be left, and every seal
  holds. The teleporter and the lights are blue, so the `vec4` light colours load, and with
  a fight next the red teleporter leads into it. The roof hides the caps and the screen
  around the room, the east end reads as planks, and the music and payout are right.

### Wall-top cover: the `__color_N` squares (2026-10-19)

- `[VERIFIED]` (read) Every wall set except the five flat `bonus*` sets ships square
  `__color_{8,16,32,48,64,96,128,256,512,1024}.unit`: `%replace THEME <set>` over
  `doodads/walls/color_N.inc`, a `special/empty.png` sprite drawn through
  `doodads/walls/colors.mats:<set>` (prison `#26333e`, blend, lit, `xray-mask` true), unit
  `layer="10"`, origin `0 N`. A unit at `(x, y)` covers `[x, x+N] × [y−N, y]`. There is no
  collision. Stock bonus levels use none.
- `[VERIFIED]` (stock, Castle levels 1/2/4/6/8/10) Stock fills the solid mass with them
  (level 2: 673 squares, 16–512 px). 499 of the 673 anchor at (8, 8) mod 16, where walls
  sit at (0, 0). Measured around every `h_16`/`h_32` at wall row `y` with floor on one side
  and void on the other:
  - a room's **south** wall (mass below): colour runs from `y − 24` down (142 cases, the
    dominant pattern);
  - a room's **north** wall (mass above): colour runs down to `y − 24` (155 cases).

  One rule fits both. Take the solid mass, lift it 32 px (a wall's art is its footprint
  drawn 32 px higher), and pull its edge in 8 px. In cells it is HW1's `Cover` rule two rows
  up: the 16-px square on the corner of drawn cells `(x, y)` and `(x+1, y+1)` is coloured
  when cells `(x, y+2)…(x+1, y+3)` are all solid. So a south wall's face is hidden under the
  colour and only its cap edge shows, the mass above a north wall reads as wall top, and a
  vertical wall keeps half its strip.
- `[VERIFIED]` (read) The stair art the colour must not cover: the shared `exit_up.inc` /
  `exit_dn.inc` draw 64×72 at origin `0 72`; cave_desert/cave_crystal 32×48 at `0 32`;
  battlement's `exit_up` 38×40 at `18 39`. The shared art's top 40 px are opaque in its own
  dark top colour. Its two outer doorway cells (bottom 32 px) are transparent, and stock
  leaves them showing whatever is beneath.
- `[EMITTED]` `map/aeCover.ts` places the cover by that rule on dungeon floors, boss arenas
  and the stand-in lobby. The squares are greedy and may overlap, are anchored on the odd 8-px
  phase (so 16 px and up, (8, 8) like stock), and reach 32 cells past the map. Each stair's
  art rect is cut out. Cover takes its ids after the walls and before the torches: it is
  always on, so an optional layer must not move it. That is about 450 squares a floor. The
  imported stock rooms (the towns, the castle bridge) keep their own hand-placed roof and get
  none. In game: checklist #80.
- `[VERIFIED]` (played and in the editor, 2026-10-20, checklist #80) On generated floors the
  rock reads as the set's flat colour and a room's bottom wall shows only its top edge,
  with the x-ray silhouette behind it. The rock above top walls is filled, no colour covers
  a staircase, torch or door, and the map edge shows colour, not void. Floors load as fast
  as before, and bonus floors are unchanged.

### The wraith's statue (2026-10-20)

Shaftlocke Siege seed 1878922481 stalled on floor 2: the wraith took no damage, and its
death is the floor's only lock.

- `[VERIFIED]` (scripts and unit files) `boss_wraith/wraith.inc` sets `immortal` true.
  `CompositeActorBehavior.Damage` returns 0 for an immortal actor and shows "immortal". It
  is the only boss on our list with the flag (`boss_queen_neutral.unit`, unused, is the other).
- `[VERIFIED]` (stock `shaftlocke_tower/levels/hwr/boss_armory.lvl`) Each wraith has a
  statue (`statue_wraith_{mage,scythe,staff}.unit`: 1200 hp, construct, a static 20x20
  rect, novas when hit, `counts-as-kill` false). `UnitDestroyedTrigger(statue)` fires
  `ToggleImmortality` State 2 on its own wraith (scripts 765-767 -> 762-764). A `CheckFlag`
  repeats the toggle 2000 ms after the wraith spawns (821-823). `SetDamageTransfer` links
  statue -> wraith (756-758), but it only forwards hits to a wraith that is still immortal.
- `[VERIFIED]` (`StateActorBehavior.as`) `SetState` calls `SetActorProperties`, which
  re-applies `immortal` from the unit. The wraith starts in `state_wraith_intro` (1020 ms)
  and switches to `state_default` once it updates, so a toggle made before that switch
  (say, at level load) is undone. Hence stock's 2000 ms repeat.
- `[EMITTED]` `boss/statue.ts`: every boss with `BossDef.statue` (the wraith, with the mage
  statue) gets its own statue, a one-shot `UnitDestroyedTrigger` over it, and two
  `ToggleImmortality` State 2 nodes on that wraith at 0 and 2000 ms. No `SetDamageTransfer`.
  On a floor the statue stands on the boss room's tile farthest from the wraith (reachable,
  off items and buttons). In an arena it stands a quarter of the way north-west, or north-east
  when the alcove is W, and joins the cover's boss list. Draws nothing. In game: checklist #81.
- `[VERIFIED]` (played, 2026-10-20, checklist #81) Shaftlocke Siege seed 1878922481, floor 2:
  the Wraith was immortal while its statue stood, took damage once the statue broke, died,
  and opened the floor. The arena and two-Wraith cases were not played.
- `[VERIFIED]` (scripts) An actor runs its logic only while a player is within its max range
  (`SetUpdateDistanceLimit(m_maxRange)`, where `m_maxRange` = max(`aggro-range`, `max-range`
  default 300)); the wraith's is 400 px. Its intro needs 1020 ms of that running time, so
  a statue broken from more than 400 px away left the 0/2000 ms toggles early.
  `ToggleImmortality` casts each unit's behavior without a null check, so it must not run on
  a dead wraith.
- `[EMITTED]` (after the floor-2 playtest) The statue rig now clears the wraith's immortality
  when the statue dies, then every 1000 ms from a `TimerTrigger` the statue's death enables.
  An `ActorHealthTrigger` (wraith < 90%, above the first invulnerability window at 75%) or the
  wraith's death disables the timer. The fixed 2000 ms toggle is gone. The statue stands
  within 6 tiles (96 px) of its wraith: on a floor, the farthest such tile in the boss room
  (beside loot if the room is packed); in an arena, the nearest free tile to 4 north and 4
  across. The played seed's statue is unchanged. In game: checklist #82.
- `[VERIFIED]` (user, 2026-10-21, checklist #56) The classic escape floor's fireball spewers at
  1500 ms (`ESCAPE_TRAP_RATE_MS`, 8 per wall) work as intended.
- `[VERIFIED]` (user, 2026-10-21, checklist #66) Shaftlocke Siege played through (seed
  1878922481, the first statue rig): both lobbies are the Shaftlocke town, the Wraith and the
  Golem each open their floor on death alone, the Golem drops gold beetles, the light-bolt,
  dark-beam and ballista traps never trap the party for good, and the arena rolls one of the
  Eye, Vampire, frost dragon or Seeress.

### Stock-town payout spots (2026-10-21)

- `[VERIFIED]` (user, in game) With a big purse, the Temple of the Sun bazaar laid diamonds on
  the hills and Shaftlocke's town inside its trees. The stock towns had no payout spots, so
  `placePayoutAround` walked out from the spawn, and its blocked cells are each unit's anchor
  cell only (`templateUnitCells`): cliffs and tree trunks don't stop it.
- `[EMITTED]` `StockTown.payout` stamps the spots the user placed in the editor into each
  template as diamond and upgrade pickups, and the builder's authored-spot path takes them:
  - Shaftlocke: 15 diamonds and 12 upgrades, inside two houses by the square, behind
    `_door_1*` doors (`dungeon_58430841/lobby_diamond_pickup_fixed.lvl`).
  - Bazaar: a 6x6 diamond block under the stall, with the 12 upgrades in two rows above it
    (`dungeon_2072460237/01_lobby1.lvl`).
  - A test floods each lobby from the arrival over the install's colliders, doors open, and
    reaches every pickup (`scripts/dev/payout-reach.ts` reports any that it can't).
  - In game: checklist #83.
- `[VERIFIED]` (user, in game, 2026-10-21, checklist #83) Both towns lay every diamond and
  upgrade on the placed spots with a 500,000 purse, and all can be picked up.
- `[EMITTED]` (user's pick, 2026-10-21) The bazaar's exit is the stock `teleport_red` pad on
  the sun circle in the guard-boss courtyard (-26, -42 tiles), turned into the lobby's
  `teleport_mt` and opened. The square's `teleport_mt` (-15, -1) is dropped, so it can't pass
  for a second exit. In game: checklist #84.
- `[EMITTED]` Every lobby's `teleport_mt` becomes `teleport_red` (scene `open`) when the next
  slot is a fight, boss or survival, and stays blue before a floor. Before this only the
  Castle bridge had it, as the template opt-in `redBeforeFight`, which is gone. In game:
  checklist #85.

### Upgrades past tier 5: the level-99 experiment (2026-10-21)

The full note and a feature sketch for the Players tab are in `docs/discovery/upgrades-past-tier-5.md`.

- `[VERIFIED]` (scripts) A chain's level count is `1 + upgrades.length`, with no cap.
  `SkillUp`, `PlayerSyncSkillLevel` and the save clamp (`PlayerRecord.as:321`) all go by
  `m_levelParams.length()`. A level's `lvl` field is cosmetic: position counts, and stock
  `thief_dodge.sval` marks its 4th level `lvl 2`.
- `[VERIFIED]` (scripts) The shop lists `m_levelParams[picked]`, not
  `[picked + starting-level]` (`SkillShopMenuContent.AddUpgradesToShop`). So a chain with
  `starting-level` > 0 and levels left shows nothing (a root: index 0 is the `skill` dict,
  which has no `category`) or a stale tier (a modifier). This refines the 2026-10-14
  "lists only its next upgrade", which holds only for a root with no upgrades left. A chain
  the player is to buy past tier 5 needs `starting-level` 0.
- `[VERIFIED]` (user, in game, 2026-10-21) `dungeon_1801046482_xp99`: HP, mana, armor,
  dodge, both move speeds, each class's main damage and the four combo chains were extended
  to 99 levels, with new levels in the chain's tier-5 column (`misc5`, `def5`, `off5`,
  `combo5`). Every lobby that sold that column sold levels 6–99, names like `?lvl=57`
  rendered, and the stats applied. Combo heal and mana levels 6–99 used new
  `%block Combo_*_regen …_level_N` lines in `tweak/buffs/buffs.sval`. A
  `diamond_red.unit` override at 500,000 paid for it. The edit script is
  `scripts/dev/extend-upgrades-xp99.mjs`.

### Reading `.h1c` packs; survival ships only packed (2026-10-21)

- `[VERIFIED]` The `.h1c` layout, all little-endian: `HW1S`, u8 version (3), u32 hash,
  u32 info length, binary-SVAL info; u32 logo length and the logo PNG (survival: 0);
  u32 file count; per file u32 path length, path, u8 flag, u32 raw size, u32 packed size,
  data. Packed data is one LZ4 block; a packed size of 0 means stored raw. Flag 3 marks a
  compiled file (`.lvl`, `.unit`, textures), 1 the rest. All four stock packs walk to their
  exact last byte (`scripts/lib/h1c.ts`).
- `[VERIFIED]` A compiled `.lvl` is an 8-byte hash, then binary SVAL: a type byte and the
  value. 0 null, 1 array (u32 n), 2 dict (u32 n, `key\0` + typed value), 3 bool (u8),
  4 float, 5 int (i32), 6 string `\0`, 7 bytes (u32 n), 8/9/10 vec2/3/4. Compact forms:
  `e` empty array, `g` true, `h` false, `n` int 0, `x` empty string; 0x7a–0x82 a vecN
  with only its first k floats stored and the rest 0 (vec2 k 0–1, vec3 k 0–2, vec4 k
  0–3, in that order); 0x8c a vec2 with both components equal, stored once. Proof: all 66
  levels of castle_hammerwatch, shaftlocke_tower and sun_temple decode to the same tree as
  the editor-saved copies in `scenarios/<id>/levels/` (`tests/h1c.test.ts`). A dict's keys
  come out in a different order (the units dict is a map); arrays match in order.
- `[VERIFIED]` `scripts/unpack-h1c.ts` writes a pack's levels out as text SVAL, so a level
  AE ships only packed needs no editor round-trip.
- `[VERIFIED]` AE's survival (`survival.h1c`, no unpacked folder) holds six levels:
  `crystal_mines`, `desert_caves`, `shaftlocke_mountains` and a `_shops` level for each.
  There is no HW1 `level_summit`. AE's Shaftlocke shop is a snowy mountain town, not the
  floating islands.
- `[VERIFIED]` AE has no parallax WorldScript. `AddParallaxLayer` doesn't exist, no
  level uses a parallax layer, and "parallax" appears only in
  `scripts/GameModes/MainMenu.as` and `GUI/Menus/MenuBackdrop.as`. There is no
  `effects/clouds.*`.
- `[VERIFIED]` (decoded) `crystal_mines_shops.lvl`:
  - a hub island (`walls/cave_crystal/special_cliff.unit`, a 60×60 top over a cliff face)
    with one `glasswalk` spoke per side (16-px pieces, no collision) out to the stall
    islands and the teleport island, over `__black` tiles;
  - 40 `:Physics_Freeform` polygons (state `points`, an array of vec2) fence everything
    but the island tops and the glass, as shared blobs: one fills a whole quadrant between
    two spokes;
  - five in-level stalls (`ShopArea` + `UseTrigger` + a 32×32 sensor) and the item stall
    as `prefabs/shop_item.pfb` (a `shop_item.unit`, a sensor circle r 25, and a `Type 2`
    `equipment_5` `ShopArea` with its `UseTrigger`);
  - `marker_exit` is floor art (32×16) where each walkway lands on an island;
  - the press-F exit rig, and no lights, music or ambience.

### Crystal Mines shop lobby (2026-10-21)

- `[EMITTED]` `crystal_shop` (`lobby/crystalShop.ts`): survival's crystal mines shop, read
  from `survival.h1c`. The hub island becomes a 12×12 `bonus_5` room walled in `bonus5`
  (corners, `h_16`/`v_16`, a cap either side of each 2-tile doorway), with the arrival on
  four `bonus_teleport` pads. Each glass walkway moves with its islands so its glass meets
  the doorway on its side: N (0,-80), E (80,0), S (0,80), W (-80,0), derived from the
  geometry. Stock's Freeform fences are replaced with invisible solid `:Physics_Rectangle`s
  (`jam/shot/aim-through`, as stock flags its fences) round the room, the glass and each
  island's stock-open top. In game: checklist #86–#89.
- `[VERIFIED]` (tileset files) `tilesets/__black.tileset` is 4-px tiles at layer -79;
  `tilesets/bonus_5.tileset` is 16 px at layer -145. A tile layer draws by its tileset's
  layer, so black void painted over a bonus floor hides it: the room clears `__black` under
  its floor. Whether the floor then shows in game is checklist #86.
- `[EMITTED]` The item stall is laid in the level as `prefabs/shop_item.pfb` has it (a
  `shop_item` stand, a sensor circle r 25, a `UseTrigger` naming it and a `Type 2`
  `ShopArea`), because the lobby builder only rewrites `ShopArea`s in the level. It's the
  first time a prefab's stall stands unprefabbed. Checklist #88.
- `[VERIFIED]` (user, in game, 2026-10-21) `dungeon_860001`, both lobbies on `crystal_shop`:
  the red `bonus_5` floor shows with the `__black` under it cleared, the walkways meet the
  doorways, the regenerated `:Physics_Rectangle` fences hold, all six stalls work (the
  in-level item stall too), the exit works, and the payout picks up. Checklist #86–#89.

### Upgrade tiers on the Players tab (2026-10-22)

The level-99 experiment, built as a feature: `player.<chain>.levels` (1–99) on every chain
with upgrades (`players/ladder.ts`, `players/levels.ts`).

- `[EMITTED]` A tier added past stock is a `clone` line edit: the install copies the
  chain's last upgrade dict from its own `players/` file (the snapshot records each
  upgrade's `<dict>` lines) and re-values it. The rewrites are the `name` `?lvl=N` and
  `lvl` N; the `category` is the last tier's column at tier 5, as the experiment used.
  Cost and the numeric binds are rewritten too, and so is the description: an argument
  matched to a bind as is, ×100 for a chance, or ×0.001 for a duration in ms. An effect
  string's `radius=` follows the tier's `*radius` bind. A removed tier's dict is a `drop`.
- `[EMITTED]` A numbered buff (`tweak/buffs/*.sval:<name>_level_K`, ten chains: combo heal
  and mana, nova slow, combustion, growth root, chill, cripple, poison, chain stun and
  fervor, the last in `buffs_stacking.sval`) gets the next number. A copy of its
  `%block` line follows the level-K one, with carried-on arguments. Only combo heal and
  mana were in the experiment; the other eight are new. Checklist #92.
- `[EMITTED]` Values carry on the step of the chain's last two stock tiers (as edited) from
  the tier below, overrides included. A rising `*-chance` closes in on 0.99 by a fixed
  ratio, and a value that would reach or cross 0 holds. A price follows the stock price
  ladder × the Prices knob. The combo nova projectile stays `combo_nova_level_5.unit`.
- `[VERIFIED]` (user, in game, 2026-10-22) `SHOP_OWNED_LEVEL_FIXES` patches `SkillShopMenuContent.as` (lines
  102/106–108 index `m_levelParams[skillDef.m_startingLevel + currLevel]`; 118/122 list
  a modifier with `m_startingLevel` > 0 by its upgrades). It ships only when a chain owns
  some levels from the start with more to buy. No stock chain does (a test holds this), so
  it changes nothing the stock game sells. Played with Fully upgraded owning the stock 5 and
  999 tiers per chain: every added tier could be bought in turn and took effect. Fully
  upgraded has since been changed to own every tier, added ones included
  (the user's call); the patch now ships when tiers are added after pressing it. Checklist #91.
- `[EMITTED]` A lobby sells an added tier only where one vendor sells both the chain's
  own column and its tier-5 column (lines 96 and 102 of the same script). Validation warns
  when no lobby does.

### Seal check blind to the blue teleporter; vertical seals read a row off (2026-10-23)

- `[VERIFIED]` (user, in game) `dungeon_1428135045` (Frozen Descent), floor 5: the boss floor
  before the boss-prep lobby. Its corridor (rows 28-33) touched the passage to the exit
  room below the boss seal (row 31), so the party could walk round the seal to the
  exit without killing the boss.
- Cause: `sealHolds` and `exitReachable` looked for an `Orb` or `BossPortal` goal only.
  A floor's way on is a `LobbyPortal` (the blue `teleport_mt`) both before a lobby and
  on any locked floor without a boss (`room.ts`), so those floors were never
  seal-checked and their exit was never proven reachable. Now `isGatewaySet`
  (`objects/objectSet.ts`) covers all three.
- Also: `sealHolds` blocked a seal piece at its drawn position, `trunc(d.y)`. A
  `Doodad`'s `y` includes the art's anchor offset (`v_16` is drawn one row up, or down on
  the flat sets), so every vertical seal was checked one row off. It rejected sound
  floors, and could have passed a leaking one. Seal pieces now record the cell they were
  placed on (`Doodad.cell`).
- Consequence: seeds whose floors flip between rejected and accepted build different
  layouts. Shaftlocke Siege 1878922481's floor 2 (checklist #81) is now its first
  attempt; the independent probe (`tests/sealProbe.ts`) agrees the floor is sealed.

### World mode, pass 1 (2026-10-28)

The plan is `docs/plans/world-mode.md`; the in-game questions are `docs/discovery/world-mode.md`.

- `[VERIFIED]` (scripts) `HideUnit.as`: `HideState` is Hide = 1, Show = 2, Toggle = 3, then
  `Units`. Castle `level_12` places a `teleport_mt` with `hidden: t` (unit 2134) and a
  `HideUnit` with `State 2` naming it among others.
- `[VERIFIED]` (user, in game, 2026-10-27) A hidden portal doesn't react to F.
- `[VERIFIED]` (unit file) `teleport_mt`'s `closed` scene is the base, the empty arch and the
  minimap `teleport_off`; `open` adds the swirl, two lights, the front effect and
  `teleport_on`.
- `[VERIFIED]` (unit files, via `scripts/lib/aeunit.mjs`) The cliff sets
  (`doodads/cliffs/{granite,granite2,basalt,silt}`) are plateau edge pieces, each drawn up
  from a bottom-left anchor: `s_*`/`se`/`sw` a 16-px lip and a 32-px face, collision 40 px
  up (corners 48); `n_*`/`ne`/`nw` a 16-px lip, collision its top 8 px; `e_*`/`w_*` a
  16-px-wide lip, collision the outer 8 px; `*_i` an inner-corner lip with a triangle.
  Stock town.lvl stacks `s_32` rows into tall faces.
- `[VERIFIED]` (tooling) `aeunit.mjs` read every cliff unit as empty: their
  `%include "doodads/cliffs/s_32.inc` has no closing quote, and their
  `%replace "0 -10" "0 6"` arguments hold spaces. Both are parsed now.
- `[EMITTED]` A world's coast: each coast land cell carries the piece for its water
  neighbours, anchored three rows below the cell's top for a south piece, two for a
  `_32` east/west, one otherwise; `_32` pieces pair straight runs. Behind it, a solid
  invisible `:Physics_Rectangle` (`jam/shot/aim-through`) covers each horizontal run of
  water tiles next to land. `tests/world.test.ts` floods every biome's island over the
  install's colliders: no leak, the portal reached. In game: checklist #96.
- `[EMITTED]` A world's portal: `frame` places `teleport_mt` (or `teleport_red` before a
  fight) in `closed` and switches it to `open` with `SetUnitScene` when the objective
  count reaches zero (an `appear` style, hidden then shown with `HideUnit` State 2, was
  dropped 2026-10-28 at the user's call).
  The exit `UseTrigger` ships disabled and a `ToggleScripts` (enable) wakes it at zero.
  Last in the campaign, the orb ships hidden and is shown instead. In game: #98, #99.
- `[EMITTED]` Ambush tripwire: a 4×4 sensor on a trail → `AreaTrigger` (once) →
  `PlaySound` `event:/SFX/UI/puzzle/puzzle_fail` + a ring of `SpawnUnit`s with
  `AggroEnemy`, after the HW1 mansion `test_yard` pattern. In game: #100.
- `[EMITTED]` Biome lighting: grass `effects/env/day.env`, woods `dusk.env` (ambient
  `25 25 60`, as dark as a dungeon; brightness lifts it), desert `egypt_outside.env`, mud
  `outside.env`, snow `effects/lighting/outlook.env` (Shaftlocke's town). In game: #97.
- `[UNVERIFIED]` (user, in game, 2026-10-28) One crash about a second after arriving in
  W1 (grass, 192 tiles) of `dungeon_348868942`, from the first lobby: access violation
  reading `-1` at `HW1A.exe+0x2d1dc9`, while drawing units (`_draw_units` in the dump),
  with no `[ERR]` before it. Not reproduced: the same campaign replayed, the same W1
  played first (`dungeon_3488689421`), and four 96-tile grass worlds (bare, trees,
  monsters and a boss, camp) all ran. If it comes back, compare the dump's offset.
- `[VERIFIED]` (user, in game, 2026-10-28; checklist #96–#98, #100) The world coast reads
  as a coast and holds the party in; 192- and 384-tile islands load and play without
  trouble; the empty frame comes alive at zero and F moves the party on; tripwires,
  packs, boss bars and loot work. The orb-last case (#99), the camp and the timer (#101)
  are not yet played.
- `[VERIFIED]` (user, in game, 2026-10-28; checklist #99, #101) A world that ends the
  campaign shows its hidden orb at zero (`HideUnit` State 2 on an item), and the orb
  ends the run; the camp start and the world timer work. `dungeon_7200001`/`7200002`.

### World mode, pass 2 (2026-10-28)

- `[VERIFIED]` (asset snapshot) The stock town's houses (`prefabs/theme_town/building_*`)
  are built from `doodads/walls/city_outlook_*`, which are not in the base assets
  (`unpacked_assets_66`): they ship inside Shaftlocke Tower's own scenario. A generated
  campaign can't use them, so the world's village is composed from base props instead
  (tents, a fountain or well, market props). `cityofstone_fountain` is the same.
- `[EMITTED]` World mystery plates: `doodads/generic/button_round.unit`, a 1×1 sensor,
  `AreaTrigger` (once) → `PlaySound` + `SetUnitScene on` + the mystery payload
  (`mystery/rig.ts emitPayload`, loot and monsters on open ground round the plate, no
  spewers). Disguised portal buttons wear the same art and state and fire a pool button
  too. In game: checklist #103.
- `[EMITTED]` Ambush types: a tripwire spawns exactly one type's monsters (`SpawnUnit`
  with `AggroEnemy`) on its ring. In game: #104.
- `[EMITTED]` Village (#106) and landmarks (#107): base-game props only, each marking
  its collider footprint solid in the world grid.
- `[EMITTED]` (2026-10-28) A world with no buttons and no bosses is free roam: the portal
  ships `open` with its `UseTrigger` enabled (the orb unhidden when last), and no
  countdown. In game: #108.
- `[EMITTED]` (2026-10-28, the user found world trap buttons doing nothing) A mystery
  button's traps on a world plate: `ProjectileSpewer`s need no wall, so they stand on open
  ground in a line 5 tiles off the plate on the far side from their direction, firing
  across it (`world/encounters.ts spewerLine`), shipped disabled and enabled by the press.
  Floors keep their wall slots. In game: #109.
- `[VERIFIED]` (scripts, 2026-10-28) `doodads/generic/button_save.unit` is the floor
  checkpoint. Its `SavePoint` behaviour (`scripts/Behaviors/Objects/SavePoint.as`) fires on a
  player stepping on it: scene `on`, the last one used back `off`, `g_startId = SpawnId`,
  and a save. `SpawnId` is a behaviour parameter, the fifth element of the unit entry:
  `[pos, id, null, null, {SpawnId}]` (castle_hammerwatch level_1). It needs a `LevelStart`
  with that StartID to respawn at.
- `[EMITTED]` (2026-10-28) `AeUnit.behavior` writes that fifth element. A world has one
  save plate, beside the arrival by the portal, with a `LevelStart` on its spot (the
  user asked for one at the start only; plates spread over the island were a misread,
  reverted the same day). In game: #110.
- `[VERIFIED]` (stock, 2026-10-31) Cliff stairs: `doodads/cliffs/<set>/_stairs.unit`
  (`cliffs/_stairs.inc`) has `s_32`'s footprint and anchor (2 cells wide, hanging 3 rows) and
  two shoot-through wall polygons at `offset="0 -40"` / `"24 -40"`, leaving a 16-px walkway at
  x 8–24. It's the only walk-up stock uses: one `granite2/_stairs` in Shaftlocke `town.lvl`
  (and `town_ending.lvl`), at the head of a 2-cell inlet, with 3 small solid
  `:Physics_Freeform`s patching its flanks. Inline (`s_32 | _stairs | s_32`) the walls butt
  the neighbours' rects.
- `[VERIFIED]` (stock) No stock level uses any `*_cap_*_ramp`, `_exit*` or `_jump` cliff
  piece. granite's caps, ramps and stairs point at an older `base.png` layout (wrong art or
  none); silt's `n_cap_l_ramp`/`n_cap_r_ramp` frames are blank. granite2, basalt and silt
  draw their stairs.
- `[VERIFIED]` (stock) Plateaus are closed by the cliff pieces' own collision: town.lvl has
  15 `:Physics_Freeform`s (12 sensors, 3 at the stairs), no fence. Ground above and below a
  cliff is the same tilesets. `granite/___shadow` is an editor-only directional shadow caster.
- `[VERIFIED]` (repo, 2026-10-31) `scripts/lib/aeunit.mjs` ignored `<polygon offset>`, so
  `_stairs` read closed; fixed, and `tests/closure.ts` sees its walkway.
- `[EMITTED]` (2026-10-31) World plateaus (`world/plateau.ts`): a mask from `buildIsland` in a
  small window, rimmed by `coastUnits` with the low ground for water, 1–4 `s_32`s under the
  plateau top swapped for `_stairs`, no fence; granite biomes rim them with granite2. The
  install closure test floods each from the low ground: reached through the stairs, and
  unreachable with every stairway walled up. In game: #111–#113.
- `[EMITTED]` (2026-10-31) Five more biomes (beach, autumn forest, ashland, marsh, crystal
  frost), base assets only. There's no lava or swamp-water tileset: `water_clear` and
  `water_river_clear` are the only water. `doodads/terrain/tree_oak`'s default scene has no
  collision; the other oaks do. In game: #114–#115.

### Description file beside the .h1c (2026-11-23)

- `[UNVERIFIED]` A loose `scenarios/<id>_description.txt` next to `scenarios/<id>.h1c` is
  ignored by AE's scenario list: no extra entry, no load error. The game lists `.h1c` files
  and unpacked folders there (a folder left beside its `.h1c` shows the scenario twice), and
  nothing says it reads other files. To verify: tick the description checkbox, install,
  open the scenario list and check `HW1A.exe.log`. In game: #129.
- `[EMITTED]` (2026-11-23) The opt-in description (`generator/describe.ts`) is written by the
  install beside the `.h1c`, by **Export folder…** beside the exported folder, and at the zip
  root. It is never one of the scenario's files, so nothing packs it.

### Installing off Windows: Proton's wine, then unpacked (2026-11-22)

- Reported: on Linux with no system wine, Install failed with "Could not run PACKAGER.exe"
  (the app ran a bare `wine`). AE ships only as a Windows game, so a Linux player runs it
  through Steam's Proton, which has its own wine.
- `[UNVERIFIED]` Proton's `files/bin/wine` (`dist/bin/wine` before 5.13) runs
  `PACKAGER.exe -l <id>` outside Steam, given `WINEPREFIX` (a private prefix under the
  app's `userData`, never the game's `compatdata`), `LD_LIBRARY_PATH` with its
  `files/lib64:files/lib`, and `WINEDLLOVERRIDES=mscoree,mshtml=` so a fresh prefix shows
  no Mono/Gecko dialog (`src/main/wine.ts`). In game: #132.
- `[UNVERIFIED]` An unpacked `scenarios/<id>/` (no `.h1c` beside it) plays as well as it
  lists. The HW1A log shows the game loading unpacked folders (see Scenario packaging),
  but no generated scenario has been played that way. The install falls back to it off
  Windows when no wine is found or packing fails. In game: #133.

### PACKAGER needs Steam; the app writes .h1c itself (2026-11-23)

- `[VERIFIED]` `PACKAGER.exe` calls `SteamAPI_Init()` and stops on a modal "Fatal Error -
  Steam must be running to play this game (SteamAPI_Init() failed)" when it can't reach a
  Steam client. That happens under wine or Proton on Linux (docs/discovery/linux-packager-steam.md),
  and on Windows from a sandboxed shell even while Steam is running (the dialog blocks
  until closed). So the wine/Proton route (`src/main/wine.ts`) was removed, and the
  install packs the `.h1c` itself (`src/main/h1c/write.ts`).
- `[VERIFIED]` What PACKAGER writes, from every pack on the dev machine (four stock, two
  community, four generated) and three generated installs kept beside their packs:
  - files are sorted by path (byte order), then `info.xml` last. `logos.png` is not in
    the table; its exact bytes are the header logo;
  - text files (`.as`, `.sval`, `.env`, `.unit`, `info.xml`) are the source bytes, flag 1,
    as one LZ4 block each. `.lvl` is flag 3: 8 hash bytes, then binary SVAL;
  - binary SVAL uses the compact forms everywhere they apply, plus **`i` (0x69) = float
    0**, which stock levels never contain but our trap rigs (`Spread` 0) do. Re-encoding
    PACKAGER's own decoded text gives the same bytes for all 116 levels of those packs.
    Dict keys are in a hash-map order, not the source order; the app writes source order;
  - the header info is a dict made from `info.xml`: `ForcedSwitches` ({ID, LockedBy} per
    `forced="true"` modifier, which leaves `Switches`), `ID` (int), `Tag`, `NameID`,
    `Name`, `Description`, `StartLevels` ({Name, Level}), `Switches` ({Visual 0, or 1 for a
    separator; Tooltip, ID, LockedBy, Name, RadioGroup, DefaultOn, Multiplayer}),
    `MinPlayers` -1 (for min 1), `MaxPlayers`, `Multiplayer` f, `Saving` (all = 2),
    `DisableInclude` f, `ClassMaps` (empty Behaviors/Scripts/Gamemodes), `IncludeScenarios`.
    `tests/h1cWriter.test.ts` repacks the kept installs and matches PACKAGER on all of
    it except `ID`.
- `[VERIFIED]` Three numbers are not CRC32, FNV-1/1a 32/64, xxHash32/64,
  Murmur3 32/128, djb2 or sdbm of the info, the logo, the level text (LF or CRLF), its
  binary body, its path (several spellings), path + text, the scenario id or the pack:
  the header u32, each level's 8 bytes, and the info `ID` int.
  (`node scripts/run-ts.mjs scripts/dev/probe-h1c.ts kept`).
- `[VERIFIED]` What they cover, from seven controlled PACKAGER packs of a 1-floor scenario
  (`probe-h1c.ts pack <dir>`, then `crack <dir>`; same pack twice, a whitespace-only
  edit, one value changed, a changed `info.xml`, a renamed level, an extra file):
  - all three are **deterministic**: the same folder packed twice gives the same bytes;
  - a level's 8 bytes depend on its **content only**: a whitespace-only edit and a rename
    keep them, a changed value changes them. So they hash the parsed or binary level, not
    the text or the path;
  - the header u32 changes with any level value, `info.xml`, a path or an extra file, and
    not with whitespace: it covers the whole compiled pack;
  - the info `ID` stayed the same through every variant, including the changed
    `info.xml`. It depends on the scenario id (`hwae_probe` gave `0x4c55f911`), not on
    the content.
  None of the hash families above matches these probes either.
- `[VERIFIED]` (2026-11-23, #132) The game accepts the app's own values there: FNV-1a 32 of
  the rest of the pack (header), FNV-1a 64 of the level's binary body (level), FNV-1a 32
  of the scenario id (info `ID`). A pack the app wrote with Steam closed listed and played.
  They are deterministic and differ per content and per scenario, like PACKAGER's, so
  whatever the game keys by them (a save slot, a level cache) can't collide across
  scenarios. Separate saves: #134.
- `[VERIFIED]` `res/assets.bin` is `HW1R`, u8 3, u32 hash, u32 0, u32 count (14501), then
  `.h1c`-style entries. The last five (`sound/*.bank`) are flag 0xff with size 0xffffffff
  and no packed size or data; the banks sit in `res/assets/sound/`. The files the
  install patches are flag 1 LZ4 text, byte-identical to `unpacked_assets_66`. So the
  power-shop fix and the Players tab now read the stock files from `assets.bin`
  (`src/main/stockAssets.ts`), and a player install with no `unpacked_assets_*` gets
  them too.
- `[UNVERIFIED]` `unpacked_assets_66` is not something AE makes. It's an extract on the
  dev machine (dated 2026-09-23, with no tool's log beside it). Nothing at install time
  needs it now; the asset scanners in `scripts/` still read it.

## 2026-11-25 — Hammerwatch 2 assets (experimental branch)

The whole report: `docs/discovery/hammerwatch-2-assets.md`. The in-game spikes:
`docs/discovery/hammerwatch-2-spikes.md`.

- `[VERIFIED]` HW2 is the same engine family. It has the same `.unit` preprocessor and XML,
  `.tileset`, `.env`, `.pfb` and SVAL `.lvl` text, and the same `res/assets.bin` layout with
  magic `HW2R`.
- `[VERIFIED]` HW2 and AE share thousands of asset paths with different content (doodads 624,
  tilesets 181, scripts 338). So HW2 files a scenario ships must sit under their own prefix
  (`hw2/`), or they replace AE's own files for that scenario.
- `[VERIFIED]` HW2 wall sets use the new-style pieces (`h_32`, `cap_h_*`, `crn_*`, `x_*`,
  `__color_N`), which `aeWalls.ts` already places.
- `[VERIFIED]` About 190 HW2 enemy units use only script classes AE defines. All 9 HW2 bosses
  need at least one of 14 classes AE lacks (DashStrike, CompositeActorUtilitySkill, ...).
- `[VERIFIED]` AE plays scenario audio from XML soundbanks. mistdeep's `music/music.sbnk` lists
  `.ogg` sources. Its level mutes the stock music with a `PlayMusic` that has no `Music` value,
  then runs `PlaySound` {`Sound`: `music/music.sbnk:swamp`, `Looping`: t}. Its units name sounds as
  `sounds/sounds.sbnk:<name>`.
- `[VERIFIED]` HW2's `music.bank` is one FSB5 block of 54 named Vorbis samples, all at 2ch/48k,
  with one setup header (CRC `a4f666fc`). `sfx.bank` has 5,900 samples and the setup headers
  `c55efa16` and `a4f666fc`.
- `[VERIFIED]` A community `.h1c` (`starcraft_campaign`) ships `scripts/GUI/Shop/PowerShopMenuContent.as`,
  overriding a stock script.
- `[UNVERIFIED]` Four questions remain:
  - whether a top-level `hw2/` folder loads (S1);
  - whether new script classes load from a scenario (S2);
  - whether `.sbnk`/`.ogg` work inside a `.h1c` (S3);
  - whether HW2's compiled textures pass straight through (S4).

## 2026-11-26 — Hammerwatch 2 content, emitted (experimental branch)

- `[EMITTED]` HW2 files ship under `hw2/` (`hw2/doodads/walls/crypt/h_32.unit`). Their absolute
  references are rewritten to the prefix; relative ones (`./base.png`) stay as written.
  `system/` stays AE's. Units lose `team`, `loot` and `gore`, and any `event:/` sound that
  AE's assets don't name (src/main/custom/copyPlan.ts).
- `[EMITTED]` An HW2 music track: the level's `PlayMusic` is set to 0, plus a LevelLoaded →
  `PlaySound` {`Sound`: `hw2/music/music.sbnk:<name>`, `Looping`: t}. `hw2/music/music.sbnk`
  is the generator's own file, mistdeep's format, with `./<sample>.ogg` sources. The `.ogg` files
  are rebuilt from HW2's `music.bank` at install (src/main/custom/vorbis); ffmpeg decodes them
  cleanly and at their full length.
- `[EMITTED]` A texture read from HW2's `res/assets.bin` is packed as is, under flag 3.
- `[UNVERIFIED]` Everything above in game: spikes S1–S4, with ready-made scenarios
  `dungeon_11260001`…`004` (docs/discovery/hammerwatch-2-spikes.md), and checklist #136–#144.

## 2026-11-26 — Hammerwatch 2 spikes, first play

- `[VERIFIED]` `dungeon_11260001` loads, and an HW2 track plays from `hw2/music/music.sbnk` and
  `.ogg` files packed raw inside the `.h1c` (S3, in part).
- `[VERIFIED]` A unit whose material is missing, or which names an effect that isn't there,
  stops loading with an ERROR box ("Couldn't find material system/default.mats:particle-storm",
  "Couldn't find effect effects/particles/smoke/smoke_4.effect"); OK carries on. AE loads every
  scene of a unit, so one dead reference in an unused scene still shows.
- `[VERIFIED]` Effect paths take arguments after a `?`: `smoke_4.effect?scale=0.3` (AE's own
  `particles_fire.unit` uses `?scale=`, `?size=`, `?radius=`, `?r=`, `?cr=`). The copier missed
  these, so they were neither shipped nor rewritten; it reads them now.
- `[VERIFIED]` HW2's `system/default.mats` has 11 materials AE's lacks (`particle`,
  `particle-storm`, `footstep_particle`, `floor-footstep`, `fog_sewer`, …).
- `[EMITTED]` A reference to one of them points at `hw2/system/default.mats`, which holds only
  the HW2 materials the scenario uses; every other material stays on AE's file. That a `.mats`
  outside `system/` loads is known (AE has `doodads/generic/generic.mats` and others).
- `[VERIFIED]` HW2's brute trolls showed only their shadow and elite ring in AE: their sprites
  are `.tif` files whose raw (extract) copy packs 10 channels a pixel (TinyTIFFWriter; colour plus
  HW2's lighting layers), which AE doesn't draw. HW2's `assets.bin` holds the same `.tif` compiled
  to plain RGBA (`512×64` → 131,084 bytes). 190 of HW2's 273 `.tif` files sit beside a `.png` of
  the same sheet.
- `[EMITTED]` The copy points a `.tif` sprite at the `.png` beside it, and ships a `.tif` with no
  `.png` from the pack's compiled copy, never the extract's.
- `[VERIFIED]` After that fix, the brute trolls and ticks on `dungeon_11260001` floor 1 draw
  correctly (2026-11-26). The other floors' HW2 monsters are still to check.

## 2026-11-26 — Hammerwatch 2 spikes, second play

- `[VERIFIED]` **S2: a scenario's scripts are compiled together with AE's.** `dungeon_11260004`
  ships HW2's `scripts/Behaviors/Actors/Enemies/Skills/DashStrike.as`, a class AE lacks. The log
  shows ScriptLoader compiling 790 files and naming `DashStrike.as` in its errors
  (`ln 510`, `ln 563`: "No matching symbol 'easeSineOut'"). One compile error stops every
  script: "Please correct the errors in the script and try again", then "Couldn't find behavior
  'Door' / 'Pickup' / 'Breakable' / 'CompositeActorBehavior'". The party can't move or open
  anything. So scenarios can add classes, but every shipped script has to compile against AE's.
- `[VERIFIED]` `easeSineOut` (and `easeSine`, `easeSineIn`) live in HW2's
  `scripts/Utils/Functions.as`; AE's has `easeQuad*` and `easeCubic*` but no sine easings.
- `[EMITTED]` The S2 scenario now also ships `scripts/Hw2Compat.as` with HW2's `easeSineOut`,
  cut from the HW2 install at install time.
- `[VERIFIED]` "SValue param error: hw2/actors/.../troll_brute_elite.unit (file: 'speed' needs to
  be float)", from `MeleeMovement.as` line 34, for the brute trolls, rotten footmen and sentries
  and horde crawlers. HW2's movement reads `speed` as a vec2 range (`GetParamVec2`, then a random
  point in it); AE's reads one float, so those monsters stood still.
- `[EMITTED]` The copy turns `<vec2 name="speed">a b</vec2>` into `<float name="speed">` at the
  middle of the range, and `%replace …SPEED… "a b"` into the middle value.
- `[VERIFIED]` A binary `.fbx` names its texture bare (`blight_ice_crystal.png`, plus HW2's own
  `D:\Projects\HW2\…` path), and AE looks for it beside the model: "FBXLoader: Couldn't find
  texture blight_ice_crystal.png". The copy now ships the textures a model names beside it.
- `[VERIFIED]` HW2's compiled `.tif` (in its `assets.bin`) has format byte 5 at offset 8; AE's
  compiled `.tif` and `.png` have 2. AE refuses format 5: "wolf_grey.tif (class TIFFLoader):
  Failed to load texture". The grey wolf has no `.png` beside its sheet.
- `[VERIFIED]` HW2's raw `.tif` sheets are RGBA plus one mask channel per `colorize` slot of the
  unit (the troll: 6 slots, 10 channels; the wolf: 5 and 9). AE's own sheets carry 2 extra
  channels (`eye_idle.tif`: 6). HW2's baked `.png` sets a masked pixel along its slot's three
  colours by grey level, blended in linear light (`troll_brute.png` matches within a few levels;
  the mid colour lands near grey 185).
- `[EMITTED]` A `.tif` with no `.png` beside it is baked to one from the unpacked sheet and the
  colorize of the unit using it (src/main/custom/layeredTif.ts). Without an unpacked sheet the
  `.tif` ships compiled, with a note that AE can't draw it.
- `[VERIFIED]` `dungeon_11260003` (every HW2 texture compiled from `assets.bin`) loads; its
  `.tif` sheets were already swapped for `.png`, so compiled `.png` files draw (S4, in part).
- `[VERIFIED]` `dungeon_11260001` floor 2 shows the blight ice crystal error once and then plays
  through.
- `[VERIFIED]` HW2's `PACKAGER.exe` writes `unpacked_assets_<build>` ("Extract base resources"); its
  `.tif` sheets are rebuilt from the packed form, which holds all of it. A packed `.tif` in HW2's
  `assets.bin`: header `width, height, slots` (u32 LE; the "format byte" read earlier is the slot
  count: troll 6, wolf 5, the eye of confusion 2), then 4 bytes a pixel. The last byte's top bit
  marks a tinted pixel and its low 7 bits are alpha / 2 (127 opaque); a tinted pixel is
  `(tone, slot, 0, ·)` with the tone in linear light, a plain one its RGB in linear light. Read
  against the unpacked troll and wolf sheets, including the beetles', boars' and spiders' partly
  transparent pixels.
- `[EMITTED]` The copy reads tinted sheets from the pack itself, never the extract, so a scenario
  is the same whether or not its maker unpacked HW2; the packed and unpacked troll and wolf bake
  within 2 levels of each other (tests/copyPlan.test.ts).
- `[VERIFIED]` A packed `.png` (in either game's `assets.bin`) is the engine's own compressed
  form: header `width, height, 0xffffffff, 4`, then data that isn't zlib. AE reads HW2's as its
  own, so an install packs them as they are; only a folder or zip export needs plain PNGs.
- `[VERIFIED]` In game (2026-11-26): `dungeon_11260004` loads with HW2's `DashStrike.as` and
  `scripts/Hw2Compat.as` (`easeSineOut`); the grey wolves, their sheet baked from `assets.bin`,
  draw correctly and dash. **A scenario can add script classes AE lacks** (S2), provided every
  shipped script compiles against AE's.
- `[VERIFIED]` In game: HW2 monsters move and chase with their speed ranges collapsed
  (`dungeon_11260001`, `002`), and `dungeon_11260003`'s compiled HW2 textures look the same as
  plain PNGs (S4).
- `[VERIFIED]` In game (S3): an HW2 track from `hw2/music/music.sbnk` and `.ogg` files packed raw in
  the `.h1c` plays and loops, AE's music returns on the next default-music floor, and leaving the
  level stops the loop. The mistdeep pattern (muted `PlayMusic` + looping `PlaySound`) works packed.

## 2026-11-26 — Carrying HW2 scripts

- `[EMITTED]` The copy carries the script classes a copied unit needs and AE lacks
  (src/main/custom/scriptPlan.ts, angelscript.ts):
  - a class ships as its whole HW2 file when AE has no file at that path and declares none of
    its names;
  - otherwise only the declaration is cut out, with its namespaces, into `scripts/Hw2Compat.as`;
  - names follow transitively, never through a file AE has: a global by bare name, a
    namespaced one as `Namespace::name` or from inside its namespace;
  - AE's names come from the user's own AE scripts, read at install.
  The nine bosses need 8 files and 3 cut declarations (`CompositeActorDamagedPeriodTriggeredSkill`,
  `IOwnedUnitLoad`, `easeSineOut`).
- `[VERIFIED]` HW2's scripts use the engine preprocessor too (`%defblock` … `%endblock` in
  `WorldScript/Scripts/TimedScriptLink.as`), so a script scan has to skip those lines.
- `[UNVERIFIED]` That all of these compile together in AE: spike S5, `dungeon_11260005`.
- `[VERIFIED]` S5, first try: the only compile error was HW2's `ResistBuffSkill.as` marking
  `OnBuffApplied` and `OnStackApplied` `override` ("marked as override but does not replace any
  base class or interface method"): AE's skills have no such hooks. It stopped every script, and
  the party froze.
- `[EMITTED]` Carried scripts drop every `override` keyword. It's only a compile-time check, so a
  method that does override still does; AE never calls the two hooks it lacks, so HW2's resist
  buffs probably don't fire.
- `[VERIFIED]` HW2's `gui/fonts/arial11.fnt` draws from `./arialuni.ttf` (23 MB); the copy didn't
  know `.ttf` ("FontLoader: Couldn't find font hw2/gui/fonts/arialuni.ttf"). AE has its own
  `gui/fonts/arial11.fnt` and `hw8.fnt`.
- `[EMITTED]` A `gui/fonts/` file AE has stays AE's; one it lacks ships with its `.ttf`.
- `[VERIFIED]` S5, second try (`override` dropped): the next compile errors, all in two
  Blight-only files. Each is where HW2's scripts and AE's differ:
  - `EnemyOwnedActor.as` line 20 calls `IOwnedUnitSave(this, sval, 0)`; AE's takes
    `(owned, builder, owner, weaponInfo)`;
  - line 147, `EnemyOwnedStateActor`, calls `super(unit)`; AE's `StateActorBehavior` has only
    `(unit, params)`;
  - `SteeringMovement.as` line 48 reads `m_resetSceneTimeOnActivate`, which AE's
    `ActorMovement` lacks.
  The party froze on the character screen.
- `[EMITTED]` Data-driven script patches (src/main/custom/hw2/scriptPatches.ts): find a short
  text in one carried file, optionally after an anchor, and replace it. A patch that no longer
  matches a carried file is an error, since the file would then fail to compile.
- `[VERIFIED]` **S5 confirmed:** `dungeon_11260005` loads with every HW2 boss's scripts (8 files,
  `Hw2Compat.as`, `override` dropped, 3 patches), and Commodore Sinkage fights on floor 1. With
  no `CreateBossBar` on a dungeon floor, he has no health bar (HW2's `bossbar` block is ignored).
- `[VERIFIED]` HW2's pack holds every `.pfb` (1,033) as binary SVAL (flag 3); every other text
  type is plain. Shipped as if it were text, Sinkage's `sinkage_loot.pfb` read as garbage in AE
  ("PrefabLoader: XML error! expected <"), when he hit the party. `binarySvalToText` reads 814
  of them; the 219 it can't are `prefabs/__levels/…` pieces with a value type 0x66 it doesn't
  know yet.
- `[EMITTED]` A compiled text asset is decoded to text before its paths are followed and
  rewritten (falling back to the extract's copy, else left out with a note).
- `[VERIFIED]` HW2's `boss_dace_arden.inc` line 100 has
  `%include "actors/bosses/dace_arden/_boss_dace_arden_states.inc`, with no closing quote. HW2
  reads it; the copy now does too. That's Dace Arden's state machine.
- `[VERIFIED]` Sinkage killed on a dungeon floor (`dungeon_11260005`); the party went on to the next
  floor. Two leftovers:
  - His death trigger runs HW2's `SpawnLoot` on HW2's loot table `boss_sinkage`. AE has no such
    table: "Script exception: Null pointer access" in AE's `SpawnLoot.as` line 39, and "Unable to
    spawn loot table: boss_sinkage" from `sinkage_loot.pfb`. Nothing drops; the game goes on.
  - No health or damage numbers above him: HW2 boss units set `hide-health` (AE's bosses do too:
    Anubis, the dragon). AE's bosses show health in a `CreateBossBar`, which a floor doesn't make.
- `[EMITTED]` `hw2_sinkage` is an Arena-tab boss (`BOSS_IDS`, custom/hw2/bosses.ts): not mobile, so
  never on a floor; offered while HW2 is loaded; our `CreateBossBar` named "Commodore Sinkage". AE's
  `HUDBossBar.SetBossName` runs the name through `Resources::GetString`, which should leave a plain
  name as written [UNVERIFIED].
- `[EMITTED]` The copy removes every `SpawnLoot` action from carried units whole. Stripping only
  its `loot` line (as for `team`/`gore`) is what made AE's `SpawnLoot` dereference a missing table.
  A loot `.pfb`'s `SpawnLoot` WorldScript stays; it only logs "Unable to spawn loot table".
- `[VERIFIED]` S6 (`dungeon_11260006`): an HW2 boss in the generated arena works. Our `CreateBossBar`
  with the plain name "Commodore Sinkage" shows it as written (`Resources::GetString` leaves a
  string that isn't a key alone) and tracks his health. He fights without getting stuck with no HW2
  arena answering his events, and dies with no error box. AE's own end bosses carry no loot actions
  either (no `SpawnLoot` in their units): an arena's loot is its waves' pickups.
- `[EMITTED]` All nine HW2 bosses are Arena-tab bosses (custom/hw2/bosses.ts). Every copy is clean
  (no broken reference, no `SpawnLoot` left, XML still balanced where loot was removed).
- `[VERIFIED]` (reading the units) Which HW2 bosses their own arena gates, through immortal
  states and flags only the arena sets:
  - Blight's `state_start` is immortal (meditating) until an arena event;
  - Doombringer's `state_intro` is immortal until `doombringer_introduced`, which only
    `_boss_doombringer_repeat.lvl` sets, and his landing is the arena's too;
  - Barrington's `state_vanish`/`state_waiting` are immortal on his own `vanish` flag, which his
    arena's levers end;
  - Archibald (`boss_brother`) is immortal in `state_start` and `state_waypoints`, yielding while his
    arena's formations fight.
  Shock Widow, Malgar (only his glyphs), Dace Arden and Judge Supreme have none.
  [UNVERIFIED] in game: S7, `dungeon_11260007`.
- `[VERIFIED]` S7 first play: Shock Widow and Malgar fight and die in a generated arena. Malgar's
  `state_start` is invisible and untargetable until "target dist gt 160" with "hp gt 0.999", so he
  waits until the party steps back.
- `[VERIFIED]` Tag conditions differ: HW2's Conditional.as reads `tag has|hasnt <tags>`, AE's
  `tag <tags>` (always "has"). Shock Widow's `spew_web.unit` logged "SValue::GetString can only be
  used on strings, not array". 22 `tag has` in HW2's actors, 1 `tag hasnt` (the horde necromancer).
- `[EMITTED]` The copy rewrites `tag has` to AE's `tag`, and notes a `tag hasnt`.
- `[VERIFIED]` S7 in game: in a generated arena, Commodore Sinkage, Shock Widow, Malgar, Dace Arden,
  Judge Supreme and Barrington fight and can be killed (Barrington without his levers). Blight,
  Doombringer and Archibald are invincible and idle, held in the immortal opening states their
  HW2 arenas end (Blight `state_start`, Doombringer `state_intro`, Archibald `state_start`).
- `[VERIFIED]` (reading the files) How an HW2 arena starts its boss. Blight's
  `_boss_blight_repeat.lvl` raises `GlobalEventRanged` "event_intro" with `AlertUnits`, and his
  unit's `events` list answers it with `SetActorSkillParams` (`skill_sphere_stop_intro`, a
  charge). Doombringer's sets the flag `doombringer_introduced` (`SetFlag`, State 2) after his
  roar. AE has the same machinery: `WorldScript::GlobalEventRanged` (`EventName`, `Radius`,
  `AlertUnits`), `WorldScript::SetFlag` (`Flag`, `State`; `FlagState` matches HW2's: 0 Off,
  1 Level, 2 Run…), and `CompositeActorProperties` reads an `events` array.
- `[EMITTED]` `BossDef.startSignals`: a generated arena sends them on arrival, from the boss's
  spot (`GlobalEventRanged`, radius 64, `AlertUnits`; or `SetFlag` State 1). `BossDef.hidden`:
  pickers leave the boss out, and a campaign naming it is warned. Blight, Doombringer and
  Archibald are hidden.
- `[VERIFIED]` S8, first play: Doombringer with `doombringer_introduced` can be hurt but stands
  still. All his attacks are conditioned on `flag is west_side`/`east_side` (his perch, set by his
  arena) and `must-be-inside-arc` (45°, `vision-arc-dir` 0° for west, 180° for east). Blight with
  `event_intro` attacks but can't be hurt; the cause isn't visible (AE's release build doesn't log
  `DebugLog` actions).
- `[EMITTED]` Doombringer also gets `west_side`; every start signal is sent on load and 3 s later.
- `[VERIFIED]` With `override` dropped from every carried method, AE logs "Missing override
  keyword on method: …" for each that does override a base method (`ChannelingSpewSkill::IsCasting`
  and others). It compiles; it's log noise. Keeping `override` wherever AE names the method was
  tried and dropped: a name AE uses in another class than the base would be a compile error.
- `[VERIFIED]` S8 second play: Doombringer with `doombringer_introduced` and `west_side` can be hurt
  and attacks. Blight, with `event_intro` on load and again at 3 s, still can't be hurt.
- `[EMITTED]` Placement `sideWall` (Doombringer): the arena draws W or E (`bossRand`, only when such a
  boss is picked), stands him flush inside that wall (`sideWallBossX`), forbids that wall to the
  exit alcove, pushes the W/E spawn anchor clear, and sends that side's `sideSignals` (`west_side`
  or `east_side`). He fights alone and is unique; `WORLD_BOSS_IDS` lets him onto World islands,
  where he takes the westmost or eastmost free, reachable land his footprint fits, with the
  matching flag (world/objectives.ts `islandEndSpot`).
- `[VERIFIED]` (reading the files) What Blight's HW2 arena (`_boss_blight_repeat.lvl`) does: it spawns
  him (`SpawnUnit` "blight", on a `GameEventTrigger`); sends `event_intro` (radius 360) when the party
  enters a circle around him; on his `blight_event_sphere` it spawns 3 of 8 hellcubes, enables his
  tentacles and a healing crystal, and sets `event_sphere`; on `blight_event_sphere_stop` it clears
  that; his `blight_teleport` events move him to waypoints; at 80/60/40/20% health it runs meteor
  drops, a ceiling collapse and a Doombringer assist. AE handles everything his unit relies on the same
  way HW2 does (events, `stop-actions`, state charges, the state loop), so what holds him is an
  immortal state his arena would have ended.
- `[EMITTED]` File patches (`FilePatch`, src/main/custom/hw2/filePatches.ts): find/replace in a
  carried text file by its source path; one that no longer matches is an error. Blight's two immortal
  states (`_boss_blight_states.inc`) are made mortal: simple mode. He's offered again.
- `[VERIFIED]` (reading `_boss_blight_repeat.lvl`'s scripts) Blight's HW2 arena, in full. On load it spawns
  him with his meditation sphere and up to 12 healing crystals (`crystal_heal_shooter.unit`, each lit by a
  power-surge tower); HW2 spawns fewer for each crystal the story had you break (`crystals_destroyed`).
  While he meditates, `event_sphere_heal` goes every 4 s. The party entering a 360 px circle sends
  `event_intro` and starts the boss music. At 80/60/40/20% health it sets `event_sphere_start`: he
  teleports to the middle (`blight_teleport_mid` → waypoint `blight_tele_mid`) and raises
  `blight_event_sphere`, on which the arena spawns hellcubes at a random 3 of 8 spots (one more each
  time: 3, 4, 5, 6), enables his tentacles (`tentacle_spawn` every 10 s, capped at 5) and the crystals'
  healing (0.5% of his health, every 8 s), and sets `event_sphere`, which holds him immortal. It ends
  when every hellcube is broken or after 8 heals: 2 s later `event_sphere` is cleared. His
  `blight_teleport` (every 8–10 s, and when hit hard) moves him to one of 6 `blight_wp` waypoints. At 30%:
  Doombringer roars, two volleys of 5 fire bombs crack the ceiling (`ceiling_break`, 14 s apart), and
  17 s later the ceiling collapses (screen shake, a darkening mask) and `boss_doombringer_blight.unit`
  fades in to fight beside him. Blight's unit is `PassiveMovement`: without those teleports he never
  moves.
- `[EMITTED]` `BossDef.waitsForParty` (Blight): a stationary boss small enough for a floor's room or a World
  site; `FLOOR_BOSS_IDS` = the chasing bosses plus these. A floor boss's start signals go on load and at
  3 s from where it stands, as in an arena; AE's bosses have none, so their floors are unchanged.
- `[VERIFIED]` (in game, 2026-11-27, and his files) Doombringer takes off on his own (`skill_take_flight_*`: the party
  700 px away, or every 45-60 s) into `state_flying_transition`: immortal, untargetable, a `PatrolMovement` along his HW2
  arena's `flying_transition_wp` nodes. Only arriving ends it (`flying_transition` → the arena sets his side and lands
  him). A generated arena has no such nodes, so he hung invincible for good. `[EMITTED]` The copy drops his six
  take-off skill blocks (`hw2/filePatches.ts`): he stays perched. The user's rule: HW2 bosses stay simple, as AE's
  do; nothing of their own arenas is ported.
- `[VERIFIED]` (in game, 2026-11-27) Blight in simple mode is killable on a floor and a World island and counts
  toward the way out. Doombringer on an island hits the party from across it: his beam, rain and sinus breath have
  range 2000 px and `must-see` false, as in HW2. The user wants that kept: no nerfs to HW2 bosses.
- `[VERIFIED]` (reading HW2's banks, 2026-11-27) FMOD Studio banks (RIFF "FEV ", version 0x8e) map an event to its
  samples as CUE4Parse's FMod reader lays them out: the strings bank's `STDT` radix tree gives each event GUID its
  path (3,956 in HW2); in `sfx.bank`, `EVTB` → timeline GUID; each instrument (`LIST WAIT/MUIT/SPIT/EVIT`) names
  what it sits on in its `INST`; `WAIB` → waveform GUID; `MUIB`/`SPIB` + `PLST` → child instruments; `EVIB` →
  a nested event; `WAV` → (sound bank, FSB5 subsound). 547 of the 583 events HW2's actors name resolve; 14 aren't
  in the strings bank, 22 play nothing in `sfx.bank`. Trap: the all-zero GUID means "none", and HW2's ~7,000
  playlist entries all sit on it, so a waveform-less wave instrument that names it must not be followed (it
  reached all 4,700 samples).
- `[EMITTED]` HW2 sound effects: the copy turns each HW2 event AE lacks into an entry of `hw2/sounds/sounds.sbnk`
  (`category="sfx" is3d="true"`, looping when FMOD loops it, a `<source>` per sample) and ships its samples as
  `.ogg`; one it can't resolve is blanked as before. All 79 HW2 monsters together: 216 entries, 645 files, 14 MB.
  `[UNVERIFIED]` that AE picks among several `<source>`s.
- `[EMITTED]` 64 more HW2 monsters (79 in all), in four picker groups (Hammerwatch 2: Beasts, Humans, Undead,
  Other). Every one copies with no script class missing (the boss work's script carrying covers them all).
- `[VERIFIED]` (in game, 2026-11-27, `dungeon_11260013`) HW2's wider roster works on floors (beasts, humans, undead),
  and its sound effects play from a scenario's `hw2/sounds/sounds.sbnk` of `.ogg` files packed in the `.h1c`.
- `[VERIFIED]` (in game, 2026-11-28) AE quit with no log line as `dungeon_11260014`'s Doombringer arena started
  (just after its autosave). Windows logged `0xc0000409` (fail-fast) in `ucrtbase.dll`. That arena differed from the
  one that worked only in layout, no cover, 184 pickups, and the HW2 sound effects added since; its pickups sat far
  from him. Doombringer's sounds listed up to 52 `<source>`s each, where the roster's largest (20) played fine.
  `[UNVERIFIED]` that the source count was the cause. `[EMITTED]` A carried sound now lists only its event's first
  FMOD layer (the layers play together in HW2; AE plays one sample a sound), at most 16 sources
  (`MAX_SOUND_SOURCES`, copyPlan.ts).
- `[VERIFIED]` (in game, 2026-11-28) With one FMOD layer per sound, at most 16 sources, `dungeon_11260014` loads and
  Doombringer, perched on his wall, fights and dies. So a sound listing ~50 `<source>`s was what made AE quit
  (0xc0000409): keep `MAX_SOUND_SOURCES` at 16 or below. All eight offered HW2 bosses are now confirmed killable.
- `[EMITTED]` (2026-11-28) HW2 bosses that move on their own (`BossDef.chases`: Sinkage, Shock Widow, Malgar, Dace
  Arden, Judge Supreme, Barrington) join `FLOOR_BOSS_IDS`: offered as dungeon floor bosses with HW2 loaded, never in a
  default pool. Not on World islands (asked for floors). Doombringer and Archibald stay `arenaOnly`. Barrington's
  movement is HW2 arena patrols (`PatrolMovement` along its waypoints), so on a floor he mostly waits.
- `[VERIFIED]` (in game, 2026-11-28, `dungeon_11260015`) Sinkage, Shock Widow, Dace Arden and Barrington hold dungeon
  floors: bar, fight, death, the sealed way out opens.
- `[EMITTED]` (2026-11-28) The same six HW2 bosses (`chases`) may hold World island sites too: `WORLD_BOSS_IDS` is
  `FLOOR_BOSS_IDS` plus Doombringer's perch again. Archibald is offered nowhere.
- `[VERIFIED]` (in game, 2026-11-28, `dungeon_11260016`) Sinkage, Shock Widow, Dace Arden and Barrington hold World
  island sites: bars, fights, deaths, each kill counting toward the portal.
- `[EMITTED]` (2026-11-28) The four HW2 player presets also own each class's skills 2 and 3 (`classes.sval` order,
  0-based: the two bought actives) and sell growing upgrades to tier 99 (`players/hw2Shop.ts`): health, mana, armor,
  regen, damage and healing, the combo timer and its regen buffs. Chances, projectile and spawn counts, speeds,
  reach and durations stay at the stock top. A new key, `player.<chain>.hold.<field>=1`, keeps one number of a
  chain's added tiers at its last stock value (the ladder's step for it is 0), so the bow's damage climbs while its
  arrow speed and lifetime don't. The Endgame preset patches 60 player files, ~2 MB.
- `[VERIFIED]` (in game, 2026-11-28, `dungeon_11260017`) On the HW2 level-1 preset each class starts with its
  skills 2 and 3, and the lobby shop sells health, mana, armor and damage past tier 5 while chances, projectile
  counts and move speed stop at stock.
- `[EMITTED]` (2026-11-28) Hammerwatch 2 campaign presets (`custom/hw2/presets/`, plan
  `docs/plans/hammerwatch-2-presets.md`): 19 presets in the dialog's Hammerwatch 2 group, offered only with HW2
  loaded and kept out of the stock `CAMPAIGN_PRESETS`. Each loads its tier's HW2 player preset (level 1, 10, 25,
  50) and mixes AE monsters in. HW2 monsters are banded by HW2's health (B1 ≤130 to B4 1400–3000). Gold follows
  the 99-tier shop: one class's health, mana, armor and main attack cost ~75 000 to tier 6, ~200 000 to tier 10,
  ~800 000 to tier 20. Stock Campaign Mode's `acts()` takes any number of floors an act now, with the stock three
  byte-identical. Spikes `dungeon_11260018`–`023` (`hw2-spikes.ts --presets`).
- `[EMITTED]` (2026-11-29) Hammerwatch 2 rooms as lobbies (`custom/hw2/lobbies.ts`, `scripts/import-hw2-lobbies.ts`):
  HW2's campaign is `scenarios/hammerwatch2.hsc`, an `HW2S` pack in AE's `.h1c` layout (146 levels; the
  extract's `levels/` holds only 11). An HW2 level reads with our level reader as it is. Its towns are built
  from prefabs (`prefabs/houses/*.pfb`, binary SVAL in `assets.bin` except two logs only the extract reads),
  which the importer lays out as plain units and tiles, scripts dropped and `RandomChance` variants settled
  one way. Every HW2 path ships under `hw2/`; HW2's `env_mask_*` indoor masks are dropped (material
  `effects/env/env.mats:inside`, not AE's), as are crops and mushrooms (`GiveItem`, HW2's items). The plain oak
  carries `WeatherEffect` (HW2's weather globals): a file patch removes it on copy, so neither room ships an HW2
  script. Spikes `dungeon_11290001` (Restored Throne Room) and `002` (Hammer Island's village), installed with
  their source in `editor/generated/`.
- `[VERIFIED]` (2026-11-29) A scenario stops loading on a texture an HW2 unit names through a `%replace` macro
  that the copy didn't carry: the Restored Throne Room lobby (`dungeon_11290001`) failed with "hw2/doodads/carpeting/
  _carpet_parts_plush_red.unit (class UnitLoader): Couldn't find texture hw2/doodads/carpeting/carpet_plush_red.png".
  The carpet unit sets `%replace CARPETTYPE carpet_plush_red`, and the shared `_carpet_parts_base.inc` draws
  `./CARPETTYPE.png`; AE substitutes it at load, relative to the unit. The copier (`main/custom/copyPlan.ts`) now
  applies each root's `%replace` macros to the paths it follows, and visits an include again under other macros. The
  same fix found Doombringer's splinter shooters never carried their projectiles: `rock_splinter_shooter.inc` fires
  the absolute `actors/bosses/doombringer/units/PROJUNIT.unit` (`%replace PROJUNIT rock_splinter_1/2`), which
  shipped neither the splinters nor the `hw2/` prefix. An absolute macro path now carries the prefix when the file it
  substitutes to ships. [UNVERIFIED in game] whether his splinters fire now.
- `[VERIFIED]` (2026-11-30) Both HW2 lobbies load in AE with nothing of HW2's scripting (`dungeon_11290001`,
  `002`): the Restored Throne Room confirmed as it is. The village's oaks drew over the palisade, and past the
  fence the screen was black: its cleanup now moves trees off the fence lines and keeps 320 px of the island past it
  (the region's own ground, coast and houses), its void painted with `grass_1_default` and a fixed scatter of oaks.
  HW2's `____minimap_*` tilesets and `_splash_*` decals draw no ground of their own.
- `[VERIFIED]` (2026-11-30) Lobby candidates surveyed, AE and HW2: `docs/discovery/lobby-candidates.md` (list,
  costs, and the plan for adding one). AE's `hwr/town_ending.lvl` and survival's `shaftlocke_mountains_shops.lvl` are
  both The Outlook again (near-duplicates of `shaftlocke_town`); survival's `desert_caves_shops.lvl` is a ready shop
  plateau with four vendors. HW2's campaign pack holds 146 levels, its towns built from prefabs.
- `[VERIFIED]` (2026-11-30) A workshop resource mod is `<library>/steamapps/workshop/content/1905530/<item>/<mod>.bin`
  (AE's app id 1905530), an `HW1R` pack laid out like `res/assets.bin`, except that the u32 after the hash is the
  length of the mod's `info.xml` as binary SVAL (0 in assets.bin) and there is no logo. AE also loads unpacked mods
  from `<AE>/mods/<mod>/`, so a mod in both shows twice in the campaign's modifiers. A class mod adds its classes
  through its own `players/classes_<x>.sval` (`PlayerClass::LoadMultiple`) and never touches `players/classes.sval`.
  The mods' text files are plain in the pack (byte-identical to an unpacked copy), and their textures are compiled.
- `[VERIFIED]` (in game, 2026-11-30, `dungeon_11300001`/`002`) A scenario that carries a whole class mod in its
  `.h1c` offers the class at character creation with every mod unticked, and the main menu survives leaving it. With
  the mod ticked as well there is one class, and the scenario's copy wins (patched health 150 against the mod's
  100). A mod class's own copy of `shared_speed_melee`, repointed in its classes file, works. Sam's scripts,
  including his replacements of `PlayerSkill.as` and `GoreSpawner.as`, compile from a scenario.
- `[VERIFIED]` (in game, 2026-11-30) AE draws a raw `.tif` sprite sheet from a scenario as nothing (unpacked
  Dragonslayer and Druid were invisible). The unpacked sheet is RGBA plus one mask channel per colorize slot,
  written by the extract as floor(sRGB(packed) × 255). The packed form is HW2's: a 12-byte header (width, height,
  slots) and 4 bytes a pixel. `compileRawTif` (`main/custom/layeredTif.ts`) turns one into the other and rebuilds 44
  of AE's 45 player sheets byte for byte (the last differs by one pixel the extract lost). Shipped compiled (flag 3),
  the classes draw, player colours included.
- `[EMITTED]` (2026-11-30) Load custom class mods (plan `docs/plans/class-mods.md`): mods are found in the workshop,
  in `<AE>/mods` and in added folders, and ticked in the dialog. Their classes are edited under `<modId>~` keys. A
  campaign carries the ticked ones (`classMods`), whole, with the Players tab's patches applied to the mods' own
  files. The HW2 player presets scale a mod class by the seven AE classes' HW2 growth.

## 2026-12-01 — The Workshop showcase (`npm run showcase`)

- `[VERIFIED]` source: AE has no `ShowSpeechBubble` and no hit event on a doodad (no `ObjectEventTrigger`;
  this repo's `NodeObjectEventTrigger` is a `UnitDestroyedTrigger`). Its NPCs talk through dialog files:
  `actors/npcs/npc_*.unit` carry `<array name="dialog">` entries like
  `tweak/dialogs/dialog_shaftlocke.sval:mayor`, and the `StartDialog` WorldScript's `Dialog` names such an
  entry (Castle `level_1.lvl`: `tweak/dialogs/dialog_castlehw.sval:guide1`). Custom words need a dialog file,
  which a stock-only scenario cannot add, so the showcase's NPCs are `doodads/generic/npc_*.unit` sprites
  (static, no dialog; the Sun Temple `level_hub.lvl` stands `npc_dungeonvendor_desert` as one) with a
  press-F rig of their own.
- `[VERIFIED]` source: `UsableIcon` (`scripts/Behaviors/IUsable.as`) runs None 0, Generic 1, Cross 2, Key 3,
  Shop 4, Speech 5, Exit 6, Question 7, Revive 8, Light 9, Lockpick 10, Button 11 (`ICON_SPEECH` = 5).
- `[VERIFIED]` source: `ShowFloatingText` (`scripts/WorldScript/GUI/ShowFloatingText.as`) has `Text` and
  `FloatingType` (enum `FloatingTextType` in `scripts/FloatingText.as`, default 7; `Pickup` is 10 and uses the
  big font) and floats the text up from the script's own position. It lives `Tweak::FloatingTextTime` and the
  player's `ui_txt` setting hides every floating text. Stock: Shaftlocke `mines_bonus.lvl` floats
  `.d.quest.needorechunk`.
- `[EMITTED]` The showcase hub (`src/generator/showcase/hub.ts`): F on an NPC (`UseTrigger` Icon 5 over a 2×2
  sensor) fires an `AnnounceText` (`region_enter`, Title `"<group>:"`, Text the preset, 4 s) and a
  `ShowFloatingText` (Pickup) above the NPC. F on the portal (`teleport_mt`, 3×3 pad) is the generator's exit rig,
  with `Level` naming another campaign's start level. Grass `tilesets/grass_1_default.tileset` under
  `effects/lighting/outlook.env` (Shaftlocke `hwr/town.lvl`), fenced by the World tab's `coastFence`.
- `[EMITTED]` One scenario holds 26 independent chains: `info.xml` starts at `levels/<id>/00_hub.lvl`, and each
  campaign's levels move to `levels/<id>/<prefix>_<NN>_<what>.lvl` with every `LevelExit.Level` rewritten (the
  only thing a generated level names another level by; `tests/showcase.test.ts`). StartIDs stay as they are: they
  name a `LevelStart` inside the target. No chain leads to another, so each ends at its own orb or game over.
- `[VERIFIED]` (2026-12-01) The app's own packer packs the 270-level showcase (4.8 MB `.h1c`) in seconds, so
  `installScenario` needs no longer timeout. `AE_SOUND_EVENTS` is scanned from the unpacked assets alone and
  misses six NPC voices the stock Shaftlocke `town.lvl` plays (`npc_male_6_positive`…); the stock-only check
  also accepts the events a stock lobby template plays.

## 2026-12-08 — Hammerwatch 2 classes, the retry: AE's numbers (branch `hw2-classes-ae`)

Record: `docs/discovery/hw2-classes.md`; the twin table: `docs/plans/hw2-classes-balance.md`.

- `[VERIFIED]` source: the character selection (`scripts/GUI/CreateCharacterWindow.as`) shows a class's `desc`
  through `Resources::GetString`, so a literal string works as a `.lang` key does; stock classes name
  `.tut.h.<class>.desc`. Hovering one of a class's first six skills shows that skill file's root `alt-name` and
  `alt-description` (`PlayerClass.as`; stock `wiz_fire_nova.sval` writes them right after `name`). HW2 skill
  files have neither, which is why PR #25's builds showed a blank screen.
- `[VERIFIED]` source: AE's `StatBasedDamage` reads only `str`/`dex`/`int` amounts, and AE classes have no
  attributes, so HW2's attribute damage becomes a flat AE `Damage`. AE's `FetchData` falls back to custom stats,
  and `AttribAdd` reads its regen with `GetParamVec2`.
- `[EMITTED]` The HW2 builds sell AE-shaped: Skills 2 and 3 at their twin's price, each skill's HW2 ranks as one
  `<id>_rank` talent at the twin's damage-upgrade prices, and talents at 500/1,200/2,000/3,000/4,000 by column
  level, only in `off1`–`off5`/`def1`–`def5`. Reinstalled `dungeon_11300101`–`106` (BOOT-CHECKLIST #184–#187).
- `[VERIFIED]` play + source (2026-12-08): AE's `PlayerTargetingHelper.as` draws a spot-aimed skill's target
  (`TargetingMode::TargetAOE`, `Skills::PlayerSkillPosition`) from `temp/myran/target_aoe.effect`, and a
  charged one's from `temp/myran/target_dir.effect`. Neither game ships those paths, so line 177 throws a null
  pointer every frame and the player is frozen aiming. No stock AE skill aims that way. A scenario can ship the
  effects at those paths (each HW2 class mod ships HW2's `effects/player/` pair there). Retest: BOOT-CHECKLIST #188.
- `[VERIFIED]` play + source (2026-12-08): a player skill's `blocking` window (`ivec2`, ms into the cast) is all
  that keeps the player's other skills from firing mid-cast. When another skill fires, `CancelOther`
  (`PlayerTargetingHelper.as`) deactivates every non-toggle skill still casting, so a cast whose block starts after 0
  dies to the next left click before its cast point. AE's own skills block from 0 (Meteor Strike `0 1000`).
- `[VERIFIED]` source (2026-12-08): AE fires a spell's `castspell` modifier trigger on activation, but takes its mana at
  the cast point (`UsePoints` in the skill's `Update`). Anything the trigger removes is gone before the cost is
  paid. Elements: `DamageInfo` keeps each element apart, and `PlayerBase.as` multiplies each by the player's
  `<Element>DamageMul`. Monsters subtract `res-<element>` (`CompositeActorProperties.as`), which no stock AE monster
  sets. The player's own `Resistance*` stats are never read when the player takes damage.
- `[VERIFIED]` source (2026-12-08): `tag has X` / `tag hasnt X` in a conditional is `CondActorTags`
  (`Utils/Conditional.as`), which tests the target unit's own `tags`/`tag` param (`TagList.as`). Of AE's 333
  monster units 100 carry any tag; none carries `beast`, `boss`, `superior` or `enemy`, and only two Shaftlocke
  crawlers carry `undead`. So a ported skill gated on `tag has enemy` never fires against AE monsters, and one guarded
  by `tag hasnt boss` fires on AE's bosses. `buff has tag X` (`CondCheckBuffTag`) reads buff tags and works. A
  class-less dict in an `effects` list is a gate (`EffectListMod`): `only-actors`, then its conditionals, stop the
  rest of the list. Buffs' `receive-crit-chance` is read (`ActorBuffDef.as`). Record: `docs/discovery/hw2-classes.md`
  (the upgrade audit); BOOT-CHECKLIST #189.
- `[VERIFIED]` source (2026-12-09): an `ActorBuffStackDef` (`Behaviors/Actors/ActorBuff.as`) reads its `timer` dict only
  when present, so a stack with no `timer` never runs out on its own; `lose-effects` run when it's lost. A player's
  health regen is `HealthRegen` (class `base-health-regen`, 0 for every stock class), raised by `Modifiers::AttribAdd`
  `health-regen` (a `vec2`, lerped by a stack's intensity) or set by `AttribSet` (the priest's passive, 0.2–1.0).
  Record: `docs/discovery/hw2-classes.md` (the Fire build); BOOT-CHECKLIST #190.
- `[VERIFIED]` source (2026-12-10): AE never takes poison damage off health. `CompositeActorBehavior.Damage` and
  `Player.as` subtract physical, fire, ice, lightning and pure only. AE's poisons are buffs (`tweak/buffs/buffs.sval`
  `Warlock_poison`: 2.5 s, `Damage physical` every 500 ms, tag `poison`); re-applying the same buff def refreshes it
  (`ActorBuffList.Add`), and a buff `category` keeps the highest `category-level`. A skill's `modifiers` array of
  arrays is slots, each taken from the first layered level that sets it (`Modifiers.as` `LoadIModifiers`).
  `Modifiers::Aura` and `CompositeActorAuraSkill` skip the caster. `Skills::Charge` with `stop-on-hit` false hits
  each unit once and runs `finish-effects` at the end. Record: `docs/discovery/hw2-classes.md` (second play);
  BOOT-CHECKLIST #194.
- `[VERIFIED]` play + log (2026-12-11): a skill whose root has an empty `<array name="modifiers"></array>` while a
  talent level has nested `modifiers` lists throws `Index out of bounds` in `LoadIModifiers` (`Modifiers.as:533`)
  when the shop loads it; `LoadSkills` aborts and the player is never built (invisible, `RefreshScene` null
  pointers, the shop freezing). Never emit an empty `modifiers` list in a skill.
- `[VERIFIED]` source (2026-12-11): `Modifiers::TriggerEffect` applies its effects to the enemy unless
  `target-self` is true (`TriggerEffect.as:54`, default false); a self heal or self buff needs it, as
  `warlock_kill_heal.sval` sets it. Enemies aggro at `aggro-range` × the player's `TargetedRangeMul`
  (`CompositeActorBehavior.as:870`; `Modifiers::PlayerTargetedRange` lowers it). Record:
  `docs/discovery/hw2-classes.md` (sixth play); BOOT-CHECKLIST #195.
- `[EMITTED]` (2026-12-23) Eleven more HW2 rooms as lobbies (`custom/hw2/lobbyInteriors.ts`, `lobbyOutdoors.ts`). HW2's
  doors (`behavior class="Door"`, `doodads/doors/`) swing open for whoever walks into them, so a room must be closed
  with every door gone (`withDoorsOpen`, tests/closure.ts). A boss arena's set pieces are doodads kept under
  `actors/bosses/<x>/level/`. BOOT-CHECKLIST #204, #205.
- `[VERIFIED]` source (2026-12-23): HW2 and AE both have unit files with a space in their names (`doodads/generic/ruins
  entrance_ne.unit`, AE's `doodads/doors/demon_barrier_v_cap_u .unit`). A scan for paths must not end one at a space
  (`customAssetPaths`, generator/index.ts).
- `[VERIFIED]` source (2026-12-23): a pickup applies on contact, once, then hides and is destroyed on its next update
  (`Behaviors/Objects/Pickup.as`). `GiveGold` and `GiveUpgrade` always apply, and neither is capped; gold starts a new
  game at 0. Every pickup adds one to the statistic `pickups-collected`, shown on the player menu's Statistics page.
  `[VERIFIED]` play (2026-12-23): heaps on one pixel are all picked up. 10 000 diamonds in one room (the app's most)
  crashed the game partway, with no dump and no log line; the user keeps the limit. BOOT-CHECKLIST #203.
- `[VERIFIED]` play + log (2026-12-23): a relative path in a carried unit (`./clear.png`) is looked for only under the
  scenario's prefix, even when AE has the same file at its own path: "Couldn't find texture hw2/doodads/ledges/___water/
  clear.png", an error box and no level (Wayne's hideout). So a texture both games share can stay AE's only while every
  carried file names it in full (copyPlan.ts `sameInAe`). `%replace` macros belong to the unit being loaded and its
  includes, never to the units it names. `tests/unitLoads.ts` reads a carried unit as the game does and lists what it
  wouldn't find; every HW2 copy test runs it.
- `[VERIFIED]` play (2026-12-23): the Black Tear Altar lobby works (`dungeon_11290003`).
- `[EMITTED]` (2026-12-23): HW2 names some units through a template argument (`%defblock SkillThrowingKnives TYPE` …
  `throwing_knife_%%TYPE%%.unit`, used as `%block SkillThrowingKnives poison`, often in another include). The copier
  didn't follow those, so Dace Arden's skull bombs and the thief bandits' throwing knives never shipped and the attacks
  did nothing. It does now (`namesOf`, copyPlan.ts), with HW2's damage: the user asked for both. BOOT-CHECKLIST #207.
- `[VERIFIED]` play (2026-12-23): nine of the eleven new HW2 rooms passed as built (`dungeon_11290003`,
  `dungeon_11290004`). The other two had to change. In Wayne's hideout a diamond lay in a rock: a unit's `<scenes default="1 2 3">`
  lists looks taken at random, and `scripts/lib/aeunit.mjs` read the rock as its shadow scene, with no collider, so the
  closure check called it open ground. It now reads the first look listed. In Aventurine two oaks hid five vendors: a unit
  standing lower on the screen draws over what's behind it, so no stall goes behind a tree (tests/hw2Lobbies.test.ts).
- `[VERIFIED]` log + source (2026-12-23): Dace Arden's three log warnings (`dungeon_11290006`) don't touch her fight.
  (1) "'cooldown' needs to be int" (BlinkStrikeSkill.as:62): AE wants one number where HW2's `SkillEtherealBlinkStrike`
  gives a range. She uses it only in `state_ethereal`, which needs a flag her HW2 arena sets, so never in ours.
  (2) "Null pointer access" (ConstantSoundSkill.as:77): her charge loop (`dace_charge_loop`) gets no sound instance. Each
  failure still counts in `g_numConstSoundsPlaying`, so it stops after five, and with that count at 5 no other
  `ConstantSoundSkill` starts a loop. (3) "Couldn't find class 'Projectile::AttachedLoopingSound'": an HW2-only projectile
  part, so her skulls fly without their hum. Not fixed.

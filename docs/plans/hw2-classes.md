# Load custom → Hammerwatch 2 classes as build variants

## Status (2026-11-30)

Steps 0–5 are built (2026-11-30). The wizard spike is CONFIRMED in game (checklist #180–#182). The 20 builds are settled (step 6), and every class's four builds are installed for play (`dungeon_11300101`–`105`, checklist #183–#187). Two changes from the shape below: each build starts at HW2's level-1 body, attributes counted in, and has its own copy of its AE twin's misc skills. Because of those copies, the Players tab keeps the stock shared-skill filter (step 5's last point no longer applies). The wizard's Grimoire is in no build: it casts the equipped grimoire item's spell, and AE classes equip nothing. Next: the play, then step 7.

## Context

Class mods now work: a scenario can carry a whole class, AE offers it with no mod enabled, and the Players tab
edits it (`docs/plans/class-mods.md`). The user wants HW2's player classes the same way, with **variants of each
class by build**, since HW2 classes have many more skills than AE can bind.

What HW2 has (`unpacked_assets_137/players/`): 5 classes (paladin, ranger, rogue, wizard, warlock). Each has
16 skills (a dash, 3 starting skills, then 4 each at Adept, Expert and Master), and each skill has 2–4
modifier-skills (talents). Some talents exclude each other through `blocked-by-skills`, e.g.
`wiz_master_elementalist_fire|ice|lightning`. AE runs on the same engine, and all 8 skill script classes HW2's
players use exist in AE (6 byte-identical). What doesn't carry over:
- **Weapons.** HW2 damage is a multiplier of the equipped weapon (`PlayerDamage mul-bind`). AE classes have no
  weapon, so ported damage would be ~0.
- **Stamina.** AE removed it: `PointCost` is ivec2, and `stamina-cost` is ignored.
- **Progression.** HW2 uses skill points, tiers and exclusive talents. AE sells skills for gold and
  `blocked-by-skills` is never enforced.
- **Key binding.** AE binds only 4 actives (attack + Skill 1–3), in owned-skill order.
- **Text.** HW2's `.skills.*` text keys and array-form `description-params` don't work in AE.
- **Scripts.** About 15 helper script classes are missing in AE: ChainAction, PerformFloatingAction/FloatingAction,
  some `Modifiers::*` and `Projectile::*`, CompositeActorUtilitySkill, RangedFollowerMovement and others.
- **Files.** About 200 class paths, plus `tweak/buffs/*_<class>.sval` and `stacks_*`, exist only in HW2.

## Decisions (asked 2026-11-30)

- **Build classes.** Each variant is its own class under Custom classes, picked in game, e.g. "HW2 Wizard — Frost".
  It has AE's shape: an attack, 3 actives and 2 passives, plus AE's misc and shared skills. Its HW2 talents are
  sold in the shop as modifiers. Where talents exclude each other, the variant fixes the choice and the other side
  is dropped.
- **Flat damage.** HW2 multiplier × the class's HW2 starting weapon damage, rewritten as AE's `Damage` with a
  `physical-bind`/`magical-bind`, then tuned against AE's matching class. It is editable in the Players tab, and
  the HW2 player presets scale it.
- **Stamina:** costs are dropped and cooldowns carry the limit, lengthened where a dash would spam.
- **All five classes.** Wizard is the spike and pilot, then Ranger, Paladin, Rogue and Warlock.

## Shape

- **One synthetic class mod per HW2 class**, origin `'hw2'`, id `hw2-wizard` and so on. It is listed in Load
  custom's Class mods section only while HW2 is loaded, ticked like a workshop mod, and carries all of that
  class's variants.
- **Ids:**
  - classes: `hw2_wizard_frost`
  - keys: `player.class.hw2-wizard~hw2_wizard_frost.base-health`
  - skill files: `hw2/players/wizard/skills/<variant>/<skill>.sval`
  - class file: `players/classes_hw2_wizard.sval` (it must sit at the root)
- **The translation is pure and lives in the generator**, `src/generator/custom/hw2/classes/`. It takes HW2 text
  and returns AE text, so it can be tested without disk access:
  - `variants.ts`: plain data per variant (id, label, HW2 class, attack, actives, passives, element, which
    exclusive talents it keeps, the reference weapon damage);
  - `translate.ts`: turns a HW2 skill `.sval` into AE's:
    - drops `stamina-*`;
    - rewrites `PlayerDamage mul-bind` to flat `Damage` binds;
    - maps `tier`/`skill-cost` to `category`/`cost`/`lvl` on the skill and on every modifier and upgrade;
    - turns array-form `description-params` into AE's dict form, and `.skills.*` keys into the literal HW2
      English text;
    - drops the talents a variant excludes;
  - `classFile.ts`: writes `classes_hw2_<x>.sval` and `colors_hw2_<x>.sval`, with the HW2 body as AE base stats
    and the skill list in AE's order (attack, actives, passives, AE misc, AE shared).
  - **Wizard element:** a variant fixes it. `Projectile::PlayerWizardVisual` is replaced by that element's scene
    and buffs, since there is no weapon to choose it.
- **Main process** (`src/main/custom/hw2/classes.ts`):
  1. Reads the HW2 skill files and runs the translator.
  2. Builds a map-backed `BinSource` (the `BinSource` interface in `src/main/custom/binSource.ts`).
  3. Passes it to the existing `snapshotClassMod` (`classMods/snapshot.ts`).
  4. The version is a hash of the HW2 source files plus a translator version, so the snapshot is deterministic.
- **One HW2 copy plan per install.** A carried HW2 class mod contributes roots (its unit, translated skills,
  projectiles, buffs and stacks) to the same `hw2CopyPlan` that the bosses and monsters use, so it shares one
  `scripts/Hw2Compat.as` and one `hw2/sounds/sounds.sbnk`. `classModFiles` skips origin `'hw2'`, and
  `customFiles` adds those roots instead. This avoids the `Hw2Compat.as` collision that `withClassModFiles`
  would otherwise resolve by dropping the mod's copy.
- **HW2 player presets** use the HW2 class's own body from `HW2_CLASSES` (`players/presets.ts`) instead of
  `hw2Multipliers`' ratio.

## Steps (each passes `npm run typecheck && npm test`, one commit each)

0. **Spike (wizard).** `scripts/dev/hw2-class-spikes.ts` hand-assembles one variant through a prototype
   translator: Arcane Bolt (ice), Frost Nova, Arc Lightning, Phase Shift, plus 2 passives. It installs
   `dungeon_1130xxxx` and adds checklist entries plus `docs/discovery/hw2-classes.md`. Questions for the user to
   answer in game:
   - S1: is the class offered, and do its sprites draw?
   - S2: do bolts and nova deal flat damage, and does the ice slow land?
   - S3: does Arc Lightning's `ChainAction` compile, and does it chain?
   - S4: does Phase Shift (HW2 `Charge` with the `buff` parameter AE dropped) work?
   - S5: do shop-bought talents and the 2 passives apply?
   - S6: do the HW2 sounds play?

   **Wait for the play before step 1.**
1. **Copier.** In `copyPlan.ts`, collect script classes from `.sval` files too, not only `.unit`/`.inc`, including
   nested action, effect and modifier classes. Add the script patches the spike needed to
   `hw2/scriptPatches.ts`.
2. **Translator plus tests.** `translate.ts`, `classFile.ts`, wizard `variants.ts`. Tests read real HW2 files and
   skip without HW2 (`tests/hw2Install.ts`):
   - no `stamina-` key is left;
   - no `PlayerDamage` is left;
   - every skill, modifier and upgrade has `category`/`cost`/`lvl`;
   - excluded talents are gone;
   - output is byte-identical across runs.
3. **Generator side.** Add `'hw2'` to the origin union (`players/mods.ts`, `classMods/detect.ts`,
   `shared/ipc.ts`). Validation:
   - an error if an HW2 class mod is carried without HW2 loaded;
   - keep the existing id-collision rule (the `hw2_` ids avoid AE's `wizard`).
4. **Main side.**
   - the synthetic mod source;
   - listed by `classModsState` only when HW2 is loaded;
   - `signature()` uses the HW2 install's `assets.bin` stat;
   - install and export merge its roots into the HW2 copy plan;
   - a test that every path a carried HW2 class names exists in the plan or in AE (invariant 6's spirit).
5. **UI and presets.** The dialog shows origin "Hammerwatch 2". HW2 presets use the real HW2 bodies. The Players
   tab's per-class "own skills" filter reads `data.sharedPaths`, not the stock `SHARED_SKILL_PATHS`
   (`PlayerForm.tsx:221`).
6. **Wizard variants complete**, then **Ranger**, **Paladin**, **Rogue** and **Warlock**: one commit and one spike
   scenario each. The builds, settled with the user after the wizard spike (2026-11-30): Skill 1 is the class's
   HW2 dash in every build. Each class gets one more build for the actives the others leave out, so every HW2
   active is in some build. A skill may appear in several builds.

   | Class (dash) | Build: Attack → Skill 2, Skill 3 · passives |
   |---|---|
   | **Wizard** (Phase Shift) | Fire: Bolt → Meteor, Wall · Incanter's Flow, Elementalist (fire) |
   | | Frost: Bolt → Frost Nova, Barrier · Elementalist (ice), Elemental Ward |
   | | Storm: Bolt → Arc Lightning, Haste · Elementalist (lightning), Arcanist |
   | | Arcanist: Bolt → Duplicate, Grimoire · Arcane Intellect, Time |
   | **Ranger** (Dodge Roll) | Beastmaster: Sword → Wolf, Wolf Pack · Hunter, Nature's Blessing |
   | | Marksman: Bow → Enchanted Arrows, Rain of Arrows · Marksman, Barkskin |
   | | Wildwarden: Bow → Entangle, Wind Weaver · Growth, Forces of Nature |
   | | Stalker: Sword → On the Prowl, Entangle · Hunter, Barkskin |
   | **Paladin** (Shield Charge) | Crusader: Mace → Hammer, Judgement · Crusader, Towering Strength |
   | | Guardian: Mace → Lay on Hands, Battle Banner · Guardian Angel, Shining Knight |
   | | Zealot: Mace → Zealous Onslaught, Pillars · Inner Flame, Lawbringer |
   | | Bulwark: Mace → Shield, Champion · Guardian Angel, Towering Strength |
   | **Rogue** (Lunge) | Assassin: Daggers → Shadow Step, Mortal Strike · Assassin, Sneak Attack |
   | | Saboteur: Knives → Grenade, Trap · Poisoner, Evasion |
   | | Bladedancer: Daggers → Flurry, Whirling Death · Slice and Dice, Arcane Trickster |
   | | Shade: Daggers → Smoke Cloud, Throwing Knives · Evasion, Sneak Attack |
   | **Warlock** (Warlock Dash) | Demonologist: Dagger → Summon Fiends, Possession · Dark Pact, Demonic Resolve |
   | | Reaper: Dagger → Soul Vortex, Ritual · Soul Harvester, Transmutation |
   | | Shadow: Dagger → Claws, Shadow Tendrils · Malevolent, Aura |
   | | Hexer: Dagger → Orb of Souls, Demon's Tail · Malevolent, Dark Pact |
7. **Docs.** `docs/plans/hw2-classes.md`, CLAUDE.md (the `custom/hw2/classes/` line), the discovery log, and a
   checklist entry for one app-generated campaign carrying all five.

## Risks

- **Projectile modifiers.** `Projectile::*` modifiers live in HW2's `NewProjectile.as`, which differs from AE's
  by 614 lines. Cutting single declarations into `Hw2Compat.as` may not compile. The fallback is a per-skill file
  patch that drops the modifier, recorded per variant.
- **Script errors are global.** One compile error stops every script, so each class's spike must load cleanly
  before the next class.
- **Summons** (wolves, fiends, duplicate) need `CompositeActorUtilitySkill`/`RangedFollowerMovement`. If they
  fail, those variants swap in another active.

## Verification

- The gate, plus `HWAE_PACK=1 npm test -- tests/packer.test.ts` from the user's terminal.
- Unit tests for the translator on real HW2 files. A snapshot determinism test: two builds give the same
  `classModVersion`.
- A path-closure test for each carried HW2 class.
- In game: the spike scenarios through `docs/BOOT-CHECKLIST.md`, then one app-generated campaign with every
  variant ticked.

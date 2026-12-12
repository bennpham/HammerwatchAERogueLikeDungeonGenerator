# Hammerwatch 2 classes as AE classes: what only the game can answer

HW2's five player classes are ported into AE as class mods. Each class becomes four build variants ("HW2 Wizard -
Frost"), 20 in all. The translation (`src/generator/custom/hw2/classes/`) rewrites HW2's skill files for AE.

This is the second attempt. PR #25 (closed, branch `hw2-classes`) proved the plumbing in game, but its numbers were
HW2's level-1 values, so many skills felt useless in AE. This retry keeps the plumbing and replaces the number layer.
Each HW2 skill takes its numbers from a named AE skill in the same role. The table (`docs/plans/hw2-classes-balance.md`,
approved 2026-12-08) is encoded in `table.ts`. The shop is AE-shaped (`shop.ts`), and each build has selection-screen
text (`text.ts`).

Report each question below as `CONFIRMED` or `BROKEN: what happened`, with the relevant lines of
`<AE>/HW1A.exe.log`.

## Spike scenarios

`node scripts/run-ts.mjs scripts/dev/hw2-class-spikes.ts` installs them; `--remove` takes them out. Each starts
with 100 000 gold. Play them with HW2 not running and no class mod ticked.

| Scenario | Builds |
|---|---|
| `dungeon_11300101` | wizard: Fire, Frost, Storm, Arcanist |
| `dungeon_11300102` | ranger: Beastmaster, Marksman, Wildwarden, Stalker |
| `dungeon_11300103` | paladin: Crusader, Guardian, Zealot, Bulwark |
| `dungeon_11300104` | rogue: Assassin, Saboteur, Bladedancer, Shade |
| `dungeon_11300105` | warlock: Demonologist, Reaper, Shadow, Hexer |
| `dungeon_11300106` | all 20 at once. AE logs every compile error of a scenario together, so play this one first. |

Reinstalled 2026-12-08 at translation `4`, then `5`, `6` and `7` (the fixes below).

## Carried over from PR #25 (confirmed in play, 2026-11-30 to 2026-12-01)

The retry hasn't changed the plumbing these results rest on: the copy, the scripts, the summons and the shop's
shape.

- **Offered and drawn:** the classes show at character selection and draw HW2's sheets.
- **Scripts compile** after these patches:
  - **`FloatingAction::Get`:** HW2's `SValueObjects.mas` generates it, AE's doesn't. `scriptPlan.ts` now
    generates it into `Hw2Compat.as`.
  - **`RangedFollowerMovement`:** it used `m_respawnPos`, which AE lacks. Patched.
  - **`DangerAreaRitualBehavior`:** it used `m_weaponInfo`, which AE lacks. Patched.
- **All 20 builds load:** `dungeon_11300106` loaded with every build: "Works now, all 20 builds show up".
- **Damage, chains, dash and sound:** bolts hurt, Arc Lightning chains, Phase Shift dashes, and the sounds play.
- **The shop:** it sold every skill, rank and talent.
- **Summons fight for you.**
- **Paladin block:** HW2's flat-25 ShieldBlock was "worthless": it blocked ranged hits but not melee. Every
  paladin build now owns AE's own `pal_shield` (the user, 2026-12-01).
- **What was wrong:** the numbers. Skills dealt HW2's level-1 values (a weapon multiplier × HW2's starting weapon),
  summons had HW2's health, and Battle Banner gave +10%, which "did nothing". That is why this retry exists.
- **Never reported:** whether colours dye the sheets.

## What changed in the retry

- **Removed, since AE doesn't support them:**
  - attributes: `StatAdd` and `ConvertStat` on str/dex/int;
  - elemental resistance and its penetration;
  - stamina.
- **Build swaps:** where a skill is left empty by the removals, another takes its place (`variants.ts`).
- **Numbers:** every number site in a build's skills, units, buffs and actions is named by the twin table, or
  marked `keep` with a reason. A test fails on any site that is neither.
- **Bodies:** each build's health, mana and regen are its AE twin's.
- **The shop:**
  - Skill 2 and Skill 3 sell at their twin's price.
  - Each skill's HW2 ranks sell as one talent, "Name II…", in the twin's damage-upgrade levels and prices.
  - HW2's talents sell on AE's talent prices by column level: 500 / 1,200 / 2,000 / 3,000 / 4,000.
- **Selection screen:** each build has a `desc`. Each of its first six skills has an `alt-name` (the HW2 name) and
  an `alt-description` (a line with AE's numbers). PR #25 wrote neither, so the screen was blank.

## Questions

- **R1 (all 20 load):** does `dungeon_11300106` show all 20 builds, with no script compile error in the log?
  (checklist #187)
- **R2 (selection screen, #184):**
  - Does each build show its one-line description?
  - Does hovering each of its first six skills show the HW2 name and a line with numbers?
- **R3 (the shop, #184):**
  - Do the skills sell at AE-like prices: Meteor off3 2,200, and Arcane Bolt's ranks at off1–5, 650 to 6,000?
  - Do passives' and buffs' ranks sell a column level above where they're bought?
- **R4 (against the twins):** at the same gold, does each class's attack and main skills feel like its AE twin
  class's? For example, Arcane Bolt against Fireball, the wolf against the Gargoyle, and Battle Banner's +25/35/50%.
  The user's open concern (2026-12-08): some HW2 twins may come out weaker than AE's and need scaling. (#185)
- **R5 (paladin block):** does every paladin build block from the front with AE's own shield, and does buying
  its arcs widen it? (#186)

## Results

### First play, `dungeon_11300106` (2026-12-08): BROKEN → fixed

- **What happened:** the user cast Pillars of Justice (Zealot) and was frozen: no turning, no attack, no pillar. ("I'm
  legit frozen", not stuck in a wall.)
- **The log** (`HW1A.exe.log`, 19:32:58) repeated, once a frame:

  ```
  ERR  : Script exception: Null pointer access
         scripts/Behaviors/Actors/Player/PlayerTargetingHelper.as (line 177, column 5)
  ```
- **The cause [VERIFIED by reading AE's scripts]:**
  - A skill that aims at a spot (`TargetingMode::TargetAOE`, HW2's `Skills::PlayerSkillPosition`) makes AE draw
    a target with `PlayEffect("temp/myran/target_aoe.effect")`. The hold-to-charge mode uses
    `temp/myran/target_dir.effect` the same way.
  - That is a dev path, and neither game ships it. The effect comes back with no script behaviour, line 177 sets
    `m_looping` on null, and the throw stops the update before the skill can fire or be cancelled.
  - No AE skill aims that way, so AE never hits it. HW2's own copy of the script names
    `effects/player/target_aoe.effect`, which HW2 ships.
  - The skills it hits: Meteor (Fire), Lay on Hands (Guardian, Bulwark), Entangle (Wildwarden, Stalker), and
    Pillars of Justice (Zealot).
- **The fix:** every HW2 class mod ships HW2's `target_aoe.effect` and `target_dir.effect` at AE's
  `temp/myran/` paths, with their `targeting.png` carried under `hw2/` (`build.ts` `AE_TARGET_EFFECTS`).
  Reinstalled; retest (#188).
- **Also asked:** "why is pillar of light so close range?" Its 180 range and 24 radius are HW2's, which the twin
  table never changed. To settle after the retest.

### Second play (2026-12-08): the cast cancelled → fixed

- **What happened:** with the ring fixed, Meteor aimed, but "when I left mouse button for primary attack it primary
  attacks and cancels my meteor". (The user had the 90 mana.)
- **The cause [VERIFIED by reading AE's scripts and both games' skill files]:**
  - The click starts the cast. The meteor falls at its cast point, 330 ms in.
  - HW2's Meteor blocks the player's other skills only from 200 to 450 ms. A left click in the first 200 ms fires
    the primary attack, and AE's `CancelOther` then deactivates every other skill mid-cast: the meteor never falls
    and no mana is spent.
  - AE's own skills block from 0: Meteor Strike `0 1000` with its cast point at 100, Fire Nova `0 240`.
- **The fix:** every HW2 skill's `blocking` window now starts at 0 and lasts at least to its cast point
  (`translate.ts` `blockFromCastStart`). Meteor's becomes `0 450`. Translation 6, reinstalled; retest (#188).

### Third play (2026-12-08): Meteor lands; Phase Shift's discount lost → fixed

- **Meteor works** now that its cast can't be clicked away.
- **What happened next:** dash, then Meteor at Mana Surge's discount (47 mana). The cost went back to 63 and the cast
  was cancelled.
- **The cause [VERIFIED by reading both games' files]:**
  - Mana Surge (`wiz_phase_cast`) gives a discount stack, `phase_shift_spell`. Its `castspell` trigger adds
    `phase_shift_spell_cd`, whose 100 ms timer then takes the discount away.
  - AE fires `castspell` on the click, but takes the mana at the cast point: 330 ms in for Meteor. The discount was
    gone 230 ms before the cost was paid.
- **The fix:** that timer is held past the class's longest cast point plus 100 ms (`build.ts`
  `SPENT_AFTER_CAST`). No other HW2 stack spends itself this way. Translation 7, reinstalled (#188).
- **Elements in AE (the user asked whether the elemental skills do anything) [VERIFIED by reading AE's scripts]:**
  - AE's hits carry each element apart (`DamageInfo`).
  - A player's per-element multipliers apply to what the player deals (`PlayerBase.as`: fire × `FireDamageMul`),
    so Master Elementalist's +25% to its element works.
  - Monsters resist by element (`CompositeActorBehavior.as`, `res-fire`…), but no stock AE monster sets a
    resistance, so against AE's monsters an element hits like physical damage, minus armor.
  - The player's own resistances are summed but never applied to the damage the player takes. Dropping them, and
    the penetration skills, was right.

### The upgrade audit (2026-12-08): what the shop sold for nothing → fixed

The user: "Its pointless having them in the shop and having people waste money on upgrades that adds no value".
`scripts/dev/hw2-class-upgrades.ts` lists every upgrade the 20 builds sell (138), the script classes each uses, and
the keys its classes never read in AE.

- **What works [VERIFIED by reading AE's scripts]:** elements (above), HW2's status effects (they are AE
  `ActorBuffDef` keys: disarm, silence, lock-movement, armor-mul…; monsters honour disarm and silence,
  `CompositeActorSkill.as`), and `buff has tag` conditions (`g_actorBuffTags`).
- **What didn't: actor tags.** `tag has X` (`CondActorTags`) reads the target unit's own `tags`. Of AE's 333 monster
  units, 100 carry any; none carries `beast`, `boss`, `superior` or `enemy`, and only two Shaftlocke crawlers carry
  `undead`.
  - **Not sold any more** (`variants.ts` `HW2_DEAD_TALENTS`): Beastslayer and Big Game Hunter (the ranger's
    Hunter), Dauntless (Crusader), Turn Undead (Lay on Hands), and Executioner (Assassin: its `tag hasnt boss` guard
    holds on every AE monster, so it would have executed AE's bosses at 35%). 133 upgrades are sold now. Hunter
    itself stays: its Marked raises the target's chance to take a crit (`receive-crit-chance`, which AE's
    `ActorBuffDef` reads).
  - **Fixed** (`translate.ts` `fixActorTags`): Slice and Dice's stacks (Bladedancer) and Soul Conduit's souls
    (Reaper's Soul Harvester) were gated on `tag has enemy` and never came. Their hits reach only enemies, so the
    gate keeps only `only-actors`. Coordinated Attack II and III (Beastmaster) read `wolf_coordinated` as an actor
    tag where rank I reads it as the buff tag it is; they read it as rank I does.
- **Shop text:** Hammer of Devotion, Seeking Souls and Shadow Step showed a bare `.skills…` key (HW2's English file
  lacks theirs); they have a literal line now (`text.ts` `HW2_MISSING_DESCS`). Translation 8, reinstalled (#189).

### The Fire build held to fire (2026-12-09)

The user, from the shop: Comet "converts the meteor into an ice meteor" in a Fire build, Alleviating Rhythm's regen is
"weak as shit" for its price, and Elemental Flux turned the wizard ice.

- **Incanter's Cadence pays per spell cast** (Meteor, Wall of Flames; Arcane Bolt is an attack and never counts, even
  costing mana). On the twin's mana (75, regen 1.6; Meteor 90, Wall 35) that is one cast every 15–20 s, and a stack
  drops every 3 s: about 0.05–0.1 health a second from Alleviating Rhythm in play. Weaver of Time is no better here:
  Meteor's cooldown is AE's 1 s, so mana, not cooldown, limits it. Health in AE comes from the combo shop, which every
  HW2 build carries (AE's wizard reaches combo through Fire Shield).
- **Elemental Flux** cycled fire → ice → lightning, 8 s each, with a glow, boosting only the element of the moment: a
  Fire build gained nothing two thirds of the time.
- **Now:** Arcanist (it works on Arcane Bolt) takes Incanter's Cadence's place; Comet isn't sold; Flux holds fire
  (`flux.ts`): a copy of HW2's fire stack with no timer and nothing on losing it, in a file of its own
  (`tweak/buffs/stacks_wizard_locked.sval`), so the Frost and Storm builds still cycle. AE keeps a stack with no
  `timer` until it's taken (`ActorBuffStackDef`). Fire Ascendency sells rank I only (its ranks lengthened fire's
  turn). Translation 9, reinstalled (#190).

### The build review (2026-12-10)

Every build's passives and talents checked for the Fire build's problem. The user's question first: do HW2 presets
fix the mana? They raise a mod class's mana (`players/presets.ts` `hw2Multipliers`): a rogue build's 40 mana and
1.0/s is about 95 and 2.0/s at HW2 level 10, 166 and 3.8/s at 25, 285 and 6.8/s at 50; skill costs stay. But a
mana-spent passive procs at the regen rate, whatever the pool: Arcane Trickster (6 s per 50 mana) is up about 12% of
the time on AE's numbers and ~85% at level 50. The Saboteur's Throwing Knives, its attack, cost no mana and feed
none of them. The user: "Swap them all".

- **Pays per spell cast or mana spent, swapped:** Weaver of Time (Frost → Arcanist; Arcanist → Elemental Flux),
  Wicked Sprouts (Beastmaster → Barkskin; Wildwarden → Hunter), Inner Flame (Zealot → Crusader), Arcane Trickster
  (Bladedancer → Assassin), Malevolent Casting (Shadow → Dark Pact; Hexer → Demonic Resolve).
- **Boosts an element the build doesn't deal:** Nature's Scorn, +ice and lightning in the physical-and-poison
  Wildwarden → Archer's Concentration (it boosts Bow Shot). Every Elemental Flux holds its build's element: Frost
  ice, Storm lightning, Arcanist fire (its bolts and Wall of Flames), with the held stacks in one class file.
- **For a skill the build lacks:** Wind Slash (Sword Slash; Wildwarden fires Bow Shot) isn't sold; Searing Knives
  (Throwing Knives) left with Arcane Trickster.
- Poisoner stays in the Saboteur: Coated Blades adds poison to its attacks. 115 upgrades are sold now. Translation 10,
  reinstalled (#191).

### Numbers in the shop text (2026-12-10)

The user: "Numbers on every talent". HW2 writes a skill's or talent's numbers as `description-params` lines ("Chance:
25% | 50% | 75%"), which AE doesn't read, so the copy had dropped them. They're back, after each level's description,
for the level it sells (`numbers.ts`), in AE's numbers:

- **Each line is tied to the setting it shows** over HW2's levels: a bind, `cooldown` or `mana-cost`, read as HW2
  wrote it (as is, milliseconds as seconds, a fraction or a multiplier as a percentage, or twice/three times a plain
  number). A matched line prints the translated setting; a damage the build split by element (`dagger-dmg` and
  `dagger-dmg__poison`) prints summed. A line tied to nothing keeps HW2's text: in the 20 builds these are durations,
  counts, tick rates and percentages the table doesn't touch. Stamina and damage-per-level lines go; a weapon
  multiple or damage per attribute prints as the flat damage the table made it.
- **Set by hand** (`text.ts` `HW2_TALENT_NUMBERS`): the lines whose number a unit or buff holds (table constants):
  Wall of Flames, the duplicate's bolts, the grenade, the trap and its toxic cloud, the bolas, Phantasmal Strike, the
  shadow-step regen, the entangle heal, Battle Banner, Guilt, the fiends and hellfire.
- **Found doing it:**
  - **Phantasmal Strike's rays dealt 0.** Their HW2 damage is pure per point of intelligence; the table zeroed it as
    if it were per player level. Now intelligence 10 × 1 × R = 3 a ray (`table.ts`).
  - **Meteor hits for 360 at rank I, not the plan's 180.** Its bind is dealt twice, as physical and as fire
    (`meteor.unit`), so the table's 180 is 360 in play (480/600 at ranks II/III). Not changed: the user's call.
  - **A talent with its own cooldown replaces the skill's.** HW2 wrote it as an addition ("+8s" on a 16 s Barrier is
    24 s), so the table's lower skill cooldowns don't reach it: Flash Freeze puts Frost Nova at 6 s (table: none),
    Concussion Grenade the grenade at 6 s (0.1 s), Channel Lightning Arc Lightning at 6 s (0.5 s), Pulsing Light
    Pillar of Light at 20 s (1 s), Shackles Judgement at 6 s (1 s), Disarming Strikes Flurry of Blades at 5 s (1 s),
    Hammer of Devotion the hammer at 2 s (0.5 s), Mantle of Darkness Shadow Tendrils at 24 s (9 s). The shop now
    shows the whole cooldown. Not changed: the user's call. [UNVERIFIED in play: #192]
- Translation 11, reinstalled (#192).

### Play notes, all 20 builds (2026-12-10)

The user played every build. Fine as they were: Fire, Guardian, Bulwark, Beastmaster, Marksman (Enchanted Arrow),
Wildwarden, Stalker, Saboteur and Reaper. The rest had skills that did nothing in AE:

- **Haste ended at once (Storm).** Its stack ends when `stamina lt 0.05`; AE has no stamina, so it always was.
  `translate.ts` `dropStaminaGated` drops every effect gated on stamina. Its shop text and three others' spoke of
  stamina (Shining Knight's grace, Bow Shot's overdraw, Dark Pact): `text.ts` `HW2_AE_DESCS` rewrites them.
- **The tornado vanished (Bladedancer), Zealous Onslaught shone in place (Zealot).** AE's channelling skill pays
  `mana-cost` at every tick and stops when it can't; the table had set a whole cast's 30 a tick. A channel's cost is
  per tick now: Whirling Death 3 (250 ms), Zealous Onslaught 2 (200 ms).
- **Crusader's stacks added nothing.** AE's `Modifiers::Damage` reads `mul` as a float ("'mul' needs to be float");
  HW2's is a vector by stacks. AE does scale a stack's own buff `dmg-mul` by its stacks: each level gets its own copy
  of the stack holding HW2's vector (`redesign.ts`, `stacks_paladin_crusader.sval`).
- **Natural Mending healed nothing (Marksman).** "+100% health regeneration" multiplies AE's, which is 0 for every
  class. Flat now: 2/3/4 health a second (`translate.ts` `flatRegen`; the smoke's revitalising too).
- **Shadow Tendrils dealt nothing (Shadow, Hexer); the Fumes smoke poisoned for 0 (Shade).** Both read their damage
  from a bind when they hit, long after the cast: AE runs a stack's effects with no skill behind them, and a danger
  area found no number either. Baked like the summons (`summons.ts`): the tendril stack and its units get a copy per
  level, and the smoke (one level now; its ranks only lengthened it, and a rank would take the poison away) a cloud
  per Toxic Fumes level, poison 5/8/12. Tendrils' flames talent isn't sold. (That still dealt 0: AE ignores poison
  damage. See the second play below.)
- **The log's "Couldn't find class `Projectile::TimeToLive`"** (and `Retargeter`, `DirectionSteering`,
  `AttachedLoopingSound`): HW2-only projectile parts on the spectral wolf, demon's tail, soul dagger, wind weaver,
  hammer and soul vortex. Dropped; those projectiles fly straight.
- **The log's null pointer in `PlayerOwnedStateActor::FetchData` ← `Nova`:** the wolf's pack-leader nova reads Wolf
  Pack's `wolf-num`, a bind its own skill (Summon Wolf) doesn't set. AE reads it as the wolf is built, before it has
  an owner. A summon now takes the build's other skills' first-level numbers for such binds (`summons.ts` `others`):
  6 spectral wolves, each the translated Wolf Pack's 5 physical and 5 ice. [UNVERIFIED in play]

Redesigned, the user's choices:

- **Assassin's Shadow Step → the Ambush blink.** HW2 vanishes from sight, engine code AE lacks ("I'm always
  detected"). Now AE's dash (`Skills::Charge`) into an Ambush stack: the next hit within 5 s deals ×2 (×2.5, ×3 by
  rank) and leaves you untouchable and 50% faster for 1.5 s. The Assassin's Sneak Attack also lands on that hit; the
  Shade's is HW2's. Its lingering-evasion talent isn't sold (a dash runs no skill actions).
- **Shade's Smoke Screen stuns** enemies inside (a 600 ms stun each 500 ms tick), as AE's thief's smoke. HW2's
  smoke hid you from sight, which AE can't. The Shade's other picks are unchanged.
- **Demonologist:** Possession (doubles your own hits and silences you: nothing for an imp build) → Demon's Tail;
  Dark Pact → Aura of Atrophy. Demonic Resolve stays.
- **Frost's Barrier, the ice tank.** HW2's took 40–50% off for 5–7 s, and Ice Block's layers blocked a flat 20/40/60
  (AE leaves at least 1 of a typed block) and took the barrier down with the last layer. Now, in the build's own
  stacks (`stacks_wizard_barrier.sval`): while the barrier holds, damage that gets through drains mana before health,
  a point a point (AE's `Modifiers::ShieldBlock`, a block paid in mana: AE's own mana shield is a passive skill,
  always on), and attackers are slowed (AE's sorcerer Frost Shield slow; a 1 s freeze at Barrier III). Ice Block's
  3/4/5 layers each block a whole hit (an `any` block) and freeze the attacker, and the barrier stays up after them.
  The shield waits while a layer is up (a `buff stacks … lt 1` conditional), so a blocked hit costs no mana.
- **Arcanist's Duplicate** lasts until it has taken its hits (`ttl` -1: AE's forever), so Army's 2 and 3 can be up
  at once. HW2's ranks set `stacks-num`, which nothing reads: its duplicate always took 5 hits. Now 5/7/9 by rank.

Answers given, nothing changed: Dark Ritual cancels when you leave it (HW2's `cancel-radius`); HW2's wizard has no
other lightning spell for Storm; Blessed Flames deals 0.3/0.4/0.5 × intelligence 10 × 0.76 ≈ 2/3/4 fire a hit.

Still wasting money then: a rank of the summoning skill takes a talent's numbers away (AE gives a bind one
level's value), for Banner protection (Guardian), the wolf's protective, bleeding and coordinated talents
(Beastmaster), the toxic trap (Saboteur) and the exploding fiends (Demonologist). Fixed in the second play's round.

Translation 12 (#193).

### Second play (2026-12-10): poison, Shadow Step, the lost talents

The user: the Frost Barrier is good now. The Shadow Tendrils float and attack but deal 0. Shadow Step is "a blink
that does absolutely fuck all".

- **AE never takes poison off health.** `CompositeActorBehavior.Damage` and `Player.as` subtract physical, fire,
  ice, lightning and pure only; a `Damage` effect's `poison` is dropped. AE poisons with a buff:
  `tweak/buffs/buffs.sval` `Warlock_poison` lasts 2.5 s and ticks `Damage physical` every 500 ms. HW2's poison
  builds up an affliction AE lacks. So every HW2 poison dealt 0: tendrils, Toxic Fumes, the toxic trap's cloud, the
  dagger's poison half, Claws, Soul Vortex. The user chose AE's poison at N a second (`poison.ts`): a `Damage`'s
  poison becomes an `ApplyBuff` of the class's `hw2_poison_<N>` (in its own buffs file, `round(N/2)` physical every
  500 ms for 2.5 s, tagged `poison`). Binds carry it as `<bind>__poison_buff`, the toxic cloud's macro as
  `DAMAGE_POISON`. Tendrils 17/23/29 a second, Toxic Fumes 5/8/12, the toxic cloud 6/11/17, the dagger 4.
  The Poisoner (AE has its modifier but no poison damage to raise) deals +10/20/30% to enemies with a `poison`-tagged
  buff (a modifier's conditional tests the enemy unless `cond-target-self`, `Modifiers.mas`). Coated Blades
  poisons for 3/4/5 a second.
- **Shadow Step cuts through the mob.** The Ambush blink doubled one dagger stab, about +5. Now a dash
  (`Skills::Charge`, `stop-on-hit` false: `Charge.as` hits each unit once) of 112 that deals 40/60/80 by rank to
  every enemy in its path, then 1.5 s untouchable and faster. Shadow Recuperation is a 5 s regen buff after each Step
  (1/2/4 health and mana a second, a buff with modifiers named by a bind), without HW2's longer cooldown. Sneak Attack
  is HW2's again. Whether the dash passes through bodies only playing shows.
- **Talents mutate a summon the ranks set** (`summons.ts`), as the Serious Sam mod's rocket that a talent turns
  into a cannonball while the damage upgrades still count. Each rank names a copy with its numbers and the talent's
  level in `<bind>__<talent>_<k>`; the talent level's own `actions` (the skill's, the bind renamed, and the trap's
  throw copied) spawn through it. AE takes a talent's actions over the skill's (Ice Block's cast), and a modifier
  slot from the first level that sets it (`Modifiers.as` `LoadIModifiers`). Only one talent's actions can win, so a
  skill's one clashing talent mutates: Toxic Traps, Banner of Protection, the wolf's Vicious Bites.
- **The wolf's other two talents work without binds.** Every wolf marks what it bites (`wolf_coordinated`, icon
  gone); Coordinated Attack's bonus against marked targets is the ranger's modifier. Protective Bond: the ranger's
  aura (AE's `Modifiers::Aura`, which skips the player) gives wolves near them `wolf_guarded_k`, and a guarded
  wolf's aura gives friends near it, the ranger among them, `wolf_guarding_k` (×0.9/0.8/0.7 damage taken). Both
  share a buff category, guarded above guarding, so a guarded wolf takes no second share.
- **Explosive Demise isn't sold** (Demonologist): Infernal already holds the fiend skill's actions.

Translation 13 (#194).

## Third play (2026-12-10, translation 13): notes, NOT fixed yet

The user asked to document only; fixes wait for the next session.

- **Meteor deals 360:** keep it. The user likes the damage; it sets the HW2 wizard apart from AE's.
- **Saboteur poison traps:** good, keep.
- **Shadow Tendrils:** good, keep exactly as is.
- **REGRESSION: the thief dash's grenade deals 0.** The rogue dash's chance to drop a grenade hurt enemies in an earlier round (translation 12 or before); at translation 13 it deals 0. Suspects, in order:
  1. The poison pass (`poison.ts`, new in 13): a `Damage` dict on the grenade's path that had `poison` beside its blast damage, or that read its damage through a bind the pass renamed or dropped.
  2. The mutate (`summons.ts`, new in 13): a talent level that now owns `actions`, or a copied unit whose binds no longer resolve.
  3. Compare the grenade's emitted unit/projectile at translation 12 (commit 40ce0bf) against 13 (df2c07e) before changing anything.
- **The user's questions, to answer next session:**
  - Where did the grenade's original explosive damage go, given that the ranger's dropped bombs still hit?
  - Can the dash drop a grenade at all, and how strong is that next to Shadow Step's 40/60/80 cut?
- **Not played yet:** Banner of Protection, Vicious Bites, Protective Bond, Coordinated Attack (checklist #194 rows).
- **User decision on the grenade:** restore it to exactly how it worked before translation 13: same chance, same damage. No retuning against Shadow Step.
- **User rule: no regressions.** Anything that looked good before gets restored to that state first. Only after the grenade is fixed, send the user its numbers (chance, damage, radius) beside Shadow Step's, and decide together from there.
- **Grenade finding (same night, NOT fixed):** not a translation-13 regression. Every lunge and bomb file the rogue mod builds is byte-identical at 40ce0bf (translation 12) and df2c07e (13); only the toxic-trap copies were renamed. The dash grenade (`rog_lunge_grenade` → `rog_bomb_throw_dash` → `rog_bomb_explode.inc`) deals two parts:
  1. `physical-bind grenade_damage`. This is a custom stat that only the Grenade skill's `Modifiers::CustomStat` adds (`add-bind grenade-dmg`, 30/43/57/72). So it hurts only in a build that owns Grenade (the Saboteur). In the Assassin, Bladedancer and Shade it is 0.
  2. `StatBasedDamage lvl × 3`, which the twin table flattens to `PER_LEVEL = 0` (table.ts, since d3e266c).
  Likely the earlier play that "damaged" was the Saboteur, or PR #25's build, which turned lvl × 3 into flat damage. **Fix to make next session:** give the dash bomb its own flat damage, so it doesn't depend on owning Grenade (e.g. a `bomb-dmg` bind on `rog_lunge_grenade`'s levels read by a dash-only Damage; the bomb `.inc` already branches on `%if DASH`). Then send the user the numbers beside Shadow Step's 40/60/80.
- **Fixed (translation 14):** the dash's bomb deals its own flat 30 physical (`dashBombInc`, redesign.ts; Grenade's first level). Owning Grenade (the Saboteur) still adds its 30–72 stat on top, so no build lost damage. The user was most likely playing the Saboteur when it "damaged" before. Numbers to send: chance 25/50/75/100% per talent level, 30 damage (+30–72 with Grenade), radius 44 falling off from 12.

## Fourth play (2026-12-11, translation 16)

- **Confirmed:** Banner of Protection holds with ranks. Vicious Bites bleeds with ranks. Coordinated Attack looks on (20 → 22 on a bitten enemy).
- **Protective Bond does nothing:** no protection icon, and a beetle's 12 and a bat's 4 are unchanged beside the wolf. The emitted chain looks right:
  1. The talent's `Modifiers::Aura` gives wolves within 60 `wolf_guarded_k`.
  2. Each wolf copy has three `CompositeActorAuraSkill`s with the conditional `buff has wolf_guarded_k`, giving `wolf_guarding_k` (icon `special/icons/protection.unit`).
  
  AE's side, read: `Modifiers/Aura.as` (FetchActorsWithTeam, skips self, `IsTargetable`), `CompositeActorAuraSkill.as` (CheckConditionals on its own restrictions), `CondCheckBuff` (`HasBuff(HashString(path))` against `m_def.m_pathHash`). The wolf is HW2's `PlayerOwnedStateActor` (a StateActorBehavior, so a CompositeActorBehavior); its states list no skills, so its base skills run.
  
  **Suspects, unproven:**
  - (a) A talent's dynamic modifier (`HasUpdate` Dynamic) may never get `Update` from a modifier-skill. Coordinated's static `Modifiers::Damage` works.
  - (b) `range` is read with `GetParamIVec2` and we write an int.
  - (c) The wolf isn't `IsTargetable()`.
  
  **Next:** read `HW1A.exe.log` from that run for (b). Then check how AE's player collects talent modifiers for `Update` (a). A fallback that avoids both auras: a player-side damage-taken modifier with `cond-target-self` and a "wolf nearby" conditional, if Conditional.as has one (`unit tags nearby` appears in HW2's wolf states).
- **Log read (HW1A.exe.log 08:31–08:35):** nothing about the aura, its range, the wolf or a missing buff. The game registers `hw2/tweak/buffs/buffs_ranger.sval:wolf_guarded_1..3` and `wolf_guarding_1..3`. The "Resource name hash conflict" lines hit every resource (a reload) and are harmless. The copier rewrites paths inside `<s>` too (refs.ts), so the condition's path is right.
  - Suspect (b) is ruled out: AE's priest writes `range` as an int too.
  - Suspect (c) is ruled out: `targetable` defaults to true, and the wolf doesn't set it.
  - Suspect (a) is likely ruled out: talent modifiers join the same list `Player.Update` runs (PlayerRecord.as 474–479), and AE's own Cripple Aura is a skill's `Modifiers::Aura`.
  
  Cause still unknown. Untested ideas:
  - the shared `category` (guarded 11–13, guarding 1–3) rejecting the add
  - `ActorBuff(player, …)` from a player onto a `PlayerOwnedStateActor`
  
  Cheapest next probe: drop the category from both, and give `wolf_guarding_k` without the wolf-side condition, to see whether the icon ever reaches the player.
- **PROBE installed (2026-12-11):** `dungeon_11300102` currently carries a test build, not the committed code. Protective Bond is a 50% cut at every level, and `wolf_guarded`/`wolf_guarding` have no `category`. The code was restored right after; reinstall 102 to undo. If the icon shows and a bat's 4 becomes 2 beside a wolf, the shared category was the cause: fix it by giving the two buffs separate categories or none (and keep the levels from stacking another way). If nothing changes, the wolf-side aura or the player→wolf buff is the cause. Then try the player-only design (less damage taken with a wolf nearby).
- **Probe result (2026-12-11):** still no icon and no cut, with the 50% cut and no category. So the shared category was NOT the cause. Next probe to split the chain:
  - give each wolf an UNconditional `CompositeActorAuraSkill` of `wolf_guarding_1`
  - icon shows → the player's `Modifiers::Aura` never marks the wolf (talent dynamic modifier, team, or player→PlayerOwnedStateActor buff)
  - no icon → the wolf's aura skill never runs or never reaches the player
  
  If neither can be made to work, follow the user's rule ("stop selling them if you can't absolutely get them working"): drop `ran_wolf_protective` from the Beastmaster (variants.ts `drop`). Reinstall 102 to clear the probe.
- **Probe 2 installed (2026-12-11):** 102 now has every wolf giving `wolf_guarding_1..3` (50% each, no category) with NO condition, so the player's mark isn't needed. Code restored after the install. Icon shows → the player's `Modifiers::Aura` → wolf mark is the broken half. No icon → the wolf's `CompositeActorAuraSkill` never reaches the player.
- **Probe 2 result (2026-12-11), [VERIFIED] in play:**
  - The wolf's unconditional `CompositeActorAuraSkill` DOES reach the ranger: the icon shows and damage taken drops.
  - It only works right next to the wolf (range 60), and only once enemies arrive (the idle wolf seems not to run its skills).
  - So the broken half was the ranger's `Modifiers::Aura` from a talent never marking the wolf.
- **Fix (translation 17):**
  - Every wolf gives friends within 100 a `wolf_near` mark (protection icon, no effect).
  - Protective Bond's levels are `Modifiers::Armor dmg-taken-mul 0.9/0.8/0.7` with `cond-target-self` and `buff has wolf_near`, the Frost Barrier's proven conditional form.
  - Only the ranger gets the cut now, not the wolf. The icon shows near a wolf even without the talent.
  - The `wolf_guarded`/`wolf_guarding` buffs are gone.

## Fifth play (2026-12-11, translation 18; 104 has the Recuperation icon, uncommitted)

- **Confirmed:**
  - The dash grenade hits in every rogue build.
  - Shadow Step cuts through the whole pack.
  - Flash Freeze without its cooldown.
  - Toxic Fumes poisons, and so do the dagger and Coated Blades.
- **Not working:**
  1. **Shadow Recuperation heals nothing** after a Step. `finish-effects` `ApplyBuff buff-bind recup-buff`; the talent levels bind `recup-buff` to `shadow_step_recup_k` (AttribAdd health/mana regen 1/2/4, 5 s). The buff now shows `special/icons/pray.unit`. If the icon never shows, the bind or the finish effect doesn't land: try a literal buff per talent level through the talent's own `actions`, or a `Modifiers::TriggerEffect` on the talent.
  2. **Mortal Strike's life leech gives no life.** Not looked at yet.
  3. **The Poisoner: 28 on a knife hit, 28 on a poisoned target.** We emit `Modifiers::Damage mul 1.1/1.2/1.3` with `conditional [buff, has tag, poison]`, inside `<dict name="modifier">` in the passive's `modifiers` slots. AE's side, read:
     - `Damage.as` takes `mul` (Dynamic).
     - Modifiers.mas tests the conditional on the enemy (p1) unless `cond-target-self`.
     - `CondCheckBuffTag` uses `g_actorBuffTags.GetTag`.
     - Our poison buffs carry `tags [poison]`, as AE's `Warlock_poison` does.
     
     Cause unknown. First check: was the Poisoner owned? If it was, test the same modifier without the conditional to split "the mul" from "the tag".
- **Fifth play, follow-up:**
  - **The Poisoner was owned; no Recuperation icon ever showed.** So the talent's `recup-buff` bind never reached the Step's `finish-effects`. Fix (translation 19): each Recuperation level carries its own `finish-effects` (escape + `shadow_step_recup_k`, named outright) and the skill's has only the escape. 104 reinstalled to test.
  - **Pattern to suspect:** a talent's `binds` read by the skill (or by a modifier's `*-bind`) may never resolve in AE.
  - **Mortal Strike's leech** (`rog_mortal_strike_leech`: `Modifiers::SkillDamageLeeching life-bind leech-amount`, 2.5%/5%) reads a talent bind the same way. Even working, it heals 1–5 HP on a 50–110 hit. The user decides: make it literal and stronger, or drop it.
  - **Poisoner, suspected cause:** AE may take a projectile's damage multiplier when the projectile is fired, with no enemy yet, so the "enemy is poisoned" check can't pass for the Saboteur's throwing knives. Unverified. Check how AE's projectiles call `DamageMul`.
- **Fifth play, round 2:** neither Recuperation's own `finish-effects` nor Mortal Strike's leech healed, and the Recuperation icon never showed. A Poisoner-owned knife hit did 5 = 5 poisoned or not, and an unupgraded run was the same. The user's read: AE doesn't do these number bonuses. They chose to reuse AE's warlock heal-on-kill logic (`warlock_kill_heal.sval`: `Modifiers::TriggerEffect` trigger `kill`, `Heal heal 1`; AE health is tens). Built (translation 20):
  - Shadow Recuperation: each level's `modifiers` = TriggerEffect `castspell` → ApplyBuff `shadow_step_recup_k` (the regen buff, icon `pray.unit`).
  - Mortal Strike's Life Leech: TriggerEffect `spellhit` → `Heal 2`, then 4 (`redesignMortalStrike`).
  - The Poisoner: its damage bonus and its number line are dropped. It's owned free (a talent's poison default bind no longer counts as "does something", translate.ts `effective`), and Coated Blades stays for sale.
  - Pattern: in AE a talent's `binds` and its own skill keys don't reach the skill; a talent's `modifiers` do.
- **Sixth play (2026-12-11, translation 20):**
  - **The invisible Saboteur and shop freezes were a crash, our regression from translation 20.**
    - `HW1A.exe.log`: `Index out of bounds` at `Modifiers.as:533`, called from `PassiveSkill::Initialize` ← `PlayerBase::LoadSkills` ← the shop's buy.
    - Then `PlayerBase::RefreshScene` null pointers at the next level start.
    - The cause: dropping the Poisoner's bonus left `<array name="modifiers"></array>` on the passive. `LoadIModifiers` reads every level's first entry once any level (Coated Blades) has nested lists, so the empty one threw and the player was never built.
    - Storm's Haste had the same latent empty list (translate emptied it), next to the nested lists of Blur and Slow Aura.
    - Fix (translation 21): `translateSkill` drops every empty `modifiers` list (`pruneEmptyModifiers`), and a test keeps every skill file free of them.
  - **Recuperation and Life Leech healed the enemy.**
    - `Modifiers::TriggerEffect` aims its effects at the enemy unless `target-self` is set (`TriggerEffect.as:54`, default false). AE's warlock kill-heal sets it; ours didn't.
    - So the leech's `Heal` went to the enemy hit (the "green text" the user saw), and Recuperation's `castspell` buff went to no one.
    - Fix: `triggerLevel` sets `target-self true`.
  - **Phantasmal Blades:** HW2's `StatBasedDamage pure` on intelligence had become a flat 3 a blade. The user chose 15 a blade (`table.ts`), with text that doesn't mention intelligence.
  - **Sneak Attack (the user asked how it detects):**
    - AE enemies aggro at their flat `aggro-range` times the player's `TargetedRangeMul` (`CompositeActorBehavior.as:870`).
    - AE has `Modifiers::PlayerTargetedRange` (`StatModifier.as:627`), so Sneak Attack makes enemies notice you at 90/80/70/60% of their range.
    - The bonus is HW2's `SurpriseDamage` (the copier ships the script; the log compiles it): ×1.5–3 while the enemy has no target (`GetTarget() is null`).
    - Unproven in play.
- **Seventh play (2026-12-11, translation 21):**
  - **Confirmed:** Shadow Recuperation regenerates, Life Leech heals, and Phantasmal Blades hit (fiddly: small radius, expensive). The Saboteur no longer crashes after the Poisoner. Blur and the Frost Barrier work.
  - **Sneak Attack is useless:** AE has no stealth worth playing. The user chose a crit chance. `redesignSneakAttack` (translation 22) uses AE's `Modifiers::CriticalHit` `chance` + `spell-chance` 5/10/15/20%, each level's own. Lethal Openings stays. Opportunist (`rog_sneak_attack_debuff`, more damage to a target with a status) is in `HW2_DEAD_TALENTS`, because the same conditional damage check never applied for the Poisoner.
  - **Temporal Shift:** "Slow Aura" is `wiz_haste_slow_aura`, which the shop sells as Temporal Shift (Storm, def3 2000). The user looked for the internal name I'd used.
  - **The counterattack did nothing:**
    - `rog_evasion_counter` is a TriggerEffect `evade` (AE fires it from `Player.Evade`, `IEffect.as:201`, with the attacker as the enemy). It dealt `Damage physical-bind counter-dmg`, a talent bind read inside an effect, like Life Leech's.
    - `literalCounter` (build.ts, after translation) writes 15/20/25 into each level's own trigger.
    - Evasion is 5–20%, so it shows on few hits.
  - **Talent binds:** a scan found 46 talents whose modifiers read their own talent's binds. Several of them work in play: the dash grenade's `chance-bind`, Blur's `chance-bind`, Coated Blades' `buff-bind`. So a bind read by the modifier is fine. The suspect is a bind for a damage or heal amount inside an effect.
- **Eighth play (2026-12-11, translation 22):** Temporal Shift CONFIRMED ("perfect"). Sneak Attack's crit chance and the counterattack both "do absolutely nothing".
  - AE's side, read: `PlayerBase.DamageActor` rolls a crit only when the damage carries a skill (`GetSkill(di.Weapon)`). It uses MainHand/OffHand `CritChance` for those skill types and `SpellCritChance` for spells; a class skill with no `type` is a spell (`PlayerClass.as`). `Modifiers::Evade` is AE's (thief, ranger dodge). `Player.Evade` fires the `evade` trigger with the attacker.
  - **PROBE installed in 104 only** (the code is restored): Sneak Attack 100% crit (`chance` and `spell-chance` 1), Evasion 100% at every level, counterattack 200 physical.
  - Reading the result:
    - Crits at 100%: AE crits work, and 5% was too rare to see.
    - No crits: our hits carry no skill, or the passive doesn't load.
    - You take no damage and no counter fires: the trigger is the break.
    - You still take damage: our `Modifiers::Evade` doesn't load.
  - **Probe result:**
    - At 100% every hit crit, so AE crits work for our skills. A crit is 1.5× (`Tweak::BaseWeaponCritDamage`/`BaseSpellCritDamage`, `Misc.as`): the user's 5 knife hit became 7.
    - At 100% Evasion the user still took damage, and no counter fired. Unexplained:
      - The Evasion root is built like Sneak Attack's (whose crit stat works).
      - `Modifiers::Evade` is AE's, and no shipped HW2 script replaces it (scenario 104 carries only ChainAction, PerformFloatingAction, PowerShopMenuContent and Hw2Compat).
      - Enemy projectiles and melee hit through `ApplyEffects`, which calls `Player.Evade`.
    - Waiting on the user: one more test against melee enemies or archers (listen for AE's dodge sound), or stop selling Evasion and the counter.
  - **Sneak Attack = AE's Marksman (translation 23, the user's call: "it exists in another class, it's more balanced to go by its metrics"):**
    - Crit chance 10/15/20/25% (attacks and spells).
    - `Modifiers::CritDamage` `spell-crit-dmg 1.33` (the Marksman's) and `attack-crit-dmg 0.5`, so both crit for 2×.
    - The Marksman's prices: off2 1200, off3 2500, off4 4000, off5 5500.
  - **Evasion and the counterattack CONFIRMED (ninth play, translation 23):** when the purple flash shows on the rogue, the attack is dodged and the counterattack strikes the attacker. Surrounded, most hits land: the chance is 5–20%, and some attacks can't be evaded at all (AE's `IsEvadable`: explosions, novas and hitscans are false), which is probably why the 100% probe still took damage.

# Hammerwatch 2 classes as AE classes: what only the game can answer

The plan (`docs/plans/hw2-classes.md`) ports HW2's five player classes into AE as class mods whose classes are
build variants ("HW2 Wizard - Frost"). The translation (`src/generator/custom/hw2/classes/`) rewrites HW2's skill
files for AE. Nothing in the files settles whether AE runs them, hence these spikes. Report each as `CONFIRMED`
or `BROKEN: what happened`, with the relevant lines of `<AE>/HW1A.exe.log`.

## Spike scenario

`dungeon_11300101`: a default campaign with 100 000 starting gold that carries the HW2 wizard's Frost build.
Install it with `node scripts/run-ts.mjs scripts/dev/hw2-class-spikes.ts`; `--remove` takes it out again, and
`--dump <dir>` writes the translated files instead.

The class, **HW2 Wizard - Frost**, has these skills:

| Key | Skill | Notes |
|---|---|---|
| Attack | Arcane Bolt | ice; 14 damage, 28 at its last rank |
| Skill 1 | Phase Shift | the dash, owned from the start |
| Skill 2 | Frost Nova | bought |
| Skill 3 | Arc Lightning | bought |
| Passive | Master Elementalist | ice talent only |
| Passive | Elemental Ward | |

Its misc and shared skills are AE's wizard's. Each skill's HW2 ranks sell as one talent, `<skill> II…VI`, and its
HW2 talents sell beside it in the offence and defence shops.

Play it with HW2 not running and no class mod ticked.

## Questions

- **S1:** is "HW2 Wizard - Frost" offered at character creation? Does it draw (HW2's wizard sheets, shipped
  compiled under `hw2/`), and does picking a colour change its colours?
- **S2:** do Arcane Bolt and Frost Nova hurt monsters? Do bolts show as ice (blue) with an ice hit effect? Does
  ice slow or freeze anything?
- **S3:** does the log show no script compile error, so doors open and monsters move? The scenario carries
  `ChainAction.as`, `PerformFloatingAction.as` and a `Hw2Compat.as`. Does Arc Lightning leap from enemy to
  enemy?
- **S4:** does Phase Shift dash? AE's `Charge` reads no `buff`, so HW2's post-dash buff is gone. With no stamina,
  is its 3 s cooldown the only limit?
- **S5:** does the shop sell Frost Nova, Arc Lightning, both passives, every `… II` rank and the talents? After
  buying, do they change anything: a bigger bolt explosion (Empowered Bolt), Shatter novas, Elemental Ward's
  armour?
- **S6:** are HW2's sounds heard: the bolt, the nova, Phase Shift?

## Results

### First play (2026-11-30): BROKEN → fixed

The game stuck with no character selection. One script failed to compile, which stops every script:

```
ERR  : scripts/Behaviors/Effects/PerformFloatingAction.as (ln 20, col 23)
SE : No matching symbol 'FloatingAction::Get'
```

- **The cause [VERIFIED by reading both games' scripts]:** neither game writes `FloatingAction::Get` in a script. A
  meta-script generates it at load: `scripts/SValueObjects.mas` calls `AddWithId(<class>)`, and
  `SValueObjects.inc` writes `<Class>::LoadSingle`, `LoadMultiple`, `Instances` and `Get`. HW2's list has
  `AddWithId("FloatingAction", true)`; AE's lacks it.
- **The fix:** the script plan now generates that same code for any carried class that the other game's `.mas`
  files register and AE's don't (`svoRegistrations`, `svoCode` in `src/main/custom/scriptPlan.ts`). It goes into
  `Hw2Compat.as`.
- **A second fix:** `PerformFloatingAction` also sends a `PerformFloatingAction` network message that AE's
  `messages.net` doesn't define. A script patch drops that line. In a multiplayer game, the other players may then
  not see a floating action (Master Elementalist's ice shards) replayed on their screens. [UNVERIFIED]

Reinstalled; play again.

### Second play (2026-11-30)

- **S1 CONFIRMED:** "class shows up". Whether a colour choice changes its colours wasn't reported.
- **S3, partly:** the scripts compile; the game loads past character selection.
- **S6 CONFIRMED:** "sound works".
- Then:
  - **S2 CONFIRMED:** "Bolts hurt".
  - **S3 CONFIRMED:** "lightning chains": `ChainAction.as`, carried whole, works.
  - **S4 CONFIRMED:** "dash works": HW2's `Charge` parameters run on AE's `Charge`.
  - **S5 CONFIRMED:** "shop sells everything": the skills, their ranks and their talents.
- Not reported: whether the bolts look icy, whether colours dye the sheets, and whether a talent changes its skill
  once bought.

**Verdict:** the translation and carrying approach works in game. Steps 1+ of the plan go ahead.

## Every class, every build (installed 2026-11-30)

The builds are settled in `docs/plans/hw2-classes.md` (step 6). Each class's four builds are in one scenario, built
the way the app builds them: the class mod as Load custom reads it, a campaign generated carrying it, and the
install's HW2 copy. Each starts with 100 000 gold.

| Scenario | Class | Checklist |
|---|---|---|
| `dungeon_11300101` | wizard (replaces the Frost-only spike) | #183 |
| `dungeon_11300102` | ranger | #184 |
| `dungeon_11300103` | paladin | #185 |
| `dungeon_11300104` | rogue | #186 |
| `dungeon_11300105` | warlock | #187 |

`scripts/dev/hw2-class-spikes.ts [class…]` reinstalls them; `--remove` takes them out.

What changed since the Frost spike:
- **Starting body:** each build starts at its HW2 class's level-1 body, with strength and intelligence counted in.
  The wizard has 60 health, not the bare 40.
- **Misc upgrades:** each build has its own copy of its AE twin's health, mana and armor upgrades, so its ladders
  are its own.

Each of these scenarios carries different scripts. If one sticks at character selection, the error is in
`HW1A.exe.log`.

`dungeon_11300106` carries all five classes at once. AE logs every compile error in a scenario's scripts together,
so one launch of it checks every class's carried scripts (checklist #188).

### First play of the builds (2026-11-30): wizard BROKEN → fixed

`dungeon_11300101` froze at character selection:

```
ERR  : scripts/Behaviors/Actors/Enemies/Movements/RangedFollowerMovement.as (ln 69, col 30)
SE : 'm_respawnPos' is not a member of 'CompositeActorBehavior'
```

- **The cause:** Duplicate's mirror image moves with HW2's `RangedFollowerMovement`. When idle, it roams around
  its behaviour's `m_respawnPos`, which AE's `CompositeActorBehavior` lacks.
- **The fix:** a script patch roams it around its own position instead (`hw2/scriptPatches.ts`). A player's
  summon replaces that position with its owner's on the next lines anyway.
- **Side effect:** after the error, the reload to the menu logged hundreds of "Resource name hash conflict"
  lines, each naming the same `hw2/…` resource twice. They came after the failure; watch for them on a clean load.

Reinstalled `dungeon_11300101`–`106`.

### All five classes at once (2026-11-30): BROKEN → fixed

`dungeon_11300106` froze too. The log's only errors, all in one file:

```
ERR  : scripts/Behaviors/DangerAreaRitualBehavior.as (ln 40–42)
SE : No matching symbol 'm_weaponInfo'
```

- **The cause:** the warlock's Ritual uses HW2's `DangerAreaRitualBehaviorP`. It hands its effect lists the
  `m_weaponInfo` that HW2's `DangerAreaBehavior` keeps; AE's only takes `weaponInfo` as a parameter of `Initialize`.
- **The fix:** a script patch passes that parameter instead.
- **What the log says about the rest:** the wizard, ranger, paladin and rogue scripts compiled, since no other file
  is named. AngelScript may hold back errors of a later stage until these are gone, so this is not yet proven.

Reinstalled `dungeon_11300101`–`106` again.

### Second play of `dungeon_11300106` (2026-11-30)

**#188 CONFIRMED:** "Works now, all 20 builds show up". Every class's carried scripts compile.

**BROKEN → fixed: the ranger's wolf attacked its owner.**
- **The cause:** HW2's player summons are `PlayerOwned(State)Actor`s of team `player`. The copy stripped every
  `team` line from units, which was meant for monsters' HW2 team names AE lacks, so the wolf fell to the enemies'
  side.
- **How AE does it [VERIFIED by reading]:** AE's own summon (the warlock's gargoyle) and the Druid workshop mod's
  fairies and flowers are `PlayerOwnedActor`s with `<string name="team">player</string>`, the same as HW2's.
- **The fix:** the copy now keeps team `player` in a player class's own units (`players/`). Monsters keep the plain
  strip: HW2's Empire soldiers name `player` only in a state their HW2 boss fight sets, and they're confirmed in
  game as they are.
- **The same fix covers every HW2 player summon in a build:**

  | Class | Summon |
  |---|---|
  | Ranger | the wolf and wolf pack, and the thunder strikes |
  | Warlock | the fiends |
  | Wizard | Duplicate's image and mirror images |
  | Rogue | the shadow rogue and Trap |
  | Paladin | the Battle Banner |

Reinstalled `dungeon_11300101`–`106`. Retest: the wolf fights for you.

**#189 CONFIRMED (2026-11-30):** the wolf, Paladin and Wizard summons are friendly.

### Summons and stat damage (2026-11-30)

- **Fixed 2026-12-01, to retest (#190):** the translator now writes the binds into the summons
  (`src/generator/custom/hw2/classes/summons.ts`). It works in four steps:
  1. Each summon unit and its includes is copied once per level of the skill: the base, each rank, and each
     talent level that swaps the summon or sets its numbers. Each copy has the level's binds written in as
     numbers and text.
  2. The skill's bind for the summon points at the level's copy.
  3. A summon named literally in the skill's own actions (Duplicate) is spawned through a bind of its own. One
     named literally elsewhere (a talent's trigger effect: Phase Shift's mirror images) becomes the copy itself.
  4. A `ModifySummons` naming a summon names every copy.

  The wolf's health is 300, then 500, 700, 900 and 1,100 by rank. Its damage is 30, then 40 to 70.

  Also covered: the fiends, Duplicate, the mirror images, the Battle Banner and its protection banner, and the
  rogue's traps. The traps are `OwnedTripMineP`, units the player owns, taking binds the same way.

  **Limits:**
  - A talent that only changes a summon's number while the ranks point the summon doesn't reach it: the wolf's
    bleed chance, and talents' buff binds the base sets to `null`.
  - A Players tab edit of a summon's bind (`wolf-hp`) doesn't reach the copies, which are written from HW2's
    values.
- **Play 2026-12-01:**
  - The wolf works.
  - Battle Banner and Banner of Protection "did nothing".
  - Summon Fiends did nothing.
  - Dark Pact hurt you and gave no boost.
- **Battle Banner: no fault found.**
  - [VERIFIED by reading] The shipped banner copy applies `hw2/tweak/buffs/buffs_paladin.sval:banner_N`
    through AE's `CompositeActorAuraSkill` (`friendly`). AE reads that buff format (`dmg-mul`, `SpeedAdd`), as
    its own buffs write it.
  - HW2's numbers are small: +10/20/30% damage and attack speed by rank.
  - Banner of Protection's levels II and III don't reach the banner (the ranks point it).
- **Dark Pact: works as HW2 designed it** (+20% damage dealt, +10% taken). AE resolves binds in a skill's
  modifiers; its own misc skills do it.
- **BROKEN → fixed: Summon Fiends never summoned.**
  - **The cause:** it spends Soul Essence, buff stacks on `stacks_warlock.sval:orb` (AE has the stack system; its
    thief uses it).
  - **First missing piece:** the most it can hold, 8, comes from HW2's starting orb item
    (`Modifiers::ModifyStack add-max 8`), which AE classes don't equip.
  - **Second missing piece:** it's gained only through Orb of Souls (channel, and a slow refill), Soul Harvester,
    Soul Vortex or the Ritual's rift. The Demonologist had none of them.
  - **The user's choice: the orb always owned.** The Demonologist, Reaper and Shadow own Orb of Souls after their
    passives, with no key of its own. The Hexer owns its Skill 2 orb from the start.
  - Only the warlock spends a resource like this. Every other class's stack tests are on states its own skills
    make (Enchanted Arrows' charges, Guardian Angel's timer).
- **Starting weapons, beyond damage.** Every build's dash now carries its class's HW2 starting-item effects
  (`build.ts` `startingItemModifiers`):
  - the warlock's Soul Essence maximum;
  - the paladin's shield block (`ShieldBlock` 25 in a 160° arc) and its slow scale;
  - not their stamina costs (any key with "stamina" goes, and a `SkillCost` left with no cost goes).
- **The warlock's floating actions failed to load.** The log said "SValue::GetString can only be used on strings,
  not array", from `hw2/players/warlock/skills/actions.sval`. Its `tag has <tags>` condition is now AE's
  `tag <tags>` in a player class's skill files too, as it was in units.
- **Play 2026-12-01 (after the orb): fiends summon, but deal 0; Orb of Souls "does nothing".**
  - **Fiends, fixed.** Their bite is a `StatBasedDamage` whose stat is itself a bind (`stat-bind dmg-stat`, the
    skill's `str`). The unit pass ran before the summon's binds were written in, so it was left for AE, which reads
    0. The summon copies now go through the unit pass again (`summons.ts` `finish`): 0.5 × 12 str = 6 physical,
    plus 0.25 × 10 dex = 3. That's small: HW2's level-1 numbers, for up to 10 fiends.
  - **Orb of Souls deals no damage in HW2 either:**
    - its beam drains souls, giving a Soul Essence stack and a `soul_drain` visual per enemy hit;
    - it also gives a stack every 6 s on its own.
  - [VERIFIED in play] The timed stacks reach AE: the fiends spawned, and Summon Fiends stops at 0 stacks.
  - The beam's stacks sit behind a `tag has enemy` condition in the skill file, which AE couldn't read until the
    `.sval` tag fix. Retest that hitting enemies raises the count.
- **Orb of Souls removed; Summon Fiends works like a totem (2026-12-01, the user's call).**
  - Orb of Souls is "worthless in AE": no damage, only Soul Essence. No build carries it any more. The Hexer has
    Shadow Tendrils in its place.
  - Summon Fiends no longer needs or spends Soul Essence, and has no cooldown (`variants.ts`
    `HW2_SKILL_TWEAKS`), like AE's own gargoyle and the Druid mod's flowers. For scale:
    - AE's gargoyle: no cooldown, 35 mana, 9,999 health, a shot every 0.25 s for 15/20/25.
    - The Druid mod's Man-Eater flower: no cooldown, 35 mana, 9,999 health, 10 s.
  - Soul Harvester and Soul Vortex still give Soul Essence, for the dagger's soul projectiles and Possession's
    talents.
- **Paladin shield (open, to talk over with the user).**
  - HW2's starting shield blocks a flat 25 damage per hit (`ShieldBlock any 25`, 160° front arc), now on the dash.
    AE floors a blocked hit at 1 damage: a beetle bite blocked whole shows as 1. So it blocks, but a melee hit
    over 25 mostly gets through.
  - The user: the block should be **the vanilla AE paladin's**. AE's `pal_shield` is a starting passive,
    `Modifiers::BlockProjectile`, "Blocks most incoming projectiles within a <arc> degree arc", its arc bought up
    in three levels (750/1,500/3,000 gold).
- **The lesson (the user, 2026-12-01): match AE, not HW2.** Hammerwatch and Hammerwatch 2 are completely
  different games on one engine. Porting HW2's level-1 numbers (flat weapon damage, summons, banner buffs +10–30%,
  the shield's flat 25) made many skills feel useless against AE's monsters. A next attempt should tune each HW2
  class against its AE twin (e.g. Arcane Bolt against AE's Fireball: 16, upgraded to 40), not against HW2.
- **Open: no class or skill descriptions on the loading screen** (character selection). The class dict writes
  only a `name`, and the translator drops HW2's `description-params`. Give each build a `desc` (AE's class key),
  and check what that screen reads for skills.
- **Was BROKEN: the wolf spawned with 1 health and dealt 0 damage.**
  - HW2's summons read their numbers from the summoning skill's binds (`hp-bind wolf-hp`, `physical-bind wolf-dmg`).
    In AE those come back empty, so health falls to the required default of 1, and damage to 0.
  - [VERIFIED by reading] Both games gather and hand over the binds with identical code: `PlayerOwnedActor`,
    `PrepareSkillFetchData`, `FetchData`, the skill-data loop in `LoadSkills`. The cause isn't found.
  - **Planned fix:** write the binds into each summon unit (a copy per rank), and point the skill's `*-unit`
    bind at each.
  - **Affected summons, from each unit's binds:**

    | Unit | Binds it reads |
    |---|---|
    | wolf | health, damage, count, bleed chance, buffs |
    | fiend | health, explode damage, time to live |
    | Duplicate | charges, time to live |
    | mirror image | evasion, time to live |
    | shadow rogue | time to live |
    | Trap | damage, buff |
    | Battle Banner | buffs |
    | Rain of Arrows thunder | lightning damage |

- **BROKEN → fixed: spectral wolves (Wolf Pack) dealt nothing.**
  - **The cause:** they deal HW2's `StatBasedDamage`, an amount per point of strength, dexterity, intelligence or
    level. AE classes have no attributes, and AE's own `StatBasedDamage` reads `str`/`dex`/`int` amounts, not HW2's
    `stat` and `amount`.
  - **The fix:** the translator makes it flat AE `Damage` at the build's HW2 level-1 stats (level counts as 1).
    The ranger's spectral wolf now deals 0.5 × 12 str physical plus 0.5 × 12 int ice.
- **The user's rules (2026-11-30):**
  - Anything that scales on attributes scales flat.
  - Strength, dexterity and intelligence are ignored.
  - What AE has no use for isn't sold.
  - Elemental resistances and effects stay, because AE uses them: `Player.as` applies the player's resistances
    to damage taken. AE's own monsters deal almost only physical damage; HW2's deal every element.
- **How the translator applies them:**
  - `StatAdd` on strength, dexterity or intelligence goes.
  - A `ConvertStat` from an attribute becomes the flat bonus it gave at level 1, using AE's `ArmorAdd`,
    `ArmorPenetration` or `AttribAdd`: Shining Knight, Towering Strength, Evasion, Arcane Intellect's talents.
  - Stamina conversions go.
  - A talent or level left doing nothing isn't sold.
  - A passive left doing nothing by itself comes owned, so its talents can be bought straight away: Arcane
    Intellect (Arcanist) and Nature's Blessing (Beastmaster).

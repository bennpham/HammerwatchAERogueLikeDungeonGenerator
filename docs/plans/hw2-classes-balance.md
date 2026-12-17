# HW2 classes: the twin skill table

**Approved 2026-12-08** ("Go with this for now"). Bodies may need scaling after a play: see the note under rule 8.

Every Hammerwatch 2 skill in the 20 builds takes its numbers from a named AE skill in the same role.
`src/generator/custom/hw2/classes/balance.ts` encodes this table, and a test fails if any HW2 number reaches the game
without a row here.

Sources: AE's `players/*/skills/*.sval` and HW2's `players/*/skills/*.sval`, read 2026-12-08.

## Rules that apply to every row

1. **Damage, heals and summon numbers are AE's**, from the twin, at each shop level.
2. **Percentages stay HW2's**: +20% damage, −25% mana, 15% evasion, attack speed. They're relative, so they mean
   the same thing in AE.
3. **Armor stays HW2's.** Both games apply armor with the same formula: damage × (1 − a/(1+a)), with a = armor ×
   0.01. So +10 armor is about 9% less physical damage taken in both games.
4. **Talents' flat damage** scales by the class's ratio R: the class's AE attack damage ÷ the class's HW2 attack
   damage at level 1.

   | Class | R |
   |---|---|
   | wizard | Fireball 16 ÷ bolt 14 = **1.14** |
   | paladin | Mace 13 ÷ mace 17 = **0.76** |
   | ranger | Mace 13 ÷ sword 18 = **0.72** |
   | rogue | Knives 5 ÷ daggers 16 = **0.31** |
   | warlock | Dagger 9 ÷ dagger 18 = **0.5** |

   For example, Frost Arrows' 50/70/100 ice becomes 36/50/72.
5. **Mana** is the twin's. AE skills cost mana and have almost no cooldown, unlike HW2 (stamina and cooldowns
   of seconds). A channel pays its cost at every tick and stops when it can't, so its cost is per tick
   (2026-12-10: Whirling Death and Zealous Onslaught had a whole cast's 30 a tick).
6. **Cooldowns.**
   - Attacks, dashes and damage spells take the twin's short cooldown.
   - Timed buffs, areas and summons keep HW2's duration and cooldown. AE does the same with its own timed
     skills: Holy Storm's and Electrical Storm's cooldown equals their duration.
7. **Shop.**
   - Attacks and dashes are owned from the start. Skill 2 and Skill 3 are bought at the twin's price.
   - A skill's HW2 ranks sell as one talent "Name II…", in the twin's damage talent's levels and prices.
     Ranks whose row names no prices (passives, buffs: Battle Banner, Haste) sell on AE's talent prices below,
     starting a column level above where the skill is bought (Battle Banner def3 → def4 3,000, def5 4,000).
   - Each HW2 talent sells its own levels at AE's talent prices, by column level 1–5: 500 / 1,200 / 2,000 /
     3,000 / 4,000.
   - Passives sell in the defence column.
8. **Bodies.**
   - Each build has its AE twin's health, mana and regen:

     | Class | Twin | Health | Mana | Mana regen |
     |---|---|---|---|---|
     | wizard | wizard | 35 | 75 | 1.6 |
     | paladin | paladin | 75 | 50 | 0.9 |
     | ranger | ranger | 50 | 50 | 1.0 |
     | rogue | thief | 40 | 40 | 1.0 |
     | warlock | warlock | 75 | 75 | 1.6 |

   - It gets its own copies of the twin's health, mana and armor upgrades, and AE's shared speed and combo.
   - The HW2 player presets scale these like any class mod.
   * ALthough personally I'm not so sure because some of the HW2 twin might not be as strong as AE so it might depend and need some scaling for balance.
9. **Gone**, as you decided: strength, dexterity and intelligence; elemental resistance and its penetration;
   stamina. A talent left empty isn't sold.

Ranges like "16 → 21/26/30/35/40" mean the base value, then each shop level.

## The builds (after the swaps)

Skill 1 is the class dash in every build.

| Class | Build | Attack | Skill 2, Skill 3 | Passives |
|---|---|---|---|---|
| Wizard | Fire | Arcane Bolt | Meteor (no Comet), Wall of Flames | **Arcanist**, Elemental Flux (held to fire) |
| | Frost | Arcane Bolt | Frost Nova, Barrier | Elemental Flux (held to ice), **Arcanist** |
| | Storm | Arcane Bolt | Arc Lightning, Haste | Elemental Flux (held to lightning), Arcanist |
| | Arcanist | Arcane Bolt | Duplicate, Wall of Flames | **Arcanist**, **Elemental Flux** (held to fire) |
| Ranger | Beastmaster | Sword Slash | Wolf Companion, Spectral Wolf Pack | Hunter, **Barkskin** |
| | Marksman | Bow Shot | Enchanted Arrows, Rain of Arrows | Archer's Concentration, Barkskin |
| | Wildwarden | Bow Shot | Entangle, Wind Weaver (no Wind Slash) | **Hunter, Archer's Concentration** |
| | Stalker | Sword Slash | On the Prowl, Entangle | Hunter, Barkskin |
| Paladin | Crusader | Mace | Righteous Hammer, Judgement | Crusader, **Shining Knight** |
| | Guardian | Mace | Lay on Hands, Battle Banner | Guardian Angel, Shining Knight |
| | Zealot | Mace | Zealous Onslaught, Pillar of Light | **Crusader**, Lawbringer |
| | Bulwark | Mace | **Judgement, Lay on Hands** | Guardian Angel, **Shining Knight** |
| Rogue | Assassin | Twin Daggers | Shadow Step, Mortal Strike | Assassin, Sneak Attack |
| | Saboteur | Throwing Knives | Grenade, Pressure Trap | Poisoner, Evasion |
| | Bladedancer | Twin Daggers | Flurry of Blades, Whirling Death | Slice and Dice, **Assassin** |
| | Shade | Twin Daggers | Smoke Screen, Throwing Knives | Evasion, Sneak Attack |
| Warlock | Demonologist | Soul Dagger | Summon Fiends, **Demon's Tail** | **Aura of Atrophy**, Demonic Resolve |
| | Reaper | Soul Dagger | Vortex of Souls, Dark Ritual | Soul Harvester, **Aura of Atrophy** |
| | Shadow | Soul Dagger | Abyssal Claws, Shadow Tendrils | **Dark Pact**, Aura of Atrophy |
| | Hexer | Soul Dagger | Shadow Tendrils, Demon's Tail | **Demonic Resolve**, Dark Pact |

**Bold** marks a swap: for skills left empty by the exclusions (2026-12-08), or on the build review (2026-12-09/10) for passives that pay per spell cast or mana spent, which AE's mana affords once every 15–60 s (a mana-spent passive procs at the regen rate, whatever the pool), or that boost an element the build doesn't deal. Weaver of Time, Incanter's Cadence, Wicked Sprouts, Nature's Scorn, Inner Flame, Arcane Trickster and Malevolent Casting are in no build now; their rows below stay for the record. The swaps for empty skills:
- Elemental Ward is resistance only.
- Arcane Intellect, Nature's Blessing, Towering Strength and Transmutation are attributes only.
- Bulwark's Shield Block draws its block from HW2's shield item, and Blessed Champion is an attribute multiplier.

Every paladin build also owns **AE's Shield**, a copy of AE's `pal_shield`. It blocks projectiles in a 75° arc,
bought up to 120°, 180° and 240° for 750, 1,500 and 3,000 gold.

**Your call: Soul Harvester (Reaper).** It only gives Soul Essence, which Soul Dagger spends on soul
projectiles.
- **Keep it** (recommended): every warlock build keeps HW2's starting orb maximum of 8 Soul Essence on its dash,
  as on PR #25.
- **Drop it**: Soul Harvester swaps for Demonic Resolve.

## Wizard (twin: AE wizard)

| Skill | AE twin | Damage / effect | Mana | Cooldown | Shop |
|---|---|---|---|---|---|
| Arcane Bolt | Fireball | 16 → 21/26/30/35/40, fire (ice for Frost, lightning for Storm) | 0 | 150 | owned; levels off1–5: 650/1,600/2,700/4,500/6,000 |
| Phase Shift | Charge | slows what it passes through | 10 | 250 | owned |
| Meteor | Meteor Strike | one meteor 180 → 240/300 (AE's three of 60, in one). Meteor Shower: 3/5 meteors at 80/60% | 90 | 1,000 | buy off3 2,200; levels off4/5: 4,000/5,000 |
| Wall of Flames | Draining Field | 16 per 0.5 s → 24/32/38, for 8 s | 35 | 8,000 (= duration) | buy off2 2,000; levels off3/4/5: 2,000/3,500/4,500 |
| Frost Nova | Ice Shard Nova | 12 shards of 8 → 11/14/17, ice | 50 | 0 | buy def2 1,300; levels def3/4/5: 2,000/3,000/4,000 |
| Barrier | Frost Shield | −40/45/50% damage taken for 5/6/7 s (HW2's); while up, damage left drains mana first (a point a point) and attackers slow, freeze 1 s at III (2026-12-10). Ice Block: 3/4/5 layers, each blocks a whole hit. Other talents' flat values × R 1.14: fire aura 6/17/34 per 0.25 s, bolts 17/29/46 | 30 | 16,000 | buy def2 1,000; levels def3/4: 2,000/3,000 |
| Arc Lightning | Lightning Strike | 22 → 26/30/35, chains 3 → 4/5/6, −10% per chain | 20 | 500 | buy off2 1,400; levels off2–5: 1,400/2,400/3,200/4,500 |
| Haste | (none) | +30% move speed, +30/40/50% attack and cast speed for 8/9/10 s; its stamina drain goes | 50 | 30,000 | buy def2 1,200; levels def3/4: 2,000/3,000 |
| Duplicate | Gargoyle | a copy firing bolts of 8 (half of Arcane Bolt's 16), gone after 5/7/9 hits, no time limit (2026-12-10) | 35 | 15,000 | buy def2 900; levels def3/4: 2,000/3,000 |
| Elemental Flux | passive | +25/50% damage of the element in turn (HW2's); the Fire build holds fire, always +25/50% (2026-12-09). Ascendancy talents: the build's element only; a held Flux sells its rank I only | — | — | buy def2 1,200 |
| Incanter's Flow | passive | in no build since 2026-12-09 (it paid per spell cast, one every 15–20 s on AE's mana). Per stack: −3/4/5% spell mana, +cast speed (HW2's). Its regen talent: health regen per stack 0.05/0.1/0.15 (HW2's 0.5/1/1.5 is 4–12 per second at 8 stacks; AE's priest regen tops out at 1) | — | — | buy def2 1,200 |
| Weaver of Time | passive | 5/10/15% reset chance (HW2's). Shockwave talent: 46/68/91 pure (× R) | — | — | buy def3 2,000 |
| Arcanist | passive | bolt slow 30/50/70% (HW2's). Safeguard talent: blocks 30/40/50 for 2/1.5/1 mana per damage (HW2's) | — | — | buy def3 2,000 |

## Ranger (twin: AE ranger)

| Skill | AE twin | Damage / effect | Mana | Cooldown | Shop |
|---|---|---|---|---|---|
| Sword Slash | Mace | 13 → 20/26/33/40/46 | 0 | 200 | owned; levels off1–5: 600/1,600/2,700/3,900/5,200 |
| Bow Shot | Bow | 12 → 17/22/27/32/37 (0.3 s charge kept) | 0 | 120 | owned; levels off1–5: 700/1,600/2,700/4,000/6,000 |
| Dodge Roll | Charge | +15% move speed for 2 s (HW2's) | 10 | 250 | owned |
| Wolf Companion | Gargoyle | one wolf: bite 15 → 20/25, health 300 → 500/700 (HW2's health: AE's gargoyle can't be hit, a wolf can) | 35 | 10,000 | buy def2 900; levels def3/4: 2,000/3,000 |
| Spectral Wolf Pack | Gargoyle | 6 → 8/10 wolves, each bite 5 physical and 5 ice (their HW2 strength and intelligence damage made flat) | 60 | 20,000 | buy off3 2,200; levels off4/5: 3,500/4,500 |
| Enchanted Arrows | Flurry | each stored arrow 18 → 24/30/36 (1.5× Bow), 3 → 4/5/6 charges | 10 | 0 (the charges limit it) | buy off3 1,800; levels off3/4/5: 2,000/3,500/4,000 |
| Rain of Arrows | Flurry | each arrow 8 → 11/14. Thundercaller talent: 36/72/144 (× R) | 50 | 750 | buy off3 1,800; levels off4/5: 3,500/4,000 |
| Entangle | Overgrowth | roots, plus 5 per 0.5 s → 8/12/17 for 4/5/6 s (HW2's: Overgrowth deals nothing) | 20 | 1,000 | buy def2 900; levels def3/4/5: 1,500/2,100/2,500 |
| Wind Weaver | Holy Storm | 10 per 0.25 s → 13/16, follows you 6 s | 50 | 6,000 (= duration) | buy off3 2,200; levels off4/5: 2,800/3,800 |
| On the Prowl | (none) | +10/15/20% move and attack speed for 7 s (HW2's). Finish the Kill: +400/600/800% (HW2's) | 35 | 20,000 | buy def2 1,200 |
| Hunter | passive | 15% chance to mark; +% against beasts and bosses (HW2's) | — | — | buy def2 1,200 |
| Wicked Sprouts | Combustion | thorns on spell cast 8 → 12/16 (HW2's is per player level, and AE has none) | — | — | buy off2 1,200; levels off3/4: 1,800/3,000 |
| Archer's Concentration | passive | +10/20/30% bow damage when not hit for 4 s (HW2's) | — | — | buy def3 2,000 |
| Barkskin | passive | 5 stacks of +4/6/8 armor (rule 3) | — | — | buy def2 1,200 |
| Nature's Scorn | passive | +10/20/30% ice and lightning damage (HW2's). Its penetration goes; freeze on crit stays. Storm Strider's bolt: 6 (dexterity 16 × 0.5 × R) | — | — | buy def4 3,000 |

## Paladin (twin: AE paladin, plus AE's Shield)

| Skill | AE twin | Damage / effect | Mana | Cooldown | Shop |
|---|---|---|---|---|---|
| Mace | Mace | 13 → 20/26/33/40/46 | 0 | 200 | owned; levels off1–5: 600/1,600/2,700/3,900/5,200 |
| Shield Charge | Charge | stuns what it hits. Armored Assault talent: 23/26/30 (Charge's 1.75/2/2.25 × Mace 13) | 10 | 250 | owned |
| Righteous Hammer | Knife Fan | one piercing hammer, 30 → 40/50/60. Wrath talent bolts: 19/38/57 (× R) | 15 | 500 | buy off2 1,000; levels off2/3/3: 1,700/3,100/4,300 |
| Judgement | Ice Comet | 50 → 80/110/150 in its area. Trial by Fire: 15/23/34/49 per 0.5 s (× R) | 30 | 1,000 | buy off3 2,200; levels off3/4/5: 1,800/2,400/3,200 |
| Lay on Hands | Healing | heals 30 → 40/50/60 at once (HW2's 60–300 is up to 4× an AE paladin's 75 health) | 30 | 13,000 | buy def2 700; levels def3/4/5: 1,700/2,600/3,500 |
| Battle Banner | (none) | **change, your call:** +25/35/50% damage and attack speed for 15 s. HW2's +10/20/30% "did nothing" in play | 40 | 30,000 | buy def3 1,500 |
| Zealous Onslaught | Charge | contact damage 23 → 26/30/33 while charging up to 4 s. Lance talent: 38/76/114 (HW2's 50/100/150 × R) | 2 a tick (40 over 4 s) | 10,000 | buy off3 2,200; levels off4/5: 2,800/3,800 |
| Pillar of Light | Meteor Strike | 120 physical + fire → 160/200, and blinds | 60 | 1,000 | buy off3 2,200; levels off4/5: 4,000/5,000 |
| Crusader | passive | per kill stack: +1% move speed, +2/4% damage (HW2's) | — | — | buy off3 2,000 |
| Shining Knight | passive | +10/20/40 armor (rule 3) | — | — | buy def2 1,200 |
| Guardian Angel | passive | 4 s invulnerable after 200 damage in a moment, every 120/100/80 s (HW2's) | — | — | buy def4 3,000 |
| Inner Flame | passive | +10/15/20/25% fire damage after a spell (HW2's); its fire resistance goes. Flaming Wrath blast: 30/46/76 (× R) | — | — | buy def3 2,000 |
| Lawbringer | passive | 10/15/20% disarm and silence chance (HW2's). Guilt splash: 7/10/13 (0.5/0.75/1 × Mace) | — | — | buy def3 2,000 |
| AE's Shield | itself | as AE's paladin | — | — | owned; arc levels def1/2/3: 750/1,500/3,000 |

## Rogue (twin: AE thief)

| Skill | AE twin | Damage / effect | Mana | Cooldown | Shop |
|---|---|---|---|---|---|
| Twin Daggers | Knives | two strikes of 5 → 7/11/15/19/23 | 0 | 100 | owned; levels off1–5: 700/1,700/2,800/4,100/5,400 |
| Throwing Knives (Saboteur's attack) | Ice Shard | 8 → 11/14/17/21/24 | 0 | 80 | owned; levels off1–5: 700/1,600/2,700/4,500/6,000 |
| Throwing Knives (Shade's Skill 3) | Knife Fan | 10 → 16/23/30 a knife; its Knife Fan talent is the AE fan's 6/7/8 | 15 | 100 | buy off2 700; levels off2/3/3: 1,700/3,100/4,300 |
| Lunge | Charge | 9 (Charge's 1.75 × Knives 5) → 10/11/13 | 10 | 250 | owned |
| Shadow Step | (none) | the cutting dash (2026-12-10, second round): 112 through the mob, 40/60/80 to each enemy by rank, then 1.5 s untouchable and faster | 30 | 20,000 | buy def3 1,200 |
| Mortal Strike | Ice Comet | one target, 50 → 80/110; Phantasmal Strike's rays 3 pure each (intelligence 10 × 1 × R) | 35 | 1,000 | buy off3 2,200; levels off4/5: 2,400/3,200 |
| Grenade | Bomb | 30 → 43/57/72. Incendiary ground: 4/6/9/12 per 0.5 s (× R). Cluster bombs half the grenade's: 15/22/29/36 | 20 | 100 | buy off2 900; levels off2/3/3: 900/2,000/3,200 |
| Pressure Trap | Bomb | 30 → 43/57/72, split 2:1 physical and lightning as HW2's, and cripples; at most 2/4/6/8 traps | 15 | 200 | buy def2 900; levels def3/4/5: 1,500/2,100/2,500 |
| Flurry of Blades | Knife Fan | three strikes of 10 → 16/23/30, evading while it lasts | 20 | 1,000 | buy off2 1,000; levels off2/3/3: 1,700/3,100/4,300 |
| Whirling Death | Holy Storm | 10 per 0.25 s → 13/16 for 2.5–4 s | 3 a tick (30–48) | 10,000 | buy off3 2,200; levels off4/5: 2,800/3,800 |
| Smoke Screen | Smoke Bomb | a 10 s zone that stuns enemies and gives allies 20% evasion (2026-12-10; one level) | 25 | 30,000 | buy def3 1,200 |
| Assassin | passive | +25/50/100% critical damage (HW2's) | — | — | buy off4 3,000 |
| Sneak Attack | passive | +50/100/150/200% against unaware enemies (HW2's) | — | — | buy off3 2,000 |
| Poisoner | passive | +10/20/30% poison damage (HW2's). Coated Blades: 3/4/5 poison a hit (HW2's intelligence-based damage made flat) | — | — | buy off3 2,000 |
| Evasion | passive | 5/10/15/20% evasion (HW2's). Counter talent: 15/20/25 (3/4/5 × Knives 5) | — | — | buy def2 1,200 |
| Slice and Dice | passive | +1/1.5/2% attack speed per stack (HW2's). Parry talent: blocks 30/40/50 (HW2's) | — | — | buy off2 1,200 |
| Arcane Trickster | passive | +3/5/6 fire and lightning a hit (× R). Zap talent: 9/16/22, Searing Knife: 9 (HW2's × R) | — | — | buy off4 3,000 |

## Warlock (twin: AE warlock)

| Skill | AE twin | Damage / effect | Mana | Cooldown | Shop |
|---|---|---|---|---|---|
| Soul Dagger | Dagger | 9 → 14/20/26/32/38, split like HW2's (half physical, half poison). Soul projectiles at 50% | 0 | 150 | owned; levels off1–5: 700/1,600/2,700/3,900/5,200 |
| Dimensional Step | Charge | invulnerable while dashing. Rift talent: 5/10/15/20 pure (× R) | 10 | 250 | owned |
| Summon Fiends | Gargoyle | each fiend bites 8 (its HW2 strength damage made flat), health 100 → 200/300/400, lives 4/6/8/10 s, up to 10. No Soul Essence (PR #25). Explosive talent: 10/15/23 (HW2's 20/30/45 × R) | 10 a fiend | 0 | buy def2 900; levels def3/4/5: 2,000/3,000/4,000 |
| Possession | (none) | in no build since 2026-12-10 (the Demonologist took Demon's Tail). Was: costs 50% health: +100/150/200% damage for up to 15 s; Hellfire talent 20/40/60 (× R) | 0 | 30,000 | — |
| Vortex of Souls | Electrical Storm | 16 per 0.25 s → 28/40 for 8/10/12 s | 120 | = duration | buy off3 2,200; levels off4/5: 3,500/4,500 |
| Dark Ritual | Meteor Strike | 150 pure → 200/250 after 3 s; allies get 10/15/20% life leech (HW2's) | 50 | 10,000 | buy off3 2,200; levels off4/5: 4,000/5,000 |
| Abyssal Claws | Lightning Strike | 22 → 26/30/35 | 20 | 500 | buy off2 1,400; levels off2–5: 1,400/2,400/3,200/4,500 |
| Shadow Tendrils | Ice Orb | 17 a hit → 23/29, for 5/7/9 s | 50 | = duration | buy off3 2,200; levels off4/5: 4,000/5,000 |
| Demon's Tail | Ice Comet | 50 → 80/110/150, slows and stuns | 25 | 1,000 | buy off2 1,000; levels off3/4/5: 1,800/2,400/3,200 |
| Dark Pact | passive | +20/40/60% damage dealt, +10/15/20% taken (HW2's) | — | — | buy off2 1,200 |
| Demonic Resolve | passive | −15/25/35% damage taken on low health (HW2's) | — | — | buy def3 2,000 |
| Soul Harvester | passive | 20/30/40/50% Soul Essence on a kill (see "your call" above) | — | — | buy off2 1,200 |
| Aura of Atrophy | passive | weakens enemies within 50/60/80 (HW2's) | — | — | buy def3 2,000 |
| Malevolent Casting | passive | pure damage of 50% of your current mana every 100/75/50 mana spent (relative, HW2's) | — | — | buy off3 2,000 |

## Numbers set by the rules, not listed above

The code (`src/generator/custom/hw2/classes/table.ts`) names every flat number the 20 builds carry: 232 of them.
A test fails on any it doesn't name. Those the tables above don't list follow the rules:

- **Damage HW2 added per player level** (meteors, novas, bombs, traps, the wolf's bite, Ritual) is 0: the twin's
  number is the whole hit. Wicked Sprouts' thorns are the exception: per level was all they had, so they take
  the table's 8/12/16.
- **Talents' and units' flat damage** is × R: the Duplicate's lightning 68, Arc Lightning's chain 34, Frost Nova's
  copy 17, the fire aura 6/17/34, Poison Cloud 6/11/17, Bolas 3/6/11, Soul Vortex's sparks 5, Hellfire
  20/40/60.
- **Attribute damage** is the attribute at HW2's level 1 × its multiple × R: Wind Weaver's slashes 6/9/12,
  Flaming Mace 2/3/4, Sundering Hammer 4/5/7, the fiend's second strike 1 and fireball 2, Demon's Tail's strength
  6. Strong Arm would round to 1/1/2/3, so it's a quarter of the knife instead: 1/2/3/4.
- **Weapon multiples** are × the twin attack's base: the Duplicate's bolts 8, the bow's splinters 3, the shadow's
  strikes 3, the dagger's cleave 9/11/14, the blackjack strike 1–6, Whirling Death's knives 3/4/5.
- **Kept as HW2's:**
  - the shared bleed (6–8 a tick), which HW2's monsters inflict too;
  - the warlock dash's heal, a share of max health.
- **Changed with a reason:**
  - Entangle's heal is × R: 4/9/13/17.
  - Shadow Step's regen is a fifth of HW2's: 1/2/4 a second. AE's regen tops out at 1–2. Since the second round it's
    Shadow Recuperation's buff for 5 s after each Step.
  - Poison (second round): HW2's poison N is AE's poison buff at N a second for 2.5 s (`poison.ts`).
  - Malevolent Casting deals 20 pure. HW2 dealt half your current mana; AE has nothing that reads current mana,
    so 20 is about half of a mid-fight pool (the AE warlock holds 75).
- **Cooldowns "= duration"** for skills whose duration grows per level are the longest duration: Soul Vortex
  12,000, Shadow Tendrils 9,000.

## Decisions needed

1. **Approve the table**, or change rows. The doc names the rows you'd most likely revisit:
   - the summons' health;
   - Lay on Hands' heal;
   - the long cooldowns of buffs kept from HW2.
2. **Soul Harvester:** keep it (with the orb's 8 Soul Essence) or swap it for Demonic Resolve?
3. **Battle Banner:** +25/35/50% (changed) or HW2's +10/20/30%?

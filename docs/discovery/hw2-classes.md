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

Not played yet.

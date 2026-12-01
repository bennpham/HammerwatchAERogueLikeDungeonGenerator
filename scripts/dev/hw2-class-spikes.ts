// Dev tool: install the Hammerwatch 2 class spike scenarios (docs/discovery/hw2-classes.md)
// into the local AE, through the app's own path: the HW2 class mods read as Load custom reads
// them (src/main/custom/hw2/classes.ts), a campaign generated carrying them (`classMods`), and
// installed with the HW2 copy (hw2/files.ts customFiles).
//
//   node scripts/run-ts.mjs scripts/dev/hw2-class-spikes.ts [class…] [--dump <dir>] [--remove]
//
//   dungeon_11300101  the HW2 wizard's four builds (Fire, Frost, Storm, Arcanist)
//   dungeon_11300102  the ranger's (Beastmaster, Marksman, Wildwarden, Stalker)
//   dungeon_11300103  the paladin's (Crusader, Guardian, Zealot, Bulwark)
//   dungeon_11300104  the rogue's (Assassin, Saboteur, Bladedancer, Shade)
//   dungeon_11300105  the warlock's (Demonologist, Reaper, Shadow, Hexer)
//
// Each starts with 100 000 gold, to buy every skill and talent. Name classes to install only
// those. --dump <dir> writes one class's translated files and the copy's notes there instead
// of installing. --remove deletes the .h1c files again.
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { defaultParameters, generateDungeon } from '../../src/generator'
import type { DungeonResult } from '../../src/generator'
import { classModVersion } from '../../src/generator/players'
import { installScenario } from '../../src/main/packer'
import { hw2CopyPlan } from '../../src/main/custom/hw2/copy'
import { customFiles } from '../../src/main/custom/hw2/files'
import { HW2_CLASS_BASE_IDS, hw2ClassMod } from '../../src/main/custom/hw2/classes'
import { hw2ClassModId } from '../../src/generator/custom/hw2/classes/variants'
import type { Hw2ClassId } from '../../src/generator/custom/hw2/classes/variants'

const AE = process.env.HWAE_ROOT ?? 'D:/Program Files (x86)/Steam/steamapps/common/Hammerwatch Anniversary Edition'
const HW2 = process.env.HW2_ROOT ?? 'D:/Program Files (x86)/Steam/steamapps/common/Hammerwatch 2'
const SEEDS: Record<Hw2ClassId, number> = { wizard: 11300101, ranger: 11300102, paladin: 11300103, rogue: 11300104, warlock: 11300105 }

if (process.argv.includes('--remove')) {
  for (const seed of Object.values(SEEDS)) {
    const p = join(AE, 'scenarios', `dungeon_${seed}.h1c`)
    if (existsSync(p)) {
      rmSync(p)
      console.log(`removed ${p}`)
    }
  }
  process.exit(0)
}
const args = process.argv.slice(2)
const dumpAt = args.indexOf('--dump')
const DUMP = dumpAt >= 0 ? args[dumpAt + 1] : null
const asked = args.filter((a, i) => !a.startsWith('--') && (dumpAt < 0 || i !== dumpAt + 1)) as Hw2ClassId[]
const bases = asked.length > 0 ? asked : HW2_CLASS_BASE_IDS

for (const base of bases) {
  const mod = hw2ClassMod(base, HW2, AE)
  if (mod.build === null || mod.read.snapshot === null) throw new Error(`${base}: ${mod.read.problems.join('; ')}`)
  for (const n of mod.build.notes) console.log(`  ${base}: ${n}`)

  if (DUMP !== null) {
    const plan = hw2CopyPlan(HW2, AE, mod.build.roots, mod.build.overlay)!
    const put = (path: string, data: string | Uint8Array): void => {
      const at = join(DUMP, path)
      mkdirSync(dirname(at), { recursive: true })
      writeFileSync(at, data)
    }
    for (const [p, t] of mod.build.overlay) put(join('overlay', p), t)
    for (const f of mod.build.files) put(join('files', f.path), f.text)
    for (const f of plan.files) if (f.flag === 1 && /\.(sval|unit|inc|as)$/.test(f.path)) put(join('copied', f.path), f.data)
    put('notes.txt', [...mod.build.notes, ...plan.notes, ...plan.errors.map((e) => `ERROR ${e}`)].join('\n'))
    put('files.txt', [...plan.files.map((f) => `${f.flag} ${f.data.length} ${f.path}`), ...plan.keptAe.map((p) => `AE ${p}`)].join('\n'))
    console.log(`${base}: dumped to ${DUMP}`)
    continue
  }

  const p = defaultParameters()
  p.startingGold = 100_000
  p.classMods = [hw2ClassModId(base)]
  const gen = generateDungeon(p, SEEDS[base], { sources: ['hw2'], classMods: [mod.read.snapshot] })
  if (!gen.ok) throw new Error(`${base}: ${gen.errors.join('; ')}`)
  const r = gen as DungeonResult
  if (r.classMods[0]?.version !== classModVersion(mod.read.snapshot)) throw new Error(`${base}: the campaign doesn't carry ${hw2ClassModId(base)}`)
  const custom = customFiles(r.customAssets, HW2, AE, 'install', r.classMods)
  if (custom.error !== undefined) throw new Error(`${base}: ${custom.error}`)
  const result = await installScenario(AE, r.campaignName, [...r.files, ...custom.files], false, r.assetOverrides, undefined, undefined, custom.read)
  if (!result.ok) throw new Error(`${r.campaignName}: ${result.message}`)
  console.log(`${r.campaignName}: ${result.message}${custom.note}`)
}

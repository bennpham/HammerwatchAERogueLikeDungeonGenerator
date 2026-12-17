// Dev tool: install the Hammerwatch 2 class spike scenarios (docs/discovery/hw2-classes.md)
// into the local AE, through the app's own path: the HW2 class mods read as Load custom reads
// them (src/main/custom/hw2/classes.ts), a campaign generated carrying them (`classMods`), and
// installed with the HW2 copy (hw2/files.ts customFiles).
//
//   node scripts/run-ts.mjs scripts/dev/hw2-class-spikes.ts [class…] [--dump <dir>] [--remove]
//   node scripts/run-ts.mjs scripts/dev/hw2-class-spikes.ts --preset <campaign preset id>
//
//   dungeon_11300101  the HW2 wizard's four builds (Fire, Frost, Storm, Arcanist)
//   dungeon_11300102  the ranger's (Beastmaster, Marksman, Wildwarden, Stalker)
//   dungeon_11300103  the paladin's (Crusader, Guardian, Zealot, Bulwark)
//   dungeon_11300104  the rogue's (Assassin, Saboteur, Bladedancer, Shade)
//   dungeon_11300105  the warlock's (Demonologist, Reaper, Shadow, Hexer)
//   dungeon_11300106  all five classes' twenty builds at once (--all installs only this one): AE
//                     lists every script compile error of a scenario together, so one launch
//                     shows them all
//   dungeon_11300107  --preset: a campaign preset (e.g. hw2-claude-boss-hunt) with all twenty
//                     builds, as the app loads it with the HW2 classes ticked: its own gold, and
//                     its player preset's settings for the builds too (presetModTweaks)
//
// Each starts with 100 000 gold, to buy every skill and talent. Name classes to install only
// those. --dump <dir> writes one class's translated files and the copy's notes there instead
// of installing. --remove deletes the .h1c files again.
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { campaignPresetById, defaultParameters, generateDungeon } from '../../src/generator'
import { PLAYER_STOCK, buildPlayerData, playerPresetById, presetModTweaks } from '../../src/generator/players'
import type { DungeonResult } from '../../src/generator'
import { installScenario } from '../../src/main/packer'
import { hw2CopyPlan } from '../../src/main/custom/hw2/copy'
import { customFiles } from '../../src/main/custom/hw2/files'
import { HW2_CLASS_BASE_IDS, hw2ClassMod } from '../../src/main/custom/hw2/classes'
import { hw2ClassModId } from '../../src/generator/custom/hw2/classes/variants'
import type { Hw2ClassId } from '../../src/generator/custom/hw2/classes/variants'

const AE = process.env.HWAE_ROOT ?? 'D:/Program Files (x86)/Steam/steamapps/common/Hammerwatch Anniversary Edition'
const HW2 = process.env.HW2_ROOT ?? 'D:/Program Files (x86)/Steam/steamapps/common/Hammerwatch 2'
const SEEDS: Record<Hw2ClassId, number> = { wizard: 11300101, ranger: 11300102, paladin: 11300103, rogue: 11300104, warlock: 11300105 }
const ALL_SEED = 11300106
const PRESET_SEED = 11300107

if (process.argv.includes('--remove')) {
  for (const seed of [...Object.values(SEEDS), ALL_SEED, PRESET_SEED]) {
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
const presetAt = args.indexOf('--preset')
const PRESET = presetAt >= 0 ? args[presetAt + 1] : null
const asked = args.filter((a, i) => !a.startsWith('--') && (dumpAt < 0 || i !== dumpAt + 1) && (presetAt < 0 || i !== presetAt + 1)) as Hw2ClassId[]
const ALL = args.includes('--all')
const bases = ALL ? [] : asked.length > 0 ? asked : HW2_CLASS_BASE_IDS

/** Generate a campaign carrying these HW2 class mods and install it, the app's way. */
async function install(seed: number, which: readonly Hw2ClassId[], presetId?: string): Promise<void> {
  const snapshots = which.map((b) => {
    const m = hw2ClassMod(b, HW2, AE)
    if (m.read.snapshot === null) throw new Error(`${b}: ${m.read.problems.join('; ')}`)
    return m.read.snapshot
  })
  let p = defaultParameters()
  if (presetId === undefined) for (const l of p.lobbies) l.startingGold = 100_000
  else {
    // as the app's applyPreset: the preset, the ticked mods, and its player preset's settings for them
    const preset = campaignPresetById(presetId)
    if (preset === undefined) throw new Error(`no campaign preset ${presetId}`)
    p = preset.build()
    const player = preset.playerPreset === undefined ? undefined : playerPresetById(preset.playerPreset)
    if (player !== undefined) p.playerTweaks = { ...p.playerTweaks, ...presetModTweaks(player, buildPlayerData(PLAYER_STOCK, snapshots)) }
  }
  p.classMods = which.map(hw2ClassModId)
  const gen = generateDungeon(p, seed, { sources: ['hw2'], classMods: snapshots })
  if (!gen.ok) throw new Error(`${seed}: ${gen.errors.join('; ')}`)
  const r = gen as DungeonResult
  if (r.classMods.length !== which.length) throw new Error(`${seed}: the campaign carries ${r.classMods.length} of ${which.length} class mods`)
  const custom = customFiles(r.customAssets, HW2, AE, 'install', r.classMods)
  if (custom.error !== undefined) throw new Error(`${seed}: ${custom.error}`)
  const result = await installScenario(AE, r.campaignName, [...r.files, ...custom.files], false, r.assetOverrides, undefined, undefined, custom.read)
  if (!result.ok) throw new Error(`${r.campaignName}: ${result.message}`)
  console.log(`${r.campaignName}: ${result.message}${custom.note}`)
}

if (PRESET !== null) {
  await install(PRESET_SEED, HW2_CLASS_BASE_IDS, PRESET)
  process.exit(0)
}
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

  await install(SEEDS[base], [base])
}
if (ALL || asked.length === 0) await install(ALL_SEED, HW2_CLASS_BASE_IDS)

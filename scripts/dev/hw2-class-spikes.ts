// Dev tool: install the Hammerwatch 2 class spike scenarios (docs/discovery/hw2-classes.md)
// into the local AE. Each is a default campaign carrying HW2 class variants, translated
// (src/generator/custom/hw2/classes/) and copied with everything they use, as a class mod.
//
//   node scripts/run-ts.mjs scripts/dev/hw2-class-spikes.ts [--dump <dir>] [--remove]
//
//   dungeon_11300101  The HW2 wizard, Frost build: Arcane Bolt (ice), Phase Shift, Frost Nova,
//                     Arc Lightning; Master Elementalist (ice) and Elemental Ward to buy.
//                     100 000 gold to start, to buy every talent.
//
// --dump <dir> writes the translated files and the copy's notes there instead of installing.
// --remove deletes the .h1c files again.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { defaultParameters, generateDungeon } from '../../src/generator'
import type { DungeonResult, GeneratedFile } from '../../src/generator'
import { installScenario } from '../../src/main/packer'
import { stockSource } from '../../src/main/stockAssets'
import { hw2CopyPlan } from '../../src/main/custom/hw2/copy'
import { hw2Sources } from '../../src/main/custom/hw2/detect'
import { buildHw2ClassMod, parseLang } from '../../src/generator/custom/hw2/classes/build'
import type { Hw2ClassId } from '../../src/generator/custom/hw2/classes/variants'

const AE = process.env.HWAE_ROOT ?? 'D:/Program Files (x86)/Steam/steamapps/common/Hammerwatch Anniversary Edition'
const HW2 = process.env.HW2_ROOT ?? 'D:/Program Files (x86)/Steam/steamapps/common/Hammerwatch 2'
const SEEDS = [11300101]

if (process.argv.includes('--remove')) {
  for (const seed of SEEDS) {
    const p = join(AE, 'scenarios', `dungeon_${seed}.h1c`)
    if (existsSync(p)) {
      rmSync(p)
      console.log(`removed ${p}`)
    }
  }
  process.exit(0)
}
const dumpAt = process.argv.indexOf('--dump')
const DUMP = dumpAt >= 0 ? process.argv[dumpAt + 1] : null

const hw2 = hw2Sources(HW2)
if (hw2 === null) throw new Error(`no Hammerwatch 2 at ${HW2}`)
const stock = stockSource(AE)
if (stock === null) throw new Error(`no AE at ${AE}`)
const dec = new TextDecoder('utf-8', { ignoreBOM: false })
const readHw2 = (path: string): string | null => {
  const f = hw2.unpacked?.read(path) ?? hw2.primary.read(path)
  return f === null ? null : dec.decode(f.data)
}
const sources = {
  read: readHw2,
  lang: parseLang(readFileSync(join(HW2, 'res', 'language', 'english', 'skills.lang'), 'utf8')),
  aeClasses: stock.read('players/classes.sval') ?? '',
  aeColors: stock.read('players/colors.sval') ?? ''
}

function classFiles(base: Hw2ClassId): GeneratedFile[] {
  const build = buildHw2ClassMod(base, sources)
  const plan = hw2CopyPlan(HW2, AE, build.roots, build.overlay)!
  for (const n of build.notes) console.log(`  translate: ${n}`)
  for (const e of plan.errors) console.log(`  COPY ERROR ${e}`)
  console.log(`  ${build.modId}: ${build.overlay.size} translated, ${plan.files.length} copied, scripts ${plan.files.filter((f) => f.path.startsWith('scripts/')).map((f) => f.path).join(', ')}`)
  if (DUMP !== null) {
    const put = (path: string, data: string | Uint8Array): void => {
      const at = join(DUMP, path)
      mkdirSync(dirname(at), { recursive: true })
      writeFileSync(at, data)
    }
    for (const [p, t] of build.overlay) put(join('overlay', p), t)
    for (const f of build.files) put(join('files', f.path), f.text)
    for (const f of plan.files) if (f.flag === 1 && /\.(sval|unit|inc|as)$/.test(f.path)) put(join('copied', f.path), f.data)
    put('notes.txt', [...build.notes, ...plan.notes, ...plan.errors.map((e) => `ERROR ${e}`)].join('\n'))
    put('files.txt', [...plan.files.map((f) => `${f.flag} ${f.data.length} ${f.path}`), ...plan.keptAe.map((p) => `AE ${p}`)].join('\n'))
  }
  if (plan.errors.length > 0) throw new Error(`${base}: the copy has errors`)
  const out: GeneratedFile[] = build.files.map((f) => ({ path: f.path, content: f.text }))
  for (const f of plan.files) {
    const g: GeneratedFile = { path: f.path, content: Buffer.from(f.data).toString('base64'), encoding: 'base64' }
    if (f.flag === 3) g.packFlag = 3
    out.push(g)
  }
  return out
}

async function install(seed: number, extra: GeneratedFile[], what: string): Promise<void> {
  const p = defaultParameters()
  p.startingGold = 100_000
  const gen = generateDungeon(p, seed)
  if (!gen.ok) throw new Error(`${seed}: ${gen.errors.join('; ')}`)
  const r = gen as DungeonResult
  const result = await installScenario(AE, r.campaignName, [...r.files, ...extra], false, r.assetOverrides)
  if (!result.ok) throw new Error(`${r.campaignName}: ${result.message}`)
  console.log(`${r.campaignName}: ${result.message} (${what}, ${extra.length} class files)`)
}

console.log('wizard:')
const wizard = classFiles('wizard')
if (DUMP === null) await install(SEEDS[0], wizard, 'HW2 wizard, Frost')
else console.log(`dumped to ${DUMP}`)

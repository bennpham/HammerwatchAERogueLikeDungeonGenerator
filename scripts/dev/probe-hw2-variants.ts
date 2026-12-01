// Dev probe: build every HW2 class mod (all its variants), copy it, and report notes and errors.
//   node scripts/run-ts.mjs scripts/dev/probe-hw2-variants.ts [class…]
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { stockSource } from '../../src/main/stockAssets'
import { hw2CopyPlan } from '../../src/main/custom/hw2/copy'
import { hw2Sources } from '../../src/main/custom/hw2/detect'
import { buildHw2ClassMod, parseLang } from '../../src/generator/custom/hw2/classes/build'
import { HW2_CLASS_BASES } from '../../src/generator/custom/hw2/classes/variants'
import type { Hw2ClassId } from '../../src/generator/custom/hw2/classes/variants'

const AE = process.env.HWAE_ROOT ?? 'D:/Program Files (x86)/Steam/steamapps/common/Hammerwatch Anniversary Edition'
const HW2 = process.env.HW2_ROOT ?? 'D:/Program Files (x86)/Steam/steamapps/common/Hammerwatch 2'
const hw2 = hw2Sources(HW2)!
const stock = stockSource(AE)!
const dec = new TextDecoder()
const sources = {
  read: (p: string): string | null => {
    const f = hw2.primary.read(p)
    return f === null ? null : dec.decode(f.data)
  },
  lang: parseLang(readFileSync(join(HW2, 'res', 'language', 'english', 'skills.lang'), 'utf8')),
  aeClasses: stock.read('players/classes.sval') ?? '',
  aeColors: stock.read('players/colors.sval') ?? '',
  aeRead: (p: string) => stock.read(p)
}
const asked = process.argv.slice(2) as Hw2ClassId[]
for (const base of asked.length > 0 ? asked : (Object.keys(HW2_CLASS_BASES) as Hw2ClassId[])) {
  const b = buildHw2ClassMod(base, sources)
  const plan = hw2CopyPlan(HW2, AE, b.roots, b.overlay)!
  const mb = plan.files.reduce((n, f) => n + f.data.length, 0) / 1048576
  console.log(`${b.modId}: ${b.overlay.size} translated, ${plan.files.length} copied (${mb.toFixed(1)} MB); scripts: ${plan.files.filter((f) => f.path.startsWith('scripts/')).map((f) => f.path.replace(/^scripts\//, '')).join(', ')}`)
  for (const n of b.notes) console.log(`  note: ${n}`)
  for (const e of plan.errors) console.log(`  ERROR: ${e}`)
}

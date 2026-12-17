/**
 * Lists, for every skill of the 20 HW2 builds, what its rank talent sells
 * against its shop row (shop.ts) and the twin table's level count: the gaps
 * where a rank falls back to AE's talent curve.
 *
 *   node scripts/run-ts.mjs scripts/dev/hw2-class-shop.ts
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseSval } from '../../src/generator/ae/sval'
import type { SvalNode } from '../../src/generator/ae/sval'
import { buildHw2ClassMod, parseLang, variantSkillPath } from '../../src/generator/custom/hw2/classes/build'
import { skillShop } from '../../src/generator/custom/hw2/classes/shop'
import { skillBalance } from '../../src/generator/custom/hw2/classes/table'
import { HW2_CLASS_BASES, HW2_VARIANTS, hw2VariantClassId } from '../../src/generator/custom/hw2/classes/variants'
import type { Hw2ClassId } from '../../src/generator/custom/hw2/classes/variants'
import { hw2Sources } from '../../src/main/custom/hw2/detect'
import { stockSource } from '../../src/main/stockAssets'

const HW2_ROOT = process.env.HW2_ROOT ?? 'D:/Program Files (x86)/Steam/steamapps/common/Hammerwatch 2'
const AE_ROOT = process.env.AE_ROOT ?? 'D:/Program Files (x86)/Steam/steamapps/common/Hammerwatch Anniversary Edition'
const hw2 = hw2Sources(HW2_ROOT)!
const stock = stockSource(AE_ROOT)!
const dec = new TextDecoder()
const get = (n: SvalNode | undefined, name: string): SvalNode | undefined => n?.children.find((c) => c.name === name)
const text = (n: SvalNode | undefined, name: string): string | undefined => get(n, name)?.text.trim()

const builds = new Map(
  (Object.keys(HW2_CLASS_BASES) as Hw2ClassId[]).map((b) => [
    b,
    buildHw2ClassMod(b, {
      read: (p) => {
        const f = hw2.primary.read(p)
        return f === null ? null : dec.decode(f.data)
      },
      lang: parseLang(readFileSync(join(HW2_ROOT, 'res', 'language', 'english', 'skills.lang'), 'utf8')),
      aeClasses: stock.read('players/classes.sval') ?? '',
      aeColors: stock.read('players/colors.sval') ?? '',
      aeRead: (p) => stock.read(p)
    })
  ])
)
const seen = new Set<string>()
for (const v of HW2_VARIANTS) {
  for (const stem of [v.attack, ...v.actives, ...v.passives]) {
    const root = parseSval(builds.get(v.base)!.overlay.get(variantSkillPath(v, stem))!)
    const rank = get(root, 'modifier-skills')?.children.find((t) => text(t, 'id')?.endsWith('_rank'))
    const levels = rank === undefined ? [] : [rank, ...(get(rank, 'upgrades')?.children ?? [])]
    const sold = levels.map((l) => `${text(l, 'category')} ${text(l, 'cost')}`).join(', ')
    const shop = skillShop(v.base, stem, v.id)
    const want = (shop?.levels ?? []).map((p) => `${p.category} ${p.cost}`).join(', ')
    const key = `${stem} ${sold} ${want}`
    if (sold === want || seen.has(key)) continue
    seen.add(key)
    console.log(`${hw2VariantClassId(v)} ${stem}: table levels ${skillBalance(v.base, stem, v.id)?.levels ?? '-'}; sold [${sold}]; shop [${want}]`)
  }
}

/**
 * Lists every number site (src/generator/custom/hw2/classes/sites.ts) of the
 * 20 HW2 class builds, with HW2's values, and whether the twin table
 * (balance.ts) covers it.
 *
 *   node scripts/run-ts.mjs scripts/dev/hw2-class-numbers.ts [class] [--open]
 *
 * `--open` prints only the sites the table doesn't name.
 */
import { join } from 'node:path'
import { readFileSync, existsSync } from 'node:fs'
import { hw2SkillSites } from '../../src/generator/custom/hw2/classes/balance'
import { HW2_VARIANTS } from '../../src/generator/custom/hw2/classes/variants'
import { hw2AssetsDir } from '../../tests/hw2Install'

const root = hw2AssetsDir()
if (root === null || !existsSync(root)) throw new Error('no Hammerwatch 2 extract')
const read = (p: string): string | null => {
  const f = join(root, p)
  return existsSync(f) ? readFileSync(f, 'utf8') : null
}
const only = process.argv.slice(2).find((a) => !a.startsWith('--'))
const open = process.argv.includes('--open')

const done = new Set<string>()
for (const v of HW2_VARIANTS) {
  if (only !== undefined && v.base !== only) continue
  for (const stem of [v.attack, ...v.actives, ...v.passives]) {
    const key = `${v.base}/${stem}${v.element === undefined ? '' : `@${v.element}`}`
    if (done.has(`${v.base}/${stem}`)) continue
    done.add(`${v.base}/${stem}`)
    const sites = hw2SkillSites(v.base, stem, read)
    const shown = open ? sites.filter((s) => s.covered === undefined) : sites
    if (shown.length === 0) continue
    console.log(`\n== ${key}`)
    for (const s of shown) {
      const vals = s.values.map((x) => (s.values.length === 1 && x.at === s.id.split('#')[0] ? `${x.value}` : `${x.at}=${x.value}`)).join('  ')
      console.log(`  ${s.covered === undefined ? '!!' : '  '} ${s.role.padEnd(8)} ${s.id}: ${vals}${s.covered === undefined ? '' : `  → ${s.covered}`}`)
    }
  }
}

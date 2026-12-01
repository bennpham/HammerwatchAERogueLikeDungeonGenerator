// Dev probe: a workshop class mod's skill files and the summons they spawn, in short.
//   node scripts/run-ts.mjs scripts/dev/peek-mod-skill.ts <path to .bin> <path filter>
import { packSource } from '../../src/main/custom/binSource'

const pack = packSource(process.argv[2], 'HW1R')
if (pack === null) throw new Error(`can't read ${process.argv[2]}`)
const filter = process.argv[3] ?? ''
const KEYS = /name="(id|name|cooldown|mana-cost|hp|ttl|class|unit|unit-bind|physical|magical|damage|max-num|add-max-num|cost|category|aggro-range|freq|range)"|-bind">/
for (const p of pack.list()) {
  if (!p.includes(filter) || !/\.(sval|unit|inc)$/.test(p)) continue
  const t = Buffer.from(pack.read(p)!.data).toString('utf8')
  console.log(`== ${p}`)
  for (const line of t.split(/\r?\n/)) if (KEYS.test(line)) console.log(`   ${line.trim()}`)
}

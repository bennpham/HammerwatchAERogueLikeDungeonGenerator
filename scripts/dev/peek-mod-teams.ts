// Dev probe: the team and behaviour of every unit a workshop class mod's pack ships.
//   node scripts/run-ts.mjs scripts/dev/peek-mod-teams.ts <path to .bin>
import { packSource } from '../../src/main/custom/binSource'
const pack = packSource(process.argv[2], 'HW1R')
if (pack === null) throw new Error(`can't read ${process.argv[2]}`)
for (const p of pack.list()) {
  if (!/\.(unit|inc)$/.test(p)) continue
  const t = Buffer.from(pack.read(p)!.data).toString('utf8')
  const team = /<string name="team">([^<]*)<\/string>/.exec(t)?.[1]
  const beh = /<behavior class="([^"]+)"/.exec(t)?.[1]
  console.log(`${p}: behavior ${beh ?? '-'}, team ${team ?? '-'}`)
}

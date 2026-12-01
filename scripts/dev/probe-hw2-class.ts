// Dev probe: what a scenario would carry for one Hammerwatch 2 player class's skill files,
// as they are (before any translation): files, scripts, sounds, and what's missing.
//   node scripts/run-ts.mjs scripts/dev/probe-hw2-class.ts [class] [--notes] [--skill <file stem>]
import { hw2CopyPlan } from '../../src/main/custom/hw2/copy'
import { hw2Sources } from '../../src/main/custom/hw2/detect'

const HW2 = process.env.HW2_ROOT ?? 'D:/Program Files (x86)/Steam/steamapps/common/Hammerwatch 2'
const AE = process.env.HWAE_ROOT ?? 'D:/Program Files (x86)/Steam/steamapps/common/Hammerwatch Anniversary Edition'
const args = process.argv.slice(2)
const cls = args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--skill') ?? 'wizard'
const skillAt = args.indexOf('--skill')
const only = skillAt >= 0 ? args[skillAt + 1] : null

const hw2 = hw2Sources(HW2)
if (hw2 === null) throw new Error(`no Hammerwatch 2 at ${HW2}`)
const skills = hw2.primary
  .list()
  .filter((p) => p.startsWith(`players/${cls}/skills/`) && p.endsWith('.sval'))
  .filter((p) => only === null || p.endsWith(`/${only}.sval`))
  .sort()
const roots = [...skills, `players/${cls}/${cls}.unit`].map((p) => `hw2/${p}`)
const plan = hw2CopyPlan(HW2, AE, roots)!
const bytes = plan.files.reduce((n, f) => n + f.data.length, 0)
console.log(`${cls}: ${skills.length} skill files → ${plan.files.length} files (${(bytes / 1048576).toFixed(1)} MB), kept at AE ${plan.keptAe.length}`)
const scripts = plan.files.filter((f) => f.path.startsWith('scripts/'))
console.log(`scripts: ${scripts.map((f) => `${f.path} (${f.data.length} B)`).join(', ') || 'none'}`)
for (const e of plan.errors) console.log(`ERROR ${e}`)
if (args.includes('--notes')) for (const n of plan.notes) console.log(`  ${n}`)
else console.log(`${plan.notes.length} notes (--notes)`)

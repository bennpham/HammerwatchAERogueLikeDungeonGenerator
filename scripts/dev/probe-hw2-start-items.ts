// Dev probe: what each HW2 class's starting weapon and off-hand give besides damage
// (tweak/items/equipment/equipment_start.inc), which AE classes, equipping nothing, lack.
//   node scripts/run-ts.mjs scripts/dev/probe-hw2-start-items.ts
import { parseSval, writeSvalNode } from '../../src/generator/ae/sval'
import { hw2Sources } from '../../src/main/custom/hw2/detect'

const HW2 = process.env.HW2_ROOT ?? 'D:/Program Files (x86)/Steam/steamapps/common/Hammerwatch 2'
const hw2 = hw2Sources(HW2)!
const text = new TextDecoder().decode(hw2.primary.read('tweak/items/equipment/equipment_start.inc')!.data)
const items = parseSval(`<array>${text}</array>`)
for (const item of items.children) {
  const id = item.children.find((c) => c.name === 'id')?.text.trim() ?? ''
  if (!/^start_(mainhand|offhand)_/.test(id)) continue
  const mods = item.children.find((c) => c.name === 'modifiers')?.children ?? []
  console.log(`== ${id}`)
  for (const m of mods) console.log(writeSvalNode(m, 1).trimEnd())
}

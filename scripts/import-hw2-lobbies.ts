/**
 * Import Hammerwatch 2 rooms as lobby templates (src/generator/custom/hw2/lobbies.ts).
 *
 *   node scripts/run-ts.mjs scripts/import-hw2-lobbies.ts [id ...] [--editor]
 *
 * Reads each room's level out of HW2's campaign pack (`scenarios/hammerwatch2.hsc`
 * under HW2_ROOT, or the default Steam path), cleans it, checks it's closed
 * (tests/closure.ts: the fill from the arrival never reaches the box's edge
 * and reaches the exit, every stall and every payout spot) and adds it to
 * src/generator/lobby/templates.generated.ts, offered only while HW2 is
 * loaded. With ids, only those rooms.
 *
 * `--editor` also writes each cleaned room to `<AE>/editor/lobbies/<id>.lvl`,
 * to rearrange in the AE editor. Re-import an edited room with
 * `node scripts/import-ae-lobby.mjs <file> --id <id> --label "…" --source hw2`.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { AE_ROOT, aeAssetsDir } from '../tests/aeInstall'
import { HW2_ROOT } from '../tests/hw2Install'
import { closureOf, unreached, withDoorsOpen } from '../tests/closure'
import { binarySvalToText, levelText, readH1c } from '../src/main/h1c/read'
import { hw2Sources } from '../src/main/custom/hw2/detect'
import { readLevel } from '../src/generator/ae/levelReader'
import { renderLevel } from '../src/generator/ae/levelWriter'
import { HW2_ROOMS } from '../src/generator/custom/hw2/lobbies'
import type { PrefabReader } from '../src/generator/custom/hw2/lobbies'
import { TEMPLATES_REL, writeLobbyTemplate } from './lib/lobbyTemplates.mjs'

/** HW2's campaign pack: the shipped scenario, else the older copy under res/. */
function campaignPack(): string | null {
  const shipped = join(HW2_ROOT, 'scenarios', 'hammerwatch2.hsc')
  if (existsSync(shipped)) return shipped
  const old = join(HW2_ROOT, 'res', 'old_scenarios')
  const found = existsSync(old) ? readdirSync(old).filter((f) => /^\d+_hammerwatch2\.hsc$/.test(f)).sort() : []
  return found.length > 0 ? join(old, found[found.length - 1]) : null
}

const args = process.argv.slice(2)
const editor = args.includes('--editor')
const wanted = args.filter((a) => !a.startsWith('--'))
const unknown = wanted.filter((id) => !HW2_ROOMS.some((r) => r.id === id))
if (unknown.length > 0) {
  console.error(`no HW2 room ${unknown.join(', ')}; known: ${HW2_ROOMS.map((r) => r.id).join(', ')}`)
  process.exit(1)
}
const packPath = campaignPack()
if (packPath === null) {
  console.error(`no Hammerwatch 2 campaign pack under ${HW2_ROOT}; set HW2_ROOT to the Hammerwatch 2 folder`)
  process.exit(1)
}
// an HW2 pack is an AE one under its own magic
const bytes = new Uint8Array(readFileSync(packPath))
bytes.set(new TextEncoder().encode('HW1S'), 0)
const pack = readH1c(bytes)

// the prefabs a room lays out as units, from HW2's own files (assets.bin, else the extract)
const sources = hw2Sources(HW2_ROOT)
if (sources === null) {
  console.error(`no Hammerwatch 2 install at ${HW2_ROOT}`)
  process.exit(1)
}
const readPrefab: PrefabReader = (path) => {
  for (const source of [sources.primary, sources.unpacked]) {
    const f = source?.read(path) ?? null
    if (f === null) continue
    // a compiled prefab (flag 3, as HW2's pack holds them) is binary SVAL; the extract's are text.
    // One the SVAL reader can't decode is read from the extract instead, as the install's copy does.
    try {
      return readLevel(f.flag === 3 ? binarySvalToText(f.data) : new TextDecoder().decode(f.data)).level
    } catch (e) {
      console.warn(`${path} (${source!.label}): ${(e as Error).message}`)
    }
  }
  return null
}

for (const room of HW2_ROOMS.filter((r) => wanted.length === 0 || wanted.includes(r.id))) {
  const file = pack.files.get(room.level)
  if (file === undefined) {
    console.error(`${packPath} has no ${room.level}`)
    process.exit(1)
  }
  const { level, unknownParams } = readLevel(levelText(file))
  if (unknownParams.length > 0) console.warn(`dropped ${unknownParams.length} untyped param(s): ${unknownParams.join(' ')}`)
  const before = { units: level.units.length, scripts: level.scripts.length }
  const lvl = renderLevel(room.clean(level, readPrefab))

  const cleaned = readLevel(lvl).level
  const closure = closureOf(cleaned, room.closedWithin, aeAssetsDir() ?? '')
  const missed = unreached(cleaned, closure)
  // the rooms with a door of their own must hold with it open too; the throne room's gate only opens by script
  const leak = closure.leak ?? (room.gated === true ? null : closureOf(withDoorsOpen(cleaned), room.closedWithin, aeAssetsDir() ?? '').leak)
  if (leak !== null || !closure.reachesExit || missed.length > 0) {
    const why =
      leak !== null
        ? `the party walks out at ${leak.x},${leak.y}`
        : !closure.reachesExit
          ? 'the exit is out of reach'
          : `out of reach: ${missed.join('; ')}`
    console.error(`"${room.id}" is not closed: ${why}`)
    process.exit(1)
  }

  const count = writeLobbyTemplate({ id: room.id, label: room.label, description: room.description, lvl, source: 'hw2' }, process.cwd())
  console.log(
    `imported ${room.level} as "${room.id}": units ${before.units} -> ${cleaned.units.length}, ` +
      `scripts ${before.scripts} -> ${cleaned.scripts.length}, ${Math.round(lvl.length / 1024)} KB ` +
      `(${count} template(s) in ${TEMPLATES_REL})`
  )
  if (editor) {
    const dir = join(AE_ROOT, 'editor', 'lobbies')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, `${room.id}.lvl`), lvl)
    console.log(`  wrote ${join(dir, `${room.id}.lvl`)}`)
  }
}

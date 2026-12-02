import type { GeneratedFile } from '../index'
import { readLevel } from '../ae/levelReader'
import { renderInfoXml } from '../ae/scenario'
import type { PlayerFileOverride } from '../players'

/**
 * Several generated campaigns folded into one scenario, each keeping its own
 * chain of levels, behind a hub.
 *
 * What names another level in a generated scenario (checked by grepping every
 * emitter, `tests/showcase.test.ts` holds it to every stock preset's output):
 *
 * - `LevelExit`'s `Level` parameter: every floor exit and portal
 *   (`objects/objectSet.ts` `buildExitRig`, through `ctx.levelPath`), and a
 *   lobby template's exit (`lobby/build.ts`, rewritten to `ctx.levelPath`);
 * - `info.xml`'s start level (`ae/scenario.ts`), which the merge replaces.
 *
 * The `StartID` beside `Level`, and `SetRespawnPoint`'s `SpawnId`, name a
 * `LevelStart` inside the target level, not a level, so they stay as they are.
 * A generated level path is `levels/dungeon_<seed>/<NN>_<what>.lvl`; in the
 * merge it becomes `levels/<scenario>/<prefix>_<NN>_<what>.lvl`, one flat
 * folder (level paths are global across every scenario and the base game,
 * so the scenario's own id keeps them apart).
 *
 * The patched stock files (`assetOverrides`) are one set for the whole
 * scenario: the same path from two campaigns must be the same patch.
 *
 * Pure: strings in, strings out, no draw from any stream. Throws rather than
 * guessing: two prefixes the same, an exit to a level its own campaign does
 * not ship, a level path left over after the rewrite, a start level without
 * the arrival the hub's portal asks for, or two patches of one file.
 */

/** One generated campaign to fold in. */
export interface ShowcasePart {
  /** prepended to its level file names; lower-case letters, digits and `_` */
  prefix: string
  /** everything `generateDungeon` returned for it */
  files: readonly GeneratedFile[]
  assetOverrides: readonly PlayerFileOverride[]
  /** the StartID its start level answers to: the first slot's stem (`slotEntryId`) */
  startId: string
}

/** Where a hub portal into a part leads. */
export interface PartEntry {
  level: string
  startId: string
}

export interface MergeInput {
  /** the scenario id: its `.h1c` name and its `levels/<id>/` folder */
  scenarioId: string
  parts: readonly ShowcasePart[]
  /** the hub level's text (`renderLevel`); the scenario starts there */
  hubLevel: string
  /** stock files the hub itself ships patched (its lighting) */
  hubOverrides?: readonly PlayerFileOverride[]
  /** `info.xml`'s name and description */
  name: string
  description: string
  /** `logos.png`, base64 */
  logo: string
}

export interface MergedShowcase {
  files: GeneratedFile[]
  assetOverrides: PlayerFileOverride[]
}

const ID = /^[a-z0-9_]+$/
const LEVEL_FILE = /^levels\/[^/]+\/[^/]+\.lvl$/
const EXIT_LEVEL = /<string name="Level">([^<]*)<\/string>/g
const INFO_START = /<level name="[^"]*" lvl="([^"]*)" \/>/

export function hubLevelPath(scenarioId: string): string {
  return `levels/${scenarioId}/00_hub.lvl`
}

/** `levels/dungeon_42/03_floor2.lvl` → `levels/<scenario>/<prefix>_03_floor2.lvl` */
export function mergedLevelPath(scenarioId: string, prefix: string, path: string): string {
  return `levels/${scenarioId}/${prefix}_${path.slice(path.lastIndexOf('/') + 1)}`
}

/** The level a part's own `info.xml` starts at, as the part names it. */
export function partStartPath(part: ShowcasePart): string {
  const info = part.files.find((f) => f.path === 'info.xml')
  if (info === undefined) throw new Error(`${part.prefix}: no info.xml`)
  const m = INFO_START.exec(info.content)
  if (m === null) throw new Error(`${part.prefix}: info.xml names no start level`)
  return m[1]
}

/** Where the hub's portal into this part leads, in the merged scenario. */
export function partEntry(scenarioId: string, part: ShowcasePart): PartEntry {
  return { level: mergedLevelPath(scenarioId, part.prefix, partStartPath(part)), startId: part.startId }
}

function samePatch(a: PlayerFileOverride, b: PlayerFileOverride): boolean {
  return a.source === b.source && JSON.stringify(a.edits) === JSON.stringify(b.edits)
}

function addOverrides(into: Map<string, PlayerFileOverride>, from: readonly PlayerFileOverride[], who: string): void {
  for (const o of from) {
    const prior = into.get(o.path)
    if (prior === undefined) into.set(o.path, o)
    else if (!samePatch(prior, o)) throw new Error(`${who} patches ${o.path} differently from an earlier campaign`)
  }
}

export function mergeShowcase(input: MergeInput): MergedShowcase {
  if (!ID.test(input.scenarioId)) throw new Error(`Bad scenario id "${input.scenarioId}"`)
  const hubPath = hubLevelPath(input.scenarioId)
  const seenPrefixes = new Set<string>()
  const seenPaths = new Set<string>([hubPath])
  const levels: GeneratedFile[] = []
  const overrides = new Map<string, PlayerFileOverride>()
  addOverrides(overrides, input.hubOverrides ?? [], 'the hub')

  for (const part of input.parts) {
    if (!ID.test(part.prefix)) throw new Error(`Bad campaign prefix "${part.prefix}"`)
    if (seenPrefixes.has(part.prefix)) throw new Error(`Two campaigns share the prefix "${part.prefix}"`)
    seenPrefixes.add(part.prefix)

    const own = part.files.filter((f) => LEVEL_FILE.test(f.path))
    for (const f of part.files) {
      if (f.path === 'info.xml' || f.path === 'logos.png' || LEVEL_FILE.test(f.path)) continue
      throw new Error(`${part.prefix}: ships ${f.path}, which the showcase does not carry`)
    }
    const dirs = new Set(own.map((f) => f.path.slice(0, f.path.lastIndexOf('/') + 1)))
    if (dirs.size !== 1) throw new Error(`${part.prefix}: its levels are not in one folder`)
    const dir = [...dirs][0]
    const renamed = new Map(own.map((f) => [f.path, mergedLevelPath(input.scenarioId, part.prefix, f.path)]))

    const start = partStartPath(part)
    const startFile = own.find((f) => f.path === start)
    if (startFile === undefined) throw new Error(`${part.prefix}: starts at ${start}, which it does not ship`)
    const arrivals = readLevel(startFile.content).level.scripts.filter(
      (s) => s.cls === 'LevelStart' && s.params.some((p) => p.name === 'StartID' && p.value === part.startId)
    )
    if (arrivals.length === 0) throw new Error(`${part.prefix}: ${start} has no LevelStart "${part.startId}"`)

    for (const f of own) {
      const path = renamed.get(f.path)!
      if (seenPaths.has(path)) throw new Error(`${part.prefix}: ${path} is already taken`)
      seenPaths.add(path)
      const content = f.content.replace(EXIT_LEVEL, (_m, target: string) => {
        const to = renamed.get(target)
        if (to === undefined) throw new Error(`${part.prefix}: ${f.path} leads to ${target}, which its campaign does not ship`)
        return `<string name="Level">${to}</string>`
      })
      if (content.includes(dir)) throw new Error(`${part.prefix}: ${f.path} still names ${dir} after the rewrite`)
      levels.push({ path, content })
    }
    addOverrides(overrides, part.assetOverrides, part.prefix)
  }

  return {
    files: [
      { path: hubPath, content: input.hubLevel },
      ...levels,
      {
        path: 'info.xml',
        content: renderInfoXml({ name: input.name, description: input.description, startLevel: hubPath })
      },
      { path: 'logos.png', content: input.logo, encoding: 'base64' }
    ],
    assetOverrides: [...overrides.values()]
  }
}

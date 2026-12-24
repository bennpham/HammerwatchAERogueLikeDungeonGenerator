/**
 * What every Hammerwatch 2 room's cleanup is made of (custom/hw2/lobbies.ts):
 * HW2's paths under `hw2/`, its prefabs laid out as plain units, the crop that
 * drops HW2's scripting, and AE's own arrival, stalls, teleporter and payout.
 */
import type { AeLevel, AeUnit, StateValue } from '../../ae/model'
import { P } from '../../ae/model'
import { aeAssetExists } from '../../catalog/assets'
import { CELL, decodeRle, encodeRle, rleLength } from '../../ae/tiles'
import { ICON_SHOP, SHOP_ITEMS, SHOP_SKILLS } from '../../objects/nodes'
import { SHOP_KINDS, itemStandBadge } from '../../objects/objectSet'
import { cropTiles, grow, inside, solid } from '../../lobby/castleBridge'
import type { Box } from '../../lobby/castleBridge'
import { DIAMOND_UNIT, UPGRADE_KINDS, upgradeItemPath } from '../../lobby/payout'
import type { UpgradeKind } from '../../lobby/payout'

const PREFIX = 'hw2/'
export const PORTAL = 'doodads/generic/teleport_mt.unit'

export interface Hw2Room {
  /** the template id: `hw2_…`, which gates it on HW2 being loaded */
  id: string
  label: string
  description: string
  /** the level inside HW2's campaign pack */
  level: string
  /** `readPrefab` reads the prefabs the room lays out as plain units (`expandPrefabs`) */
  clean(level: AeLevel, readPrefab: PrefabReader): AeLevel
  /** the box the importer flood-fills from the arrival (tests/closure.ts) */
  closedWithin: Box
  /** a shut gate closes the room, one that opens only by script: the doors-open check doesn't apply */
  gated?: boolean
}

/**
 * Ship every HW2 path under `hw2/`: units, tilesets, the lighting and
 * prefabs. A light texture placed as a unit (`effects/lights/light_L.png`)
 * keeps AE's path when AE has the same one, and is dropped when it doesn't;
 * engine shapes (`:Physics_*`) stay as they are.
 */
export function hw2ify(level: AeLevel): AeLevel {
  const ship = (path: string): string => (path.startsWith(':') ? path : PREFIX + path)
  const keep = (u: { path: string }): boolean => !u.path.endsWith('.png') || aeAssetExists(u.path)
  level.units = level.units.filter(keep).map((u) => (u.path.endsWith('.png') ? u : { ...u, path: ship(u.path) }))
  level.statics = level.statics.filter(keep).map((u) => (u.path.endsWith('.png') ? u : { ...u, path: ship(u.path) }))
  level.prefabs = level.prefabs.map((p) => ({ ...p, path: ship(p.path) }))
  level.tileCells = level.tileCells.map((c) => ({ ...c, datasets: c.datasets.map((d) => ({ ...d, tileset: ship(d.tileset) })) }))
  if (level.environment !== null) level.environment = ship(level.environment)
  return level
}

/** A prefab's own level, by its HW2 path (`prefabs/houses/tavern_1.pfb`); null when unreadable. */
export type PrefabReader = (path: string) => AeLevel | null

/** Deepest prefab-in-prefab followed; HW2 nests a couple of levels at most. */
const MAX_PREFAB_DEPTH = 4

/**
 * The units a prefab's random variants take away: HW2 picks one side of each
 * `RandomChance` when the prefab loads, its branches `DestroyUnits` (straight,
 * or through a `ScriptLink`). This always takes the `OnTrue` side, so a house
 * comes out the same every time.
 */
function destroyedByVariants(prefab: AeLevel): Set<number> {
  const byId = new Map(prefab.scripts.map((s) => [s.id, s]))
  const out = new Set<number>()
  const visit = (id: number, depth: number): void => {
    const s = byId.get(id)
    if (s === undefined || depth > 4) return
    if (s.cls === 'DestroyUnits') for (const p of s.params) if (p.kind === 'ids' && p.name === 'Units') p.value.forEach((u) => out.add(u))
    if (s.cls === 'ScriptLink') for (const [to] of s.connections) visit(to, depth + 1)
  }
  for (const s of prefab.scripts) {
    if (s.cls !== 'RandomChance') continue
    for (const p of s.params) if (p.kind === 'ids' && p.name === 'OnTrue') p.value.forEach((id) => visit(id, 0))
  }
  return out
}

/** Paint one `size`-px tile of `tileset` at world `x, y` (its top-left) into the level's 512-px cells. */
export function paintTile(level: AeLevel, tileset: string, size: number, x: number, y: number): void {
  const half = CELL / 2
  const cx = Math.floor((x + half) / CELL) * CELL
  const cy = Math.floor((y + half) / CELL) * CELL
  let cell = level.tileCells.find((c) => c.x === cx && c.y === cy)
  if (cell === undefined) {
    cell = { x: cx, y: cy, datasets: [] }
    level.tileCells.push(cell)
  }
  const side = CELL / size
  let ds = cell.datasets.find((d) => d.tileset === tileset)
  if (ds === undefined) {
    ds = { tileset, rle: encodeRle(new Array<boolean>(side * side).fill(false)) }
    cell.datasets.push(ds)
  }
  const grid = decodeRle(ds.rle, side)
  const col = Math.floor((x - (cx - half)) / size)
  const rowAt = Math.floor((y - (cy - half)) / size)
  if (col < 0 || col >= side || rowAt < 0 || rowAt >= side) return
  grid[rowAt * side + col] = true
  ds.rle = encodeRle(grid)
}

/**
 * Lay each prefab `keep` accepts into the level as plain units, statics and
 * tiles, at its own place; nested prefabs too. Its scripts are dropped (HW2's
 * crafting sites, apple trees and house variants are its campaign's), its
 * random variants settled one way (`destroyedByVariants`) and its hidden units
 * left out. Prefabs it doesn't keep are dropped. Run before `hw2ify`, on HW2's
 * own paths.
 */
export function expandPrefabs(level: AeLevel, read: PrefabReader, keep: (path: string) => boolean): AeLevel {
  const queue = level.prefabs.map((p) => ({ ...p, depth: 0 }))
  level.prefabs = []
  while (queue.length > 0) {
    const p = queue.shift()!
    if (!keep(p.path) || p.depth > MAX_PREFAB_DEPTH) continue
    const prefab = read(p.path)
    if (prefab === null) throw new Error(`hw2 lobby: can't read ${p.path}`)
    const gone = destroyedByVariants(prefab)
    for (const u of prefab.units) {
      if (gone.has(u.id) || u.state?.hidden?.value === true) continue
      const added = level.addUnit(u.path, p.x + u.x, p.y + u.y, u.state)
      if (u.behavior !== undefined) added.behavior = u.behavior
    }
    for (const s of prefab.statics) level.statics.push({ ...s, x: p.x + s.x, y: p.y + s.y })
    for (const cell of prefab.tileCells) {
      for (const ds of cell.datasets) {
        const side = Math.round(Math.sqrt(rleLength(ds.rle)))
        const size = CELL / side
        decodeRle(ds.rle, side).forEach((on, i) => {
          if (on) paintTile(level, ds.tileset, size, p.x + cell.x - CELL / 2 + (i % side) * size, p.y + cell.y - CELL / 2 + Math.trunc(i / side) * size)
        })
      }
    }
    for (const q of prefab.prefabs) queue.push({ ...q, x: p.x + q.x, y: p.y + q.y, depth: p.depth + 1 })
  }
  return level
}

/**
 * HW2's own: its people, quest markers, pickups and the editor's precache
 * props; its indoor-lighting masks (`doodads/special/env_mask_*`), drawn
 * with a material AE doesn't have (`effects/env/env.mats:inside`); and what
 * the party would harvest or use for HW2's items (crops, mushrooms, quest
 * props), whose `GiveItem` effect is HW2's item system.
 */
const DROPPED = [
  // its people; a boss arena's own set pieces (`actors/bosses/<boss>/level/`, doodads all) stay
  /^actors\/(?!bosses\/[^/]+\/level\/)/,
  /^items\//,
  /^special\//,
  /^gui\//,
  /^doodads\/special\/env_mask_/,
  /^doodads\/terrain\/(crop_|mushroom)/,
  /_quest\.unit$/
]

/**
 * Keep what's inside `box` (units by anchor, tiles wholly inside) and isn't
 * HW2's scripting: every script goes, as do hidden units, sensors and the
 * `DROPPED` paths. Solid `:Physics_*` shapes stay; they seal the room.
 */
export function cropRoom(level: AeLevel, box: Box, unitMargin = 32, tileBox: Box = box): void {
  const shown = grow(box, unitMargin, unitMargin)
  const kept = (u: { path: string; x: number; y: number; state?: Record<string, StateValue> }): boolean =>
    inside(shown, u.x, u.y) &&
    !DROPPED.some((re) => re.test(u.path)) &&
    u.state?.hidden?.value !== true &&
    !(u.path.startsWith(':') && u.state?.sensor?.value === true)
  level.scripts = []
  level.units = level.units.filter(kept)
  level.statics = level.statics.filter(kept)
  cropTiles(level, tileBox)
}

export interface Stall {
  id: string
  path: string
  x: number
  y: number
}

/** The stall a vendor stands at: its stand, its use circle in front, and the shop it opens. */
export function addStall(level: AeLevel, stall: Stall): void {
  const kind = SHOP_KINDS.find((k) => k.id === stall.id)
  if (kind === undefined) throw new Error(`hw2 lobby: no shop kind ${stall.id}`)
  const badge = kind.type === SHOP_ITEMS ? itemStandBadge(kind.categories) : undefined
  level.addUnit(stall.path, stall.x, stall.y, badge === undefined ? undefined : { start: { kind: 'string', value: badge } })
  const circle = level.addCircleSensor(stall.x, stall.y + 14, 16)
  const use = level.addScript('UseTrigger', stall.x, stall.y, [P.int('Icon', ICON_SHOP), P.ids('Areas', [circle.id])])
  const params = [P.target('#PlayerTarget', use.id, 'User'), P.str('Categories', kind.categories)]
  if (kind.type !== SHOP_SKILLS) params.push(P.int('Type', kind.type))
  const area = level.addScript('ShopArea', stall.x, stall.y, params, { label: `lobby:vendor:${stall.id}` })
  level.link(use, area)
}

const STALL_PATH: Record<string, string> = {
  combo: 'doodads/generic/shop_combo.unit',
  offense: 'doodads/generic/shop_offense.unit',
  defense: 'doodads/generic/shop_defense.unit',
  misc: 'doodads/generic/shop_health.unit',
  power: 'doodads/generic/shop_potion.unit',
  item: 'doodads/generic/shop_item.unit'
}

export const stall = (id: string, x: number, y: number): Stall => ({ id, path: STALL_PATH[id], x, y })

/** Diamonds at `diamonds` (px), each upgrade kind at its own spot: the builder lays the payout on these. */
export function addPayout(level: AeLevel, diamonds: ReadonlyArray<readonly [number, number]>, upgrades: ReadonlyArray<readonly [number, number]>): void {
  if (upgrades.length !== UPGRADE_KINDS.length) throw new Error(`hw2 lobby: ${upgrades.length} upgrade spots for ${UPGRADE_KINDS.length} kinds`)
  for (const [x, y] of diamonds) level.addUnit(DIAMOND_UNIT, x, y)
  UPGRADE_KINDS.forEach((kind: UpgradeKind, i) => level.addUnit(upgradeItemPath(kind), upgrades[i][0], upgrades[i][1]))
}

/** A row of `n` spots `step` px apart from `x0`. */
export function row(x0: number, y: number, n: number, step = 16): Array<readonly [number, number]> {
  return Array.from({ length: n }, (_, i) => [x0 + i * step, y] as const)
}

export function need(level: AeLevel, path: string, x: number, y: number): AeUnit {
  const u = level.units.find((v) => v.path === path && v.x === x && v.y === y)
  if (u === undefined) throw new Error(`hw2 lobby: no ${path} at ${x},${y}`)
  return u
}

const PALISADE_H = 'doodads/generic/fence_palisade_h_32.unit'
const PALISADE_V = 'doodads/generic/fence_palisade_v_32.unit'

/**
 * HW2's palisade from `x0` to `x1` along `y`: `h_32` pieces, centred, their
 * collider `y .. y+8`, with a solid strip under them reaching 8 px past each
 * end so a corner holds.
 */
export function fenceH(level: AeLevel, x0: number, x1: number, y: number): void {
  for (let x = x0 + 16; x < x1; x += 32) level.addUnit(PALISADE_H, x, y)
  solid(level, { x0: x0 - 8, y0: y, x1: x1 + 8, y1: y + 8 })
}

/** HW2's palisade from `y0` to `y1` down `x`: `v_32` pieces, centred on y, their collider `x .. x+8`. */
export function fenceV(level: AeLevel, x: number, y0: number, y1: number): void {
  for (let y = y0 + 16; y < y1; y += 32) level.addUnit(PALISADE_V, x, y)
  solid(level, { x0: x, y0: y0 - 8, x1: x + 8, y1: y1 + 8 })
}

/**
 * A fence line and the side the village is on: `h` runs along y from x0 to x1
 * (the village below it when `inward` is +1), `v` down x from y0 to y1 (the
 * village right of it when `inward` is +1). HW2's own palisade at the notch
 * counts too.
 */
export interface FenceLine {
  axis: 'h' | 'v'
  at: number
  from: number
  to: number
  inward: 1 | -1
}

/** A tree's trunk must stand this far from a fence line, or its crown sits on the fence. */
export const TREE_CLEARANCE = 44
const TREE = /^doodads\/terrain\/tree_/

/**
 * Move each tree standing on or by a fence line `TREE_CLEARANCE` px off it,
 * on the side it already stood (inside when it stood on the line).
 */
export function clearTreesOffFences(level: AeLevel, fences: readonly FenceLine[]): void {
  for (const u of level.units) {
    if (!TREE.test(u.path)) continue
    for (const f of fences) {
      const along = f.axis === 'h' ? u.x : u.y
      if (along < f.from - TREE_CLEARANCE || along > f.to + TREE_CLEARANCE) continue
      const across = (f.axis === 'h' ? u.y : u.x) - f.at
      if (Math.abs(across) >= TREE_CLEARANCE) continue
      const side = across === 0 ? f.inward : Math.sign(across)
      if (f.axis === 'h') u.y = f.at + side * TREE_CLEARANCE
      else u.x = f.at + side * TREE_CLEARANCE
    }
  }
}

/** Lay `fences` in HW2's palisade. */
export function layFences(level: AeLevel, fences: readonly FenceLine[]): void {
  for (const f of fences) {
    if (f.axis === 'h') fenceH(level, f.from, f.to, f.at)
    else fenceV(level, f.at, f.from, f.to)
  }
}

/** `cols` × `rows` spots from `x0, y0`, `step` px apart. */
export function grid(x0: number, y0: number, cols: number, rows: number, step = 16): Array<readonly [number, number]> {
  return Array.from({ length: rows }, (_, i) => row(x0, y0 + i * step, cols, step)).flat()
}

/** Grass, ferns and flowers: they block nothing, but a pickup among them is hard to see. */
const PLANT = /^(hw2\/)?doodads\/terrain\/(grass_|clover|fern|flower_)/

/** Keep one plant in `every`, by its place in the level: a region's fields, at a fraction of the units. */
export function thinPlants(level: AeLevel, every: number): void {
  let n = 0
  const kept = (u: { path: string }): boolean => !PLANT.test(u.path) || n++ % every === 0
  level.units = level.units.filter(kept)
  level.statics = level.statics.filter(kept)
}

/** Where a room's own parts go, px. */
export interface Furnishing {
  arrival: readonly [number, number]
  /** the teleporter out */
  portal: readonly [number, number]
  stalls: readonly Stall[]
  diamonds: ReadonlyArray<readonly [number, number]>
  /** one spot a kind, in `UPGRADE_KINDS` order */
  upgrades: ReadonlyArray<readonly [number, number]>
}

/** How far round a stall, a pickup, the arrival and the teleporter plants are cleared, px. */
const CLEARED = 22

/**
 * The last step of a cleanup: HW2's paths under `hw2/`, then AE's own parts,
 * with the plants round each cleared.
 */
export function furnish(level: AeLevel, f: Furnishing): AeLevel {
  hw2ify(level)
  const spots = [f.arrival, f.portal, ...f.diamonds, ...f.upgrades, ...f.stalls.map((s) => [s.x, s.y] as const)]
  const clear = (u: { path: string; x: number; y: number }): boolean =>
    !PLANT.test(u.path) || !spots.some(([x, y]) => Math.hypot(u.x - x, u.y - y) < CLEARED)
  level.units = level.units.filter(clear)
  level.statics = level.statics.filter(clear)
  level.addScript('LevelStart', f.arrival[0], f.arrival[1], [])
  for (const s of f.stalls) addStall(level, s)
  level.addUnit(PORTAL, f.portal[0], f.portal[1], { start: { kind: 'string', value: 'open' } })
  addPayout(level, f.diamonds, f.upgrades)
  return level
}

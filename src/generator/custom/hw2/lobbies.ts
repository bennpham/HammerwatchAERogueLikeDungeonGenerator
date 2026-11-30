/**
 * Hammerwatch 2 rooms as lobbies (asked 2026-11-29): levels from HW2's own
 * campaign (`scenarios/hammerwatch2.hsc`), cleaned for a generated campaign
 * the way the stock towns are (lobby/stockTown.ts) and imported by
 * `scripts/import-hw2-lobbies.ts` into lobby/templates.generated.ts.
 *
 * Offered only while HW2 is loaded (the `hw2_` id, custom/sources.ts). Every
 * HW2 path in a room ships under `hw2/` (`hw2ify`), so the install carries the
 * room's doodads, tilesets and lighting like any other HW2 content. What the
 * cleanup adds is AE's own: the arrival, the stalls and their shop scripts,
 * the teleporter the lobby builder wires as the exit, and the payout spots.
 *
 * Nothing of HW2's scripting survives: its quests, cutscenes, NPCs and exits
 * belong to its campaign, and AE doesn't run HW2's script classes.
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
const PORTAL = 'doodads/generic/teleport_mt.unit'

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
function paintTile(level: AeLevel, tileset: string, size: number, x: number, y: number): void {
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
  /^actors\//,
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
function cropRoom(level: AeLevel, box: Box, unitMargin = 32, tileBox: Box = box): void {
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

interface Stall {
  id: string
  path: string
  x: number
  y: number
}

/** The stall a vendor stands at: its stand, its use circle in front, and the shop it opens. */
function addStall(level: AeLevel, stall: Stall): void {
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

const stall = (id: string, x: number, y: number): Stall => ({ id, path: STALL_PATH[id], x, y })

/** Diamonds at `diamonds` (px), each upgrade kind at its own spot: the builder lays the payout on these. */
function addPayout(level: AeLevel, diamonds: ReadonlyArray<readonly [number, number]>, upgrades: ReadonlyArray<readonly [number, number]>): void {
  if (upgrades.length !== UPGRADE_KINDS.length) throw new Error(`hw2 lobby: ${upgrades.length} upgrade spots for ${UPGRADE_KINDS.length} kinds`)
  for (const [x, y] of diamonds) level.addUnit(DIAMOND_UNIT, x, y)
  UPGRADE_KINDS.forEach((kind: UpgradeKind, i) => level.addUnit(upgradeItemPath(kind), upgrades[i][0], upgrades[i][1]))
}

/** A row of `n` spots `step` px apart from `x0`. */
function row(x0: number, y: number, n: number, step = 16): Array<readonly [number, number]> {
  return Array.from({ length: n }, (_, i) => [x0 + i * step, y] as const)
}

function need(level: AeLevel, path: string, x: number, y: number): AeUnit {
  const u = level.units.find((v) => v.path === path && v.x === x && v.y === y)
  if (u === undefined) throw new Error(`hw2 lobby: no ${path} at ${x},${y}`)
  return u
}

//==============================================
// The Restored Throne Room (Castle Superbia)
//==============================================

/**
 * The hall from the throne dais down to the inner gate of its south
 * corridor. The vestibule's three gates stand at y 96 (`cover`), 24 and -40;
 * the room stops at the innermost, shown closed.
 */
export const THRONE_ROOM_BOX: Box = { x0: -320, y0: -1072, x1: 320, y1: -16 }

const GATE = 'doodads/doors/_gate_throne_hall.unit'

/**
 * Superbia's restored throne room: a long red-carpeted hall, three bays a
 * side between its arches, the throne on a dais at the north end.
 *
 * - **arrival:** in the vestibule, inside the closed inner gate;
 * - **stalls:** against the bays' outer walls, three a side;
 * - **way out:** a teleporter on the dais before the throne;
 * - **payout:** the diamonds on the carpet above the vestibule, the upgrades
 *   in the two southern bays.
 */
function cleanThroneRoom(level: AeLevel): AeLevel {
  const gate = need(level, GATE, 0, -40)
  cropRoom(level, THRONE_ROOM_BOX)
  gate.state = { ...gate.state, start: { kind: 'string', value: 'close' } }
  hw2ify(level)

  level.addScript('LevelStart', 0, -136, [])
  for (const s of [stall('combo', -184, -690), stall('offense', -184, -600), stall('defense', -184, -460), stall('misc', 184, -690), stall('power', 184, -600), stall('item', 184, -460)]) {
    addStall(level, s)
  }
  level.addUnit(PORTAL, 0, -888, { start: { kind: 'string', value: 'open' } })
  addPayout(level, [...row(-40, -330, 6), ...row(-40, -314, 6)], [...row(-196, -236, 6), ...row(116, -236, 6)])
  return level
}

//==============================================
// Hammer Island's village
//==============================================

/**
 * The village on Hammer Island's west side (`hammer_island/_region.lvl`): its
 * six stone houses and the tavern round a square, fenced in by HW2's own
 * palisade along this box. The houses are prefabs, laid out as plain units.
 */
export const VILLAGE_BOX: Box = { x0: -720, y0: -528, x1: -112, y1: 352 }

/**
 * The island ends north-east of the village, past HW2's own palisade (along
 * y -410 from x -385 to -245, then down x -245 to y -270): the fence closes
 * the box round that corner, against HW2's palisade, rather than over the void.
 */
const VILLAGE_NOTCH = { x: -392, palisadeY: -408, eastX: -248, southY: -272 }

/** Prefabs the village keeps: its houses, the tavern, trees and logs (not HW2's crafting sites, loot or dialogue). */
const VILLAGE_PREFABS = /^prefabs\/(houses|misc\/(tree|log))/

const PALISADE_H = 'doodads/generic/fence_palisade_h_32.unit'
const PALISADE_V = 'doodads/generic/fence_palisade_v_32.unit'

/**
 * HW2's palisade from `x0` to `x1` along `y`: `h_32` pieces, centred, their
 * collider `y .. y+8`, with a solid strip under them reaching 8 px past each
 * end so a corner holds.
 */
function fenceH(level: AeLevel, x0: number, x1: number, y: number): void {
  for (let x = x0 + 16; x < x1; x += 32) level.addUnit(PALISADE_H, x, y)
  solid(level, { x0: x0 - 8, y0: y, x1: x1 + 8, y1: y + 8 })
}

/** HW2's palisade from `y0` to `y1` down `x`: `v_32` pieces, centred on y, their collider `x .. x+8`. */
function fenceV(level: AeLevel, x: number, y0: number, y1: number): void {
  for (let y = y0 + 16; y < y1; y += 32) level.addUnit(PALISADE_V, x, y)
  solid(level, { x0: x, y0: y0 - 8, x1: x + 8, y1: y1 + 8 })
}

/**
 * How far the island shows past the fence: its own ground, coast and pier,
 * trees and the neighbouring houses, out of reach behind the palisade, so the
 * village sits in the island rather than in black (asked 2026-11-30).
 */
export const VILLAGE_SCENERY: Box = grow(VILLAGE_BOX, 320, 320)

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

export function villageFences(): FenceLine[] {
  const b = VILLAGE_BOX
  const n = VILLAGE_NOTCH
  return [
    { axis: 'h', at: b.y0, from: b.x0, to: n.x, inward: 1 },
    { axis: 'v', at: n.x, from: b.y0, to: n.palisadeY, inward: -1 },
    // HW2's own palisade round the notch
    { axis: 'h', at: -410, from: -385, to: -245, inward: 1 },
    { axis: 'v', at: -245, from: -410, to: n.southY, inward: -1 },
    { axis: 'h', at: n.southY, from: n.eastX, to: b.x1, inward: 1 },
    { axis: 'v', at: b.x1 - 8, from: n.southY, to: b.y1, inward: -1 },
    { axis: 'h', at: b.y1 - 8, from: b.x0, to: b.x1, inward: -1 },
    { axis: 'v', at: b.x0, from: b.y0, to: b.y1, inward: 1 }
  ]
}

/** Inside the palisade: the box, less the notch HW2's island doesn't reach. */
export function insideVillage(x: number, y: number): boolean {
  const n = VILLAGE_NOTCH
  if (!inside(VILLAGE_BOX, x, y)) return false
  if (x >= n.x && y < n.palisadeY) return false
  return !(x >= n.eastX && y < n.southY)
}

/** A tree's trunk must stand this far from a fence line, or its crown sits on the fence. */
export const TREE_CLEARANCE = 44
const TREE = /^doodads\/terrain\/tree_/

/**
 * Move each tree standing on or by a fence line `TREE_CLEARANCE` px off it,
 * on the side it already stood (inside when it stood on the line).
 */
function clearTreesOffFences(level: AeLevel, fences: readonly FenceLine[]): void {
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

const FOREST_TREE = 'doodads/terrain/tree_oak.unit'
const FILL_TILESET = 'tilesets/grass_1_default.tileset'
const FILL_TILE = 32
const FOREST_STEP = 56
const QUARTER = FILL_TILE / 2
/** Tilesets that draw no ground of their own: HW2's minimap layers and its splash decals over other ground. */
export const NO_GROUND = /^tilesets\/(____minimap|_splash)/

/** A fixed jitter from a spot's coordinates: the cleanup draws no RNG, so the room is the same every import. */
function jitter(x: number, y: number, salt: number): number {
  let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(salt, 83492791)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0
  return (h % 1000) / 1000
}

/**
 * The island past the fence where HW2's own map stops (north-east and
 * south-east of the village are void): grass on every empty `FILL_TILE`
 * square of the scenery box outside the village, and oaks on a jittered grid
 * over it, clear of the fence, so the edge reads as forest.
 */
function fillVoid(level: AeLevel, fences: readonly FenceLine[]): void {
  const covered = new Set<string>()
  for (const cell of level.tileCells) {
    for (const ds of cell.datasets) {
      // the minimap's own sets and the splash overlays draw no ground
      if (NO_GROUND.test(ds.tileset)) continue
      const side = Math.round(Math.sqrt(rleLength(ds.rle)))
      const size = CELL / side
      decodeRle(ds.rle, side).forEach((on, i) => {
        if (!on) return
        const x = cell.x - CELL / 2 + (i % side) * size
        const y = cell.y - CELL / 2 + Math.trunc(i / side) * size
        // a tile marks every QUARTER-px square it touches
        for (let yy = Math.floor(y / QUARTER) * QUARTER; yy < y + size; yy += QUARTER) {
          for (let xx = Math.floor(x / QUARTER) * QUARTER; xx < x + size; xx += QUARTER) covered.add(`${xx},${yy}`)
        }
      })
    }
  }
  // a square is ground already only when all of it is: grass under a sliver of other ground blends
  const full = (x: number, y: number): boolean =>
    covered.has(`${x},${y}`) && covered.has(`${x + QUARTER},${y}`) && covered.has(`${x},${y + QUARTER}`) && covered.has(`${x + QUARTER},${y + QUARTER}`)
  const s = VILLAGE_SCENERY
  const filled = new Set<string>()
  // on the tile grid: the scenery box needn't be (x0 -1040 isn't a multiple of 32)
  const gx0 = Math.floor(s.x0 / FILL_TILE) * FILL_TILE
  const gy0 = Math.floor(s.y0 / FILL_TILE) * FILL_TILE
  for (let y = gy0; y < s.y1; y += FILL_TILE) {
    for (let x = gx0; x < s.x1; x += FILL_TILE) {
      if (full(x, y) || insideVillage(x + FILL_TILE / 2, y + FILL_TILE / 2)) continue
      paintTile(level, FILL_TILESET, FILL_TILE, x, y)
      filled.add(`${x},${y}`)
    }
  }
  const nearFence = (x: number, y: number): boolean =>
    fences.some((f) => {
      const along = f.axis === 'h' ? x : y
      const across = (f.axis === 'h' ? y : x) - f.at
      return along >= f.from - TREE_CLEARANCE && along <= f.to + TREE_CLEARANCE && Math.abs(across) < TREE_CLEARANCE
    })
  for (let y = s.y0 + FOREST_STEP / 2; y < s.y1; y += FOREST_STEP) {
    for (let x = s.x0 + FOREST_STEP / 2; x < s.x1; x += FOREST_STEP) {
      const tx = Math.round(x + (jitter(x, y, 1) - 0.5) * FOREST_STEP * 0.6)
      const ty = Math.round(y + (jitter(x, y, 2) - 0.5) * FOREST_STEP * 0.6)
      const square = `${Math.floor(tx / FILL_TILE) * FILL_TILE},${Math.floor(ty / FILL_TILE) * FILL_TILE}`
      if (!filled.has(square) || nearFence(tx, ty) || insideVillage(tx, ty)) continue
      level.addUnit(FOREST_TREE, tx, ty)
    }
  }
}

/**
 * - **arrival:** in the square, south of the tavern;
 * - **stalls:** three a side of the square;
 * - **way out:** a teleporter on the east side of the square;
 * - **payout:** diamonds south of the arrival, upgrades beside them;
 * - **past the fence:** the island as HW2 has it, its void filled (`fillVoid`).
 */
function cleanVillage(level: AeLevel, readPrefab: PrefabReader): AeLevel {
  // only the prefabs the scenery shows: the island's others are never seen
  level.prefabs = level.prefabs.filter((p) => inside(grow(VILLAGE_SCENERY, 128, 128), p.x, p.y))
  expandPrefabs(level, readPrefab, (p) => VILLAGE_PREFABS.test(p))
  cropRoom(level, VILLAGE_SCENERY, 0)
  const b = VILLAGE_BOX
  const n = VILLAGE_NOTCH
  fenceH(level, b.x0, n.x, b.y0)
  fenceV(level, n.x, b.y0, n.palisadeY)
  fenceH(level, n.eastX, b.x1, n.southY)
  fenceV(level, b.x1 - 8, n.southY, b.y1)
  fenceH(level, b.x0, b.x1, b.y1 - 8)
  fenceV(level, b.x0, b.y0, b.y1)
  const fences = villageFences()
  clearTreesOffFences(level, fences)
  fillVoid(level, fences)
  hw2ify(level)

  level.addScript('LevelStart', -440, 16, [])
  for (const s of [stall('combo', -620, -8), stall('offense', -580, -8), stall('defense', -540, -8), stall('misc', -340, -8), stall('power', -300, -8), stall('item', -260, -8)]) {
    addStall(level, s)
  }
  level.addUnit(PORTAL, -200, 16, { start: { kind: 'string', value: 'open' } })
  addPayout(level, [...row(-488, 56, 6), ...row(-488, 72, 6)], [...row(-376, 56, 6), ...row(-376, 72, 6)])
  return level
}

export const HW2_ROOMS: readonly Hw2Room[] = [
  {
    id: 'hw2_throne_room',
    label: 'Restored Throne Room (HW2)',
    description:
      "Castle Superbia's restored throne room from Hammerwatch 2: a red-carpeted hall with three stalls along each wall and the way on through the teleporter before the throne.",
    level: 'levels/fallowfields/superbia/restored_throne_room.lvl',
    clean: cleanThroneRoom,
    closedWithin: grow(THRONE_ROOM_BOX, 32, 32)
  },
  {
    id: 'hw2_hammer_village',
    label: "Hammer Island's village (HW2)",
    description:
      "Hammer Island's village from Hammerwatch 2: stone houses and the tavern round a square, fenced in by a palisade, with three stalls a side of the square and the way on through the teleporter to the east.",
    level: 'levels/hammer_island/_region.lvl',
    clean: cleanVillage,
    closedWithin: grow(VILLAGE_BOX, 32, 32)
  }
]

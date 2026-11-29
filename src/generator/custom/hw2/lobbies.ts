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
 * - **arrival:** in the square, south of the tavern;
 * - **stalls:** three a side of the square;
 * - **way out:** a teleporter on the east side of the square;
 * - **payout:** diamonds south of the arrival, upgrades beside them.
 */
function cleanVillage(level: AeLevel, readPrefab: PrefabReader): AeLevel {
  // only the prefabs near the village: the island's others are never shown
  level.prefabs = level.prefabs.filter((p) => inside(grow(VILLAGE_BOX, 256, 256), p.x, p.y))
  expandPrefabs(level, readPrefab, (p) => VILLAGE_PREFABS.test(p))
  // the ground runs on two tiles past the palisade
  cropRoom(level, VILLAGE_BOX, 0, grow(VILLAGE_BOX, 32, 32))
  const b = VILLAGE_BOX
  const n = VILLAGE_NOTCH
  fenceH(level, b.x0, n.x, b.y0)
  fenceV(level, n.x, b.y0, n.palisadeY)
  fenceH(level, n.eastX, b.x1, n.southY)
  fenceV(level, b.x1 - 8, n.southY, b.y1)
  fenceH(level, b.x0, b.x1, b.y1 - 8)
  fenceV(level, b.x0, b.y0, b.y1)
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

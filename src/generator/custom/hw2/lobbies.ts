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
import type { AeLevel } from '../../ae/model'
import { CELL, decodeRle, rleLength } from '../../ae/tiles'
import { grow, inside } from '../../lobby/castleBridge'
import type { Box } from '../../lobby/castleBridge'
import {
  PORTAL,
  TREE_CLEARANCE,
  addPayout,
  addStall,
  clearTreesOffFences,
  cropRoom,
  expandPrefabs,
  fenceH,
  fenceV,
  hw2ify,
  need,
  paintTile,
  row,
  stall
} from './lobbyKit'
import type { FenceLine, Hw2Room, PrefabReader } from './lobbyKit'
import { INTERIOR_ROOMS } from './lobbyInteriors'
import { OUTDOOR_ROOMS } from './lobbyOutdoors'

export { TREE_CLEARANCE } from './lobbyKit'
export type { Hw2Room, PrefabReader } from './lobbyKit'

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

/**
 * How far the island shows past the fence: its own ground, coast and pier,
 * trees and the neighbouring houses, out of reach behind the palisade, so the
 * village sits in the island rather than in black (asked 2026-11-30).
 */
export const VILLAGE_SCENERY: Box = grow(VILLAGE_BOX, 320, 320)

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
    closedWithin: grow(THRONE_ROOM_BOX, 32, 32),
    gated: true
  },
  {
    id: 'hw2_hammer_village',
    label: "Hammer Island's village (HW2)",
    description:
      "Hammer Island's village from Hammerwatch 2: stone houses and the tavern round a square, fenced in by a palisade, with three stalls a side of the square and the way on through the teleporter to the east.",
    level: 'levels/hammer_island/_region.lvl',
    clean: cleanVillage,
    closedWithin: grow(VILLAGE_BOX, 32, 32)
  },
  ...INTERIOR_ROOMS,
  ...OUTDOOR_ROOMS
]

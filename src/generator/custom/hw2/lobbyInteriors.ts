/**
 * Hammerwatch 2's halls, caves and cellars as lobbies (asked 2026-12-23, from
 * docs/discovery/lobby-candidates.md). Each keeps its whole level, closed by
 * HW2's own walls; an opening that led to another level is sealed, and so is a
 * door that would open on the part of a level the party has no business in
 * (HW2's doors swing open for whoever walks into them).
 */
import type { AeLevel } from '../../ae/model'
import { solid } from '../../lobby/castleBridge'
import type { Box } from '../../lobby/castleBridge'
import { cropRoom, expandPrefabs, furnish, grid, need, stall } from './lobbyKit'
import type { Hw2Room, PrefabReader } from './lobbyKit'

const NOTHING = (): boolean => false

/** A whole level, its far roof covers too: they anchor well outside the walls they hide. */
const WHOLE: Box = { x0: -4096, y0: -4096, x1: 4096, y1: 4096 }

//==============================================
// The Black Tear Altar (the crypt)
//==============================================

/**
 * Dace Arden's altar: an octagonal platform over the void, a broken bell in a
 * pit at its centre and eight lantern stones round it, reached by a bridge.
 *
 * - **arrival:** at the platform's end of the bridge;
 * - **stalls:** on the six lantern stones to the sides, three a side;
 * - **way out:** on the northernmost stone, behind the altar;
 * - **payout:** the diamonds round the southernmost stone, the upgrades on the
 *   step above it.
 */
function cleanAltar(level: AeLevel): AeLevel {
  expandPrefabs(level, () => null, NOTHING)
  cropRoom(level, WHOLE)
  return furnish(level, {
    arrival: [0, 130],
    portal: [0, -576],
    stalls: [
      stall('combo', -224, -520),
      stall('offense', -288, -296),
      stall('defense', -224, -72),
      stall('misc', 224, -520),
      stall('power', 288, -296),
      stall('item', 224, -72)
    ],
    diamonds: grid(-40, -8, 6, 2),
    upgrades: grid(-40, -168, 6, 2)
  })
}

//==============================================
// Wayne's hideout (Fallowfields' caves)
//==============================================

/**
 * A grotto with a pond, a field and a stone hut, down a passage from its
 * entrance cave.
 *
 * - **arrival:** in the entrance cave;
 * - **stalls:** in the field, whose crops go (HW2's items), three a row;
 * - **way out:** in the nook east of the pond;
 * - **payout:** the diamonds in the entrance cave, clear of its rocks, the upgrades before the hut.
 */
function cleanWaynes(level: AeLevel, readPrefab: PrefabReader): AeLevel {
  expandPrefabs(level, readPrefab, (p) => p.startsWith('prefabs/houses/'))
  cropRoom(level, WHOLE)
  return furnish(level, {
    arrival: [276, 262],
    portal: [156, -26],
    stalls: [
      stall('combo', -200, -44),
      stall('offense', -150, -44),
      stall('defense', -100, -44),
      stall('misc', -180, 46),
      stall('power', -130, 46),
      stall('item', -80, 46)
    ],
    diamonds: grid(150, 318, 6, 2, 14),
    upgrades: grid(0, -124, 6, 2, 14)
  })
}

//==============================================
// The Thieves' Tower's basement
//==============================================

/**
 * The thieves' fighting pit: a round hall with a palisade ring at its centre,
 * a gallery round it and a corridor in from the north and the south.
 *
 * - **arrival:** at the foot of the south corridor;
 * - **stalls:** on the gallery, two a side and two by the north corridor;
 * - **way out:** in the north corridor;
 * - **payout:** down the south corridor, the upgrades past the diamonds.
 */
function cleanThieves(level: AeLevel, readPrefab: PrefabReader): AeLevel {
  expandPrefabs(level, readPrefab, (p) => p === 'prefabs/misc/arena_base.pfb')
  cropRoom(level, WHOLE)
  return furnish(level, {
    arrival: [0, 370],
    portal: [0, -300],
    stalls: [
      stall('combo', -186, -40),
      stall('offense', -186, 40),
      stall('defense', -76, -158),
      stall('misc', 76, -158),
      stall('power', 186, -40),
      stall('item', 186, 40)
    ],
    diamonds: grid(-40, 310, 6, 2),
    upgrades: grid(-40, 236, 6, 2)
  })
}

//==============================================
// The Petersons' cellar
//==============================================

const BIG_CRATE = 'doodads/generic/containers/crate_wood_16x16.unit'

/** Close an opening `b` with crates standing along the row `y`, and a solid rectangle over all of it. */
function crateUp(level: AeLevel, b: Box, y: number): void {
  for (let x = b.x0 + 8; x < b.x1; x += 16) level.addUnit(BIG_CRATE, x, y)
  solid(level, b)
}

/**
 * The Petersons' storage cellar: a blue-tiled hall with passages round two
 * blocks of shelves. HW2 joins it to three more rooms, whose openings are
 * crated up.
 *
 * - **arrival:** at the foot of the stairs down;
 * - **stalls:** four in the hall under the blocks, two in the store room east;
 * - **way out:** in the passage between the hall and the store room;
 * - **payout:** the diamonds in the hall, the upgrades up the middle passage.
 */
function cleanCellar(level: AeLevel): AeLevel {
  expandPrefabs(level, () => null, NOTHING)
  cropRoom(level, WHOLE)
  // the storage room north-west, the passage north, the way east
  crateUp(level, { x0: -144, y0: -172, x1: -112, y1: -148 }, -152)
  crateUp(level, { x0: 80, y0: -176, x1: 128, y1: -160 }, -164)
  solid(level, { x0: 224, y0: -68, x1: 240, y1: 16 })
  for (const y of [-34, -18, -2]) level.addUnit(BIG_CRATE, 232, y)
  return furnish(level, {
    arrival: [0, 76],
    portal: [107, -96],
    stalls: [
      stall('combo', -74, 14),
      stall('offense', -36, 14),
      stall('defense', 36, 8),
      stall('misc', 72, 8),
      stall('power', 164, -34),
      stall('item', 204, -34)
    ],
    diamonds: grid(-40, 40, 6, 2),
    upgrades: grid(-20, -112, 2, 6, 16)
  })
}

//==============================================
// Hammer Island's hideout
//==============================================

const HIDEOUT_WEST_DOOR = 'doodads/doors/_door_1d_v.unit'
const HIDEOUT_NORTH_DOOR = 'doodads/doors/_door_1d_h.unit'
const HIDEOUT_TABLE = { path: 'doodads/furniture/table_wood_common_round.unit', x: 366, y: -521 }

/**
 * The pirates' hideout under Hammer Island: its palisaded back rooms, from the
 * iron door on the cave to the captain's room. The cave itself stays as
 * scenery behind that door, sealed; the captain's door is taken down.
 *
 * - **arrival:** inside the iron door;
 * - **stalls:** in the captain's room, three a side;
 * - **way out:** at the captain's room's north end;
 * - **payout:** the diamonds where the passage turns, the upgrades in the
 *   barrel room.
 */
function cleanHideout(level: AeLevel): AeLevel {
  expandPrefabs(level, () => null, NOTHING)
  need(level, HIDEOUT_WEST_DOOR, 176, -48)
  const north = need(level, HIDEOUT_NORTH_DOOR, 400, -240)
  // the captain's small table stands where a stall goes
  const table = need(level, HIDEOUT_TABLE.path, HIDEOUT_TABLE.x, HIDEOUT_TABLE.y)
  level.units = level.units.filter((u) => u !== north && u !== table)
  cropRoom(level, WHOLE)
  // the passage's west end, wall to wall: the door shows shut, and nothing opens it
  solid(level, { x0: 172, y0: -84, x1: 196, y1: 0 })
  return furnish(level, {
    arrival: [228, -46],
    portal: [424, -522],
    stalls: [
      stall('combo', 374, -508),
      stall('offense', 374, -461),
      stall('defense', 374, -414),
      stall('misc', 462, -508),
      stall('power', 462, -461),
      stall('item', 462, -414)
    ],
    diamonds: grid(400, -150, 3, 4),
    upgrades: grid(440, -182, 6, 2, 14)
  })
}

export const INTERIOR_ROOMS: readonly Hw2Room[] = [
  {
    id: 'hw2_black_tear_altar',
    label: 'Black Tear Altar (HW2)',
    description:
      'The altar under Fallowfields’ crypt from Hammerwatch 2: an octagonal platform over the void, reached by a bridge, with a stall on each of the lantern stones to the sides and the way on through the teleporter behind the altar.',
    level: 'levels/fallowfields/crypt/black_tear_altar.lvl',
    clean: cleanAltar,
    closedWithin: { x0: -640, y0: -800, x1: 640, y1: 740 }
  },
  {
    id: 'hw2_waynes_hideout',
    label: "Wayne's hideout (HW2)",
    description:
      'A grotto under Fallowfields from Hammerwatch 2, with a pond, a stone hut and a field where the six stalls stand. The way on is the teleporter in the nook east of the pond.',
    level: 'levels/fallowfields/caves/waynes_hideout.lvl',
    clean: cleanWaynes,
    closedWithin: { x0: -400, y0: -360, x1: 480, y1: 500 }
  },
  {
    id: 'hw2_thieves_basement',
    label: "Thieves' Tower basement (HW2)",
    description:
      'The thieves’ fighting pit from Hammerwatch 2: a round hall with a palisade ring at its centre, the stalls on the gallery round it, and the way on through the teleporter in the north corridor.',
    level: 'levels/fallowfields/thievestower/floor_-2.lvl',
    clean: cleanThieves,
    closedWithin: { x0: -400, y0: -680, x1: 400, y1: 680 }
  },
  {
    id: 'hw2_petersons_cellar',
    label: "Petersons' cellar (HW2)",
    description:
      'The Petersons’ blue-tiled storage cellar from Hammerwatch 2, the smallest of its rooms: four stalls in the hall, two in the store room, and the way on through the teleporter in the passage between them.',
    level: 'levels/fallowfields/caves/cellar_petersons.lvl',
    clean: cleanCellar,
    closedWithin: { x0: -248, y0: -248, x1: 256, y1: 248 }
  },
  {
    id: 'hw2_hammer_hideout',
    label: "Hammer Island's hideout (HW2)",
    description:
      'The pirates’ hideout under Hammer Island from Hammerwatch 2: a palisaded passage and barrel room, with the stalls in the captain’s room and the way on through the teleporter at its north end.',
    level: 'levels/hammer_island/hideout_-2.lvl',
    clean: cleanHideout,
    closedWithin: { x0: 168, y0: -640, x1: 640, y1: 80 }
  }
]

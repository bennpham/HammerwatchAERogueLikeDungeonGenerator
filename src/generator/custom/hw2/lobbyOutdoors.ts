/**
 * Hammerwatch 2's towns, camps and shores as lobbies (asked 2026-12-23, from
 * docs/discovery/lobby-candidates.md). The altar, the camp and the two shores
 * are closed by HW2's own coast and forest, and keep their level whole. The two
 * towns are cut out of a region: HW2's palisade closes the streets between
 * their houses, and the region shows `SCENERY` px past it, out of reach.
 */
import type { AeLevel } from '../../ae/model'
import { grow, inside, solid } from '../../lobby/castleBridge'
import type { Box } from '../../lobby/castleBridge'
import { clearTreesOffFences, cropRoom, expandPrefabs, furnish, grid, layFences, stall, thinPlants } from './lobbyKit'
import type { FenceLine, Hw2Room, PrefabReader } from './lobbyKit'

const NOTHING = (): boolean => false

/** How far a region shows past a town's fence: what the village's screen edge needed (asked 2026-11-30). */
const SCENERY = 320

//==============================================
// The altar of the sun (Aridara)
//==============================================

const ARIDARA_BOX: Box = { x0: -1280, y0: -1280, x1: 1792, y1: 1280 }

/**
 * A round stone platform high over Aridara's dunes.
 *
 * - **arrival:** at its centre;
 * - **stalls:** round its rim, three a side;
 * - **way out:** at its north end;
 * - **payout:** south of the arrival, the upgrades below the diamonds.
 */
function cleanAridara(level: AeLevel): AeLevel {
  expandPrefabs(level, () => null, NOTHING)
  cropRoom(level, ARIDARA_BOX)
  return furnish(level, {
    arrival: [0, 0],
    portal: [0, -78],
    stalls: [
      stall('combo', -72, -62),
      stall('offense', -94, -8),
      stall('defense', -80, 42),
      stall('misc', 72, -62),
      stall('power', 94, -8),
      stall('item', 80, 42)
    ],
    diamonds: grid(-40, 42, 6, 2),
    upgrades: grid(-40, 78, 6, 2)
  })
}

//==============================================
// The bandits' camp (Lockdey)
//==============================================

const CAMP_BOX: Box = { x0: -800, y0: -760, x1: 620, y1: 800 }

/**
 * A clearing deep in Lockdey's fir forest, with a campfire and tables.
 *
 * - **arrival:** on the road in from the south;
 * - **stalls:** in the clearing, between the tables and the fire;
 * - **way out:** on the path north;
 * - **payout:** the diamonds along the road, the upgrades at the clearing's edge.
 */
function cleanCamp(level: AeLevel): AeLevel {
  expandPrefabs(level, () => null, NOTHING)
  cropRoom(level, CAMP_BOX)
  return furnish(level, {
    arrival: [-120, 290],
    portal: [22, -128],
    stalls: [
      stall('combo', -92, -58),
      stall('offense', -54, -58),
      stall('defense', -16, -58),
      stall('misc', -76, 0),
      stall('power', -38, 0),
      stall('item', 0, 0)
    ],
    diamonds: grid(-164, 206, 6, 2, 14),
    upgrades: grid(-104, 40, 6, 2, 12)
  })
}

//==============================================
// The Summer Shore
//==============================================

const SHORE_BOX: Box = { x0: -1280, y0: -1088, x1: 1600, y1: 960 }

/**
 * A palm island with a beach house, the boat that brought the party at its
 * pier. The shallows round it are HW2's to wade in.
 *
 * - **arrival:** on the pier;
 * - **stalls:** three on the west beach, three on the lawn south-east;
 * - **way out:** on the east beach;
 * - **payout:** the diamonds before the house, the upgrades by the lawn's stalls.
 */
function cleanShore(level: AeLevel, readPrefab: PrefabReader): AeLevel {
  expandPrefabs(level, readPrefab, (p) => /^prefabs\/(houses\/|misc\/coconutpalm)/.test(p))
  cropRoom(level, SHORE_BOX)
  return furnish(level, {
    arrival: [-480, 4],
    portal: [256, 20],
    stalls: [
      stall('combo', -250, 10),
      stall('offense', -205, 10),
      stall('defense', -160, 10),
      stall('misc', 140, 126),
      stall('power', 185, 126),
      stall('item', 230, 126)
    ],
    diamonds: grid(-24, 6, 6, 2, 14),
    upgrades: grid(72, 176, 6, 2, 14)
  })
}

//==============================================
// Mistdeep
//==============================================

const MARSH_BOX: Box = { x0: -700, y0: -700, x1: 1400, y1: 1300 }

/**
 * The marsh of Mistdeep: an islet of reeds and ferns ringed by water, with
 * paths out to the fir islands round it.
 *
 * - **arrival, stalls, way out, payout:** all on the middle islet, its plants
 *   cleared where they stand.
 */
function cleanMistdeep(level: AeLevel): AeLevel {
  expandPrefabs(level, () => null, NOTHING)
  cropRoom(level, MARSH_BOX)
  thinPlants(level, 2)
  return furnish(level, {
    arrival: [300, 330],
    portal: [424, 214],
    stalls: [
      stall('combo', 276, 176),
      stall('offense', 316, 160),
      stall('defense', 384, 152),
      stall('misc', 430, 160),
      stall('power', 478, 190),
      stall('item', 484, 246)
    ],
    diamonds: grid(356, 288, 6, 2),
    upgrades: grid(340, 330, 6, 2)
  })
}

//==============================================
// Aventurine (Fallowfields)
//==============================================

/** The plaza, between the tavern, the shops and the town hall's street. */
export const AVENTURINE_BOX: Box = { x0: -1424, y0: -520, x1: -776, y1: -130 }

/**
 * Across each street out of the plaza, house to house: north-west between the
 * tall house and the tavern, west, south-west, the stairs south, the rubble by
 * the fenced garden, and east from the garden round to the tavern.
 */
export function aventurineFences(): FenceLine[] {
  return [
    { axis: 'h', at: -520, from: -1328, to: -1200, inward: 1 },
    { axis: 'v', at: -1410, from: -520, to: -328, inward: 1 },
    { axis: 'h', at: -144, from: -1304, to: -1208, inward: -1 },
    { axis: 'h', at: -152, from: -936, to: -888, inward: -1 },
    { axis: 'h', at: -152, from: -808, to: -776, inward: -1 },
    { axis: 'h', at: -488, from: -896, to: -776, inward: 1 },
    { axis: 'v', at: -784, from: -488, to: -310, inward: -1 }
  ]
}

/** Houses, trees, logs and the cliffs round the town; not HW2's traps, ambushes, loot or dialogue. */
const TOWN_PREFABS = /^prefabs\/(houses\/|misc\/(tree|log)|__levels\/(theme|region))/

/**
 * Aventurine's plaza: a fountain ringed by the town's shops and its tavern.
 *
 * - **arrival:** south of the fountain;
 * - **stalls:** three a side of the fountain, south of its two oaks, whose crowns hid them (played 2026-12-23);
 * - **way out:** before the tavern's door;
 * - **payout:** below the stalls, the diamonds west and the upgrades east.
 */
function cleanAventurine(level: AeLevel, readPrefab: PrefabReader): AeLevel {
  const shown = grow(AVENTURINE_BOX, SCENERY, SCENERY)
  level.prefabs = level.prefabs.filter((p) => inside(grow(shown, 256, 256), p.x, p.y))
  expandPrefabs(level, readPrefab, (p) => TOWN_PREFABS.test(p))
  cropRoom(level, shown, 0)
  const fences = aventurineFences()
  layFences(level, fences)
  clearTreesOffFences(level, fences)
  return furnish(level, {
    arrival: [-1057, -204],
    portal: [-930, -396],
    stalls: [
      stall('combo', -1256, -250),
      stall('offense', -1212, -250),
      stall('defense', -1168, -250),
      stall('misc', -948, -250),
      stall('power', -904, -250),
      stall('item', -860, -250)
    ],
    diamonds: grid(-1252, -204, 6, 2),
    upgrades: grid(-944, -204, 6, 2)
  })
}

//==============================================
// The ruins of Sild (Blackbarrow)
//==============================================

/** The ruined town, between the cliffs west, the forest south and the road east. */
export const SILD_BOX: Box = { x0: -700, y0: -216, x1: 80, y1: 360 }

/** Across the moor to the north and west, the way south-west, and the two hollows in the forest south and east. */
export function sildFences(): FenceLine[] {
  return [
    { axis: 'h', at: -216, from: -700, to: 72, inward: 1 },
    { axis: 'v', at: 64, from: -216, to: -40, inward: -1 },
    { axis: 'v', at: -700, from: -216, to: 72, inward: 1 },
    { axis: 'h', at: 250, from: -580, to: -260, inward: -1 },
    { axis: 'v', at: 64, from: 104, to: 296, inward: -1 },
    { axis: 'h', at: 330, from: -240, to: 48, inward: -1 }
  ]
}

/**
 * Sild, in ruins on Blackbarrow's moor, the Obsidian Spire's own country.
 *
 * - **arrival:** by the well;
 * - **stalls:** three a side of the old hall's doorway;
 * - **way out:** in that doorway;
 * - **payout:** east of the well, the diamonds and then the upgrades.
 */
function cleanSild(level: AeLevel, readPrefab: PrefabReader): AeLevel {
  const shown = grow(SILD_BOX, SCENERY, SCENERY)
  level.prefabs = level.prefabs.filter((p) => inside(grow(shown, 256, 256), p.x, p.y))
  expandPrefabs(level, readPrefab, (p) => TOWN_PREFABS.test(p) || p === 'prefabs/misc/sild_ruins.pfb')
  cropRoom(level, shown, 0)
  thinPlants(level, 2)
  const fences = sildFences()
  layFences(level, fences)
  // behind the fir where the two south fences meet
  solid(level, { x0: -276, y0: 256, x1: -232, y1: 344 })
  clearTreesOffFences(level, fences)
  return furnish(level, {
    arrival: [-230, 214],
    portal: [-225, 110],
    stalls: [
      stall('combo', -406, 66),
      stall('offense', -364, 66),
      stall('defense', -322, 66),
      stall('misc', -94, 56),
      stall('power', -52, 56),
      stall('item', -10, 56)
    ],
    diamonds: grid(-160, 118, 6, 2),
    upgrades: grid(-56, 118, 6, 2)
  })
}

export const OUTDOOR_ROOMS: readonly Hw2Room[] = [
  {
    id: 'hw2_aridara_altar',
    label: "Aridara's altar (HW2)",
    description:
      'A round stone platform high over Aridara’s dunes, from Hammerwatch 2: the six stalls round its rim and the way on through the teleporter at its north end.',
    level: 'levels/aridara/altar.lvl',
    clean: cleanAridara,
    closedWithin: { x0: -200, y0: -200, x1: 200, y1: 200 }
  },
  {
    id: 'hw2_bandit_camp',
    label: "Lockdey's bandit camp (HW2)",
    description:
      'A clearing deep in Lockdey’s fir forest from Hammerwatch 2: tables, a campfire and the six stalls between them, with the way on through the teleporter on the path north.',
    level: 'levels/lockdey/bandcamp.lvl',
    clean: cleanCamp,
    closedWithin: { x0: -520, y0: -480, x1: 340, y1: 480 }
  },
  {
    id: 'hw2_summer_shore',
    label: 'Summer Shore (HW2)',
    description:
      'A palm island with a beach house from Hammerwatch 2, the party’s boat at its pier: three stalls on the west beach, three on the lawn, and the way on through the teleporter on the east beach.',
    level: 'levels/summer_shore/_region.lvl',
    clean: cleanShore,
    closedWithin: { x0: -1000, y0: -760, x1: 1100, y1: 800 }
  },
  {
    id: 'hw2_mistdeep',
    label: 'Mistdeep marsh (HW2)',
    description:
      'The marsh of Mistdeep from Hammerwatch 2: the stalls and the way on stand on the islet in its middle, with paths through the reeds to the fir islands round it.',
    level: 'levels/mistdeep/_region.lvl',
    clean: cleanMistdeep,
    closedWithin: { x0: -480, y0: -480, x1: 1020, y1: 1000 }
  },
  {
    id: 'hw2_aventurine',
    label: "Aventurine's plaza (HW2)",
    description:
      'The plaza of Aventurine, Fallowfields’ town in Hammerwatch 2: a fountain with three stalls a side, ringed by the shops and the tavern, its streets fenced off. The way on is the teleporter before the tavern’s door.',
    level: 'levels/fallowfields/_region.lvl',
    clean: cleanAventurine,
    // room for the houses' insides, whose doors open
    closedWithin: grow(AVENTURINE_BOX, 192, 192)
  },
  {
    id: 'hw2_sild',
    label: 'Ruins of Sild (HW2)',
    description:
      'The ruined town of Sild on Blackbarrow’s moor from Hammerwatch 2: the stalls stand among its broken walls, with the way on through the teleporter by the well.',
    level: 'levels/blackbarrow/_region.lvl',
    clean: cleanSild,
    closedWithin: grow(SILD_BOX, 96, 96)
  }
]

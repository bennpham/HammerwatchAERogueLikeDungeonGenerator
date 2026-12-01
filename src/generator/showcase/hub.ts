import { GenerationContext } from '../core/context'
import { defaultParameters } from '../config/parameters'
import { AeLevel } from '../ae/model'
import { emitObjects } from '../ae/emit'
import { TileLayers } from '../ae/tiles'
import { tilesetSize } from '../catalog/assets'
import { Doodad } from '../objects/doodad'
import {
  ICON_EXIT,
  ICON_SPEECH,
  NodeAllPlayersArea,
  NodeAnnounceText,
  NodeGlobalEventTrigger,
  NodeLevelExit,
  NodeLevelStart,
  NodeSetRespawnPoint,
  NodeShowFloatingText,
  NodeUseTrigger,
  SensorShape
} from '../objects/nodes'
import { GATHER_PARTY_TEXT } from '../objects/objectSet'
import { coastFence } from '../world/coast'

/**
 * The showcase's first level: one big open field of grass, the party in the
 * middle, and a portal per campaign with an NPC beside it.
 *
 * Both are press-F, AE's way: F on a portal leaves (the generator's exit rig,
 * `buildExitRig`: the whole party on the pad), F on an NPC names where its
 * portal leads, as a banner (`AnnounceText`, title "<group>:" over the preset)
 * and a line floating up from the NPC (`ShowFloatingText`, the pickup font).
 * AE has no hit-to-talk rig and no speech bubble script: its NPCs talk through
 * dialog files (`tweak/dialogs/*.sval`), which a stock-only scenario cannot
 * add to.
 *
 * Stock pieces, each from a stock level:
 * - grass: `tilesets/grass_1_default.tileset`, under the
 *   `effects/lighting/outlook.env` light, as Shaftlocke's `hwr/town.lvl`;
 * - the portal: `doodads/generic/teleport_mt.unit`, Castle `level_1.lvl`'s
 *   (and every generated lobby portal);
 * - NPCs: `doodads/generic/npc_*.unit` sprites, static doodads with no dialog
 *   of their own, as the Sun Temple hub (`level_hub.lvl`) stands
 *   `npc_dungeonvendor_desert`;
 * - the edge: the World tab's invisible fence (`coastFence`).
 *
 * Hand-placed, not generated: it draws nothing from any stream, so it is the
 * same bytes for the same rows every time.
 */

/** One portal: what its NPC says, and where it leads. */
export interface HubEntry {
  /** the preset group's label, the banner's title (`Classic`) */
  group: string
  /** the preset's label (`Castle (default)`) */
  preset: string
  /** the scenario path of the level it leads to */
  level: string
  /** the StartID it arrives at there */
  startId: string
}

export interface HubOptions {
  /** side of the square field, in tiles */
  size?: number
  /** `true` (default) also floats the label up from the NPC; `false` shows the banner only */
  floatingText?: boolean
  /** a banner shown once when the hub loads; empty for none */
  welcome?: string
}

export const HUB_TILESET = 'tilesets/grass_1_default.tileset'
export const HUB_ENVIRONMENT = 'effects/lighting/outlook.env'
export const HUB_PORTAL = 'doodads/generic/teleport_mt.unit'
export const HUB_DEFAULT_SIZE = 160
/** tiles between two portals of a row */
export const HUB_COLUMN_SPACING = 10
/** tiles between two rows */
export const HUB_ROW_SPACING = 12
/** how far left of its portal an NPC stands */
export const HUB_NPC_OFFSET = 3
/** how long the NPC's banner stays up, ms */
export const HUB_BANNER_MS = 4000

/** The NPCs, used round-robin: stock sprites with no dialog of their own. */
export const HUB_NPCS: readonly string[] = [
  'doodads/generic/npc_wizard.unit',
  'doodads/generic/npc_mayor.unit',
  'doodads/generic/npc_priest.unit',
  'doodads/generic/npc_blacksmith.unit',
  'doodads/generic/npc_guard_captain.unit',
  'doodads/generic/npc_librarian.unit',
  'doodads/generic/npc_thief.unit',
  'doodads/generic/npc_trader.unit',
  'doodads/generic/npc_barkeep.unit'
]

/**
 * AE reads a text that starts with `.` as a string key
 * (`Resources::GetString`), so a label may not; nor may it be empty.
 */
function assertShowable(text: string, what: string): void {
  if (text.trim() === '' || text.startsWith('.')) throw new Error(`${what} must be plain text, not "${text}"`)
}

/**
 * Row offsets from the centre: half the rows above the start, half below, and
 * never one through it: the nearest row sits half a spacing away whatever the
 * count.
 */
export function hubRowOffsets(rows: number): number[] {
  const above = Math.floor(rows / 2)
  const offsets: number[] = []
  for (let i = 0; i < rows; i++) {
    offsets.push(i < above ? -(HUB_ROW_SPACING / 2 + (above - 1 - i) * HUB_ROW_SPACING) : HUB_ROW_SPACING / 2 + (i - above) * HUB_ROW_SPACING)
  }
  return offsets
}

/**
 * The hub level: `rows` is one row of portals per list, top to bottom in that
 * order, each centred left to right. The field is `size` tiles square with a
 * tile of fence round it; the party starts at its centre.
 */
export function buildShowcaseHub(rows: readonly (readonly HubEntry[])[], options: HubOptions = {}): AeLevel {
  const size = options.size ?? HUB_DEFAULT_SIZE
  const floating = options.floatingText ?? true
  const widest = Math.max(0, ...rows.map((r) => r.length))
  const spanX = (widest - 1) * HUB_COLUMN_SPACING + 2 * HUB_NPC_OFFSET
  const spanY = rows.length * HUB_ROW_SPACING
  if (spanX + 8 > size || spanY + 8 > size) {
    throw new Error(`The hub is ${size} tiles across, too small for ${rows.length} rows of up to ${widest} portals.`)
  }

  const ctx = new GenerationContext(defaultParameters(), 0, 'showcase')
  ctx.clearLevel()
  // the field is tiles 1..size of a (size + 2)-tile grid, the fence round it
  const side = size + 2
  const centre = 1 + size / 2

  // the new-game spawn: the hub is the scenario's start level
  new NodeLevelStart(ctx, centre + 0.5, centre + 0.5)

  if (options.welcome !== undefined && options.welcome !== '') {
    assertShowable(options.welcome, 'The hub welcome')
    const loaded = new NodeGlobalEventTrigger(ctx, centre + 0.5, centre - 1.5, 'LevelLoaded')
    const announce = new NodeAnnounceText(ctx, centre + 1.5, centre - 1.5)
    announce.setText(options.welcome)
    announce.textType = 0
    announce.time = 8000
    loaded.connectTo(announce)
  }

  const offsets = hubRowOffsets(rows.length)
  let npcIndex = 0
  rows.forEach((row, r) => {
    const y = centre + offsets[r] + 0.5
    row.forEach((entry, c) => {
      assertShowable(entry.group, 'A group label')
      assertShowable(entry.preset, 'A preset label')
      const x = centre + (c - (row.length - 1) / 2) * HUB_COLUMN_SPACING + 0.5

      // the portal: press F with the whole party on the pad
      Doodad.prop(ctx, x, y, HUB_PORTAL)
      const pad = new SensorShape(ctx, x, y)
      pad.width = 3
      pad.height = 3
      const use = new NodeUseTrigger(ctx, x, y + 2, ICON_EXIT)
      use.label = `Exit ${entry.preset}`
      use.connectToShape(pad)
      const all = new NodeAllPlayersArea(ctx, x + 1, y + 2)
      all.area.push(pad)
      use.connectTo(all)
      all.onTrue.push(new NodeSetRespawnPoint(ctx, x + 2, y + 2, entry.startId), new NodeLevelExit(ctx, x + 2, y + 3, entry.level, entry.startId))
      const gather = new NodeAnnounceText(ctx, x + 1, y + 3)
      gather.setText(GATHER_PARTY_TEXT)
      gather.textType = 2
      all.onFalse.push(gather)

      // the NPC: press F to hear where the portal leads
      const nx = x - HUB_NPC_OFFSET
      Doodad.prop(ctx, nx, y, HUB_NPCS[npcIndex % HUB_NPCS.length])
      npcIndex += 1
      const near = new SensorShape(ctx, nx, y)
      near.width = 2
      near.height = 2
      const talk = new NodeUseTrigger(ctx, nx, y - 2, ICON_SPEECH)
      talk.label = `Talk ${entry.preset}`
      talk.connectToShape(near)
      const banner = new NodeAnnounceText(ctx, nx + 1, y - 2)
      banner.title = `${entry.group}:`
      banner.setText(entry.preset)
      banner.textType = 0
      banner.time = HUB_BANNER_MS
      talk.connectTo(banner)
      if (floating) talk.connectTo(new NodeShowFloatingText(ctx, nx, y - 1.5, `${entry.group}: ${entry.preset}`))
    })
  })

  const level = new AeLevel(HUB_ENVIRONMENT)
  const land = new Uint8Array(side * side)
  const grass: Array<[number, number]> = []
  for (let ty = 1; ty <= size; ty++) {
    for (let tx = 1; tx <= size; tx++) {
      land[ty * side + tx] = 1
      grass.push([tx, ty])
    }
  }
  const layers = new TileLayers(tilesetSize)
  layers.paint16(HUB_TILESET, grass)
  level.tileCells = layers.cells()
  emitObjects(level, ctx)
  for (const u of coastFence(side, side, land)) level.units.push({ ...u, id: ctx.idCounter++ })
  return level
}

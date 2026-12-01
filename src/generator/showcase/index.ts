import { renderLevel } from '../ae/levelWriter'
import { campaignOrder, floorId, slotEntryId } from '../campaign'
import { campaignCounts } from '../config/parameters'
import type { DungeonParameters } from '../config/parameters'
import { environmentOverrides } from '../lighting'
import type { Brightness } from '../lighting'
import { HUB_ENVIRONMENT, buildShowcaseHub } from './hub'
import type { HubEntry, HubOptions } from './hub'
import { mergeShowcase, partEntry } from './merge'
import type { MergedShowcase, ShowcasePart } from './merge'

/**
 * The Workshop showcase (`npm run showcase`, `scripts/dev/build-showcase.ts`):
 * every stock-only campaign preset, freshly generated, behind one hub with a
 * portal each. Each chain keeps its own levels and its own ending; none leads
 * to another. Not reachable from the app's UI: a release tool.
 */

export { HUB_DEFAULT_SIZE, HUB_ENVIRONMENT, HUB_NPCS, HUB_PORTAL, HUB_TILESET, buildShowcaseHub, hubRowOffsets } from './hub'
export type { HubEntry, HubOptions } from './hub'
export { hubLevelPath, mergeShowcase, mergedLevelPath, partEntry, partStartPath } from './merge'
export type { MergeInput, MergedShowcase, PartEntry, ShowcasePart } from './merge'
export { isStockAssetPath, stockOnlyIssues } from './stock'
export type { StockCheckInput, StockCheckOptions, StockIssue } from './stock'

export interface ShowcaseCampaign extends ShowcasePart {
  /** the hub row it stands in; rows keep the order their first campaign comes in */
  row: string
  /** its preset group's label, the NPC's first line */
  group: string
  /** its preset's label, the NPC's second line */
  preset: string
}

export interface ShowcaseInput {
  scenarioId: string
  campaigns: readonly ShowcaseCampaign[]
  name: string
  description: string
  logo: string
  hub?: HubOptions
  /** the hub's lighting, as the campaigns' brightness setting lifts theirs (default `brighter`) */
  brightness?: Brightness
}

/**
 * The StartID a campaign's start level answers to: its first slot's stem, as
 * `generateDungeon` picks it.
 */
export function campaignStartId(params: DungeonParameters): string {
  const order = campaignOrder(campaignCounts(params), params.levelOrder)
  return order.length > 0 ? slotEntryId(order[0]) : floorId(0)
}

/** A preset id as a level-file prefix: lower-case letters, digits and `_`. */
export function showcasePrefix(presetId: string): string {
  return presetId.toLowerCase().replace(/[^a-z0-9]+/g, '_')
}

export function buildShowcase(input: ShowcaseInput): MergedShowcase {
  const rows = new Map<string, HubEntry[]>()
  for (const c of input.campaigns) {
    const row = rows.get(c.row) ?? []
    row.push({ group: c.group, preset: c.preset, ...partEntry(input.scenarioId, c) })
    rows.set(c.row, row)
  }
  return mergeShowcase({
    scenarioId: input.scenarioId,
    parts: input.campaigns,
    hubLevel: renderLevel(buildShowcaseHub([...rows.values()], input.hub)),
    hubOverrides: environmentOverrides([HUB_ENVIRONMENT], input.brightness ?? 'brighter'),
    name: input.name,
    description: input.description,
    logo: input.logo
  })
}

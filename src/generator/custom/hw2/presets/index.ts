/**
 * The Hammerwatch 2 campaign presets (docs/plans/hammerwatch-2-presets.md):
 * the preset dialog's "Hammerwatch 2" group, offered only while HW2 is loaded.
 *
 * They are kept out of `CAMPAIGN_PRESETS`, which stays stock content: every
 * stock preset must validate with nothing loaded. `campaignPresetById` finds
 * both.
 *
 * Type-only import of `CampaignPreset`: presets.ts imports this file.
 */

import type { CampaignPreset } from '../../../config/presets'
import { CLASSIC_TIERS, TIER_LABELS, classicTier } from './classic'
import { TIER_PLAYER_PRESET } from './common'
import type { Hw2Tier } from './common'
import { TWISTS, TWIST_BLURBS, TWIST_LABELS, twist } from './twists'
import { HW2_CAMPAIGN_MODE } from './campaign'
import { HW2_CLAUDE_PRESETS } from './claude'

/** The group's subsections, in the order the dialog shows them. */
export type Hw2PresetSectionId = 'classicTiers' | 'classicTwists' | 'campaign' | 'claude' | 'claudeWorld'

export const HW2_PRESET_SECTIONS: readonly { id: Hw2PresetSectionId; label: string }[] = [
  { id: 'classicTiers', label: 'Classic: Tiers' },
  { id: 'classicTwists', label: 'Classic: HW2 twists' },
  { id: 'campaign', label: 'Campaign Mode' },
  { id: 'claude', label: 'Claude Generated' },
  { id: 'claudeWorld', label: 'Claude Generated Open World' }
]

/** The tier a preset starts on, for its description. */
function startsOn(tier: Hw2Tier): string {
  return `Starts on the ${TIER_PLAYER_PRESET[tier].replace('hw2-level-', 'HW2 level-')} player preset.`
}

const TIER_BLURB: Readonly<Record<Hw2Tier, string>> = {
  1: 'Pirates, beetles, grey wolves and the first horde, with the late castle’s skeletons, liches and mini-bosses mixed in. Sinkage, Barrington, the Lich or Krilith waits in the arena.',
  2: 'Thieves, corsairs, the horde and the empire’s pikes, then worgs and trolls, among AE mini-bosses and towers. Barrington, Dace Arden, Shock Widow or the Golem in the arena.',
  3: 'Trolls, archons, the empire’s footmen and the first of the rotten, AE mini-bosses en masse; the Golem holds floor 4 and Blight floor 7. Shock Widow, Dace Arden or Malgar in the arena.',
  4: 'The rotten, templars and archon advocates, with AE mini-bosses as packs and five AE bosses holding floors 2–6. Judge Supreme, Blight or Doombringer in the arena.'
}

const CLASSIC: readonly CampaignPreset[] = CLASSIC_TIERS.map((def) => ({
  id: `hw2-classic-tier-${def.tier}`,
  label: TIER_LABELS[def.tier],
  description: `Seven floors down Hammerwatch 2’s dungeon, from the prison to the obsidian spire, then the boss in the throne room and an escape floor. ${TIER_BLURB[def.tier]} ${startsOn(def.tier)}`,
  group: 'hw2' as const,
  source: 'hw2' as const,
  section: 'classicTiers' as const,
  playerPreset: TIER_PLAYER_PRESET[def.tier],
  build: () => classicTier(def)
}))

const TWISTED: readonly CampaignPreset[] = TWISTS.map((def) => ({
  id: `hw2-twist-${def.stock}`,
  label: TWIST_LABELS[def.stock],
  description: `${TWIST_BLURBS[def.stock]} ${startsOn(def.tier)}`,
  group: 'hw2' as const,
  source: 'hw2' as const,
  section: 'classicTwists' as const,
  playerPreset: TIER_PLAYER_PRESET[def.tier],
  build: () => twist(def)
}))

// every Campaign Mode preset starts its party at level 1 (campaign.ts)
const CAMPAIGN_MODE: readonly CampaignPreset[] = HW2_CAMPAIGN_MODE.map((def) => ({
  ...def,
  group: 'hw2' as const,
  source: 'hw2' as const,
  section: 'campaign' as const,
  playerPreset: TIER_PLAYER_PRESET[1]
}))

const CLAUDE: readonly CampaignPreset[] = HW2_CLAUDE_PRESETS.map((def) => ({
  id: def.id,
  label: def.label,
  description: `${def.description} ${startsOn(def.tier)}`,
  group: 'hw2' as const,
  source: 'hw2' as const,
  section: def.world ? ('claudeWorld' as const) : ('claude' as const),
  playerPreset: TIER_PLAYER_PRESET[def.tier],
  build: def.build
}))

export const HW2_CAMPAIGN_PRESETS: readonly CampaignPreset[] = [...CLASSIC, ...TWISTED, ...CAMPAIGN_MODE, ...CLAUDE]

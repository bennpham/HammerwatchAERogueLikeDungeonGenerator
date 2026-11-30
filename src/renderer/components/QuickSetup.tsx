import React from 'react'
import {
  ORIGINAL_TOGGLES,
  PLAYER_LEVELS_MAX,
  STAT_GROUPS,
  applyChainLevels,
  applyEverythingFree,
  applyFullyUpgraded,
  applyGroupFactor,
  applySpeedMode,
  classLabel,
  classesIn,
  deriveGroupFactor,
  deriveSpeedMode,
  isOriginalToggleOn,
  setClassSpeed,
  setOriginalToggle,
  setEveryoneSpeed,
  setGroupSpeed,
  speedGroupOf,
  speedOf,
  totalShopCost
} from '../../generator'
import type { PlayerTweaks, SpeedMode } from '../../generator'
import { BoolField, CurveField, Subsection, ToggleGroup } from './fields'
import { usePlayerData } from '../customContent'

interface QuickSetupProps {
  tweaks: PlayerTweaks
  onChange: (tweaks: PlayerTweaks) => void
}

const gold = (value: number): string => value.toLocaleString('en-US')

const SPEED_MODES: Array<{ value: SpeedMode; label: string; title: string }> = [
  {
    value: 'everyone',
    label: 'Everyone',
    title: 'One speed for every class, like the original Hammerwatch'
  },
  {
    value: 'group',
    label: 'Melee vs ranged',
    title: 'Melee classes (paladin, thief, warlock, and class mods that use the melee speed) and ranged classes apart, like AE ships'
  },
  {
    value: 'class',
    label: 'Per class',
    title: 'Each class its own speed; the generator gives each class its own copy of the speed skill'
  }
]

/**
 * Whole-roster knobs above the per-class sections. It owns no state: every
 * knob reads its value back out of `tweaks` and writes ordinary `player.*`
 * overrides, so what it sets shows (and stays editable) in the sections below
 * and exports to parameters.txt. Multipliers are measured from stock, so ×2
 * set twice is still ×2.
 */
export function QuickSetup({ tweaks, onChange }: QuickSetupProps) {
  const data = usePlayerData()
  const speedMode = deriveSpeedMode(tweaks, data)
  const [tierCount, setTierCount] = React.useState(10)

  return (
    <>
      <p className="hint">
        Multiplies a stat everywhere it appears: the class&apos;s start, every skill and every upgrade tier, across all
        seven classes. <code>×1</code> is stock and stores nothing. Switch to the <strong>Loadout</strong> tab to see what a
        character ends up with.
      </p>

      <Subsection title="Multipliers" defaultOpen>
        <div className="field-grid">
          {STAT_GROUPS.map((group) => {
            const factor = deriveGroupFactor(group.id, tweaks, data)
            return (
              <CurveField
                key={group.id}
                label={`${group.label} ×${factor === null ? ' · custom' : ''}`}
                value={factor ?? 1}
                step={0.1}
                onChange={(v) => {
                  if (Number.isFinite(v) && v >= 0) onChange(applyGroupFactor(group.id, v, tweaks, data))
                }}
                title={group.description}
              />
            )
          })}
        </div>
        <p className="hint">Gold to buy every skill and upgrade, all classes: {gold(totalShopCost(tweaks, data))}.</p>
      </Subsection>

      <Subsection title="Move speed" defaultOpen>
        <ToggleGroup
          label="set speed for"
          value={speedMode}
          options={SPEED_MODES}
          onChange={(mode) => onChange(applySpeedMode(mode, tweaks, data))}
        />
        <div className="field-grid">
          {speedMode === 'everyone' && (
            <CurveField
              label="everyone"
              value={speedOf(tweaks, 'ranged')}
              step={0.05}
              onChange={(v) => Number.isFinite(v) && onChange(setEveryoneSpeed(tweaks, v, data))}
            />
          )}
          {speedMode === 'group' &&
            (['melee', 'ranged'] as const).map((group) => (
              <CurveField
                key={group}
                label={`${group} (${classesIn(group, data).map((id) => classLabel(id, data)).join(', ')})`}
                value={speedOf(tweaks, group)}
                step={0.05}
                onChange={(v) => Number.isFinite(v) && onChange(setGroupSpeed(tweaks, group, v))}
              />
            ))}
          {speedMode === 'class' &&
            data.classes.map((c) => (
              <CurveField
                key={c.id}
                label={classLabel(c.id, data)}
                value={speedOf(tweaks, speedGroupOf(c.id, data), c.id)}
                step={0.05}
                onChange={(v) => Number.isFinite(v) && onChange(setClassSpeed(tweaks, c.id, v, data))}
              />
            ))}
        </div>
        <p className="hint">
          A multiplier on the base walking speed. AE ships ranged classes at 1.0 and melee classes at 1.2; the original game
          had 0.9 for everyone. The three speed upgrades in the shop follow at +0.1 each.
        </p>
      </Subsection>

      <Subsection title="Upgrade tiers">
        <div className="quick-setup-presets tier-count-row">
          <CurveField label="tiers per upgrade" value={tierCount} step={1} onChange={setTierCount} />
          <button
            type="button"
            disabled={!Number.isInteger(tierCount) || tierCount < 1 || tierCount > PLAYER_LEVELS_MAX}
            onClick={() => onChange(applyChainLevels(tweaks, tierCount, data))}
          >
            Apply to every upgrade
          </button>
          <button type="button" onClick={() => onChange(applyChainLevels(tweaks, 'stock', data))}>
            Stock tiers
          </button>
        </div>
        <p className="hint">
          Gives every skill upgrade this many tiers (1 to {PLAYER_LEVELS_MAX}; AE has no cap). An added tier copies the last
          one and carries on its step — health, damage, prices — and a chance closes in on 99%. Each skill below has its own{' '}
          <strong>− / +</strong> as well, and every added tier stays editable. Added tiers sell in the shop columns at tier 5,
          so a lobby needs those columns to sell them. Upgrades whose last tier has no number to raise (a meteor&apos;s count)
          stay at stock.
        </p>
      </Subsection>

      <Subsection title="Original Hammerwatch feel">
        {ORIGINAL_TOGGLES.map((t) => (
          <BoolField
            key={t.id}
            label={t.label}
            title={t.description}
            checked={isOriginalToggleOn(t.id, tweaks)}
            onChange={(on) => onChange(setOriginalToggle(t.id, on, tweaks))}
          />
        ))}
        <p className="hint">
          How the original game played where AE changed it in the skills themselves rather than in a number you&apos;d find
          on a stat sheet. Each switch sets a few skill values below (hover for which); unticking puts them back to AE stock.
        </p>
      </Subsection>

      <Subsection title="Shortcuts" defaultOpen>
        <div className="quick-setup-presets">
          <button type="button" onClick={() => onChange(applyEverythingFree(tweaks, data))}>
            Everything free
          </button>
          <button type="button" onClick={() => onChange(applyFullyUpgraded(tweaks, data))}>
            Fully upgraded
          </button>
          <button type="button" onClick={() => onChange({})}>
            Reset to AE stock
          </button>
        </div>
        <p className="hint">
          <strong>Everything free</strong> sets every price to 0: skills, upgrades, potions and items.{' '}
          <strong>Fully upgraded</strong> gives every class every one of its skills and upgrades from the start, each at its
          top tier, added tiers included (combo too), so the skill vendors have nothing left to sell. Tiers you add after
          pressing it stay for sale. Potions and items keep their prices.{' '}
          <strong>Reset</strong> clears every player setting.
        </p>
      </Subsection>
    </>
  )
}

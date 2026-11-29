import React, { useRef, useState } from 'react'
import {
  CAMPAIGN_PRESETS,
  HW2_CAMPAIGN_PRESETS,
  HW2_PRESET_SECTIONS,
  PLAYER_PRESETS,
  PLAYER_PRESET_GROUPS,
  PRESET_GROUPS
} from '../../generator'
import type { CampaignPreset, PlayerPresetGroupId, PresetGroupId } from '../../generator'
import { useContentSources } from '../customContent'

/** The one group open when the dialog first shows — Classic holds the default Castle. */
const DEFAULT_OPEN_GROUP: PresetGroupId = 'classic'

/** The same on the Player presets tab — Generic, the AE-based builds. */
const DEFAULT_OPEN_PLAYER_GROUP: PlayerPresetGroupId = 'generic'

interface PresetGuideProps {
  /** Loads a campaign preset by id — replaces the whole parameter set. */
  onLoad: (id: string) => void
  /** Loads a player preset by id — replaces only the Player tab. */
  onLoadPlayer: (id: string) => void
  disabled?: boolean
}

interface PresetRowProps {
  label: string
  description: string
  disabled?: boolean
  onLoad: () => void
}

function PresetRow({ label, description, disabled, onLoad }: PresetRowProps) {
  return (
    <div className="preset-guide-row">
      <div>
        <dt>{label}</dt>
        <dd>{description}</dd>
      </div>
      <button type="button" disabled={disabled} onClick={onLoad}>
        Load
      </button>
    </div>
  )
}

/**
 * The header's "Load preset…" button and the dialog it opens: every preset with
 * its description and a Load button. This is the only way to load a preset —
 * the quick dropdown it replaced (issue #77) let one misclick overwrite a
 * parameter set before it had been exported, so a preset is now picked after
 * reading what it does.
 *
 * Two tabs. Campaign presets replace everything; each group is a native
 * `<details>`, all collapsed but Classic (Generic on the Player tab), so the list starts as a handful of
 * headers rather than a long scroll. Player presets replace only the Player tab, the
 * same as importing a playersettings.txt, so they layer onto a campaign.
 *
 * A native `<dialog>` opened with `showModal()` supplies the backdrop,
 * Escape-to-close and focus handling; clicking the backdrop also closes it.
 */
export function PresetGuide({ onLoad, onLoadPlayer, disabled }: PresetGuideProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [tab, setTab] = useState<'campaign' | 'player'>('campaign')
  const close = () => dialog.current?.close()
  // the Hammerwatch 2 group, only while HW2 is loaded ("Load custom")
  const hw2 = useContentSources().sources.includes('hw2') ? HW2_CAMPAIGN_PRESETS : []

  const rows = (presets: readonly CampaignPreset[]) => (
    <dl>
      {presets.map((preset) => (
        <PresetRow
          key={preset.id}
          label={preset.label}
          description={preset.description}
          disabled={disabled}
          onLoad={() => {
            onLoad(preset.id)
            close()
          }}
        />
      ))}
    </dl>
  )

  return (
    <>
      <button
        type="button"
        className="preset-load-button"
        disabled={disabled}
        title="Browse the presets and load one"
        onClick={() => dialog.current?.showModal()}
      >
        Load preset…
      </button>
      <dialog
        ref={dialog}
        className="preset-guide"
        aria-labelledby="preset-guide-title"
        onClick={(e) => {
          // a click on the dialog element itself is a click on the backdrop
          if (e.target === dialog.current) close()
        }}
      >
        <div className="preset-guide-body">
          <div className="preset-guide-head">
            <h2 id="preset-guide-title">Presets</h2>
            <button type="button" onClick={close} aria-label="Close">
              ✕
            </button>
          </div>
          <div className="panel-tabs preset-guide-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'campaign'}
              className={tab === 'campaign' ? 'tab active' : 'tab'}
              onClick={() => setTab('campaign')}
            >
              Campaign presets
              <span className="tab-count">{CAMPAIGN_PRESETS.length + hw2.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'player'}
              className={tab === 'player' ? 'tab active' : 'tab'}
              onClick={() => setTab('player')}
            >
              Player presets
              <span className="tab-count">{PLAYER_PRESETS.length}</span>
            </button>
          </div>

          {tab === 'campaign' ? (
            <>
              <p className="preset-guide-note">
                Loading a campaign preset replaces everything on the Lobby, Dungeon, Arena, Floor order and
                Player tabs.
              </p>
              {PRESET_GROUPS.map((group) => {
                const presets = CAMPAIGN_PRESETS.filter((preset) => preset.group === group.id)
                return (
                  <details key={group.id} className="preset-group" open={group.id === DEFAULT_OPEN_GROUP}>
                    <summary>
                      {group.label}
                      <span className="preset-group-count">{presets.length}</span>
                    </summary>
                    {rows(presets)}
                  </details>
                )
              })}
              {hw2.length > 0 && (
                // one group for the source, its subsections nested inside, all collapsed
                <details className="preset-group">
                  <summary>
                    Hammerwatch 2
                    <span className="preset-group-count">{hw2.length}</span>
                  </summary>
                  {HW2_PRESET_SECTIONS.map((section) => {
                    const presets = hw2.filter((preset) => preset.section === section.id)
                    if (presets.length === 0) return null
                    return (
                      <details key={section.id} className="preset-group preset-subgroup">
                        <summary>
                          {section.label}
                          <span className="preset-group-count">{presets.length}</span>
                        </summary>
                        {rows(presets)}
                      </details>
                    )
                  })}
                </details>
              )}
            </>
          ) : (
            <>
              <p className="preset-guide-note">
                Loading a player preset replaces only the Player tab, so load a campaign preset first.
              </p>
              <p className="preset-guide-note">
                The stock campaign presets aren&apos;t tuned for the Hammerwatch 2 ones: its Endgame (level 50) bodies
                have several times stock health, and outlast every timer and boss there. With Hammerwatch 2 loaded, the
                campaign tab&apos;s Hammerwatch 2 group is tuned for them and loads them itself.
              </p>
              {PLAYER_PRESETS.length === 0 ? (
                <p className="preset-guide-empty">No player presets yet.</p>
              ) : (
                // same collapsible sections as the campaign tab, Generic open
                // and the rest collapsed, like Classic on the campaign tab
                PLAYER_PRESET_GROUPS.map((group) => {
                  const presets = PLAYER_PRESETS.filter((preset) => preset.group === group.id)
                  if (presets.length === 0) return null
                  return (
                    <details key={group.id} className="preset-group" open={group.id === DEFAULT_OPEN_PLAYER_GROUP}>
                      <summary>
                        {group.label}
                        <span className="preset-group-count">{presets.length}</span>
                      </summary>
                      <dl>
                        {presets.map((preset) => (
                          <PresetRow
                            key={preset.id}
                            label={preset.label}
                            description={preset.description}
                            disabled={disabled}
                            onLoad={() => {
                              onLoadPlayer(preset.id)
                              close()
                            }}
                          />
                        ))}
                      </dl>
                    </details>
                  )
                })
              )}
            </>
          )}
        </div>
      </dialog>
    </>
  )
}

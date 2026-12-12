import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  arenaMode,
  campaignPresetById,
  defaultParameters,
  floorMystery,
  playerDataFor,
  playerPresetById,
  presetModTweaks,
  prunePlayerTweaks,
  validateParameters
} from '../generator'
import type { DungeonParameters, PlayerTweaks } from '../generator'
import type { AppSettings, ClassModsState, GenerateResponse, Hw2Status } from '../shared/ipc'
import type { ContentContext } from '../generator'
import { LoadCustomDialog } from './components/LoadCustomDialog'
import { ContentSourcesContext } from './customContent'
import { ParameterForm } from './components/ParameterForm'
import { PlayerForm } from './components/PlayerForm'
import { LobbyForm } from './components/LobbyForm'
import { BossForm } from './components/BossForm'
import { WorldForm } from './components/WorldForm'
import { FloorOrderEditor } from './components/FloorOrderEditor'
import { LevelPreview } from './components/LevelPreview'
import { LoadoutSheet } from './components/LoadoutSheet'
import { OutputPanel } from './components/OutputPanel'
import { PresetGuide } from './components/PresetGuide'
import { HeaderGuide } from './components/HeaderGuide'
import { ConfirmButton } from './components/ConfirmButton'
import { PresetChat } from './components/PresetChat'
import type { LlmConfig } from '../shared/llm/types'

/**
 * The ticked class mods (Load custom) are app state, like a loaded HW2: a
 * campaign carries them unless its parameters already name the mods it
 * carries (an imported parameters.txt).
 */
function carryingTicked(p: DungeonParameters, ticked: ClassModsState): DungeonParameters {
  if (p.classMods !== undefined || ticked.loaded.length === 0) return p
  return carrying(p, ticked.loaded.map((m) => m.id), ticked)
}

/**
 * The parameters carrying exactly the mods `ids`, and leaving out the classes
 * of them that are unticked in Load custom (`classModOmit`, a Hammerwatch 2
 * build); each key is dropped when empty.
 */
function carrying(p: DungeonParameters, ids: readonly string[], state: ClassModsState): DungeonParameters {
  const out = { ...p }
  if (ids.length > 0) out.classMods = [...ids]
  else delete out.classMods
  const omit = state.mods.filter((m) => ids.includes(m.id)).flatMap((m) => m.classList.filter((c) => !c.enabled).map((c) => c.id))
  if (omit.length > 0) out.classModOmit = omit
  else delete out.classModOmit
  return out
}

interface Toast {
  kind: 'ok' | 'error' | 'info'
  text: string
  /** shown as an Undo button when present */
  undo?: () => void
}

export function App() {
  const [params, setParams] = useState<DungeonParameters>(defaultParameters)
  const [settings, setSettings] = useState<AppSettings>({
    hammerwatchPath: '',
    cleanupFiles: true,
    writeDescription: false,
    hw2Path: '',
    classModFolders: [],
    enabledClassMods: [],
    disabledClassModClasses: []
  })
  const [seedInput, setSeedInput] = useState('')
  const [busy, setBusy] = useState(false)
  /** a generation is running in main's worker; the Generate button turns into Cancel */
  const [generating, setGenerating] = useState(false)
  const [result, setResult] = useState<GenerateResponse | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  // null until main answers; the chat icon is not drawn before then
  const [llmConfig, setLlmConfig] = useState<LlmConfig | null>(null)
  // the lobby is where a run starts, so it is where the app opens; the dungeon
  // and player passes are the optional ones
  const [leftTab, setLeftTab] = useState<'lobby' | 'dungeon' | 'boss' | 'world' | 'order' | 'player'>('lobby')
  const [rightTab, setRightTab] = useState<'preview' | 'loadout'>('preview')
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  // Load custom (experimental): the Hammerwatch 2 folder's status, null when none is set
  const [hw2, setHw2] = useState<Hw2Status | null>(null)
  // and the workshop class mods found, with the ticked ones' snapshots
  const [classMods, setClassMods] = useState<ClassModsState>({ mods: [], folders: [], loaded: [] })
  const content = useMemo<ContentContext>(
    () => ({ sources: hw2?.ok === true ? ['hw2'] : [], classMods: classMods.loaded }),
    [hw2, classMods]
  )
  const playerData = useMemo(() => playerDataFor(content), [content])
  const validation = useMemo(() => validateParameters(params, content), [params, content])
  const tweakCount = useMemo(
    () => Object.keys(prunePlayerTweaks(params.playerTweaks ?? {}, playerData)).length,
    [params.playerTweaks, playerData]
  )

  const dungeonTabBadge = useMemo(() => {
    const bossCount = (params.levelBoss ?? []).slice(0, params.levels).filter((b) => b.enabled).length
    const mysteryCount = Array.from({ length: Math.max(params.levels, 0) || 0 }, (_, i) => floorMystery(params, i)).filter(
      (f) => f !== undefined
    ).length
    return [
      `${params.levels} floors`,
      bossCount > 0 && `${bossCount} boss`,
      mysteryCount > 0 && `${mysteryCount} mystery`
    ]
      .filter((p): p is string => p !== false)
      .join(' · ')
  }, [params.levels, params.levelBoss, params.levelMystery, params.mysteryButtons])

  const arenaTabBadge = useMemo(() => {
    if (!params.boss.enabled) return 'off'
    const fights = params.boss.fights ?? []
    if (fights.length === 0) return 'off'
    const bossCount = fights.filter((f) => arenaMode(f) === 'boss').length
    const survivalCount = fights.length - bossCount
    const parts = [
      bossCount > 0 && `${bossCount} boss`,
      survivalCount > 0 && `${survivalCount} survival`
    ].filter((p): p is string => p !== false)
    return parts.join(' · ')
  }, [params.boss])

  const worldTabBadge = useMemo(() => {
    const worlds = params.world?.enabled === true ? (params.world.worlds ?? []).length : 0
    return worlds === 0 ? 'off' : `${worlds} world${worlds === 1 ? '' : 's'}`
  }, [params.world])

  const showToast = (kind: Toast['kind'], text: string, undo?: () => void) => {
    setToast({ kind, text, undo })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 6000)
  }

  useEffect(() => {
    window.api.getInitialState().then((initial) => {
      setParams(carryingTicked(initial.params, initial.custom.classMods))
      setSettings(initial.settings)
      setHw2(initial.custom.hw2)
      setClassMods(initial.custom.classMods)
      if (initial.paramsSource === 'parameters.txt override') {
        const unknown =
          initial.unknownKeys.length > 0 ? ` (ignored unknown keys: ${initial.unknownKeys.join(', ')})` : ''
        showToast('info', `Loaded defaults from parameters.txt override${unknown}`)
      }
    })
    // reads a local file only; the assistant makes no request until a message is sent
    window.api.llmGetConfig().then(setLlmConfig)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const persistSettings = (next: AppSettings) => {
    setSettings(next)
    void window.api.saveSettings(next)
  }

  // main saves the folder itself; the renderer's copy follows, so a later
  // settings save doesn't put the old folder back
  const pickHw2 = async () => {
    const status = await window.api.pickHw2Path()
    if (status === null) return
    setHw2(status)
    setSettings((prev) => ({ ...prev, hw2Path: status.path }))
    // a newly loaded HW2 ticks its classes (main), and the campaign carries them
    const state = await window.api.getClassMods()
    setClassMods(state)
    setParams((current) => {
      const hw2 = state.loaded.filter((m) => m.origin === 'hw2').map((m) => m.id)
      return carrying(current, [...(current.classMods ?? []).filter((m) => !hw2.includes(m)), ...hw2], state)
    })
    showToast(status.ok ? 'ok' : 'error', status.message)
  }

  const unloadHw2 = async () => {
    await window.api.setHw2Path('')
    setHw2(null)
    setSettings((prev) => ({ ...prev, hw2Path: '' }))
    setClassMods(await window.api.getClassMods())
    showToast('info', 'Hammerwatch 2 unloaded: its content is no longer offered.')
  }

  /**
   * A class mod ticked or unticked in Load custom: the campaign carries the
   * ticked ones (`classMods`). Unticking keeps the mod's player settings
   * (validation asks to load it again or reset them).
   */
  const toggleClassMod = async (id: string, enabled: boolean) => {
    const state = await window.api.setClassModEnabled(id, enabled)
    setClassMods(state)
    const usable = state.loaded.some((m) => m.id === id)
    setParams((current) => {
      const others = (current.classMods ?? []).filter((m) => m !== id)
      return carrying(current, enabled && usable ? [...others, id] : others, state)
    })
    const mod = state.mods.find((m) => m.id === id)
    showToast(
      'info',
      enabled
        ? `${mod?.label ?? id}: its classes are under Custom classes in the Player tab, and this campaign carries the mod.`
        : `${mod?.label ?? id} unloaded: this campaign no longer carries it.`
    )
  }

  /**
   * One class of a mod (a Hammerwatch 2 build) ticked or unticked: the
   * campaign leaves the unticked ones out (`classModOmit`). Its mod follows
   * (main): the first build ticked ticks it, the last unticked unticks it.
   */
  const toggleClassModClass = async (id: string, enabled: boolean) => {
    const state = await window.api.setClassModClassEnabled(id, enabled)
    setClassMods(state)
    const modId = id.slice(0, id.indexOf('~'))
    const usable = state.loaded.some((m) => m.id === modId)
    setParams((current) => {
      const others = (current.classMods ?? []).filter((m) => m !== modId)
      return carrying(current, usable ? [...others, modId] : others, state)
    })
  }

  const addClassModFolder = async () => setClassMods(await window.api.addClassModFolder())
  const removeClassModFolder = async (path: string) => setClassMods(await window.api.removeClassModFolder(path))
  const refreshClassMods = async () => setClassMods(await window.api.getClassMods())

  const generate = async () => {
    if (!validation.valid) return
    let seed: number | undefined
    if (seedInput.trim() !== '') {
      seed = Number(seedInput.trim())
      if (!Number.isSafeInteger(seed)) {
        showToast('error', 'Seed must be a whole number.')
        return
      }
    }
    setBusy(true)
    setGenerating(true)
    try {
      const response = await window.api.generate(params, seed)
      if (response.ok) {
        setResult(response)
        setSeedInput(String(response.seed))
        showToast('ok', `Generated ${response.levels.length} levels (seed ${response.seed}).`)
      } else {
        setResult(null)
        showToast('error', response.errors.join(' '))
      }
    } finally {
      setBusy(false)
      setGenerating(false)
    }
  }

  const rerollSeed = () => {
    setSeedInput(String(Math.floor(Math.random() * 2 ** 31)))
  }

  const setTweaks = (playerTweaks: PlayerTweaks) => {
    setParams({ ...params, playerTweaks })
  }

  /**
   * Resets whichever tab you are looking at, leaving the others alone.
   * Confirmed in `ConfirmButton` first, and the toast still offers an Undo —
   * one tab can hold a lot of careful work.
   */
  const resetDefaults = () => {
    const previous = params
    let next: DungeonParameters
    let message: string
    if (leftTab === 'player') {
      next = { ...params, playerTweaks: defaultParameters().playerTweaks }
      message = 'Player settings reset to AE stock.'
    } else if (leftTab === 'lobby') {
      next = { ...params, lobbies: defaultParameters().lobbies }
      message = 'Lobbies reset to defaults.'
    } else if (leftTab === 'boss') {
      next = { ...params, boss: defaultParameters().boss }
      message = 'Arena tab reset to defaults.'
    } else if (leftTab === 'world') {
      next = { ...params, world: defaultParameters().world }
      message = 'World tab reset to defaults.'
    } else if (leftTab === 'order') {
      // Absent IS the default order, so resetting means dropping the key.
      next = { ...params }
      delete next.levelOrder
      message = 'Floor order reset — every floor, then every boss fight.'
    } else {
      next = {
        ...defaultParameters(),
        playerTweaks: params.playerTweaks,
        ...(params.classMods === undefined ? {} : { classMods: params.classMods }),
        ...(params.classModOmit === undefined ? {} : { classModOmit: params.classModOmit }),
        lobbies: params.lobbies,
        boss: params.boss,
        world: params.world
      }
      message = 'Dungeon parameters reset to defaults.'
    }
    setParams(next)
    showToast('info', message, () => {
      setParams(previous)
      showToast('info', 'Undid the reset.')
    })
  }

  /** The per-tab Reset's label and the tab name its confirm dialog names. */
  const resetTab = {
    player: { label: 'Reset player settings', tab: 'Player' },
    lobby: { label: 'Reset lobbies', tab: 'Lobby' },
    boss: { label: 'Reset arena tab', tab: 'Arena' },
    world: { label: 'Reset world tab', tab: 'World' },
    order: { label: 'Reset floor order', tab: 'Floor order' },
    dungeon: { label: 'Reset defaults', tab: 'Dungeon' }
  }[leftTab]

  /**
   * Every tab back to `defaultParameters()` — what the app opens with when no
   * parameters.txt override exists. Confirmed in `ConfirmButton` first, and
   * the toast still offers an Undo. App settings (the Hammerwatch folder) are
   * not parameters and are left alone.
   */
  const resetAll = () => {
    const previous = params
    setParams(carryingTicked(defaultParameters(), classMods))
    showToast('info', 'Every tab reset to the defaults.', () => {
      setParams(previous)
      showToast('info', 'Restored your settings from before Reset all.')
    })
  }

  /**
   * Presets are a full parameter baseline, not a patch: picking one replaces
   * everything on the Dungeon, Player and Lobby tabs. The header never shows
   * which preset was loaded, because the very next edit to any field would
   * make that label a lie.
   */
  const applyPreset = (id: string) => {
    const preset = campaignPresetById(id)
    if (preset === undefined) return
    const next = preset.build()
    // the ticked class mods come along, and a preset that starts on a player
    // preset (the HW2 ones) gives their classes that preset's settings too
    if (classMods.loaded.length > 0) {
      Object.assign(next, carrying(next, classMods.loaded.map((m) => m.id), classMods))
      const player = preset.playerPreset === undefined ? undefined : playerPresetById(preset.playerPreset)
      if (player !== undefined) next.playerTweaks = { ...next.playerTweaks, ...presetModTweaks(player, playerData) }
    }
    setParams(next)
    const lost = tweakCount > 0 ? ' Player settings were cleared.' : ''
    showToast('ok', `Loaded the ${preset.label} preset — ${next.levels} floors.${lost}`)
  }

  /**
   * A player preset replaces only the Player tab — the same shape as importing
   * a playersettings.txt, Undo included.
   */
  const applyPlayerPreset = (id: string) => {
    const preset = playerPresetById(id)
    if (preset === undefined) return
    const previous = params.playerTweaks ?? {}
    setParams({ ...params, playerTweaks: preset.build(playerData) })
    showToast('ok', `Loaded the ${preset.label} player preset.`, () => {
      setParams((current) => ({ ...current, playerTweaks: previous }))
      showToast('info', 'Restored the previous player settings.')
    })
  }

  /**
   * The AI assistant's Apply: the same replace-the-params path as a preset, but
   * the toast carries an Undo that puts the previous parameters back.
   */
  const applyAssistantProposal = (next: DungeonParameters, changedKeys: number) => {
    const previous = params
    setParams(next)
    const problems = validateParameters(next, content).errors.length
    const summary = `Applied the assistant's proposal — ${changedKeys} setting${changedKeys === 1 ? '' : 's'} changed.`
    const message =
      problems === 0 ? summary : `${summary} ${problems} problem${problems === 1 ? '' : 's'} left — see "Fix before generating".`
    showToast(problems === 0 ? 'ok' : 'info', message, () => {
      setParams(previous)
      showToast('info', 'Undid the assistant\'s changes.')
    })
  }

  const setChatIconHidden = async (hideIcon: boolean) => {
    if (llmConfig === null) return
    setLlmConfig(await window.api.llmSaveConfig({ ...llmConfig, hideIcon }))
  }

  const importParams = async () => {
    const imported = await window.api.importParametersTxt()
    if (imported === null) return
    if (!imported.ok || !imported.params) {
      showToast('error', imported.message)
      return
    }
    setParams(imported.params)
    if (imported.hammerwatchPath !== undefined || imported.cleanupFiles !== undefined) {
      persistSettings({
        ...settings,
        hammerwatchPath: imported.hammerwatchPath ?? settings.hammerwatchPath,
        cleanupFiles: imported.cleanupFiles ?? settings.cleanupFiles
      })
    }
    const unknown =
      imported.unknownKeys && imported.unknownKeys.length > 0
        ? ` Ignored unknown keys: ${imported.unknownKeys.join(', ')}.`
        : ''
    showToast('ok', `${imported.message}.${unknown}`)
  }

  const exportParams = async () => {
    const exported = await window.api.exportParametersTxt(params)
    showToast(exported.ok ? 'ok' : 'info', exported.message)
  }

  /**
   * playersettings.txt replaces the Player tab and nothing else, so it layers
   * onto whatever campaign parameters.txt or a preset set up. Undo puts the
   * previous player settings back.
   */
  const importPlayerSettings = async () => {
    const imported = await window.api.importPlayerSettingsTxt()
    if (imported === null) return
    if (!imported.ok || !imported.tweaks) {
      showToast('error', imported.message)
      return
    }
    const previous = params.playerTweaks ?? {}
    setParams({ ...params, playerTweaks: imported.tweaks })
    const unknown =
      imported.unknownKeys && imported.unknownKeys.length > 0
        ? ` Ignored unknown keys: ${imported.unknownKeys.join(', ')}.`
        : ''
    const ignored = imported.ignoredKeys?.length ?? 0
    const nonPlayer = ignored > 0 ? ` Skipped ${ignored} non-player key${ignored === 1 ? '' : 's'}.` : ''
    showToast('ok', `${imported.message}.${unknown}${nonPlayer}`, () => {
      setParams((current) => ({ ...current, playerTweaks: previous }))
      showToast('info', 'Restored the previous player settings.')
    })
  }

  const exportPlayerSettings = async () => {
    const exported = await window.api.exportPlayerSettingsTxt(params.playerTweaks ?? {})
    showToast(exported.ok ? 'ok' : 'info', exported.message)
  }

  const runAction = async (action: () => Promise<{ ok: boolean; message: string }>) => {
    setBusy(true)
    try {
      const actionResult = await action()
      showToast(actionResult.ok ? 'ok' : 'error', actionResult.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <ContentSourcesContext.Provider value={content}>
    <div className="app">
      <header className="app-header">
        <div className="header-title">
          <h1>Hammerwatch AE Dungeon Generator</h1>
          <p className="subtitle">Rogue-like campaign generator — a port of the original Hammerwatch dungeon generator to Anniversary Edition</p>
        </div>
        <div className="header-actions">
          <HeaderGuide />
          {llmConfig !== null && !llmConfig.hideIcon && (
            <PresetChat
              params={params}
              config={llmConfig}
              onConfigChange={setLlmConfig}
              onApply={applyAssistantProposal}
              disabled={busy}
            />
          )}
          <PresetGuide onLoad={applyPreset} onLoadPlayer={applyPlayerPreset} disabled={busy} />
          {/* two rows, in the order they layer: the campaign, then a player build on top */}
          <div className="file-actions">
            <button onClick={importParams} disabled={busy}>Import parameters.txt</button>
            <button onClick={exportParams} disabled={busy}>Export parameters.txt</button>
            <button onClick={importPlayerSettings} disabled={busy} title="Replaces only the Player tab">
              Import playersettings.txt
            </button>
            <button onClick={exportPlayerSettings} disabled={busy} title="Saves only the Player tab">
              Export playersettings.txt
            </button>
          </div>
          <div className="reset-actions">
            <ConfirmButton
              label={resetTab.label}
              variant="warning"
              title={`Reset the ${resetTab.tab} tab to the defaults`}
              heading={`Reset the ${resetTab.tab} tab?`}
              body={
                <>
                  This puts everything on the <strong>{resetTab.tab}</strong> tab back to the defaults. The other
                  tabs are left alone. Anything you have not exported will be lost, unless you press Undo right
                  afterwards.
                </>
              }
              confirmLabel={resetTab.label}
              disabled={busy}
              onConfirm={resetDefaults}
            />
            <ConfirmButton
              label="Reset all"
              variant="danger"
              title="Reset every tab to the defaults"
              heading="Reset everything?"
              body="This puts the Lobby, Dungeon, Arena, World, Floor order and Player tabs back to the defaults. Anything you have not exported to parameters.txt will be lost, unless you press Undo right afterwards."
              confirmLabel="Reset everything"
              disabled={busy}
              onConfirm={resetAll}
            />
          </div>
        </div>
      </header>

      <div className="app-body">
        <aside className="left-panel">
          <div className="panel-tabs">
            <button
              className={leftTab === 'lobby' ? 'tab active' : 'tab'}
              onClick={() => setLeftTab('lobby')}
            >
              Lobby
              {params.lobbies.length > 0 && <span className="tab-count">on</span>}
            </button>
            <button
              className={leftTab === 'dungeon' ? 'tab active' : 'tab'}
              onClick={() => setLeftTab('dungeon')}
            >
              Dungeon
              <span className="tab-count">{dungeonTabBadge}</span>
            </button>
            <button
              className={leftTab === 'boss' ? 'tab active' : 'tab'}
              onClick={() => setLeftTab('boss')}
            >
              Arena
              <span className="tab-count">{arenaTabBadge}</span>
            </button>
            <button
              className={leftTab === 'world' ? 'tab active' : 'tab'}
              onClick={() => setLeftTab('world')}
            >
              World
              <span className="tab-count">{worldTabBadge}</span>
            </button>
            <button
              className={leftTab === 'order' ? 'tab active' : 'tab'}
              onClick={() => setLeftTab('order')}
            >
              Floor order
              {params.levelOrder !== undefined && <span className="tab-count">custom</span>}
            </button>
            <button
              className={leftTab === 'player' ? 'tab active' : 'tab'}
              onClick={() => setLeftTab('player')}
            >
              Player
              {tweakCount > 0 && <span className="tab-count">{tweakCount}</span>}
            </button>
          </div>

          {leftTab === 'dungeon' && (
            <ParameterForm params={params} issues={validation.errors} onChange={setParams} />
          )}
          {leftTab === 'player' && (
            <PlayerForm
              tweaks={params.playerTweaks ?? {}}
              omit={params.classModOmit}
              issues={validation.errors}
              onChange={setTweaks}
            />
          )}
          {leftTab === 'lobby' && (
            <LobbyForm params={params} issues={validation.errors} onChange={setParams} />
          )}
          {leftTab === 'boss' && (
            <BossForm params={params} issues={validation.errors} onChange={setParams} />
          )}
          {leftTab === 'world' && (
            <WorldForm params={params} issues={validation.errors} onChange={setParams} />
          )}
          {leftTab === 'order' && (
            <FloorOrderEditor params={params} issues={validation.errors} onChange={setParams} />
          )}
        </aside>

        <main className="right-panel">
          <div className="generate-bar">
            <label className="seed-field">
              <span className="field-label">Seed (blank = random)</span>
              <div className="path-row">
                <input
                  type="text"
                  placeholder="random"
                  value={seedInput}
                  onChange={(e) => setSeedInput(e.target.value)}
                />
                <button onClick={rerollSeed} title="Roll a new random seed">🎲</button>
              </div>
            </label>
            {generating ? (
              <button className="generate-button" onClick={() => void window.api.cancelGenerate()} title="Stop this generation">
                Generating… Cancel
              </button>
            ) : (
              <button className="primary generate-button" disabled={busy || !validation.valid} onClick={generate}>
                {busy ? 'Working…' : 'Generate dungeon'}
              </button>
            )}
            <LoadCustomDialog
              hw2={hw2}
              onPick={pickHw2}
              onUnload={unloadHw2}
              classMods={classMods}
              onToggleClassMod={toggleClassMod}
              onToggleClassModClass={toggleClassModClass}
              onAddClassModFolder={addClassModFolder}
              onRemoveClassModFolder={removeClassModFolder}
              onRefreshClassMods={refreshClassMods}
              disabled={busy}
            />
          </div>

          {validation.errors.length > 0 && (
            <div className="banner banner-error">
              <strong>Fix before generating:</strong>
              <ul>
                {validation.errors.map((e, i) => (
                  <li key={i}>{e.message}</li>
                ))}
              </ul>
            </div>
          )}
          {validation.errors.length === 0 && validation.warnings.length > 0 && (
            <div className="banner banner-warning">
              <ul>
                {validation.warnings.map((warning, i) => (
                  <li key={i}>{warning.message}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="panel-tabs">
            <button
              className={rightTab === 'preview' ? 'tab active' : 'tab'}
              onClick={() => setRightTab('preview')}
            >
              Dungeon preview
            </button>
            <button
              className={rightTab === 'loadout' ? 'tab active' : 'tab'}
              onClick={() => setRightTab('loadout')}
            >
              Loadout
              {tweakCount > 0 && <span className="tab-count">{tweakCount}</span>}
            </button>
          </div>

          {rightTab === 'preview' ? (
            <LevelPreview levels={result?.levels ?? []} seed={result?.seed ?? null} />
          ) : (
            <LoadoutSheet tweaks={params.playerTweaks ?? {}} />
          )}

          <OutputPanel
            settings={settings}
            hasResult={result !== null}
            busy={busy}
            onSettingsChange={persistSettings}
            chatIconHidden={llmConfig?.hideIcon ?? null}
            onChatIconHiddenChange={setChatIconHidden}
            onPickPath={async () => {
              const picked = await window.api.pickHammerwatchPath()
              if (picked !== null) persistSettings({ ...settings, hammerwatchPath: picked })
            }}
            onInstall={() => runAction(() => window.api.installToHammerwatch())}
            onExportFolder={() => runAction(() => window.api.exportFolder())}
            onExportZip={() => runAction(() => window.api.exportZip())}
            onOpenFolder={async (which) => {
              const opened = await window.api.openAeFolder(which)
              if (!opened.ok) showToast('error', opened.message)
            }}
          />
        </main>
      </div>

      {toast && (
        <div className={`toast toast-${toast.kind}`}>
          {toast.text}
          {toast.undo && (
            <button
              type="button"
              className="toast-undo"
              onClick={() => {
                toast.undo?.()
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
    </ContentSourcesContext.Provider>
  )
}

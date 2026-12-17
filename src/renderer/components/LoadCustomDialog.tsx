import React, { useEffect, useRef, useState } from 'react'
import { BIOME_DEFS, MONSTER_TYPES, MUSIC_TRACKS, THEME_DEFS } from '../../generator'
import type { ClassModStatus, ClassModsState, Hw2Status } from '../../shared/ipc'
import { Hw2BuildsDialog } from './Hw2BuildsDialog'

interface LoadCustomDialogProps {
  hw2: Hw2Status | null
  /** pick a folder (main saves it); resolves with its status, or null when cancelled */
  onPick: () => Promise<void>
  onUnload: () => Promise<void>
  /** the workshop class mods found, and the ticked ones */
  classMods: ClassModsState
  onToggleClassMod: (id: string, enabled: boolean) => Promise<void>
  /** tick or untick one class of a mod (a Hammerwatch 2 build), by scoped id */
  onToggleClassModClass: (id: string, enabled: boolean) => Promise<void>
  onAddClassModFolder: () => Promise<void>
  onRemoveClassModFolder: (path: string) => Promise<void>
  onRefreshClassMods: () => Promise<void>
  disabled?: boolean
}

const countHw2 = (defs: ReadonlyArray<{ id: string }>): number => defs.filter((d) => d.id.startsWith('hw2_')).length

/** A checkbox that shows "some" (indeterminate) when only part of what it stands for is ticked. */
function TriCheckbox(props: React.InputHTMLAttributes<HTMLInputElement> & { some: boolean }) {
  const { some, ...rest } = props
  const box = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (box.current !== null) box.current.indeterminate = some
  }, [some])
  return <input ref={box} type="checkbox" {...rest} />
}

/** The builds of an HW2 class this campaign carries (none while the class is unticked). */
const tickedBuilds = (m: ClassModStatus) => (m.enabled && m.ok ? m.classList.filter((c) => c.enabled) : [])

/**
 * The header's blue "Load custom" button and its dialog (experimental). For
 * now the one source is a Hammerwatch 2 install: loaded, the Dungeon, Arena
 * and World tabs offer HW2 themes, monsters and music, and installs copy the
 * HW2 files a campaign uses into its pack. Unloaded, none of it is shown.
 *
 * Workshop class mods are the second source (docs/discovery/class-mods.md):
 * each one found is listed with a box to tick. Ticked, its classes join the
 * Player tab under "Custom classes" and the campaign carries the whole mod.
 */
export function LoadCustomDialog({
  hw2,
  onPick,
  onUnload,
  classMods,
  onToggleClassMod,
  onToggleClassModClass,
  onAddClassModFolder,
  onRemoveClassModFolder,
  onRefreshClassMods,
  disabled
}: LoadCustomDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [working, setWorking] = useState(false)
  // the HW2 class whose Builds… dialog is open, by mod id (its status stays current)
  const [buildsOf, setBuildsOf] = useState<string | null>(null)
  const hw2Mods = classMods.mods.filter((m) => m.origin === 'hw2')
  const otherMods = classMods.mods.filter((m) => m.origin !== 'hw2')
  const close = () => dialog.current?.close()
  const run = (fn: () => Promise<void>) => async () => {
    setWorking(true)
    try {
      await fn()
    } finally {
      setWorking(false)
    }
  }
  const loaded = hw2?.ok === true
  const classCount = classMods.mods.reduce((n, m) => n + (classMods.loaded.some((l) => l.id === m.id) ? tickedBuilds(m).length : 0), 0)
  const label = [
    'Load custom',
    ...(loaded ? ['HW2'] : []),
    ...(classCount > 0 ? [`${classCount} class${classCount === 1 ? '' : 'es'}`] : [])
  ].join(' · ')
  // only what the registries hold so far
  const counts = (
    [
      [countHw2(THEME_DEFS), 'themes'],
      [countHw2(MONSTER_TYPES), 'monsters'],
      [countHw2(BIOME_DEFS), 'World biomes'],
      [countHw2(MUSIC_TRACKS), 'music tracks']
    ] as const
  )
    .filter(([n]) => n > 0)
    .map(([n, what]) => `${n} ${what}`)

  return (
    <>
      <button
        type="button"
        className="custom"
        disabled={disabled}
        title="Load content from other games (experimental)"
        onClick={() => dialog.current?.showModal()}
      >
        {label}
      </button>
      <dialog
        ref={dialog}
        className="preset-guide load-custom"
        aria-labelledby="load-custom-title"
        onClick={(e) => {
          if (e.target === dialog.current) close()
        }}
      >
        <div className="preset-guide-body">
          <div className="preset-guide-head">
            <h2 id="load-custom-title">Load custom content</h2>
            <button type="button" onClick={close} aria-label="Close">
              ✕
            </button>
          </div>
          <p className="preset-guide-note">
            Experimental. Content from another game you own, offered beside AE&apos;s own. A scenario that uses it
            carries copies of the files it needs, read from your install.
          </p>

          <section className="load-custom-source">
            <h3>Hammerwatch 2</h3>
            <p className="preset-guide-note">
              Offers HW2 content beside AE&apos;s: {counts.join(', ')}. Choose the folder with <code>HW2.exe</code>,
              e.g. <code>…\steamapps\common\Hammerwatch 2</code>.
            </p>
            <div className="load-custom-path">
              <input type="text" readOnly value={hw2?.path ?? ''} placeholder="not loaded" aria-label="Hammerwatch 2 folder" />
              <button type="button" disabled={disabled || working} onClick={run(onPick)}>
                Browse…
              </button>
              <button type="button" disabled={disabled || working || hw2 === null} onClick={run(onUnload)}>
                Unload
              </button>
            </div>
            {hw2 !== null && <p className={hw2.ok ? 'load-custom-status ok' : 'load-custom-status bad'}>{hw2.message}</p>}
            {loaded && (
              <p className="preset-guide-note">
                HW2 themes, monsters, World biomes and music now show in their pickers, marked{' '}
                <strong>(HW2)</strong> or grouped as <strong>Hammerwatch 2</strong>. HW2 bosses come later: see{' '}
                <code>docs/discovery/hammerwatch-2-spikes.md</code>.
              </p>
            )}
            {loaded && hw2Mods.length > 0 && (
              <details className="load-custom-hw2" open>
                <summary>Hammerwatch 2 classes</summary>
                <p className="preset-guide-note">
                  HW2&apos;s five classes, four builds each, on AE&apos;s numbers. A ticked build is offered at character
                  select and shows in the Player tab under <strong>Custom classes</strong>; the campaign carries its files.
                  Open <strong>Builds…</strong> to read what each build plays like and pick which ones to offer.
                </p>
                <ul className="load-custom-mods">
                  {hw2Mods.map((m) => {
                    const on = tickedBuilds(m)
                    return (
                      <li key={m.id}>
                        <div className="load-custom-hw2-row">
                          <label>
                            <TriCheckbox
                              some={on.length > 0 && on.length < m.classList.length}
                              checked={on.length > 0}
                              disabled={disabled === true || working || !m.ok}
                              onChange={(e) => void run(() => onToggleClassMod(m.id, e.target.checked))()}
                            />
                            <strong>{m.label.replace(/^Hammerwatch 2: /, '')}</strong>
                            <span>
                              {on.length} of {m.classList.length} builds
                              {on.length > 0 && `: ${on.map((c) => c.name.replace(/^(HW2 )?[^-]+ - /, '')).join(', ')}`}
                            </span>
                          </label>
                          <button type="button" disabled={disabled === true || !m.ok} onClick={() => setBuildsOf(m.id)}>
                            Builds…
                          </button>
                        </div>
                        {m.problems.map((p) => (
                          <p key={p} className={m.ok ? 'load-custom-status' : 'load-custom-status bad'}>
                            {m.ok ? 'Note' : "Can't load it"}: {p}.
                          </p>
                        ))}
                      </li>
                    )
                  })}
                </ul>
              </details>
            )}
          </section>

          <section className="load-custom-source">
            <h3>Class mods</h3>
            <p className="preset-guide-note">
              New classes other players made for Anniversary Edition. Tick one and its classes show in the Player tab under{' '}
              <strong>Custom classes</strong>, to edit like AE&apos;s own; the campaign then carries the whole mod in its own
              pack, so nobody needs the mod enabled in game.
            </p>
            <p className="preset-guide-note">
              Mods you subscribed to on the Steam workshop, and folders in <code>&lt;AE&gt;\mods</code>, are found by
              themselves. For a mod you have as files somewhere else (no Steam), add its folder: the one that holds{' '}
              <code>players\classes_&lt;name&gt;.sval</code>, or a folder of such mods. Keep unpacked copies out of{' '}
              <code>&lt;AE&gt;\mods</code> when you also subscribe to them, or the game lists every class twice.
            </p>
            {otherMods.length === 0 ? (
              <p className="load-custom-status">No class mods found.</p>
            ) : (
              <ul className="load-custom-mods">
                {otherMods.map((m) => (
                  <li key={m.id}>
                    <label>
                      <input
                        type="checkbox"
                        checked={m.enabled && m.ok}
                        disabled={disabled === true || working || !m.ok}
                        onChange={(e) => void run(() => onToggleClassMod(m.id, e.target.checked))()}
                      />
                      <strong>{m.label}</strong>
                      {m.author !== undefined && <span> by {m.author}</span>}
                      {m.classes.length > 0 && <span>: {m.classes.join(', ')}</span>}
                    </label>
                    <div className="load-custom-where" title={m.location}>
                      {m.origin === 'workshop' ? 'Workshop' : 'Folder'}: {m.location}
                    </div>
                    {m.problems.map((p) => (
                      <p key={p} className={m.ok ? 'load-custom-status' : 'load-custom-status bad'}>
                        {m.ok ? 'Note' : "Can't load it"}: {p}.
                      </p>
                    ))}
                    {m.replaces.length > 0 && (
                      <p className="load-custom-status">
                        Replaces {m.replaces.length} of the game&apos;s own files for every class (
                        {m.replaces.slice(0, 2).join(', ')}
                        {m.replaces.length > 2 ? ', …' : ''}), as it does with the mod enabled.
                      </p>
                    )}
                    {m.shadows.length > 0 && (
                      <p className="load-custom-status">This copy is used; it hides {m.shadows.join(', ')}.</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {classMods.folders.length > 0 && (
              <ul className="load-custom-folders">
                {classMods.folders.map((f) => (
                  <li key={f}>
                    <span title={f}>{f}</span>
                    <button type="button" disabled={disabled === true || working} onClick={run(() => onRemoveClassModFolder(f))}>
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="load-custom-path">
              <button type="button" disabled={disabled === true || working} onClick={run(onAddClassModFolder)}>
                Add folder…
              </button>
              <button type="button" disabled={disabled === true || working} onClick={run(onRefreshClassMods)}>
                Look again
              </button>
            </div>
          </section>
        </div>
      </dialog>
      <Hw2BuildsDialog
        mod={hw2Mods.find((m) => m.id === buildsOf) ?? null}
        onClose={() => setBuildsOf(null)}
        onToggle={(id, enabled) => run(() => onToggleClassModClass(id, enabled))()}
        disabled={disabled === true || working}
      />
    </>
  )
}

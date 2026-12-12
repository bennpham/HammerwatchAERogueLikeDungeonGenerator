import React, { useEffect, useRef } from 'react'
import type { ClassModStatus } from '../../shared/ipc'

interface Hw2BuildsDialogProps {
  /** the HW2 class whose builds are shown; null keeps the dialog closed */
  mod: ClassModStatus | null
  onClose: () => void
  /** tick or untick one build, by its scoped id (`hw2-wizard~hw2_wizard_fire`) */
  onToggle: (id: string, enabled: boolean) => Promise<void>
  disabled?: boolean
}

/**
 * The "Builds…" dialog over Load custom: one Hammerwatch 2 class's four
 * builds, each with its box to tick, its one-line description and its skills
 * with their selection-screen hover lines. An unticked build isn't offered at
 * character select, nor in the Player tab.
 */
export function Hw2BuildsDialog({ mod, onClose, onToggle, disabled }: Hw2BuildsDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current
    if (d === null) return
    if (mod !== null && !d.open) d.showModal()
    if (mod === null && d.open) d.close()
  }, [mod])

  const ticked = (enabled: boolean) => mod !== null && mod.enabled && mod.ok && enabled

  return (
    <dialog
      ref={dialog}
      className="preset-guide hw2-builds"
      aria-labelledby="hw2-builds-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) dialog.current?.close()
      }}
    >
      {mod !== null && (
        <div className="preset-guide-body">
          <div className="preset-guide-head">
            <h2 id="hw2-builds-title">{mod.label.replace(/^Hammerwatch 2: /, 'Hammerwatch 2 ')} builds</h2>
            <button type="button" onClick={() => dialog.current?.close()} aria-label="Close">
              ✕
            </button>
          </div>
          <p className="preset-guide-note">
            Tick the builds this campaign offers. Each is its own class at character select, with its own skills and shop.
          </p>
          <ul className="hw2-build-cards">
            {mod.classList.map((c) => (
              <li key={c.id} className={ticked(c.enabled) ? 'hw2-build-card' : 'hw2-build-card off'}>
                <label className="hw2-build-name">
                  <input
                    type="checkbox"
                    checked={ticked(c.enabled)}
                    disabled={disabled === true || !mod.ok}
                    onChange={(e) => void onToggle(c.id, e.target.checked)}
                  />
                  <strong>{c.name}</strong>
                </label>
                {c.desc !== undefined && <p className="hw2-build-desc">{c.desc}</p>}
                {c.skills !== undefined && c.skills.length > 0 && (
                  <ul className="hw2-build-skills">
                    {c.skills.map((s) => (
                      <li key={s.name}>
                        <strong>{s.name}</strong>
                        {s.blurb !== '' && <span>: {s.blurb}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </dialog>
  )
}

// Hammerwatch 2's classes as class mods in the app (src/main/custom/hw2/classes.ts):
// listed in Load custom while HW2 is loaded, read into snapshots the Players tab
// edits, and carried by the one HW2 copy, with the Players tab's patches landing
// on the shipped skill files. Needs both installs.
import { describe, expect, it } from 'vitest'
import { PLAYER_STOCK, addedTiers, buildPlayerData, classModVersion, levelsKey, playerOverrides, playerPresetById, skillKey, statKey } from '../src/generator/players'
import { chainLevelEdits } from '../src/generator/players/levels'
import { HW2_BUILD_GROWING } from '../src/generator/players/hw2Shop'
import { hw2ClassModId, hw2VariantClassId, hw2VariantsOf } from '../src/generator/custom/hw2/classes/variants'
import { classModsState, withClassTicked, withHw2Loaded } from '../src/main/custom/classMods/state'
import { classModFiles } from '../src/main/custom/classMods/files'
import { HW2_CLASS_BASE_IDS, hw2ClassBaseOf, hw2ClassMod } from '../src/main/custom/hw2/classes'
import { customFiles } from '../src/main/custom/hw2/files'
import { assetOverrideFiles } from '../src/main/packer'
import type { AppSettings } from '../src/shared/ipc'
import { AE_ROOT, HAS_AE } from './aeInstall'
import { HAS_HW2, HW2_ROOT } from './hw2Install'

const settings = (over: Partial<AppSettings> = {}): AppSettings => ({
  hammerwatchPath: AE_ROOT,
  cleanupFiles: true,
  writeDescription: false,
  hw2Path: HW2_ROOT,
  classModFolders: [],
  enabledClassMods: [],
  disabledClassModClasses: [],
  ...over
})

describe('HW2 class mod ids', () => {
  it('name the HW2 class they build', () => {
    expect(hw2ClassBaseOf('hw2-wizard')).toBe('wizard')
    expect(hw2ClassBaseOf('class-dragonslayer')).toBeNull()
    expect(hw2ClassModId('rogue')).toBe('hw2-rogue')
  })
})

describe.skipIf(!HAS_HW2 || !HAS_AE)('HW2 class mods in Load custom and the install', () => {
  it('read each HW2 class into a snapshot of its builds, the same every time', () => {
    const m = hw2ClassMod('wizard', HW2_ROOT, AE_ROOT)
    expect(m.read.problems).toEqual([])
    const s = m.read.snapshot!
    expect(s.origin).toBe('hw2')
    expect(s.classes.map((c) => c.id)).toEqual(hw2VariantsOf('wizard').map(hw2VariantClassId))
    expect(s.classes[0].name).toBe('HW2 Wizard - Fire')
    expect(s.classes[0].file).toBe('players/classes_hw2_wizard.sval')
    expect(s.replaces).toEqual([])
    // every build's own skills are the mod's, edited under its id: its six, and its copies of AE's three misc ones
    expect(s.skills.length).toBe(hw2VariantsOf('wizard').length * 9)
    expect(s.skills.every((f) => f.path.startsWith('hw2/players/wizard/skills/'))).toBe(true)
    expect(classModVersion(hw2ClassMod('wizard', HW2_ROOT, AE_ROOT).read.snapshot!)).toBe(classModVersion(s))
  })

  it('are listed only while HW2 is loaded, and loaded once ticked', () => {
    const off = classModsState(settings({ hw2Path: '' }))
    expect(off.mods.some((m) => m.origin === 'hw2')).toBe(false)
    const on = classModsState(settings({ enabledClassMods: ['hw2-rogue'] }))
    const hw2 = on.mods.filter((m) => m.origin === 'hw2')
    expect(hw2.map((m) => m.id)).toEqual(['hw2-wizard', 'hw2-paladin', 'hw2-ranger', 'hw2-rogue', 'hw2-warlock'])
    expect(hw2.every((m) => m.ok && m.classes.length === 4)).toBe(true)
    expect(on.loaded.map((m) => m.id)).toEqual(['hw2-rogue'])
  })

  it('list each build with its own tick, its line and its six skills', () => {
    const fire = 'hw2-wizard~hw2_wizard_fire'
    const state = classModsState(settings({ enabledClassMods: ['hw2-wizard'], disabledClassModClasses: [fire] }))
    const wizard = state.mods.find((m) => m.id === 'hw2-wizard')!
    expect(wizard.classList.map((c) => c.id)).toEqual(hw2VariantsOf('wizard').map((v) => `hw2-wizard~${hw2VariantClassId(v)}`))
    expect(wizard.classList.map((c) => c.enabled)).toEqual([false, true, true, true])
    for (const c of wizard.classList) {
      expect(c.desc, c.id).toMatch(/^Hammerwatch 2 wizard\./)
      expect(c.skills?.length, c.id).toBe(6)
    }
  })

  it('tick the class with its first build, untick it with its last, and tick every build when HW2 loads', () => {
    const mods = classModsState(settings()).mods
    const ids = mods.find((m) => m.id === 'hw2-rogue')!.classList.map((c) => c.id)
    // a build of an unticked class ticks it, with that build alone
    let s = withClassTicked(settings({ disabledClassModClasses: ids.slice(1) }), mods, ids[0], true)
    expect(s.enabledClassMods).toEqual(['hw2-rogue'])
    expect(s.disabledClassModClasses).toEqual(ids.slice(1))
    s = withClassTicked(settings({ disabledClassModClasses: ['alpha~knight'] }), mods, ids[2], true)
    expect(s.enabledClassMods).toEqual(['hw2-rogue'])
    expect(s.disabledClassModClasses).toEqual(['alpha~knight', ids[0], ids[1], ids[3]])
    // unticking builds leaves the class ticked until the last
    s = withClassTicked(settings({ enabledClassMods: ['hw2-rogue'] }), mods, ids[0], false)
    expect(s.enabledClassMods).toEqual(['hw2-rogue'])
    expect(s.disabledClassModClasses).toEqual([ids[0]])
    for (const id of ids.slice(1)) s = withClassTicked(s, mods, id, false)
    expect(s.enabledClassMods).toEqual([])
    expect(s.disabledClassModClasses).toEqual([])
    // loading HW2 ticks all five classes, once
    const loaded = withHw2Loaded(settings({ hw2Path: '', disabledClassModClasses: [ids[0], 'alpha~knight'] }), HW2_ROOT, true)
    expect(loaded.enabledClassMods).toEqual(['hw2-wizard', 'hw2-paladin', 'hw2-ranger', 'hw2-rogue', 'hw2-warlock'])
    expect(loaded.disabledClassModClasses).toEqual(['alpha~knight'])
    const again = withHw2Loaded({ ...loaded, enabledClassMods: [] }, HW2_ROOT, true)
    expect(again.enabledClassMods).toEqual([])
  })

  it('leave an unticked build out of the shipped class file', { timeout: 120_000 }, () => {
    const snapshot = hw2ClassMod('wizard', HW2_ROOT, AE_ROOT).read.snapshot!
    const carried = [{ id: 'hw2-wizard', version: classModVersion(snapshot) }]
    const custom = customFiles([], HW2_ROOT, AE_ROOT, 'install', carried)
    const data = buildPlayerData(PLAYER_STOCK, [snapshot])
    const patched = assetOverrideFiles(AE_ROOT, playerOverrides({}, data, ['hw2-wizard~hw2_wizard_fire']), custom.read)
    const file = patched.files.find((f) => f.path === 'players/classes_hw2_wizard.sval')!.content
    expect(file).not.toContain('hw2_wizard_fire')
    expect([...file.matchAll(/<string name="id">(hw2_wizard_\w+)<\/string>/g)].map((m) => m[1])).toEqual(['hw2_wizard_frost', 'hw2_wizard_storm', 'hw2_wizard_arcanist'])
  })

  it('ride the HW2 copy, not the class-mod copy, and take the Players tab’s patches', { timeout: 120_000 }, () => {
    const snapshot = hw2ClassMod('wizard', HW2_ROOT, AE_ROOT).read.snapshot!
    const carried = [{ id: 'hw2-wizard', version: classModVersion(snapshot) }]
    // not a workshop mod: the class-mod copy leaves it alone
    expect(classModFiles(carried, AE_ROOT, [], 'install').files).toEqual([])
    const custom = customFiles([], HW2_ROOT, AE_ROOT, 'install', carried)
    expect(custom.error).toBeUndefined()
    const paths = new Set(custom.files.map((f) => f.path))
    expect(paths.has('players/classes_hw2_wizard.sval')).toBe(true)
    expect(paths.has('players/colors_hw2_wizard.sval')).toBe(true)
    expect(paths.has('hw2/players/wizard/skills/frost/wiz_frost_nova_frost.sval')).toBe(true)
    expect(paths.has('scripts/Hw2Compat.as')).toBe(true)
    expect(custom.note).toContain('1 Hammerwatch 2 class mod')

    // a skill number edited in the Players tab lands on the shipped file's own line
    const data = buildPlayerData(PLAYER_STOCK, [snapshot])
    const field = data.fields.find((f) => f.kind === 'bind' && f.path === 'hw2/players/wizard/skills/frost/wiz_frost_nova_frost.sval')!
    expect(field).toBeDefined()
    const shipped = custom.read(field.path)!.split('\n')[field.line - 1]
    expect(shipped).toContain(`>${field.stock}<`)
    const overrides = playerOverrides({ [field.key]: field.stock + 7 }, data)
    const patched = assetOverrideFiles(AE_ROOT, overrides, custom.read)
    const file = patched.files.find((f) => f.path === field.path)!
    expect(file.content.split('\n')[field.line - 1]).toContain(`>${field.stock + 7}<`)
    // a build's health, in the class file
    const health = data.fields.find((f) => f.kind === 'stat' && f.name === 'base-health' && f.path === 'players/classes_hw2_wizard.sval')!
    const withHealth = assetOverrideFiles(AE_ROOT, playerOverrides({ [health.key]: 99 }, data), custom.read)
    expect(withHealth.files.find((f) => f.path === 'players/classes_hw2_wizard.sval')!.content).toContain('<int name="base-health">99</int>')
  })

  it('scale in the HW2 player presets like any class mod, leaving AE’s wizard alone', () => {
    const snapshot = hw2ClassMod('wizard', HW2_ROOT, AE_ROOT).read.snapshot!
    const data = buildPlayerData(PLAYER_STOCK, [snapshot])
    const fire = 'hw2-wizard~hw2_wizard_fire'
    // the class file starts at its AE twin's body (the twin table's rule 8), as AE's wizard does
    const aeWizard = data.fieldMap.get(statKey('wizard', 'base-health'))!.stock
    expect(data.fieldMap.get(statKey(fire, 'base-health'))!.stock).toBe(aeWizard)
    const t = playerPresetById('hw2-level-50')!.build(data)
    expect(t[statKey(fire, 'base-health')]).toBeGreaterThan(aeWizard)
    // its health ladder is its own copy's, not AE's wizard's
    const plain = playerPresetById('hw2-level-50')!.build()
    const aeLadder = Object.keys(plain).filter((k) => k.includes('wiz_misc_health') && !k.includes('~'))
    expect(aeLadder.length).toBeGreaterThan(0)
    for (const k of aeLadder) expect(t[k], k).toBe(plain[k])
    // ...and it starts above the build's level-50 body, not back at AE's stock tiers
    for (const [kind, shift, stat] of [['health', 'player-max-health-set', 'base-health'], ['mana', 'player-max-mana-set', 'base-mana']] as const) {
      const file = data.skills.find((f) => f.path.endsWith(`/fire/wiz_misc_${kind}_fire.sval`))!
      expect(file, kind).toBeDefined()
      const tier1 = t[skillKey(file.chains[0].key, 1, shift)]
      expect(tier1, kind).toBeGreaterThan(t[statKey(fire, stat)])
    }
  })

  it('grow the HW2 builds’ flat damage past their ranks in the HW2 presets, not Dark Pact', { timeout: 300_000 }, () => {
    const snapshots = HW2_CLASS_BASE_IDS.map((b) => hw2ClassMod(b, HW2_ROOT, AE_ROOT).read.snapshot!)
    const data = buildPlayerData(PLAYER_STOCK, snapshots)
    const t = playerPresetById('hw2-level-50')!.build(data)
    const chainsOf = (id: string) => data.skills.flatMap((f) => f.chains).filter((c) => c.id === id)
    for (const [id, binds] of Object.entries(HW2_BUILD_GROWING)) {
      const chains = chainsOf(id)
      expect(chains.length, id).toBeGreaterThan(0)
      for (const c of chains) {
        expect(t[levelsKey(c.key)], c.key).toBe(99)
        const last = c.tiers[c.tiers.length - 1]
        // an added rank copies the last: one that spawns a baked copy (summons.ts) would never grow
        for (const [name, str] of Object.entries(last.strings ?? {})) expect(str.stock, `${c.key} ${name}`).not.toMatch(/__\w+_(b|r\d+)\b/)
        const added = addedTiers(c.key, t, undefined, data)
        for (const b of binds) {
          expect(last.binds[b], `${c.key} ${b}`).toBeDefined()
          // each added tier takes the last rank's step on, as AE's own damage upgrades do
          const step = added[0].values[b] - last.binds[b].stock
          expect(step, `${c.key} ${b}`).toBeGreaterThan(0)
          expect(added[9].values[b], `${c.key} ${b}`).toBeCloseTo(last.binds[b].stock + 10 * step, 6)
        }
      }
    }
    // the added ranks are named on: Grenade V, VI … (they all read "Grenade IV")
    const file = data.skills.find((f) => f.path.endsWith('/saboteur/rog_grenade_saboteur.sval'))!
    const grenade = file.chains.find((c) => c.id === 'rog_grenade_rank')!
    expect(grenade.tiers.at(-1)!.name?.text).toBe('Grenade IV')
    const names = chainLevelEdits(file, grenade, t, undefined, data)
      .flatMap((e) => (e.kind === 'clone' ? e.edits : []))
      .flatMap((e) => (e.kind === 'value' && e.name === 'name' ? [e.value] : []))
    expect(names.slice(0, 3)).toEqual(['Grenade V', 'Grenade VI', 'Grenade VII'])
    // half physical, half poison: the added ranks' text shows the real total, not the last rank's
    const dagger = data.skills.find((f) => f.path.endsWith('/reaper/war_dagger_reaper.sval'))!
    const damageText = (id: string) =>
      chainLevelEdits(dagger, dagger.chains.find((c) => c.id === id)!, t, undefined, data)
        .flatMap((e) => (e.kind === 'clone' ? e.edits : []))
        .flatMap((e) => (e.kind === 'value' && e.name === 'description' ? [e.value.match(/Damage: (\d+)/)?.[1]] : []))
    expect(damageText('war_dagger_rank').slice(0, 3)).toEqual(['44', '50', '56'])
    expect(damageText('war_dagger_cleave').slice(0, 3)).toEqual(['17', '20', '23'])
    // Dark Pact's dmg-mul is a multiplier: its rank stays where HW2's ranks end
    const pact = chainsOf('war_dark_pact_rank')
    expect(pact.length).toBeGreaterThan(0)
    for (const c of pact) expect(t[levelsKey(c.key)], c.key).toBeUndefined()
  })

  it('stop an install when HW2 is gone', () => {
    const carried = [{ id: 'hw2-warlock', version: '1' }]
    expect(customFiles([], '', AE_ROOT, 'install', carried).error).toMatch(/Hammerwatch 2/)
  })

})

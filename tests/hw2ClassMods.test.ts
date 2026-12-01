// Hammerwatch 2's classes as class mods in the app (src/main/custom/hw2/classes.ts):
// listed in Load custom while HW2 is loaded, read into snapshots the Players tab
// edits, and carried by the one HW2 copy, with the Players tab's patches landing
// on the shipped skill files. Needs both installs.
import { describe, expect, it } from 'vitest'
import { PLAYER_STOCK, buildPlayerData, classModVersion, playerOverrides, playerPresetById, statKey } from '../src/generator/players'
import { hw2Body, hw2ClassOf } from '../src/generator/players/presets'
import { hw2ClassModId, hw2VariantClassId, hw2VariantsOf } from '../src/generator/custom/hw2/classes/variants'
import { classModsState } from '../src/main/custom/classMods/state'
import { classModFiles } from '../src/main/custom/classMods/files'
import { hw2ClassBaseOf, hw2ClassMod } from '../src/main/custom/hw2/classes'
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

  it('take their own HW2 body in the HW2 player presets, leaving AE’s wizard alone', () => {
    const snapshot = hw2ClassMod('wizard', HW2_ROOT, AE_ROOT).read.snapshot!
    const data = buildPlayerData(PLAYER_STOCK, [snapshot])
    const fire = 'hw2-wizard~hw2_wizard_fire'
    // the class file starts at HW2's level-1 body
    expect(data.fieldMap.get(statKey(fire, 'base-health'))!.stock).toBe(hw2Body(hw2ClassOf('hw2-wizard')!, 1).maxHealth)
    const t = playerPresetById('hw2-level-50')!.build(data)
    expect(t[statKey(fire, 'base-health')]).toBe(hw2Body(hw2ClassOf('hw2-wizard')!, 50).maxHealth)
    expect(t[statKey(fire, 'base-mana')]).toBe(hw2Body(hw2ClassOf('hw2-wizard')!, 50).maxMana)
    // its health ladder is its own copy's, not AE's wizard's
    const plain = playerPresetById('hw2-level-50')!.build()
    const aeLadder = Object.keys(plain).filter((k) => k.includes('wiz_misc_health') && !k.includes('~'))
    expect(aeLadder.length).toBeGreaterThan(0)
    for (const k of aeLadder) expect(t[k], k).toBe(plain[k])
  })

  it('stop an install when HW2 is gone', () => {
    const carried = [{ id: 'hw2-warlock', version: '1' }]
    expect(customFiles([], '', AE_ROOT, 'install', carried).error).toMatch(/Hammerwatch 2/)
  })

})

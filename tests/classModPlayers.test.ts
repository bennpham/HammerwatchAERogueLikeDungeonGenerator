// Class mods in the Players tab (players/mods.ts): a mod's classes and skill
// files folded into the players data under `<modId>~`, and the patches they
// make. Fixtures are made-up mods written here, never a real mod's files.
import { describe, expect, it } from 'vitest'
import {
  PLAYER_STOCK,
  STOCK_DATA,
  applyFullyUpgraded,
  buildPlayerData,
  classLabel,
  classModId,
  isUnloadedModKey,
  modIdOfKey,
  needsShopOwnedLevelFix,
  parsePlayerValue,
  playerOverrides,
  prunePlayerTweaks,
  skillFileLabel,
  skillKey,
  speedGroupOf,
  statKey,
  validatePlayerTweaks
} from '../src/generator/players'
import type { PlayerData } from '../src/generator/players'
import { ALPHA, BETA, MELEE_SPEED } from './classModFixtures'

const DATA: PlayerData = buildPlayerData(PLAYER_STOCK, [ALPHA, BETA])

describe('class mods: ids and keys', () => {
  it('cleans a pack or folder name into a mod id', () => {
    expect(classModId('class-dragonslayer.bin')).toBe('class-dragonslayer')
    expect(classModId('Sam')).toBe('sam')
    expect(classModId('My Mod!')).toBe('my_mod_')
    expect(classModId('2fast')).toBe('m2fast')
  })

  it('knows a mod key by its mod, and AE’s own by none', () => {
    expect(modIdOfKey('player.class.sam~sam.base-health')).toBe('sam')
    expect(modIdOfKey('player.sam~sam_smg.2.cost')).toBe('sam')
    expect(modIdOfKey('player.sam~sam@shared_speed_melee.1.movespeed-mul')).toBe('sam')
    expect(modIdOfKey('player.class.wizard.base-health')).toBeUndefined()
    expect(modIdOfKey('player.paladin@shared_speed_melee.1.movespeed-mul')).toBeUndefined()
  })

  it('never puts the mod separator in AE’s own ids, files or chains', () => {
    for (const c of PLAYER_STOCK.classes) expect(c.id).not.toContain('~')
    for (const f of PLAYER_STOCK.skills) {
      expect(f.stem).not.toContain('~')
      for (const ch of f.chains) expect(ch.key).not.toContain('~')
    }
  })
})

describe('class mods: folded into the players data', () => {
  it('adds the classes and files under their mod, AE’s fields unchanged', () => {
    expect(DATA.classes.map((c) => c.id).slice(-2)).toEqual(['alpha~knight', 'beta~rogue'])
    for (const f of STOCK_DATA.fields) expect(DATA.fieldMap.get(f.key)).toEqual(f)
    expect(DATA.fieldMap.get(statKey('alpha~knight', 'base-health'))).toMatchObject({
      stock: 100,
      path: 'players/classes_knight.sval',
      classId: 'alpha~knight'
    })
  })

  it('keeps two mods’ files of the same name apart', () => {
    expect(DATA.chainByKey.get('alpha~kn_misc_armor')?.file.path).toBe('players/knight/skills/kn_misc_armor.sval')
    expect(DATA.chainByKey.get('beta~kn_misc_armor')?.file.path).toBe('players/rogue/skills/kn_misc_armor.sval')
    expect(DATA.fieldMap.has(skillKey('alpha~kn_misc_armor:kn_misc_armor_up', 1, 'cost'))).toBe(true)
    expect(DATA.fieldMap.has(skillKey('beta~kn_misc_armor:kn_misc_armor_up', 1, 'cost'))).toBe(true)
  })

  it('counts a mod class among the classes of the stock file it lists', () => {
    expect(speedGroupOf('alpha~knight', DATA)).toBe('melee')
    expect(DATA.fieldMap.has(skillKey('shared_speed_melee', 1, 'movespeed-mul', 'alpha~knight'))).toBe(true)
  })

  it('names the classes and files as the mod does', () => {
    expect(classLabel('alpha~knight', DATA)).toBe('Knight')
    expect(classLabel('paladin', DATA)).toBe('Paladin')
    expect(skillFileLabel(DATA.chainByKey.get('alpha~kn_sword')!.file)).toBe('Big Sword')
  })
})

describe('class mods: patches', () => {
  it('writes a class stat into the mod’s own classes file', () => {
    const out = playerOverrides({ [statKey('alpha~knight', 'base-health')]: 150 }, DATA)
    expect(out.map((o) => o.path)).toEqual(['players/classes_knight.sval'])
    expect(out[0].source).toBe('players/classes_knight.sval')
    expect(out[0].edits).toEqual([{ line: 12, kind: 'value', name: 'base-health', value: '150' }])
  })

  it('patches a mod’s skill file at its own path', () => {
    const out = playerOverrides({ [skillKey('alpha~kn_sword', 1, 'cooldown')]: 300 }, DATA)
    expect(out.map((o) => [o.path, o.source])).toEqual([['players/knight/skills/kn_sword.sval', 'players/knight/skills/kn_sword.sval']])
    // the other mod's sword is the same text at another path, and untouched
    const other = playerOverrides({ [skillKey('beta~kn_sword', 1, 'cooldown')]: 300 }, DATA)
    expect(other.map((o) => o.path)).toEqual(['players/rogue/skills/kn_sword.sval'])
  })

  it('gives a mod class its own copy of a stock shared file, named by its id in game', () => {
    const out = playerOverrides({ [skillKey('shared_speed_melee', 1, 'movespeed-mul', 'alpha~knight')]: 1.5 }, DATA)
    const copy = out.find((o) => o.path === 'players/shared/skills/shared_speed_melee_knight.sval')
    expect(copy?.source).toBe(MELEE_SPEED)
    const classes = out.find((o) => o.path === 'players/classes_knight.sval')
    expect(classes?.edits).toEqual([
      { line: 10, kind: 'text', find: MELEE_SPEED, replace: 'players/shared/skills/shared_speed_melee_knight.sval' }
    ])
    // AE's own classes file is left alone
    expect(out.some((o) => o.path === 'players/classes.sval')).toBe(false)
  })

  it('leaves the mod’s classes file alone for an everyone-speed edit', () => {
    const out = playerOverrides({ [skillKey('shared_speed_melee', 1, 'movespeed-mul')]: 1.5 }, DATA)
    expect(out.map((o) => o.path)).toEqual([MELEE_SPEED])
  })

  it('asks for the shop fix when a mod’s modifier is owned in part', () => {
    const t = { [skillKey('alpha~kn_sword:kn_sword_dmg', 1, 'starting-level')]: 1 }
    expect(needsShopOwnedLevelFix(t, DATA)).toBe(true)
  })

  it('reaches mod chains with the quick setup', () => {
    const t = applyFullyUpgraded({}, DATA)
    expect(t[skillKey('alpha~kn_sword:kn_sword_dmg', 1, 'starting-level')]).toBe(2)
    expect(t[skillKey('beta~kn_misc_armor:kn_misc_armor_up', 1, 'cost')]).toBe(0)
  })
})

describe('class mods: settings for a mod that isn’t loaded', () => {
  const key = statKey('alpha~knight', 'base-health')

  it('keeps them, and reads them back from a file', () => {
    expect(isUnloadedModKey(key)).toBe(true)
    expect(isUnloadedModKey(key, DATA)).toBe(false)
    expect(prunePlayerTweaks({ [key]: 150, 'player.class.wizard.nonsense': 1 })).toEqual({ [key]: 150 })
    expect(parsePlayerValue(key, '150')).toBe(150)
    // loaded, a key the mod doesn't have is dropped like any unknown one
    expect(prunePlayerTweaks({ 'player.class.alpha~knight.nonsense': 1 }, DATA)).toEqual({})
  })

  it('stops generation until the mod is loaded, one error per mod', () => {
    const t = { [key]: 150, [skillKey('alpha~kn_sword', 1, 'cooldown')]: 300, [statKey('beta~rogue', 'base-mana')]: 60 }
    const { errors, warnings } = validatePlayerTweaks(t)
    expect(errors.map((e) => e.message)).toEqual([
      expect.stringContaining('2 player settings are for the class mod "alpha"'),
      expect.stringContaining('One player setting is for the class mod "beta"')
    ])
    expect(warnings.filter((w) => w.message.includes('Anniversary Edition'))).toEqual([])
    expect(validatePlayerTweaks(t, DATA).errors).toEqual([])
  })

  it('makes no patch for them', () => {
    expect(playerOverrides({ [key]: 150 })).toEqual([])
  })
})

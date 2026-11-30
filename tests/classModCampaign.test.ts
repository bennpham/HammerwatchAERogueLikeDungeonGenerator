// A campaign that carries workshop class mods (`classMods`, players/mods.ts):
// the parameter in parameters.txt, its validation, and what generation does
// with the loaded mods' snapshots. Fixtures: made-up mods (classModFixtures).
import { describe, expect, it } from 'vitest'
import { generateDungeon, validateParameters } from '../src/generator'
import type { DungeonResult } from '../src/generator'
import { parseParametersTxt, serializeParametersTxt } from '../src/generator/config/configFile'
import { parsePlayerSettingsTxt, serializePlayerSettingsTxt } from '../src/generator/config/playerSettingsFile'
import type { ContentContext } from '../src/generator/custom/sources'
import { skillKey, statKey } from '../src/generator/players'
import type { ClassModSnapshot } from '../src/generator/players'
import { ALPHA, BETA } from './classModFixtures'
import { plainParameters } from './params'

const HEALTH = statKey('alpha~knight', 'base-health')
const LOADED: ContentContext = { sources: [], classMods: [ALPHA, BETA] }

function campaign(classMods: string[] | undefined, playerTweaks: Record<string, number> = {}) {
  const p = plainParameters()
  p.levels = 1
  p.themes = p.themes.slice(0, 1)
  p.levelMonsters = p.levelMonsters.slice(0, 1)
  if (classMods !== undefined) p.classMods = classMods
  p.playerTweaks = playerTweaks
  return p
}

const messages = (issues: Array<{ field: string; message: string }>, field = 'classMods'): string[] =>
  issues.filter((i) => i.field === field).map((i) => i.message)

describe('class mods: the classMods parameter in files', () => {
  it('round-trips the mods and their players settings through parameters.txt', () => {
    const p = campaign(['alpha', 'beta'], { [HEALTH]: 150, [skillKey('beta~kn_sword', 1, 'cooldown')]: 300 })
    const text = serializeParametersTxt(p)
    expect(text).toContain('classMods=alpha,beta')
    expect(text).toContain(`${HEALTH}=150`)
    const back = parseParametersTxt(text).params
    expect(back.classMods).toEqual(['alpha', 'beta'])
    expect(back.playerTweaks).toEqual(p.playerTweaks)
  })

  it('writes nothing for a campaign without mods, and refuses what is not a mod id', () => {
    expect(serializeParametersTxt(campaign(undefined))).not.toContain('classMods')
    const parsed = parseParametersTxt('classMods=sam,Not A Mod!')
    expect(parsed.params.classMods).toEqual(['sam'])
    expect(parsed.unknownKeys.join(' ')).toContain('mod')
  })

  it('round-trips a mod’s settings through playersettings.txt, loaded or not', () => {
    const tweaks = { [HEALTH]: 150, [skillKey('shared_speed_melee', 1, 'movespeed-mul', 'alpha~knight')]: 1.5 }
    expect(parsePlayerSettingsTxt(serializePlayerSettingsTxt(tweaks)).tweaks).toEqual(tweaks)
  })
})

describe('class mods: validation', () => {
  it('needs every mod the campaign carries loaded', () => {
    const r = validateParameters(campaign(['alpha']))
    expect(r.valid).toBe(false)
    expect(messages(r.errors)).toEqual([expect.stringContaining('"alpha" isn\'t loaded')])
    expect(validateParameters(campaign(['alpha']), LOADED).valid).toBe(true)
  })

  it('refuses a mod class with the id of one of AE’s, or of another carried mod’s', () => {
    const paladin: ClassModSnapshot = { ...ALPHA, id: 'gamma', classes: ALPHA.classes.map((c) => ({ ...c, id: 'paladin' })) }
    const twin: ClassModSnapshot = { ...BETA, id: 'delta', classes: BETA.classes.map((c) => ({ ...c, id: 'knight' })) }
    const content: ContentContext = { sources: [], classMods: [ALPHA, paladin, twin] }
    const r = validateParameters(campaign(['alpha', 'gamma', 'delta']), content)
    expect(messages(r.errors)).toEqual([
      expect.stringContaining('"gamma" adds a class "paladin", and Anniversary Edition has one'),
      expect.stringContaining('"delta" adds a class "knight", and the class mod "alpha" adds one')
    ])
  })

  it('refuses two mods shipping different files at one path, not the same file', () => {
    const shared = { path: 'gui/icons_shared.png', hash: 'aaaa' }
    const a: ClassModSnapshot = { ...ALPHA, files: [shared] }
    const b: ClassModSnapshot = { ...BETA, files: [{ ...shared, hash: 'bbbb' }] }
    const same: ClassModSnapshot = { ...BETA, files: [shared] }
    expect(messages(validateParameters(campaign(['alpha', 'beta']), { sources: [], classMods: [a, b] }).errors)).toEqual([
      expect.stringContaining('both ship gui/icons_shared.png')
    ])
    expect(validateParameters(campaign(['alpha', 'beta']), { sources: [], classMods: [a, same] }).valid).toBe(true)
  })

  it('warns when a mod replaces the game’s own scripts', () => {
    const scripted: ClassModSnapshot = { ...ALPHA, replaces: ['scripts/Behaviors/GoreSpawner.as'] }
    const r = validateParameters(campaign(['alpha']), { sources: [], classMods: [scripted] })
    expect(r.valid).toBe(true)
    expect(messages(r.warnings)).toEqual([expect.stringContaining('stops every script')])
  })

  it('warns that a loaded mod’s settings are ignored when the campaign doesn’t carry it', () => {
    const r = validateParameters(campaign(undefined, { [HEALTH]: 150 }), LOADED)
    expect(r.valid).toBe(true)
    expect(messages(r.warnings)).toEqual([expect.stringContaining('doesn\'t carry the class mod "alpha"')])
  })

  it('stops a campaign whose mod settings name a mod that isn’t loaded', () => {
    const r = validateParameters(campaign(undefined, { [HEALTH]: 150 }))
    expect(messages(r.errors, HEALTH)).toEqual([expect.stringContaining('the class mod "alpha", which isn\'t loaded')])
  })
})

describe('class mods: generation', () => {
  it('patches a carried mod’s classes file and names the mod for the install', () => {
    const r = generateDungeon(campaign(['alpha'], { [HEALTH]: 150 }), 4242, LOADED) as DungeonResult
    expect(r.ok).toBe(true)
    const classes = r.assetOverrides.find((o) => o.path === 'players/classes_knight.sval')
    expect(classes?.edits).toEqual([{ line: 12, kind: 'value', name: 'base-health', value: '150' }])
    expect(r.classMods).toEqual([{ id: 'alpha', version: expect.stringMatching(/^[0-9a-f]{8}$/) }])
  })

  it('carries nothing, and patches nothing, for a loaded mod the campaign leaves out', () => {
    const r = generateDungeon(campaign(undefined, { [HEALTH]: 150 }), 4242, LOADED) as DungeonResult
    expect(r.ok).toBe(true)
    expect(r.classMods).toEqual([])
    expect(r.assetOverrides.some((o) => o.path === 'players/classes_knight.sval')).toBe(false)
  })

  it('gives the same files for the same parameters, seed and mods', () => {
    const p = campaign(['alpha', 'beta'], { [HEALTH]: 150 })
    const a = generateDungeon(p, 4242, LOADED) as DungeonResult
    const b = generateDungeon(p, 4242, { sources: [], classMods: [ALPHA, BETA] }) as DungeonResult
    expect(JSON.stringify(b)).toBe(JSON.stringify(a))
  })
})

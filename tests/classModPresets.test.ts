// The player presets with class mods loaded (players/presets.ts): the HW2
// ones scale a mod's classes like AE's, and campaign presets name the player
// preset they start on. Fixtures: made-up mods (classModFixtures).
import { describe, expect, it } from 'vitest'
import { CAMPAIGN_PRESETS, HW2_CAMPAIGN_PRESETS } from '../src/generator'
import {
  PLAYER_PRESETS,
  PLAYER_STOCK,
  buildPlayerData,
  hw2Multipliers,
  levelsKey,
  modIdOfKey,
  parseClassNames,
  parseClasses,
  parseSkillFile,
  playerPresetById,
  presetModTweaks,
  prunePlayerTweaks,
  skillKey,
  statKey,
  unlockKey,
  validatePlayerTweaks
} from '../src/generator/players'
import type { ClassModSnapshot } from '../src/generator/players'
import { ALPHA, BETA, MELEE_SPEED, classesFile } from './classModFixtures'

/** A root skill bought in the shop, as a class's skills 2 and 3 are. */
function boughtSkill(id: string): string {
  return `<dict>
	<string name="name">${id}</string>
	<string name="id">${id}</string>
	<string name="category">off1</string>
	<int name="cost">800</int>
	<dict name="skill">
		<int name="cooldown">500</int>
		<dict name="binds">
			<int name="proj-damage">20</int>
		</dict>
	</dict>
</dict>`
}

/** A mod whose class's skills 2 and 3 are its own, to buy. */
const GAMMA: ClassModSnapshot = (() => {
  const skills = ['players/mage/skills/mg_bolt.sval', 'players/mage/skills/mg_misc_health.sval', 'players/mage/skills/mg_nova.sval', 'players/mage/skills/mg_storm.sval']
  const text = classesFile('mage', 'Mage', [...skills, MELEE_SPEED])
  return {
    id: 'gamma',
    label: 'Mage',
    origin: 'workshop',
    classes: parseClasses(text).map((c) => ({ ...c, file: 'players/classes_mage.sval', name: parseClassNames(text).get(c.id) })),
    skills: skills.map((p) => parseSkillFile(p, boughtSkill(p.replace(/^.*\//, '').replace('.sval', '')))),
    files: [],
    replaces: []
  }
})()

/** A misc ladder shaped like AE's `wiz_misc_mana.sval`: a root tier, then upgrades, setting `tiers`' binds. */
function miscLadder(id: string, tiers: ReadonlyArray<Record<string, number>>): string {
  const binds = (b: Record<string, number>, tabs: string) =>
    Object.entries(b)
      .map(([k, v]) => `${tabs}<${Number.isInteger(v) && !k.includes('regen') ? 'int' : 'float'} name="${k}">${v}</${Number.isInteger(v) && !k.includes('regen') ? 'int' : 'float'}>`)
      .join('\n')
  return `<dict>
	<string name="name">${id}</string>
	<string name="id">${id}</string>
	<string name="category">misc1</string>
	<int name="cost">600</int>
	<int name="lvl">1</int>
	<dict name="skill">
		<string name="class">Skills::PassiveSkill</string>
		<dict name="binds">
${binds(tiers[0], '\t\t\t')}
		</dict>
	</dict>
	<array name="upgrades">
${tiers
  .slice(1)
  .map(
    (b, i) => `		<dict>
			<string name="name">${id} ${i + 2}</string>
			<string name="category">misc${i + 2}</string>
			<int name="cost">${1000 * (i + 2)}</int>
			<int name="lvl">${i + 2}</int>
			<dict name="binds">
${binds(b, '\t\t\t\t')}
			</dict>
		</dict>`
  )
  .join('\n')}
	</array>
</dict>`
}

const HEALTH_TIERS = [{ 'player-max-health-set': 130 }, { 'player-max-health-set': 160 }, { 'player-max-health-set': 190 }]
const MANA_TIERS = [
  { 'player-max-mana-set': 70, 'player-mana-regen-set': 1 },
  { 'player-max-mana-set': 95, 'player-mana-regen-set': 1.4 },
  { 'player-max-mana-set': 120, 'player-mana-regen-set': 1.8 }
]

/**
 * A mod whose class has its own health and mana ladders at `health` and
 * `mana`, after `decoys` (files named like a ladder that set something else).
 */
function ladderMod(id: string, classId: string, health: string, mana: string, decoys: string[] = []): ClassModSnapshot {
  const text = classesFile(classId, classId, [...decoys, health, mana, MELEE_SPEED])
  return {
    id,
    label: classId,
    origin: 'workshop',
    classes: parseClasses(text).map((c) => ({ ...c, file: `players/classes_${classId}.sval`, name: parseClassNames(text).get(c.id) })),
    skills: [
      ...decoys.map((p) => parseSkillFile(p, miscLadder(stemOf(p), [{ 'player-health-regen-set': 1 }, { 'player-health-regen-set': 2 }]))),
      parseSkillFile(health, miscLadder(stemOf(health), HEALTH_TIERS)),
      parseSkillFile(mana, miscLadder(stemOf(mana), MANA_TIERS))
    ],
    files: [],
    replaces: []
  }
}
const stemOf = (path: string): string => path.replace(/^.*\//, '').replace('.sval', '')

// AE's names, and an HW2 build's copies (custom/hw2/classes/build.ts) behind a lookalike
const PLAIN = ladderMod('plain', 'monk', 'players/monk/skills/mk_misc_health.sval', 'players/monk/skills/mk_misc_mana.sval')
const BUILD = ladderMod('hw2-build', 'mage', 'hw2/players/mage/skills/fire/mg_misc_health_fire.sval', 'hw2/players/mage/skills/fire/mg_misc_mana_fire.sval', [
  'hw2/players/mage/skills/fire/mg_misc_health_regen_fire.sval'
])

const DATA = buildPlayerData(PLAYER_STOCK, [ALPHA, BETA, GAMMA])
const HW2_LEVELS = [1, 10, 25, 50] as const
const stockPart = (t: Record<string, number>) => Object.fromEntries(Object.entries(t).filter(([k]) => modIdOfKey(k) === undefined))

describe('player presets with class mods loaded', () => {
  it('set AE’s classes exactly as without them', () => {
    for (const preset of PLAYER_PRESETS) expect(stockPart(preset.build(DATA)), preset.id).toEqual(preset.build())
  })

  it('give the generic and original presets nothing for the mods', () => {
    for (const id of ['dungeon-rebalanced', 'original', 'original-rebalanced']) {
      expect(presetModTweaks(playerPresetById(id)!, DATA), id).toEqual({})
    }
  })

  it('validate cleanly, the mods’ settings included', () => {
    for (const preset of PLAYER_PRESETS) expect(validatePlayerTweaks(preset.build(DATA), DATA).errors, preset.id).toEqual([])
  })

  it('scale a mod class’s body by the seven AE classes’ HW2 growth', () => {
    for (const level of HW2_LEVELS) {
      const t = playerPresetById(`hw2-level-${level}`)!.build(DATA)
      const m = hw2Multipliers(level)
      // the fixture classes start at 100 health, 45 mana, 0.7 mana/s
      expect(t[statKey('alpha~knight', 'base-health')], `level ${level}`).toBe(Math.round(100 * m.health))
      expect(t[statKey('beta~rogue', 'base-mana')], `level ${level}`).toBe(Math.round(45 * m.mana))
      expect(t[statKey('alpha~knight', 'base-mana-regen')], `level ${level}`).toBe(Math.round(0.7 * m.manaRegen * 100) / 100)
    }
    // the growth itself climbs with the level
    expect(hw2Multipliers(50).health).toBeGreaterThan(hw2Multipliers(1).health)
  })

  it('own a mod class’s skills 2 and 3 when they are its own to buy, and sell its upgrades to tier 99', () => {
    const t = playerPresetById('hw2-level-1')!.build(DATA)
    expect(t[unlockKey('gamma~mg_nova')]).toBe(1)
    expect(t[unlockKey('gamma~mg_storm')]).toBe(1)
    expect(t[unlockKey('gamma~mg_bolt')]).toBeUndefined()
    // the fixture knight's skill 2 is AE's melee speed: not its to own
    expect(Object.keys(t).filter((k) => k.startsWith('player.alpha~') && k.endsWith('.starting-level'))).toEqual([])
    expect(t[levelsKey('alpha~kn_sword:kn_sword_dmg')]).toBe(99)
  })

  it('move a mod class’s health and mana ladders along with its body, an HW2 build’s copies too', () => {
    const data = buildPlayerData(PLAYER_STOCK, [PLAIN, BUILD])
    for (const [mod, cls] of [[PLAIN, 'plain~monk'], [BUILD, 'hw2-build~mage']] as const) {
      const [health, mana] = mod.skills.slice(-2)
      const regenDecoy = mod.skills.length === 3 ? mod.skills[0] : undefined
      const key = (file: { path: string }) => data.skillByPath.get(file.path)!.chains[0].key
      for (const level of HW2_LEVELS) {
        const t = playerPresetById(`hw2-level-${level}`)!.build(data)
        const m = hw2Multipliers(level)
        const at = `${cls} level ${level}`
        const hp = HEALTH_TIERS.map((_, i) => t[skillKey(key(health), i + 1, 'player-max-health-set')])
        const mp = MANA_TIERS.map((_, i) => t[skillKey(key(mana), i + 1, 'player-max-mana-set')])
        // every tier moved by as much as the start did (the fixture starts at 100 health, 45 mana)
        expect(hp, at).toEqual(HEALTH_TIERS.map((b) => b['player-max-health-set'] + t[statKey(cls, 'base-health')] - 100))
        expect(mp, at).toEqual(MANA_TIERS.map((b) => b['player-max-mana-set'] + t[statKey(cls, 'base-mana')] - 45))
        expect(hp[0], at).toBeGreaterThan(t[statKey(cls, 'base-health')])
        expect(mp[0], at).toBeGreaterThan(t[statKey(cls, 'base-mana')])
        // regen tiers scale as the base regen did
        const regen = MANA_TIERS.map((_, i) => t[skillKey(key(mana), i + 1, 'player-mana-regen-set')])
        expect(regen, at).toEqual(MANA_TIERS.map((b) => Math.round(b['player-mana-regen-set'] * m.manaRegen * 100) / 100))
        // a file named like the ladder that sets something else is left alone
        if (regenDecoy !== undefined) expect(Object.keys(t).filter((k) => k.includes(stemOf(regenDecoy.path)) && /max-(health|mana)-set|regen-set/.test(k)), at).toEqual([])
      }
    }
  })
})

describe('campaign presets and the player preset they start on', () => {
  it('carry exactly the player preset they name', () => {
    const named = [...CAMPAIGN_PRESETS, ...HW2_CAMPAIGN_PRESETS].filter((p) => p.playerPreset !== undefined)
    expect(named.length).toBeGreaterThanOrEqual(HW2_CAMPAIGN_PRESETS.length)
    for (const preset of named) {
      const player = playerPresetById(preset.playerPreset!)
      expect(player, preset.id).toBeDefined()
      expect(preset.build().playerTweaks, preset.id).toEqual(prunePlayerTweaks(player!.build()))
    }
  })

  it('leave every HW2 campaign preset naming one', () => {
    for (const preset of HW2_CAMPAIGN_PRESETS) expect(preset.playerPreset, preset.id).toMatch(/^hw2-level-/)
  })
})

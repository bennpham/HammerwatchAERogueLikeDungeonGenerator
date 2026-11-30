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
  parseClassNames,
  parseClasses,
  parsePlayerValue,
  parseSkillFile,
  playerOverrides,
  prunePlayerTweaks,
  skillFileLabel,
  skillKey,
  speedGroupOf,
  statKey,
  validatePlayerTweaks
} from '../src/generator/players'
import type { ClassModSnapshot, PlayerData } from '../src/generator/players'

const MELEE_SPEED = 'players/shared/skills/shared_speed_melee.sval'

function classesFile(id: string, name: string, skills: string[]): string {
  return [
    '<loader order="1">PlayerClass::LoadMultiple</loader>',
    '',
    '<array>',
    '\t<dict>',
    `\t\t<string name="id">${id}</string>`,
    `\t\t<string name="unit">players/${id}/${id}.unit</string>`,
    '\t\t<array name="skills">',
    ...skills.map((s) => `\t\t\t<string>${s}</string>`),
    '\t\t</array>',
    '\t\t<int name="base-health">100</int>',
    '\t\t<int name="base-mana">45</int>',
    '\t\t<float name="base-health-regen">0</float>',
    '\t\t<float name="base-mana-regen">0.7</float>',
    `\t\t<string name="name">${name}</string>`,
    '\t</dict>',
    '</array>'
  ].join('\n')
}

const SWORD = `<dict>
	<string name="name">Big Sword</string>
	<string name="id">kn_sword</string>
	<int name="starting-level">1</int>
	<dict name="skill">
		<string name="class">Skills::PlayerSkillDirectional</string>
		<int name="cooldown">840</int>
		<dict name="binds">
			<int name="sword-dmg">18</int>
		</dict>
	</dict>
	<array name="modifier-skills">
		<dict>
			<string name="name">Big Sword Damage 1</string>
			<string name="id">kn_sword_dmg</string>
			<string name="category">off1</string>
			<int name="cost">600</int>
			<int name="lvl">1</int>
			<dict name="skill">
				<dict name="binds">
					<int name="sword-dmg">25</int>
				</dict>
			</dict>
			<array name="upgrades">
				<dict>
					<string name="name">Big Sword Damage 2</string>
					<string name="category">off2</string>
					<int name="cost">1600</int>
					<int name="lvl">2</int>
					<dict name="binds">
						<int name="sword-dmg">32</int>
					</dict>
				</dict>
			</array>
		</dict>
	</array>
</dict>`

const ARMOR = `<dict>
	<string name="name">Armor</string>
	<string name="id">kn_misc_armor</string>
	<int name="starting-level">1</int>
	<dict name="skill">
		<string name="class">Skills::PassiveSkill</string>
		<dict name="binds">
			<int name="player-armor-set">2</int>
		</dict>
	</dict>
	<array name="modifier-skills">
		<dict>
			<string name="name">Armor 1</string>
			<string name="id">kn_misc_armor_up</string>
			<string name="category">def1</string>
			<int name="cost">600</int>
			<int name="lvl">1</int>
			<dict name="skill">
				<dict name="binds">
					<int name="player-armor-set">4</int>
				</dict>
			</dict>
		</dict>
	</array>
</dict>`

/** A made-up mod: one class, a sword of its own, an armor file, and AE's melee speed. */
function mod(id: string, classId: string, name: string, armorPath: string): ClassModSnapshot {
  const swordPath = `players/${classId}/skills/kn_sword.sval`
  const file = `players/classes_${classId}.sval`
  const text = classesFile(classId, name, [swordPath, armorPath, MELEE_SPEED])
  const names = parseClassNames(text)
  return {
    id,
    label: name,
    origin: 'folder',
    classes: parseClasses(text).map((c) => ({ ...c, file, name: names.get(c.id) })),
    skills: [parseSkillFile(swordPath, SWORD), parseSkillFile(armorPath, ARMOR)],
    files: []
  }
}

// two mods that both ship a `kn_misc_armor.sval`, at their own paths
const ALPHA = mod('alpha', 'knight', 'Knight', 'players/knight/skills/kn_misc_armor.sval')
const BETA = mod('beta', 'rogue', 'Rogue', 'players/rogue/skills/kn_misc_armor.sval')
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

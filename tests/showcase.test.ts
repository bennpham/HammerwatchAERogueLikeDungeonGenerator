import { describe, expect, it } from 'vitest'
import { defaultLobby, generateDungeon } from '../src/generator'
import type { DungeonParameters, DungeonResult, GeneratedFile } from '../src/generator'
import { readLevel } from '../src/generator/ae/levelReader'
import { renderLevel } from '../src/generator/ae/levelWriter'
import type { AeLevel, AeScript } from '../src/generator/ae/model'
import { CAMPAIGN_PRESETS, campaignPresetById } from '../src/generator/config/presets'
import { AE_ONLY } from '../src/generator/custom/sources'
import { LOBBY_PRESETS } from '../src/generator/lobby/presets'
import { STOCK_TOWNS } from '../src/generator/lobby/stockTown'
import { ICON_EXIT, ICON_SPEECH } from '../src/generator/objects/nodes'
import { playerPresetById } from '../src/generator/players/presets'
import {
  HUB_DEFAULT_SIZE,
  HUB_NPCS,
  HUB_PORTAL,
  buildShowcase,
  buildShowcaseHub,
  campaignStartId,
  hubLevelPath,
  hubRowOffsets,
  mergeShowcase,
  showcasePrefix,
  stockOnlyIssues
} from '../src/generator/showcase'
import type { HubEntry, ShowcaseCampaign, ShowcasePart, StockCheckInput } from '../src/generator/showcase'
import { STOCK_LOBBY_SOUND_EVENTS } from '../src/generator/showcase/stock'
import { AE_SOUND_EVENTS } from '../src/main/custom/aeRuntime.generated'
import { HAS_AE, readStockLevel } from './aeInstall'
import { allIds, idsParam, intParam, scriptById, scriptsOf, strParam, unitById } from './ae'
import { plainParameters } from './params'

const SOUNDS: ReadonlySet<string> = new Set(AE_SOUND_EVENTS)
const TILE = 16

function rebalanced(params: DungeonParameters): DungeonParameters {
  params.playerTweaks = playerPresetById('dungeon-rebalanced')!.build()
  params.classMods = []
  return params
}

function generated(params: DungeonParameters, seed: number, content = AE_ONLY): DungeonResult {
  const r = generateDungeon(params, seed, content)
  expect(r.ok, r.ok ? '' : r.errors.join('; ')).toBe(true)
  return r as DungeonResult
}

function presetResult(id: string, seed: number): { params: DungeonParameters; result: DungeonResult } {
  const params = rebalanced(campaignPresetById(id)!.build())
  return { params, result: generated(params, seed) }
}

/** Every `.lvl` path a text names. */
function lvlPaths(text: string): string[] {
  return [...text.matchAll(/[A-Za-z0-9_./-]+\.lvl/g)].map((m) => m[0])
}

function exitsOf(level: AeLevel): Array<{ level: string; startId: string }> {
  return scriptsOf(level, 'LevelExit').map((s) => ({ level: strParam(s, 'Level')!, startId: strParam(s, 'StartID')! }))
}

function arrivals(level: AeLevel): string[] {
  return scriptsOf(level, 'LevelStart').flatMap((s) => strParam(s, 'StartID') ?? [])
}

function levelFiles(files: readonly GeneratedFile[]): Map<string, AeLevel> {
  return new Map(files.filter((f) => f.path.endsWith('.lvl')).map((f) => [f.path, readLevel(f.content).level]))
}

// ---------------------------------------------------------------------------

describe('cross-level references', () => {
  // every slot kind: floors and arenas (castle), survival and the house
  // (colosseum), a world, no lobby (pre-alpha), and each stock lobby template below
  const ids = ['castle', 'colosseum', 'world-archipelago', 'pre-alpha']

  it('a generated level names another level only in LevelExit.Level', () => {
    for (const [i, id] of ids.entries()) {
      const { result } = presetResult(id, 300 + i)
      const own = new Set(result.files.filter((f) => f.path.endsWith('.lvl')).map((f) => f.path))
      for (const f of result.files) {
        if (!f.path.endsWith('.lvl')) continue
        const level = readLevel(f.content).level
        const exits = exitsOf(level).map((e) => e.level)
        // the text names exactly the exits' paths, nothing else
        expect(lvlPaths(f.content).sort(), `${id} ${f.path}`).toEqual([...exits].sort())
        for (const e of exits) expect(own.has(e), `${id} ${f.path} → ${e}`).toBe(true)
      }
      const info = result.files.find((f) => f.path === 'info.xml')!.content
      expect(lvlPaths(info)).toHaveLength(1)
      expect(own.has(lvlPaths(info)[0])).toBe(true)
    }
  }, 60_000)

  it('so does every stock lobby template once built', () => {
    for (const preset of LOBBY_PRESETS.filter((p) => p.source === undefined)) {
      const params = plainParameters()
      params.lobbies = [defaultLobby(preset.id)]
      const result = generated(params, 7)
      const own = new Set(result.files.filter((f) => f.path.endsWith('.lvl')).map((f) => f.path))
      for (const f of result.files) {
        if (!f.path.endsWith('.lvl')) continue
        const exits = exitsOf(readLevel(f.content).level).map((e) => e.level)
        expect(lvlPaths(f.content).sort(), `${preset.id} ${f.path}`).toEqual([...exits].sort())
        for (const e of exits) expect(own.has(e), `${preset.id} → ${e}`).toBe(true)
      }
    }
  }, 60_000)

  it('the start StartID is the start level’s own arrival', () => {
    for (const [i, id] of ids.entries()) {
      const { params, result } = presetResult(id, 300 + i)
      const start = lvlPaths(result.files.find((f) => f.path === 'info.xml')!.content)[0]
      const level = readLevel(result.files.find((f) => f.path === start)!.content).level
      expect(arrivals(level), id).toContain(campaignStartId(params))
    }
  }, 60_000)
})

// ---------------------------------------------------------------------------

describe('stock-only check', () => {
  const base = (): StockCheckInput => {
    const { result } = presetResult('claude-lunch-break', 11)
    return { files: result.files, assetOverrides: result.assetOverrides, customAssets: result.customAssets, classMods: result.classMods }
  }

  it('passes a stock preset played with Dungeon Rebalanced', () => {
    expect(stockOnlyIssues(base(), { soundEvents: SOUNDS })).toEqual([])
  }, 30_000)

  it('passes every stock campaign preset', () => {
    for (const [i, preset] of CAMPAIGN_PRESETS.entries()) {
      const params = rebalanced(preset.build())
      const r = generated(params, 500 + i)
      expect(stockOnlyIssues(r, { soundEvents: SOUNDS }), preset.id).toEqual([])
    }
  }, 120_000)

  it('fails a Hammerwatch 2 preset on its hw2/ paths', () => {
    const params = rebalanced(campaignPresetById('hw2-twist-castle')!.build())
    const r = generated(params, 3, { sources: ['hw2'] })
    const issues = stockOnlyIssues(r, { soundEvents: SOUNDS })
    expect(issues.length).toBeGreaterThan(0)
    expect(issues.some((i) => i.where.startsWith('hw2/'))).toBe(true)
  }, 30_000)

  it('fails a file beyond the levels, info and logo', () => {
    const input = base()
    const issues = stockOnlyIssues({ ...input, files: [...input.files, { path: 'tweak/dialogs/x.sval', content: '' }] })
    expect(issues.map((i) => i.where)).toEqual(['tweak/dialogs/x.sval'])
  }, 30_000)

  it('fails a level naming a unit, tileset or script asset the stock catalog lacks', () => {
    const input = base()
    const lvl = input.files.find((f) => f.path.endsWith('.lvl'))!
    const level = readLevel(lvl.content).level
    level.units.push({ path: 'hw2/doodads/x.unit', x: 0, y: 0, id: 999_001 })
    level.units.push({ path: 'doodads/not_in_ae.unit', x: 0, y: 0, id: 999_002 })
    level.tileCells.push({ x: 0, y: 0, datasets: [{ tileset: 'tilesets/not_in_ae.tileset', rle: '' }] })
    level.scripts.push({
      cls: 'SpawnUnit', id: 999_003, x: 0, y: 0, enabled: true, triggerTimes: -1, executeOnStart: false,
      params: [{ kind: 'string', name: 'UnitType', value: 'actors/not_in_ae.unit' }], connections: []
    })
    level.scripts.push({
      cls: 'LevelExit', id: 999_004, x: 0, y: 0, enabled: true, triggerTimes: -1, executeOnStart: false,
      params: [{ kind: 'string', name: 'Level', value: 'levels/elsewhere/x.lvl' }], connections: []
    })
    level.scripts.push({
      cls: 'PlaySound', id: 999_005, x: 0, y: 0, enabled: true, triggerTimes: -1, executeOnStart: false,
      params: [{ kind: 'string', name: 'Sound', value: 'event:/SFX/not_in_ae' }], connections: []
    })
    const files = input.files.map((f) => (f === lvl ? { ...f, content: renderLevel(level) } : f))
    const issues = stockOnlyIssues({ ...input, files }, { soundEvents: SOUNDS })
    const found = issues.map((i) => i.where).join('\n')
    for (const bad of ['hw2/doodads/x.unit', 'doodads/not_in_ae.unit', 'tilesets/not_in_ae.tileset', 'actors/not_in_ae.unit', 'levels/elsewhere/x.lvl', 'event:/SFX/not_in_ae']) {
      expect(found).toContain(bad)
    }
    expect(issues).toHaveLength(6)
  }, 30_000)

  it('fails custom-source files, class mods and patches of files that are not stock', () => {
    const input = base()
    const issues = stockOnlyIssues({
      ...input,
      customAssets: ['hw2/music/x.ogg'],
      classMods: [{ id: 'sam' }],
      assetOverrides: [...input.assetOverrides, { path: 'players/classes_sam.sval', source: 'players/classes_sam.sval', edits: [] }]
    })
    expect(issues.map((i) => i.where)).toEqual(['hw2/music/x.ogg', 'sam', 'players/classes_sam.sval'])
  }, 30_000)

  it.skipIf(!HAS_AE)('every sound a stock lobby template plays is one a stock level or AE’s assets name', () => {
    const stock = STOCK_TOWNS.map((t) => readStockLevel(t.source)).join('\n')
    for (const e of STOCK_LOBBY_SOUND_EVENTS) expect(SOUNDS.has(e) || stock.includes(e), e).toBe(true)
  })
})

// ---------------------------------------------------------------------------

describe('showcase hub', () => {
  const rows: HubEntry[][] = [
    [{ group: 'Pre-Alpha', preset: 'Pre-Alpha', level: 'levels/s/pre_alpha_02_floor1.lvl', startId: 'floor0' }],
    [
      { group: 'Classic', preset: 'Castle (default)', level: 'levels/s/castle_01_lobby1.lvl', startId: 'lobby0' },
      { group: 'Classic', preset: 'Desert', level: 'levels/s/desert_01_lobby1.lvl', startId: 'lobby0' }
    ],
    [{ group: 'Claude Generated Open World', preset: 'Breakout', level: 'levels/s/world_breakout_01_world1.lvl', startId: 'world0' }]
  ]
  const entries = rows.flat()
  const hub = buildShowcaseHub(rows, { welcome: 'Press F' })

  const npcs = hub.units.filter((u) => HUB_NPCS.includes(u.path))
  const portals = hub.units.filter((u) => u.path === HUB_PORTAL)
  const uses = (icon: number): AeScript[] => scriptsOf(hub, 'UseTrigger').filter((s) => intParam(s, 'Icon') === icon)
  const areaOf = (s: AeScript) => unitById(hub, idsParam(s, 'Areas')[0])!

  it('has a portal per entry, press F with the party on it, leading where the entry says', () => {
    expect(portals).toHaveLength(entries.length)
    const exits = uses(ICON_EXIT)
    expect(exits).toHaveLength(entries.length)
    const targets: Array<{ level: string; startId: string }> = []
    for (const use of exits) {
      const pad = areaOf(use)
      expect(portals.some((p) => p.x === pad.x && p.y === pad.y)).toBe(true)
      const all = scriptById(hub, use.connections[0][0])!
      expect(all.cls).toBe('AllPlayersArea')
      const onTrue = idsParam(all, 'OnTrue').map((id) => scriptById(hub, id)!)
      const exit = onTrue.find((s) => s.cls === 'LevelExit')!
      const respawn = onTrue.find((s) => s.cls === 'SetRespawnPoint')!
      expect(strParam(respawn, 'SpawnId')).toBe(strParam(exit, 'StartID'))
      targets.push({ level: strParam(exit, 'Level')!, startId: strParam(exit, 'StartID')! })
    }
    expect(targets).toEqual(entries.map((e) => ({ level: e.level, startId: e.startId })))
  })

  it('has an NPC left of each portal; F on it names that portal as "<group>:" over the preset', () => {
    expect(npcs).toHaveLength(entries.length)
    const talks = uses(ICON_SPEECH)
    expect(talks).toHaveLength(entries.length)
    talks.forEach((talk, i) => {
      const area = areaOf(talk)
      const npc = npcs[i]
      expect([area.x, area.y]).toEqual([npc.x, npc.y])
      expect(portals[i].x - npc.x).toBe(3 * TILE)
      expect(portals[i].y).toBe(npc.y)
      const fired = talk.connections.map(([id]) => scriptById(hub, id)!)
      const banner = fired.find((s) => s.cls === 'AnnounceText')!
      expect(strParam(banner, 'Title')).toBe(`${entries[i].group}:`)
      expect(strParam(banner, 'Text')).toBe(entries[i].preset)
      const floating = fired.find((s) => s.cls === 'ShowFloatingText')!
      expect(strParam(floating, 'Text')).toBe(`${entries[i].group}: ${entries[i].preset}`)
      expect([floating.x, floating.y]).toEqual([npc.x, npc.y - 1.5 * TILE])
    })
  })

  it('starts the party at the centre, with no row through it', () => {
    const [start] = scriptsOf(hub, 'LevelStart')
    expect(start.params).toEqual([])
    const centre = (1 + HUB_DEFAULT_SIZE / 2 + 0.5) * TILE
    expect([start.x, start.y]).toEqual([centre, centre])
    for (const p of [...portals, ...npcs]) expect(p.y).not.toBe(centre)
    for (let n = 1; n <= 8; n++) {
      const offsets = hubRowOffsets(n)
      expect(offsets).toHaveLength(n)
      expect(offsets.every((o) => o !== 0)).toBe(true)
      expect([...offsets].sort((a, b) => a - b)).toEqual(offsets)
    }
  })

  it('is grass under the Shaftlocke town light, fenced, and stock only', () => {
    expect(hub.environment).toBe('effects/lighting/outlook.env')
    expect(new Set(hub.tileCells.flatMap((c) => c.datasets.map((d) => d.tileset)))).toEqual(new Set(['tilesets/grass_1_default.tileset']))
    expect(hub.units.filter((u) => u.path === ':Physics_Rectangle' && u.state?.sensor?.value === false).length).toBeGreaterThan(0)
    const text = renderLevel(hub)
    const files = [{ path: 'levels/s/00_hub.lvl', content: text }]
    // the hub's exits lead to levels the check can't see here; everything else must pass
    const issues = stockOnlyIssues({ files, assetOverrides: [], customAssets: [], classMods: [] }, { soundEvents: SOUNDS })
    expect(issues.every((i) => i.reason === 'a level this scenario does not ship')).toBe(true)
    expect(issues).toHaveLength(entries.length)
  })

  it('has unique ids and is the same bytes every build (no random draw)', () => {
    const ids = allIds(hub)
    expect(new Set(ids).size).toBe(ids.length)
    expect(renderLevel(buildShowcaseHub(rows, { welcome: 'Press F' }))).toBe(renderLevel(hub))
  })

  it('shows the welcome on LevelLoaded', () => {
    const link = scriptsOf(hub, 'ScriptLink').find((s) => s.executeOnStart)!
    const announce = scriptById(hub, link.connections[0][0])!
    expect(strParam(announce, 'Text')).toBe('Press F')
  })

  it('drops the floating line without the bubble', () => {
    const plain = buildShowcaseHub(rows, { floatingText: false })
    expect(scriptsOf(plain, 'ShowFloatingText')).toHaveLength(0)
    expect(scriptsOf(plain, 'AnnounceText').filter((s) => strParam(s, 'Title') !== undefined)).toHaveLength(entries.length)
  })

  it('rejects a label AE would read as a string key, and a field too small', () => {
    expect(() => buildShowcaseHub([[{ ...entries[0], preset: '.menu.yes' }]])).toThrow(/plain text/)
    expect(() => buildShowcaseHub([[{ ...entries[0], group: ' ' }]])).toThrow(/plain text/)
    expect(() => buildShowcaseHub(rows, { size: 20 })).toThrow(/too small/)
  })
})

// ---------------------------------------------------------------------------

describe('showcase merge', () => {
  const ids = ['pre-alpha', 'castle', 'claude-lunch-break', 'world-breakout']
  const groups: Record<string, string> = { 'pre-alpha': 'Pre-Alpha', castle: 'Classic', 'claude-lunch-break': 'Claude Generated', 'world-breakout': 'Claude Generated Open World' }
  const campaigns: ShowcaseCampaign[] = ids.map((id, i) => {
    const { params, result } = presetResult(id, 40 + i)
    return {
      prefix: showcasePrefix(id),
      files: result.files,
      assetOverrides: result.assetOverrides,
      startId: campaignStartId(params),
      row: campaignPresetById(id)!.group,
      group: groups[id],
      preset: campaignPresetById(id)!.label
    }
  })
  const input = { scenarioId: 'showcase_test', campaigns, name: 'Showcase', description: 'All of them', logo: 'AAAA' }
  const merged = buildShowcase(input)
  const levels = levelFiles(merged.files)
  const hubPath = hubLevelPath('showcase_test')

  it('starts at the hub, which leads into each campaign at its start', () => {
    const info = merged.files.find((f) => f.path === 'info.xml')!.content
    expect(lvlPaths(info)).toEqual([hubPath])
    const hubExits = exitsOf(levels.get(hubPath)!)
    expect(hubExits).toHaveLength(ids.length)
    hubExits.forEach((e, i) => expect(e.level.startsWith(`levels/showcase_test/${showcasePrefix(ids[i])}_`), e.level).toBe(true))
    for (const e of hubExits) expect(arrivals(levels.get(e.level)!), e.level).toContain(e.startId)
  })

  it('every reference resolves to a level of its own chain, at an arrival it has', () => {
    for (const [path, level] of levels) {
      if (path === hubPath) continue
      const prefix = campaigns.find((c) => path.startsWith(`levels/showcase_test/${c.prefix}_`))!.prefix
      for (const e of exitsOf(level)) {
        expect(levels.has(e.level), `${path} → ${e.level}`).toBe(true)
        expect(e.level.startsWith(`levels/showcase_test/${prefix}_`), `${path} → ${e.level}`).toBe(true)
        expect(arrivals(levels.get(e.level)!), `${path} → ${e.level}`).toContain(e.startId)
      }
      // and nothing else names a level
      expect(lvlPaths(merged.files.find((f) => f.path === path)!.content).length).toBe(exitsOf(level).length)
    }
  })

  it('keeps every level of every campaign, renamed and otherwise untouched', () => {
    const count = campaigns.reduce((n, c) => n + c.files.filter((f) => f.path.endsWith('.lvl')).length, 0)
    expect(levels.size).toBe(count + 1)
    for (const c of campaigns) {
      for (const f of c.files.filter((f) => f.path.endsWith('.lvl'))) {
        const to = `levels/showcase_test/${c.prefix}_${f.path.split('/').pop()}`
        const out = merged.files.find((m) => m.path === to)!
        expect(out.content.replace(/<string name="Level">[^<]*<\/string>/g, '')).toBe(f.content.replace(/<string name="Level">[^<]*<\/string>/g, ''))
      }
    }
    expect(merged.files.some((f) => f.content.includes('levels/dungeon_'))).toBe(false)
  })

  it('ships one set of patches: the player files once, every lighting file the campaigns and hub use', () => {
    const paths = merged.assetOverrides.map((o) => o.path)
    expect(new Set(paths).size).toBe(paths.length)
    for (const c of campaigns) for (const o of c.assetOverrides) expect(paths).toContain(o.path)
    expect(paths).toContain('effects/lighting/outlook.env')
  })

  it('passes the stock-only check itself', () => {
    expect(stockOnlyIssues({ files: merged.files, assetOverrides: merged.assetOverrides, customAssets: [], classMods: [] }, { soundEvents: SOUNDS })).toEqual([])
  })

  it('is the same bytes every build', () => {
    expect(buildShowcase(input)).toEqual(merged)
  })

  const mergeOf = (parts: ShowcasePart[]) =>
    mergeShowcase({ scenarioId: 'showcase_test', parts, hubLevel: '', name: 'x', description: 'x', logo: '' })

  it('throws on a prefix clash, a dangling exit, a missing arrival, an extra file or two patches of one file', () => {
    const [a, b] = campaigns
    expect(() => mergeOf([a, { ...b, prefix: a.prefix }])).toThrow(/share the prefix/)
    const lvl = a.files.find((f) => f.content.includes('<string name="Level">'))!
    const dangling = a.files.map((f) => (f === lvl ? { ...f, content: f.content.replace(/<string name="Level">[^<]*</, '<string name="Level">levels/x/y.lvl<') } : f))
    expect(() => mergeOf([{ ...a, files: dangling }])).toThrow(/does not ship/)
    expect(() => mergeOf([{ ...a, startId: 'nowhere' }])).toThrow(/no LevelStart "nowhere"/)
    expect(() => mergeOf([{ ...a, files: [...a.files, { path: 'hw2/x.unit', content: '' }] }])).toThrow(/does not carry/)
    const other = a.assetOverrides.map((o, i) => (i === 0 ? { ...o, edits: [] } : o))
    expect(() => mergeOf([a, { ...b, assetOverrides: other }])).toThrow(/patches .* differently/)
    expect(() => mergeOf([{ ...a, prefix: 'Bad-Prefix' }])).toThrow(/Bad campaign prefix/)
  })
})

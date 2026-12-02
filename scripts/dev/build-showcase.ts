// Builds the Workshop showcase scenario: every stock-only campaign preset on
// its own seed, all behind one hub level with a portal each.
//
//   npm run showcase -- [--seed N] [--only id,id] [--out DIR] [--install]
//                       [--name TEXT] [--folder ID] [--no-bubble]
//
//   --seed N      reproducible run: preset i starts at seed N + i (a retry adds
//                 7919 per attempt). Omitted: a random seed per preset.
//   --only ids    just these preset ids (quick checks); default every preset
//   --out DIR     where the scenario folder goes (default showcase/)
//   --install     also pack it into <AE>/scenarios/<ID>.h1c. The install is
//                 HWAE_ROOT, else the one Steam's libraries hold.
//   --name TEXT   the scenario name the game lists
//   --folder ID   the scenario id: .h1c name and levels/<ID>/ (default
//                 rogue_like_showcase)
//   --no-bubble   NPCs show the banner only, no line floating up from them
//
// Every preset plays with the Dungeon Rebalanced player preset in place of its
// own player settings. A preset is in only if its output passes the stock-only
// check (src/generator/showcase/stock.ts); the rest are listed with the reason
// in <out>/excluded.txt. Seeds go to <out>/seeds.txt.
import { randomInt } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { generateDungeon } from '../../src/generator'
import type { DungeonParameters, DungeonResult } from '../../src/generator'
import { AE_ONLY } from '../../src/generator/custom/sources'
import type { ContentContext } from '../../src/generator/custom/sources'
import { CAMPAIGN_PRESETS, PRESET_GROUPS } from '../../src/generator/config/presets'
import type { CampaignPreset } from '../../src/generator/config/presets'
import { HW2_CAMPAIGN_PRESETS } from '../../src/generator/custom/hw2/presets'
import { playerPresetById } from '../../src/generator/players/presets'
import { scenarioLogoBase64 } from '../../src/generator/ae/logo'
import { buildShowcase, campaignStartId, showcasePrefix, stockOnlyIssues } from '../../src/generator/showcase'
import type { ShowcaseCampaign, StockIssue } from '../../src/generator/showcase'
import { AE_SOUND_EVENTS } from '../../src/main/custom/aeRuntime.generated'
import { findAeInstall, installScenario, writeCampaign } from '../../src/main/packer'

const PLAYER_PRESET = 'dungeon-rebalanced'
const MAX_ATTEMPTS = 5
const SEED_LIMIT = 2 ** 31 - 1
const REPO_URL = 'github.com/bennpham/HammerwatchAERogueLikeDungeonGenerator'
const DEFAULT_NAME = 'Rogue-like Dungeon Generator Showcase'
const DESCRIPTION =
  'One portal for every campaign preset of the Hammerwatch AE Rogue-like Dungeon Generator, each a freshly generated campaign with its own ending. ' +
  `Press F at an NPC to hear where its portal leads, and F on the portal to go. Make your own: ${REPO_URL}`
const WELCOME = 'Press F at an NPC to hear where its portal leads'
/** the logo's pattern seed: fixed, so a --seed run is the same bytes */
const LOGO_SEED = 1
const SOUND_EVENTS: ReadonlySet<string> = new Set(AE_SOUND_EVENTS)

interface Args {
  seed?: number
  only?: string[]
  out: string
  install: boolean
  name: string
  folder: string
  bubble: boolean
}

function parseArgs(argv: string[]): Args {
  const args: Args = { out: 'showcase', install: false, name: DEFAULT_NAME, folder: 'rogue_like_showcase', bubble: true }
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i]
    const value = (): string => {
      const v = argv[++i]
      if (v === undefined) throw new Error(`${flag} needs a value`)
      return v
    }
    if (flag === '--seed') {
      const n = Number(value())
      if (!Number.isInteger(n) || n < 0 || n >= SEED_LIMIT) throw new Error('--seed must be a whole number from 0 to 2147483646')
      args.seed = n
    } else if (flag === '--only') args.only = value().split(',').filter((s) => s !== '')
    else if (flag === '--out') args.out = value()
    else if (flag === '--install') args.install = true
    else if (flag === '--name') args.name = value()
    else if (flag === '--folder') args.folder = value()
    else if (flag === '--no-bubble') args.bubble = false
    else throw new Error(`Unknown flag ${flag}`)
  }
  if (!/^[a-z0-9_]+$/.test(args.folder)) throw new Error('--folder may only use lower-case letters, digits and _')
  if (/[<>&]/.test(args.name)) throw new Error('--name may not contain <, > or &')
  return args
}

function seedFor(args: Args, index: number, attempt: number): number {
  if (args.seed === undefined) return randomInt(1, SEED_LIMIT)
  return (args.seed + index + attempt * 7919) % SEED_LIMIT
}

interface Candidate {
  preset: CampaignPreset
  /** the group label the hub shows; HW2's presets are measured too */
  group: string
  row: string
  content: ContentContext
}

/** Every campaign preset, in the preset dialog's order, then Hammerwatch 2's (generated with it loaded, to measure them). */
function candidates(): Candidate[] {
  const stock = PRESET_GROUPS.flatMap((g) =>
    CAMPAIGN_PRESETS.filter((p) => p.group === g.id).map((preset) => ({ preset, group: g.label, row: g.id, content: AE_ONLY }))
  )
  const hw2 = HW2_CAMPAIGN_PRESETS.map((preset) => ({ preset, group: 'Hammerwatch 2', row: 'hw2', content: { sources: ['hw2' as const] } }))
  return [...stock, ...hw2]
}

function paramsFor(preset: CampaignPreset): DungeonParameters {
  const tweaks = playerPresetById(PLAYER_PRESET)?.build()
  if (tweaks === undefined) throw new Error(`No player preset "${PLAYER_PRESET}"`)
  const params = preset.build()
  // Dungeon Rebalanced replaces the preset's own player settings
  params.playerTweaks = tweaks
  params.classMods = []
  return params
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2))
  const all = candidates()
  if (args.only !== undefined) {
    const unknown = args.only.filter((id) => !all.some((c) => c.preset.id === id))
    if (unknown.length > 0) throw new Error(`Unknown preset id(s): ${unknown.join(', ')}`)
  }
  const chosen = args.only === undefined ? all : all.filter((c) => args.only!.includes(c.preset.id))

  const campaigns: ShowcaseCampaign[] = []
  // no timings in here: a --seed run must write the same file every time
  const seedLines: string[] = ['# preset\tseed\tattempt\tlevels']
  const excluded: string[] = ['# preset\tseed\treason']
  const started = Date.now()

  for (const [index, c] of chosen.entries()) {
    const params = paramsFor(c.preset)
    let result: DungeonResult | null = null
    let seed = 0
    let attempt = 0
    const failures: string[] = []
    for (; attempt < MAX_ATTEMPTS && result === null; attempt++) {
      seed = seedFor(args, index, attempt)
      const r = generateDungeon(params, seed, c.content)
      if (r.ok) result = r
      else failures.push(`seed ${seed}: ${r.errors.join('; ')}`)
    }
    attempt -= 1
    if (result === null) throw new Error(`${c.preset.id} failed on ${MAX_ATTEMPTS} seeds in a row:\n  ${failures.join('\n  ')}`)

    const issues: StockIssue[] = stockOnlyIssues(result, { soundEvents: SOUND_EVENTS })
    if (issues.length > 0) {
      const first = issues[0]
      excluded.push(`${c.preset.id}\t${seed}\t${first.reason}: ${first.where}${issues.length > 1 ? ` (+${issues.length - 1} more)` : ''}`)
      console.log(`excluded ${c.group}: ${c.preset.label} (${issues.length} issue(s); first: ${first.reason}: ${first.where})`)
      continue
    }

    const levelCount = result.files.filter((f) => f.path.endsWith('.lvl')).length
    seedLines.push(`${c.preset.id}\t${seed}\t${attempt}\t${levelCount}`)
    console.log(`${c.group}: ${c.preset.label} (seed ${seed}, ${levelCount} levels)`)
    campaigns.push({
      prefix: showcasePrefix(c.preset.id),
      files: result.files,
      assetOverrides: result.assetOverrides,
      startId: campaignStartId(params),
      row: c.row,
      group: c.group,
      preset: c.preset.label
    })
  }
  if (campaigns.length === 0) throw new Error('No preset passed the stock-only check')

  const merged = buildShowcase({
    scenarioId: args.folder,
    campaigns,
    name: args.name,
    description: DESCRIPTION,
    logo: scenarioLogoBase64(LOGO_SEED),
    hub: { floatingText: args.bubble, welcome: WELCOME }
  })
  const own = stockOnlyIssues({ files: merged.files, assetOverrides: merged.assetOverrides, customAssets: [], classMods: [] }, { soundEvents: SOUND_EVENTS })
  if (own.length > 0) throw new Error(`The merged showcase fails the stock-only check:\n  ${own.map((i) => `${i.reason}: ${i.where}`).join('\n  ')}`)

  // clear only a folder this script wrote before (it has our info.xml)
  const dir = join(args.out, args.folder)
  if (existsSync(dir)) {
    if (!existsSync(join(dir, 'info.xml'))) throw new Error(`${dir} exists and is not a scenario folder; not touching it`)
    await rm(dir, { recursive: true, force: true })
  }
  await writeCampaign(dir, merged.files)
  await mkdir(args.out, { recursive: true })
  await writeFile(join(args.out, 'seeds.txt'), `${seedLines.join('\n')}\n`, 'utf-8')
  await writeFile(join(args.out, 'excluded.txt'), `${excluded.join('\n')}\n`, 'utf-8')
  // the stock files the install patches, as edits (the patched text needs the game's own files)
  await writeFile(join(args.out, 'asset-overrides.json'), `${JSON.stringify(merged.assetOverrides, null, 1)}\n`, 'utf-8')

  const levelCount = merged.files.filter((f) => f.path.endsWith('.lvl')).length
  console.log(
    `\n${campaigns.length} campaigns, ${excluded.length - 1} excluded, ${levelCount} levels, ${merged.files.length} files in ${((Date.now() - started) / 1000).toFixed(0)}s` +
      `\nWrote ${dir}, seeds.txt, excluded.txt and asset-overrides.json in ${args.out}`
  )

  if (args.install) {
    const ae = process.env.HWAE_ROOT ?? findAeInstall()
    if (ae === null) throw new Error('No Hammerwatch Anniversary Edition install found; set HWAE_ROOT')
    console.log(`Installing into ${ae} ...`)
    // no <id>_description.txt beside it: the Workshop page carries the blurb
    const result = await installScenario(ae, args.folder, merged.files, false, merged.assetOverrides)
    if (!result.ok) throw new Error(result.message)
    console.log(result.message)
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})

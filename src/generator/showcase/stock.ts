import type { GeneratedFile } from '../index'
import { readLevel } from '../ae/levelReader'
import type { AeLevel } from '../ae/model'
import { AE_PREFABS } from '../catalog/aeAssets.generated'
import { aeAssetExists } from '../catalog/assets'
import { sourceOfPath } from '../custom/sources'
import { LOBBY_PRESETS } from '../lobby/presets'
import { BUFF_DEFS } from '../objects/buffTypes'
import { CLASSES_PATH, POWER_SHOP_PATH, STOCK_DATA } from '../players'
import type { PlayerFileOverride } from '../players'

/**
 * Whether a generated scenario is stock Anniversary Edition only: it loads on
 * a plain AE install with no mod, no Hammerwatch 2 and no class mod. The
 * showcase (`scripts/dev/build-showcase.ts`) measures every campaign preset
 * with this and leaves out each one that fails, rather than trusting labels.
 *
 * A scenario passes when:
 *
 * 1. it ships only its levels (`levels/<id>/*.lvl`, one folder), `info.xml`
 *    and `logos.png`, plus patched copies of stock files (`assetOverrides`:
 *    the player balance, the power shop's no-lives fix, the brightness
 *    setting's lighting), each patched from a stock file this repo's
 *    snapshots know. No custom-source file (`customAssets`) and no class mod;
 * 2. every asset path its levels name is in the stock snapshot
 *    (`aeAssets.generated.ts`), never a custom source's (`hw2/…`): units,
 *    id-less statics, prefabs, tilesets, the environment, and the asset paths
 *    script parameters carry (`SpawnUnit.UnitType`, `DangerArea.Buff`…). A
 *    `.lvl` a script names must be one of the scenario's own levels.
 *
 * Pure: strings in, issues out.
 */

export interface StockCheckInput {
  files: readonly GeneratedFile[]
  assetOverrides: readonly PlayerFileOverride[]
  customAssets: readonly string[]
  classMods: ReadonlyArray<{ id: string }>
}

export interface StockIssue {
  /** the file, or the file and the path inside it, that failed */
  where: string
  reason: string
}

export interface StockCheckOptions {
  /**
   * AE's FMOD events (`src/main/custom/aeRuntime.generated.ts`
   * `AE_SOUND_EVENTS`); when given, every `event:/…` a script plays must be
   * one, or one a stock lobby template plays (`STOCK_LOBBY_SOUND_EVENTS`).
   * The generator does not hold that list, so the caller passes it.
   */
  soundEvents?: ReadonlySet<string>
}

/**
 * The FMOD events the stock lobby templates play. Those rooms are stock levels
 * (`lobby/stockTown.ts`: Shaftlocke's `hwr/town.lvl`…) or the user's level
 * built in AE's editor, so every event they name is one AE's banks hold;
 * `AE_SOUND_EVENTS` is scanned from the unpacked assets alone and misses the
 * town NPCs' voices (`npc_male_6_positive`…). `tests/showcase.test.ts`
 * checks each against the stock levels when the game is installed.
 */
export const STOCK_LOBBY_SOUND_EVENTS: ReadonlySet<string> = new Set(
  LOBBY_PRESETS.filter((p) => p.source === undefined).flatMap((p) => [...p.lvl.matchAll(/event:\/[^"<\s]+/g)].map((m) => m[0]))
)

const PREFAB_SET: ReadonlySet<string> = new Set(AE_PREFABS)

/** The `.sval` files a script parameter may name: the stock buff list (`actors/buffs.sval:<buff>`). */
const STOCK_SVALS: ReadonlySet<string> = new Set(BUFF_DEFS.map((b) => b.path.split(':')[0]))

/** Every stock file a player or lighting patch may start from. */
const STOCK_PATCH_SOURCES: ReadonlySet<string> = new Set([
  CLASSES_PATH,
  POWER_SHOP_PATH,
  ...STOCK_DATA.skills.map((s) => s.path),
  ...STOCK_DATA.shop.map((s) => s.path),
  ...STOCK_DATA.extras.map((e) => e.path)
])

/** A string parameter that names an asset, `path.ext` with an optional `:entry`. */
const ASSET_REF = /^[A-Za-z0-9_./-]+\.(unit|sval|env|tileset|pfb|sbnk|png|ogg|lvl|xml)(:.*)?$/

const LEVEL_FILE = /^levels\/[^/]+\/[^/]+\.lvl$/

/** Whether `path` is a stock asset the snapshot proves: never a custom source's. */
export function isStockAssetPath(path: string): boolean {
  if (sourceOfPath(path) !== null || path.includes('hw2/')) return false
  if (path.endsWith('.pfb')) return PREFAB_SET.has(path)
  if (path.startsWith(':')) return true
  return aeAssetExists(path)
}

/** Every asset path a level names, with where it was found. */
function levelAssetPaths(level: AeLevel): Array<{ path: string; at: string }> {
  const out: Array<{ path: string; at: string }> = []
  if (level.environment !== null) out.push({ path: level.environment, at: 'environment' })
  for (const c of level.tileCells) for (const d of c.datasets) out.push({ path: d.tileset, at: 'tiles' })
  for (const u of level.units) out.push({ path: u.path, at: `unit ${u.id}` })
  for (const s of level.statics) out.push({ path: s.path, at: 'static' })
  for (const p of level.prefabs) out.push({ path: p.path, at: 'prefab' })
  return out
}

/** Why a scenario is not stock AE only; empty when it is. */
export function stockOnlyIssues(input: StockCheckInput, options: StockCheckOptions = {}): StockIssue[] {
  const issues: StockIssue[] = []
  for (const path of input.customAssets) issues.push({ where: path, reason: 'a custom-source file the install would copy in' })
  for (const mod of input.classMods) issues.push({ where: mod.id, reason: 'a workshop class mod the scenario carries' })

  const levelPaths = new Set(input.files.filter((f) => LEVEL_FILE.test(f.path)).map((f) => f.path))
  const levelDirs = new Set([...levelPaths].map((p) => p.slice(0, p.lastIndexOf('/'))))
  if (levelDirs.size > 1) issues.push({ where: [...levelDirs].sort().join(', '), reason: 'levels in more than one folder' })

  for (const file of input.files) {
    if (file.path === 'info.xml') continue
    if (file.path === 'logos.png') continue
    if (!levelPaths.has(file.path)) {
      issues.push({ where: file.path, reason: 'a file beyond the levels, info.xml and logos.png' })
      continue
    }
    const { level } = readLevel(file.content)
    for (const { path, at } of levelAssetPaths(level)) {
      if (!isStockAssetPath(path)) issues.push({ where: `${file.path} (${at}): ${path}`, reason: 'not in the stock AE catalog' })
    }
    for (const s of level.scripts) {
      for (const p of s.params) {
        const values = p.kind === 'string' ? [p.value] : p.kind === 'strings' ? p.value : []
        for (const v of values) {
          const where = `${file.path} (${s.cls}#${s.id}.${p.name}): ${v}`
          if (v.includes('hw2/')) {
            issues.push({ where, reason: 'a custom-source path' })
            continue
          }
          if (v.startsWith('event:/')) {
            if (options.soundEvents !== undefined && !options.soundEvents.has(v) && !STOCK_LOBBY_SOUND_EVENTS.has(v)) {
              issues.push({ where, reason: 'not a stock AE sound event' })
            }
            continue
          }
          if (!ASSET_REF.test(v)) continue
          const path = v.split(':')[0]
          if (path.endsWith('.lvl')) {
            if (!levelPaths.has(path)) issues.push({ where, reason: 'a level this scenario does not ship' })
          } else if (path.endsWith('.sval')) {
            if (!STOCK_SVALS.has(path)) issues.push({ where, reason: 'a .sval the stock snapshots do not list' })
          } else if (!isStockAssetPath(path)) {
            issues.push({ where, reason: 'not in the stock AE catalog' })
          }
        }
      }
    }
  }

  for (const o of input.assetOverrides) {
    const stockSource = STOCK_PATCH_SOURCES.has(o.source) || (isStockAssetPath(o.source) && !o.source.endsWith('.pfb'))
    if (!stockSource || o.path.includes('~') || sourceOfPath(o.path) !== null) {
      issues.push({ where: o.path === o.source ? o.path : `${o.path} (from ${o.source})`, reason: 'a patched file that is not a stock file' })
    }
  }
  return issues
}

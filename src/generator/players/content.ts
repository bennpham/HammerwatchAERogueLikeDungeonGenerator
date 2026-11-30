import type { ContentContext } from '../custom/sources'
import { STOCK_DATA, buildPlayerData } from './fields'
import type { PlayerData } from './fields'
import { PLAYER_STOCK } from './stock.generated'

/**
 * The players data a run works over: AE's own, plus class mods from the
 * context (custom/sources.ts). Built once per context object and mod list.
 */

const cache = new WeakMap<ContentContext, Map<string, PlayerData>>()

/**
 * With every loaded mod (`only` undefined: what the Players tab edits and
 * validation reads), or with just the loaded mods `only` names (a campaign's
 * `classMods`: what it patches and carries), in load order.
 */
export function playerDataFor(content: ContentContext, only?: readonly string[]): PlayerData {
  const loaded = content.classMods ?? []
  const mods = only === undefined ? loaded : loaded.filter((m) => only.includes(m.id))
  if (mods.length === 0) return STOCK_DATA
  const key = mods.map((m) => m.id).join(',')
  let byKey = cache.get(content)
  if (byKey === undefined) {
    byKey = new Map()
    cache.set(content, byKey)
  }
  let data = byKey.get(key)
  if (data === undefined) {
    data = buildPlayerData(PLAYER_STOCK, mods)
    byKey.set(key, data)
  }
  return data
}

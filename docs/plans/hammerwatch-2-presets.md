# Hammerwatch 2 campaign presets

The preset dialog's **Hammerwatch 2** group, offered only while HW2 is loaded ("Load custom",
experimental branch). The presets live in `src/generator/custom/hw2/presets/`, apart from the stock
`CAMPAIGN_PRESETS`, so every stock preset still validates with nothing loaded. `campaignPresetById`
finds both.

## The user's brief (2026-11-28)

- A Hammerwatch 2 group with subsections, shown only with HW2 loaded.
- Each preset loads its HW2 player preset itself.
- AE monsters are mixed in for variety. A level-1 HW2 character is about a maxed AE one, and a
  level-50 one vaporizes even AE's strong monsters, so the higher tiers use AE mini-bosses and
  bosses as fodder.
- **Classic:** four tiers, one per HW2 player preset (level 1, 10, 25, 50), each with its own monsters
  and bosses. Plus HW2 twists on the four stock classics, in their own subsection.
- **Campaign Mode:** a Hammerwatch 2 campaign from the level-1 preset, Hammer Island's village to start and an HW2 room before each fight (2026-11-30; Classic Tiers too; the rooms since 2026-12-23: "Rooms" below), gold enough to
  build up to HW2's bosses, and longer. Plus throwbacks to the Castle, Shaftlocke and Desert campaigns,
  made longer, with HW2 enemies and bosses on top.
- **Claude Generated:** 4 dungeon presets (Boss Hunt among them: an Endgame party against a crowd of
  weaker AE bosses, then a few HW2 ones) and 3 open-world ones.

## Tiers

HW2 monsters are sorted by HW2's own health (`actors/_actor_stats.inc`):

| Band | Health | Monsters |
|---|---|---|
| B1 | ≤130 | ticks, bats, crabs, small beetles, grubs, pirates, grey wolves, hatchlings, crawlers |
| B2 | 180–600 | black and demon wolves, thieves, the horde, the empire's pikes, crossbows and sages, spiders, boars |
| B3 | 650–1800 | worgs, trolls, archons, the empire's footmen, shamblers, wisps, corsair captains, the horde guard |
| B4 | 1400–3000 | the rotten, templars, archon advocates |

| Tier | Player preset | Lobby gold | HW2 bosses |
|---|---|---|---|
| 1 | `hw2-level-1` | 75 000 / 130 000 | Sinkage, Barrington |
| 2 | `hw2-level-10` | 130 000 / 200 000 | Barrington, Dace Arden, Shock Widow |
| 3 | `hw2-level-25` | 200 000 / 300 000 | Shock Widow, Dace Arden, Malgar, Blight on a floor |
| 4 | `hw2-level-50` | 300 000 / 500 000 | Judge Supreme, Blight, Doombringer |

**Gold.** The HW2 shop sells to tier 99, and its prices keep climbing. One class's health, mana, armor
and main attack cost about 75 000 to tier 6, 200 000 to tier 10, 450 000 to tier 15, 800 000 to tier 20
and 1 300 000 to tier 25.

## Rooms

Since 2026-12-23 the Classic Tiers and the Hammerwatch 2 Campaign each open and stop in rooms that suit what
they fight. The twists and throwbacks keep their stock towns, and the Claude Generated presets keep their lobbies.

| Tier | Starts in | Before the fight |
|---|---|---|
| 1 (pirates, Sinkage) | Hammer Island's village | the pirates' hideout |
| 2 (thieves, Dace Arden) | Aventurine | the thieves' basement |
| 3 (Shock Widow, Dace Arden, Malgar) | the ruins of Sild | the Black Tear Altar |
| 4 (the rot, Judge Supreme, Blight, Doombringer) | Mistdeep | the Restored Throne Room |

The campaign starts in Hammer Island's village, then stops before each act's fight in the pirates' hideout,
Wayne's hideout, the thieves' basement, the ruins of Sild and the Restored Throne Room.

Doombringer stays in arenas, and Archibald is offered nowhere: both rules come from the bosses work
(`docs/plans/hammerwatch-2-bosses.md`).

## Subsections

- **Classic: Tiers:** one classic run down the HW2 dungeon: prison, sewer, crypt, wolf caves, grotto,
  thieves tower, obsidian spire. The boss is in the throne room, then an escape floor. One preset per tier.
- **Classic: HW2 twists:** Castle (tier 1), Desert (2), Shaftlocke (3) and Bonus (4) as they ship, with
  HW2 monsters added to every floor and HW2 bosses to the arena.
- **Campaign Mode:**
  - the Hammerwatch 2 Campaign: five acts of four floors, Sinkage to Blight or Doombringer;
  - the Castle, Shaftlocke and Desert throwbacks: four floors an act, with HW2 enemies by depth and an
    HW2 boss in each act's pool from act 2 on.
- **Claude Generated:** Boss Hunt, Pirate Cove, The Rot, Empire Siege, Pandemonium (2026-12-16: a pack of AE and
  HW2 bosses at once on every floor, a six-boss arena, 50% more gold).
- **Claude Generated Open World:** Coastal Raid, Highlands Expedition, Night Woods, Bounty Isles (2026-12-16:
  Boss Hunt in the open, four bosses an island and no buttons, Doombringer in the arena).

Play notes (2026-12-16): Boss Hunt played well. Malgar is annoying but fine in a fight with no clock, so
Pandemonium and Bounty Isles have him. Doombringer is a long grind but doable with a good party, so he stays.

**Timers:** never put a floor or island timer where Malgar or Doombringer may stand. Malgar opens
invisible and untargetable, and Doombringer has to be ground down, so the clock runs out first (the user,
2026-12-16; `tests/hw2CampaignPresets.test.ts` checks every HW2 preset).

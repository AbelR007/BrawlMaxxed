# BrawlMaxxed — Draft & Personal Mastery Algorithm

**BrawlMaxxed** is a 100% client-side, zero-latency Ranked Draft Coach powered by an in-browser **SQLite (`sql.js` WASM)** database and a multi-layered min-maxing scoring engine.

---

## 1. Candidate Draft Scoring (`getDraftRecommendations`)

Every eligible active brawler (excluding bans, picked allies/enemies, and Dec 2026 preview flags) is scored for the current map, pick order, team comp, and your personal history:

$$\text{Score}(b) = \text{BaseFit}(b, m) + \text{Geometry}(b, m) + \text{PickOrder}(b, p) + \text{Synergy}(b, A) + \text{CounterEdge}(b, E) + \text{PersonalMastery}(b, m)$$

### A. Map-First Base Fit
- **Formula:** `0.45 × metaScore + 0.55 × modeAffinity[map.mode]`
- **Map Specialist Bonus:** `+24` if the brawler is in `map.metaPicks`, `+6` if their class is in `map.topClasses`, and `-10` if recently nerfed in the Nov 2026 Brawl Vice balance patch.
- **Geometry Fit:**
  - `open` maps: `+8` for `sniper`/`poke`, `-9` for non-dive `aggro-tank`, `-6` for `thrower`.
  - `walled` maps: `+8` for `thrower`/`choke-control`, `-7` for `sniper` without `wall-break`.
  - `wallBreakValue === 'high'`: `+7` for `wall-break`.
  - `bushDensity === 'high'`: `+6` for `bush-scout`.

### B. Pick Order & High-Agency Playmakers
- **`1st` Pick:** `+8` for `playmaker` brawlers; penalizes easily counter-picked tanks/throwers/assassins (`-8` to `-14`).
- **Counter Multiplier by Slot:**
  - `1st` / `2nd/3rd`: `1.0×`
  - `4th/5th`: `1.25×`
  - `6th` (Last Pick): `1.45×` — maximizes hard counter-picking against the visible enemy comp.

### C. Strict PRIME Priority Rule
- **Recommendation `#1`** is **always** the highest-scoring available brawler from your active **My PRIME Team** roster (`localStorage`).
- **Recommendations `#2`–`#10`** surface the top remaining PRIME or S-tier meta counters.

---

## 2. 3-Category Macro RPS & 111×111 Matchup Matrix (`computeMatchup`)

Every brawler is classified into one of **3 macro tactical categories**:
- **Anti-Tank** (sustained DPS, `%` damage, tank-shredders)
- **Aggressive** (assassins, divers, aggro tanks, safe-rushers)
- **Control** (zone controllers, throwers, long-range snipers, supports)

### Macro Triangle
$$\text{Anti-Tank} \succ \text{Aggressive} \succ \text{Control} \succ \text{Anti-Tank}$$

### Head-to-Head Matchup Score (`-95` to `+95`)
1. **3-Category RPS:** `±18`
2. **Class Counter Matrix:** `±14`
3. **Direct Hard-Counter / Weak-To Overrides:** `±28`
4. **Tag Interactions:** `anti-tank` vs `aggro-tank` (`±12`), `anti-dive` vs `dive` (`±14`), `dive`/`wall-break` vs `thrower` (`±14`), `sniper` vs `aggro-tank` on open maps (`+10`).
5. **Nov 2026 Meta & Mode Delta:** `0.35 × (metaA - metaB) + 0.20 × (modeA - modeB)`.

---

## 3. Team Comp Metrics & Win Probability (`computeTeamCompComparison`)

Your team (`My Pick` + `Allies`) and the Enemy team are compared across **4 quantified sub-metrics (`0–100`)**:
1. **Meta & Map Fit:** Average Nov 2026 Power 11 strength + mode affinity + map specialist bonuses.
2. **Matchup Edge:** `50 + 0.75 × avg(computeMatchup(mine, enemy))` across all 1v1 pairs.
3. **3-Category Synergy:** Rewards covering distinct categories (`+14` per unique category) and `anti-dive` protecting `sniper`/`thrower`, while penalizing double-thrower (`-18`) or double-tank on open maps (`-12`).
4. **Draft Agency:** Playmaker count, crowd-control/anti-dive coverage, and wall-break alignment.

$$\text{MyWin\%} = \text{clamp}(18, 82, 50 + 1.15 \times (\text{MyAvgRating} - \text{EnemyAvgRating}))$$

---

## 4. How Logged Match Stats Plug Into Min-Maxing (`matchHistoryEngine.ts`)

Every match logged via the **QuickStatPad** or **Add Old Match** modal is stored in the SQLite `matches` table and feeds directly into `computePersonalStats`:

### A. Best-of-3 Set Score Points
| Set Score | Meaning | Base Mastery Points |
| :--- | :--- | :--- |
| **`2-0` WIN** | Dominant Sweep | `+4.0` |
| **`2-1` WIN** | Close Series Win | `+2.5` |
| **`1-2` LOSS** | Competitive Loss | `-1.2` |
| **`0-2` LOSS** | Swept Loss | `-3.5` |

### B. MVP, KDA, Damage & Upset Win Multipliers
- **MVP Bonus:** `+2.0` on a win, **`+3.0` on a loss** (recognizes personal carry performance even when teammates/comp lose).
- **KDA Factor** ($\text{Kills} / \max(1, \text{Deaths})$):
  - `KDA >= 3.0`: `+1.5`
  - `KDA >= 2.0`: `+0.75`
  - `KDA < 0.8`: `-0.8`
- **Damage Factor:**
  - `>= 95,000`: `+2.0`
  - `>= 70,000`: `+1.2`
  - `< 25,000`: `-0.5`
- **Upset / Underdog Win Bonus:** If you win (`2-0` or `2-1`) when `Comp Edge <= -5`, you earn **`+2.5` Clutch Underdog points** (`UPSET WIN +2x` badge).

### C. Smoothed Personal Mastery Delta (`-12` to `+18`)
$$\text{masteryDelta} = \text{clamp}\left(-12, +18, \text{round}\left(\frac{\text{totalPoints}}{\text{games} + 1.5} \times 4\right)\right)$$
Plus **Map-Specific Mastery** (`-8` to `+12`) based on your win rate and MVPs on that exact map.

### D. Enemy Nemesis Detection & Auto-Bans
- Tracks your `W-L` record against every enemy brawler.
- Any enemy with `>= 2` losses and `>= 50%` loss rate triggers **Nemesis Alert** and receives `+18 + (8 × mapLosses)` priority in **Best Bans**.

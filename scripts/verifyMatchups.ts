import { ALL_BRAWLERS, ACTIVE_BRAWLERS, BRAWLER_BY_ID } from '../src/data/brawlers';
import { MAP_BY_ID } from '../src/data/maps';
import { computeMatchup, computeOlympicsMetrics } from '../src/engine/matchupEngine';

let failures = 0;
function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error('FAIL:', msg);
    failures++;
  }
}

// 1. Coverage, Bounds & Trait Consistency Invariants
console.log(`Total brawlers: ${ALL_BRAWLERS.length}, Active: ${ACTIVE_BRAWLERS.length}`);
assert(ALL_BRAWLERS.length === 113, `Expected 113 total brawlers, got ${ALL_BRAWLERS.length}`);
assert(ACTIVE_BRAWLERS.length === 111, `Expected 111 active brawlers, got ${ACTIVE_BRAWLERS.length}`);

for (const b of ALL_BRAWLERS) {
  assert(Boolean(b.coreIdentity), `Missing coreIdentity for ${b.id}`);
  if (!b.coreIdentity) continue;
  const ci = b.coreIdentity;
  assert(ci.macroSpectrum.aggression >= 0 && ci.macroSpectrum.aggression <= 200, `${b.id} aggression out of 0-200`);
  assert(ci.macroSpectrum.control >= 0 && ci.macroSpectrum.control <= 200, `${b.id} control out of 0-200`);
  assert(ci.macroSpectrum.antiTank >= 0 && ci.macroSpectrum.antiTank <= 200, `${b.id} antiTank out of 0-200`);

  assert(ci.rangeTier >= 1 && ci.rangeTier <= 5, `${b.id} rangeTier out of 1-5`);
  assert(ci.burstDamage >= 1 && ci.burstDamage <= 5, `${b.id} burstDamage out of 1-5`);
  assert(ci.sustainedDps >= 1 && ci.sustainedDps <= 5, `${b.id} sustainedDps out of 1-5`);
  assert(ci.reloadTempo >= 1 && ci.reloadTempo <= 5, `${b.id} reloadTempo out of 1-5`);
  assert(ci.hpTier >= 1 && ci.hpTier <= 5, `${b.id} hpTier out of 1-5`);
  assert(ci.antiDivePeel >= 0 && ci.antiDivePeel <= 3, `${b.id} antiDivePeel out of 0-3`);
  assert(ci.selfSustain >= 0 && ci.selfSustain <= 3, `${b.id} selfSustain out of 0-3`);
  assert(ci.teamHeal >= 0 && ci.teamHeal <= 3, `${b.id} teamHeal out of 0-3`);
  assert(ci.safeMelt >= 0 && ci.safeMelt <= 3, `${b.id} safeMelt out of 0-3`);

  if (ci.playstyleRole === 'Wall-Break Anti-Dive') {
    assert(ci.wallBreak !== 'none', `${b.id} is Wall-Break Anti-Dive but has wallBreak='none'`);
  }

  const oly = computeOlympicsMetrics(b);
  for (const [k, v] of Object.entries(oly)) {
    assert(v >= 10 && v <= 99, `${b.id} Olympics ${k}=${v} out of bounds`);
  }
}

// 2. Symmetry & Performance Check across all 111x111 active pairs
let pairCount = 0;
const t0 = performance.now();
for (const a of ACTIVE_BRAWLERS) {
  for (const b of ACTIVE_BRAWLERS) {
    if (a.id === b.id) continue;
    const ab = computeMatchup(a, b);
    const ba = computeMatchup(b, a);
    pairCount++;
    assert(ab.kitScore !== undefined && ba.kitScore !== undefined, `Missing kitScore for ${a.id} vs ${b.id}`);
    if (ab.kitScore !== undefined && ba.kitScore !== undefined) {
      assert(
        Math.abs(ab.kitScore + ba.kitScore) <= 1,
        `Asymmetric kitScore: ${a.id} vs ${b.id} (${ab.kitScore} vs ${ba.kitScore})`
      );
    }
  }
}
const elapsed = (performance.now() - t0).toFixed(2);
console.log(`Checked ${pairCount} pairs in ${elapsed} ms`);

// 3. Iconic Kit Matchup Sanity Checks (Pure Kit)
const mustWinKit: [string, string, string][] = [
  ['colette', 'frank', 'Colette % HP shreds Frank'],
  ['mortis', 'dynamike', 'Mortis dash shreds Dynamike'],
  ['mortis', 'tick', 'Mortis dash shreds Tick'],
  ['griff', 'melodie', 'Griff anti-dive shreds Melodie'],
  ['chester', 'bibi', 'Chester anti-dive/tank shreds Bibi'],
  ['lou', 'draco', 'Lou freeze/control counters Draco'],
  ['shelly', 'edgar', 'Shelly anti-dive deletes Edgar'],
  ['mico', 'sprout', 'Mico jump counters Sprout'],
  ['crow', 'poco', 'Crow anti-heal counters Poco'],
  ['mr-p', 'piper', 'Mr. P porters pressure Piper'],
  ['angelo', 'frank', 'Angelo range kites Frank'],
  ['mandy', 'frank', 'Mandy range kites Frank'],
  ['piper', 'frank', 'Piper range kites Frank'],
  ['angelo', 'rosa', 'Angelo range kites Rosa'],
  ['mandy', 'shelly', 'Mandy out-ranges Shelly'],
  ['gale', 'carl', 'Gale anti-dive peel stops Carl'],
  ['chester', 'bonnie', 'Chester anti-dive peel punishes Bonnie jump'],
];

for (const [winId, loseId, desc] of mustWinKit) {
  const a = BRAWLER_BY_ID[winId];
  const b = BRAWLER_BY_ID[loseId];
  const res = computeMatchup(a, b);
  const kit = res.kitScore ?? res.score;
  console.log(`  [Kit Check] ${a.name} vs ${b.name}: kitScore=${kit}, total=${res.score} (${res.verdict}) — ${desc}`);
  assert(kit >= 10, `Expected ${a.name} to beat ${b.name} on kit (${desc}), got kitScore=${kit}`);
}

// 4. Negative & Map-Openness Checks
const angeloVsTick = computeMatchup(BRAWLER_BY_ID['angelo'], BRAWLER_BY_ID['tick']);
const hasFalseDive = (angeloVsTick.traitReasons ?? []).some((r) => r.includes('closes the gap onto throwers'));
assert(!hasFalseDive, `Angelo should NOT get dive-onto-thrower bonus vs Tick`);

const openMap = Object.values(MAP_BY_ID).find((m) => m.openness === 'open');
const walledMap = Object.values(MAP_BY_ID).find((m) => m.openness === 'walled');
if (openMap && walledMap) {
  const angeloOpen = computeMatchup(BRAWLER_BY_ID['angelo'], BRAWLER_BY_ID['frank'], openMap).kitScore ?? 0;
  const angeloWalled = computeMatchup(BRAWLER_BY_ID['angelo'], BRAWLER_BY_ID['frank'], walledMap).kitScore ?? 0;
  console.log(`  [Map Check] Angelo vs Frank kitScore: open=${angeloOpen} (${openMap.name}), walled=${angeloWalled} (${walledMap.name})`);
  assert(angeloOpen > angeloWalled, `Expected Angelo vs Frank kitScore higher on open map (${angeloOpen}) than walled (${angeloWalled})`);
}

if (failures > 0) {
  console.error(`\nTOTAL FAILURES: ${failures}`);
  process.exit(1);
} else {
  console.log('\nALL CHECKS PASSED!');
}

// ===================== A NEW SEASON: MONEY PADEL'S FRESH START =====================
// Shaun, 12 Dec 2026: "We are preparing for a fresh start in Money Padel where
// we will freeze the data and start everything fresh. So all the players tiers
// ranking points will reset back to their baseline, head to heads can be
// separated between 2026 and 2027, most wins etc."
// Decided: 1 Jan 2027; the tier held at the end of 2026, restarted at its
// seed; every player moves like a new player again; 2026 read-only, an Admin
// may correct it.

const test = require('node:test');
const assert = require('node:assert');
const Engine = require('../assets/js/ratingEngine.js');
const Store = require('../assets/js/ratingStore.js');
const RF = require('../assets/js/replayForward.js');
const BD = require('../assets/js/betaDiagnostics.js');
const Season = require('../assets/js/config/season.js');
const MonthlyViews = require('../assets/js/monthlyViews.js');
const { buildBackfill } = require('../scripts/moneypadel/seed-beta.js');
const H = require('./helpers/uiHarness.js');

const maybe = H.available() ? test : test.skip;

function record() {
  const b = buildBackfill();
  const plan = Store.buildWritePlan({ matches: b.matches, journey: b.replay.journey, state: b.replay.state, provenance: b.provenance });
  return {
    stored: {
      matches: plan[Store.COLLECTIONS.matches].map((d) => ({ ...d })),
      journey: plan[Store.COLLECTIONS.journey].map((d) => ({ ...d })),
      players: plan[Store.COLLECTIONS.players].map((d) => ({ ...d })),
    },
    provenance: b.provenance,
  };
}
const resets = (stored, date) => [...new Set(stored.journey.filter((e) => e.eventType === 'PLAYER_INITIALISED').map((e) => e.playerId))]
  .map((playerId) => ({ playerId, eventType: 'SEASON_RESET', effectiveDate: date, decisionType: 'SEASON_START', reasonCode: 'SEASON_2027' }));

test('Money Padel has a 2026 season and a 2027 season from 1 Jan 2027; nothing changes before then', () => {
  assert.deepStrictEqual(Season.list().map((s) => [s.id, s.start, s.end]), [['2026', null, '2026-12-31'], ['2027', '2027-01-01', null]]);
  assert.strictEqual(Season.of('2026-12-31').id, '2026');
  assert.strictEqual(Season.of('2027-01-01').id, '2027');
  assert.strictEqual(Season.started('2026-12-31'), false);
  assert.strictEqual(Season.started('2027-01-01'), true);
  const one = Season.make([]);
  assert.deepStrictEqual(one.list(), [], 'a community with no season starts never sees any of this');
});

test('a season start: the seed of the tier held that day (a late promotion counts), no evidence, lifetime matches kept', () => {
  const init = ['A', 'B', 'C', 'D'].map((p, i) => ({ playerId: p, tier: i < 2 ? 'B' : 'C', effectiveDate: '2026-06-01' }));
  const m = (id, date, a, b) => ({ id, date, teamA: a, teamB: b, sets: [[6, 2], [6, 3]], outcome: 'A_WINS' });
  const r = Engine.replay({ initialisations: init, matches: [m('2026-07-01-1', '2026-07-01', ['A', 'B'], ['C', 'D']), m('2027-01-03-1', '2027-01-03', ['C', 'D'], ['A', 'B'])],
    events: [{ playerId: 'C', eventType: 'PROMOTION', effectiveDate: '2026-12-20', newTier: 'B' }]
      .concat(['A', 'B', 'C', 'D'].map((p) => ({ playerId: p, eventType: 'SEASON_RESET', effectiveDate: '2027-01-01', newPowerRating: 9999 }))) });
  const at = Object.fromEntries(r.journey.filter((e) => e.eventType === 'SEASON_RESET').map((e) => [e.playerId, e]));
  assert.deepStrictEqual(['A', 'B', 'C', 'D'].map((p) => [at[p].newTier, at[p].newPowerRating, at[p].newReliability, at[p].effectiveEvidenceAfter]),
    [['B', 1400, 0, 0], ['B', 1400, 0, 0], ['B', 1400, 0, 0], ['C', 1100, 0, 0]], 'a carried number is ignored');
  assert.strictEqual(at.A.lifetimeMatchesAtEvent, 1);
  // The first 2027 game moves at a new player's pace (K = 40).
  const first = r.journey.find((e) => e.eventType === 'MATCH_UPDATE' && e.matchId === '2027-01-03-1' && e.playerId === 'A');
  assert.strictEqual(first.preMatchRating, 1400);
  assert.strictEqual(Math.round(first.kFactor || Engine.kForEvidence(0)), 40);
});

test('recorded through replay-forward: everyone restarts at their seed, it reproduces itself, and a late 2026 result lands before it', async () => {
  const { stored, provenance } = record();
  const p = RF.plan({ stored, change: { type: 'clubDecision', events: resets(stored, '2027-01-01') }, provenance });
  // Recorded, today's ratings ARE the seeds -- which is why the Admin button
  // waits for 1 Jan (seasonStartScreen.js).
  assert.ok(p.playersMoved.every((m) => Object.values(Engine.TIER_SEED).includes(m.to)), 'every current rating is a seed');
  const backend = Store.memoryBackend();
  for (const [c, docs] of Object.entries({ [Store.COLLECTIONS.matches]: stored.matches, [Store.COLLECTIONS.journey]: stored.journey, [Store.COLLECTIONS.players]: stored.players })) {
    for (const d of docs) await backend.set(c, d.id, d);
  }
  await RF.commit(backend, p);
  const read = async () => ({ matches: await backend.getAll(Store.COLLECTIONS.matches), journey: await backend.getAll(Store.COLLECTIONS.journey), players: await backend.getAll(Store.COLLECTIONS.players) });
  let after = await read();
  assert.strictEqual(after.journey.filter((e) => e.eventType === 'SEASON_RESET').length, 34);
  assert.strictEqual(RF.verifyNoOp(after, provenance).count, 0, 'the record replays to itself');

  // A 2027 game, then a 2026 result approved late: 2027 starts from the seed either way.
  const g27 = { id: '2027-01-05-1', date: '2027-01-05', sourceIndex: 1, teamA: ['Shaun', 'Tom'], teamB: ['Max', 'KC'], sets: [[6, 3], [6, 4]], outcome: Engine.OUTCOME.A_WINS, type: 'doubles' };
  await RF.commit(backend, RF.plan({ stored: after, change: { type: 'append', match: g27 }, provenance }));
  after = await read();
  const pre = (j, id, who) => j.find((e) => e.matchId === id && e.playerId === who).preMatchRating;
  const shaunTier = after.journey.find((e) => e.eventType === 'SEASON_RESET' && e.playerId === 'Shaun').newTier;
  assert.strictEqual(pre(after.journey, g27.id, 'Shaun'), Engine.TIER_SEED[shaunTier]);
  const late26 = { ...g27, id: '2026-12-30-1', date: '2026-12-30' };
  await RF.commit(backend, RF.plan({ stored: after, change: { type: 'append', match: late26 }, provenance }));
  after = await read();
  assert.strictEqual(pre(after.journey, g27.id, 'Shaun'), Engine.TIER_SEED[shaunTier], 'a corrected 2026 never moves where 2027 starts');
  assert.ok(after.journey.some((e) => e.matchId === late26.id), 'and the 2026 result counts in 2026');
  const ids = {}; after.players.forEach((d) => { ids[d.id] = d; });
  assert.ok(BD.run({ players: ids, matches: after.matches, journey: after.journey }).healthy);
});

test('January does not report the reset as anyone falling: the season start opens the month', () => {
  const init = ['A', 'B', 'C', 'D'].map((p) => ({ playerId: p, tier: 'B', effectiveDate: '2026-06-01' }));
  const m = (id, date, a, b) => ({ id, date, teamA: a, teamB: b, sets: [[6, 0], [6, 0]], outcome: 'A_WINS' });
  const r = Engine.replay({ initialisations: init,
    matches: [m('2026-12-01-1', '2026-12-01', ['A', 'B'], ['C', 'D']), m('2026-12-02-1', '2026-12-02', ['A', 'B'], ['C', 'D']), m('2027-01-04-1', '2027-01-04', ['A', 'C'], ['B', 'D'])],
    events: ['A', 'B', 'C', 'D'].map((p) => ({ playerId: p, eventType: 'SEASON_RESET', effectiveDate: '2027-01-01' })) });
  const views = MonthlyViews.build(r.journey, {});
  const jan = (views.byMonth || views)['2027-01'];
  const rows = (jan.rows || jan.movement || []);
  const a = rows.find((x) => x.playerId === 'A');
  assert.strictEqual(a.startRating, 1400);
  assert.ok(Math.abs(a.ratingChange) < 30, `A's January is their 2027 games only (${a.ratingChange})`);
});

maybe('the Season setting: 2027 by default; 2026 frozen as it ended, ratings as on 31 Dec; all time; and players cannot add to 2026', async () => {
  const app = await H.open({ now: '2027-01-10T10:00:00.000Z', mobile: true });
  try {
    const r = await app.run(() => {
      const total = V3_MATCHES.length;
      const in27 = getAllApprovedMatches().length;
      const meHas = (() => { renderMe && renderMe(); return !!document.querySelector('[data-me="season"]'); })();
      applySeasonScope('2026');
      const s26 = { n: getAllApprovedMatches().length, pill: (document.getElementById('seasonIndicator') || {}).textContent,
        rating: PLAYERS.slice(0, 3).map((p) => [p.name, p.rating]), want: (() => { const st = seasonStandingAt('2026-12-31'); return PLAYERS.slice(0, 3).map((p) => [p.name, Math.round(st[p.name].rating * 10) / 10]); })() };
      applySeasonScope('all');
      const all = getAllApprovedMatches().length;
      applySeasonScope('current');
      isUnlocked = false;
      const frozen = seasonFrozenFor('2026-12-28'), open = seasonFrozenFor('2027-01-08');
      isUnlocked = true;
      const admin = seasonFrozenFor('2026-12-28');
      return { total, in27, meHas, s26, all, frozen, open, admin, scope: seasonScope, pillAfter: !!document.getElementById('seasonIndicator') };
    });
    assert.strictEqual(r.in27, 0, 'the sample record has no 2027 games yet: 2027 starts empty');
    assert.strictEqual(r.s26.n, r.total);
    assert.strictEqual(r.all, r.total);
    assert.strictEqual(r.s26.pill, '2026');
    assert.deepStrictEqual(r.s26.rating, r.s26.want, 'the 2026 view shows ratings as they stood on 31 Dec');
    assert.ok(r.meHas, 'Me › Season');
    assert.match(r.frozen, /2026 season, which has finished and is frozen/);
    assert.strictEqual(r.open, '');
    assert.strictEqual(r.admin, '', 'an Admin may still correct 2026');
    assert.strictEqual(r.scope, 'current');
    assert.strictEqual(r.pillAfter, false);
  } finally { await app.close(); }
});

maybe('Admin › New season: previews any time, records only from 1 Jan', async () => {
  const early = await H.open({ now: '2026-12-12T10:00:00.000Z' });
  try {
    const r = await early.run(async () => {
      isUnlocked = true; adminOpenSections.season = true;
      document.querySelector('#tabrow .tab-btn[data-tab="manage"]').click();
      await new Promise((res) => setTimeout(res, 200));
      if (!document.querySelector('[data-acc="season"] .admin-acc-body')) document.querySelector('[data-acc-toggle="season"]').click();
      await new Promise((res) => setTimeout(res, 200));
      const box = document.querySelector('[data-acc="season"] .admin-acc-body');
      return { text: box.textContent.replace(/\s+/g, ' '), preview: !!document.getElementById('seasonStartPreview'), target: seasonStartTarget(V3_RECORD) };
    });
    assert.match(r.text, /The 2027 season starts on 1 Jan 2027/);
    assert.match(r.text, /can be recorded from 1 Jan 2027/);
    assert.ok(r.preview);
    assert.strictEqual(r.target.date, '2027-01-01');
    assert.strictEqual(r.target.missing.length, 34, 'every player in the club before 2027');
  } finally { await early.close(); }
});

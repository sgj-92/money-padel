// ===================== THE YEAR, WRAPPED =====================
// Shaun, 31 Dec 2026: "I need to do a 2026 wrapped for both Money Padel and
// Padel Championships ... similar to the Monthly but showing the totals for
// all 2026 data. Include things like longest win/lose streaks and other
// metrics one would consider useful re. partnerships etc."

const test = require('node:test');
const assert = require('node:assert');
const W = require('../assets/js/domain/recap/yearWrapped.js');
const H = require('./helpers/uiHarness.js');

const maybe = H.available() ? test : test.skip;
const g = (id, date, winners, losers, sets, isDraw) => ({ id, date, winners, losers, sets, isDraw: !!isDraw });
const GAMES = [
  g('1', '2026-03-01', ['A', 'B'], ['C', 'D'], [[6, 0], [6, 2]]),
  g('2', '2026-03-02', ['A', 'B'], ['C', 'E'], [[3, 6], [6, 4], [6, 3]]),   // A & B come back
  g('3', '2026-03-03', ['A', 'C'], ['B', 'D'], [[6, 4], [6, 4]]),
  g('4', '2026-03-04', ['A', 'B'], ['D', 'E'], [[4, 6]], true),              // a draw
  g('5', '2026-04-05', ['C', 'D'], ['A', 'B'], [[6, 1], [6, 0]]),
  g('6', '2026-04-06', ['A', 'B'], ['C', 'D'], [[7, 5], [6, 3]]),
  g('7', '2025-12-30', ['C', 'D'], ['A', 'B'], [[6, 0], [6, 0]]),            // last year
];

test('the club\'s year: matches, players, sets, games, doughnuts, three-setters, draws, busiest month and day; other years left out', () => {
  const w = W.build({ matches: GAMES, year: 2026 });
  assert.deepStrictEqual([w.club.matches, w.club.players, w.club.sets, w.club.doughnuts, w.club.deciders, w.club.draws, w.club.months], [6, 5, 12, 2, 1, 1, 2]);
  assert.strictEqual(w.club.gamesWon, 6 + 0 + 6 + 2 + 3 + 6 + 6 + 4 + 6 + 3 + 6 + 4 + 6 + 4 + 4 + 6 + 6 + 1 + 6 + 0 + 7 + 5 + 6 + 3);
  assert.deepStrictEqual([w.club.busiestMonth.label, w.club.busiestMonth.count], ['March', 4]);
});

test('streaks: a draw ends a winning streak; unbeaten counts draws; losing streaks', () => {
  const w = W.build({ matches: GAMES, year: 2026 });
  const A = w.players.find((p) => p.id === 'a');
  assert.deepStrictEqual([A.played, A.wins, A.draws, A.losses], [6, 4, 1, 1]);
  assert.deepStrictEqual(A.winStreak, { length: 3, from: '2026-03-01', to: '2026-03-03' });
  assert.deepStrictEqual(A.unbeaten, { length: 4, from: '2026-03-01', to: '2026-03-04' });
  assert.strictEqual(A.loseStreak.length, 1);
  assert.deepStrictEqual(w.leaders.winStreak.rows.map((r) => r.id), ['a']);
  const D = w.players.find((p) => p.id === 'd');
  assert.deepStrictEqual(D.loseStreak, { length: 2, from: '2026-03-01', to: '2026-03-03' }, 'lost 1 and 3; the draw in 4 ends it');
});

test('partnerships, rivalries, comebacks, doughnuts and deciders', () => {
  const w = W.build({ matches: GAMES, year: 2026, opts: { minPair: 3, minRivalry: 3 } });
  const P = w.partnerships;
  assert.deepStrictEqual(P.mostTogether.rows.map((r) => [r.label, r.played, r.wins, r.draws, r.losses]), [['A & B', 5, 3, 1, 1]]);
  assert.deepStrictEqual(P.best.rows.map((r) => r.label), ['A & B']);
  const R = w.rivalries;
  assert.deepStrictEqual(R.mostMeetings.rows.map((r) => [r.label, r.meetings]), [['A v D', 5], ['B v C', 5]], 'ties are kept');
  const ad = R.mostMeetings.rows[0];
  assert.deepStrictEqual([ad.lead, ad.leadWins, ad.trailWins, ad.draws], ['A', 3, 1, 1]);
  const A = w.players.find((p) => p.id === 'a');
  assert.strictEqual(A.comebacks, 1, 'lost the first set of game 2 and won');
  assert.strictEqual(A.deciderWins, 1);
  assert.deepStrictEqual([A.gave, A.got], [1, 1], 'gave the 6-0 in game 1, took one in game 5');
  assert.strictEqual(A.partnerCount, 2);
});

test('ratings over the year come from the engine\'s own moves; the upset is the biggest rated gap', () => {
  const ev = (matchId, date, playerId, pre, delta) => ({ eventType: 'MATCH_UPDATE', matchId, effectiveDate: date, playerId, preMatchRating: pre, ratingDelta: delta });
  const journey = [ev('5', '2026-04-05', 'C', 1300, 12), ev('5', '2026-04-05', 'D', 1300, 12), ev('5', '2026-04-05', 'A', 1600, -12), ev('5', '2026-04-05', 'B', 1600, -12),
    ev('6', '2026-04-06', 'A', 1588, 3), ev('7', '2025-12-30', 'A', 1600, -50)];
  const w = W.build({ matches: GAMES, year: 2026, journey });
  assert.deepStrictEqual([w.upset.match.id, w.upset.gap], ['5', 300]);
  assert.deepStrictEqual(w.leaders.climber.rows.map((r) => [r.id, r.ratingChange]), [['c', 12], ['d', 12]]);
  assert.deepStrictEqual(w.leaders.faller.rows.map((r) => [r.id, r.ratingChange]), [['b', -12]], 'last year\'s move is not counted');
});

test('one player\'s year: best partner, nemesis, favourite opponent, busiest month', () => {
  const me = W.forPlayer(W.build({ matches: GAMES, year: 2026 }), 'D');
  assert.deepStrictEqual(me.bestPartner.rows.map((t) => t.label), ['C']);
  assert.deepStrictEqual(me.nemesis.rows.map((t) => [t.label, t.losses]), [['A', 3]]);
  assert.strictEqual(me.busiestMonth.label, 'March');
  assert.strictEqual(W.forPlayer(W.build({ matches: GAMES, year: 2026 }), 'Z'), null);
});

maybe('Rankings › This Month › Year Wrapped: both clubs, every card with its camera, Your year follows the picker', async () => {
  for (const path of [undefined, 'index.html?club=padelchampionships']) {
    const app = await H.open({ now: '2026-12-31T10:00:00.000Z', viewport: { width: 390, height: 844 }, ...(path ? { path } : {}) });
    try {
      const r = await app.run(() => {
        document.querySelector('#tabrow .tab-btn[data-tab="summary"]').click();
        summaryMode = 'wrapped'; renderSummary();
        const box = document.getElementById('summaryContent');
        const out = {
          option: [...document.querySelectorAll('#summaryModeSelect option')].some((o) => o.value === 'wrapped' && /Wrapped/.test(o.textContent)),
          monthHidden: document.querySelector('.lg-controls').classList.contains('roh-mode'),
          title: box.querySelector('.wr-hero-title').textContent,
          cards: [...box.querySelectorAll('.wr-card')].map((c) => c.id),
          cameras: [...box.querySelectorAll('.wr-card [data-share-section]')].map((b) => b.dataset.shareSection),
          early: !!document.getElementById('wrEarly'),
          wide: document.documentElement.scrollWidth,
        };
        const sel = document.getElementById('wrPlayer');
        const other = [...sel.options].map((o) => o.value)[1];
        sel.value = other; sel.dispatchEvent(new Event('change'));
        out.you = document.querySelector('#wrYou .wr-you-name').textContent;
        out.other = other;
        // The 2027 season does not hide 2026.
        return out;
      });
      assert.ok(r.option);
      assert.ok(r.monthHidden, 'the Month select is not used');
      assert.strictEqual(r.title, '2026 Wrapped');
      ['wrNumbers', 'wrLeaders', 'wrStreaks', 'wrPairs', 'wrRivals', 'wrRatings', 'wrDrama', 'wrYou'].forEach((id) => assert.ok(r.cards.includes(id), `${id} in ${r.cards}`));
      assert.deepStrictEqual(r.cameras, r.cards, 'every card shares as a picture');
      assert.strictEqual(r.early, !path, 'only Money Padel has the April–May games');
      assert.ok(r.wide <= 390);
      assert.strictEqual(r.you, r.other);
      assert.deepStrictEqual(app.pageErrors, []);
    } finally { await app.close(); }
  }
});

maybe('Year Wrapped reads past the Season setting: on the 2027 season, 2026 is still all there', async () => {
  const app = await H.open({ now: '2027-01-05T10:00:00.000Z', viewport: { width: 390, height: 844 } });
  try {
    const r = await app.run(() => {
      const all = V3_MATCHES.filter((m) => m.date.slice(0, 4) === '2026').length;   // the April–May games are out by default
      document.querySelector('#tabrow .tab-btn[data-tab="summary"]').click();
      summaryMode = 'wrapped'; renderSummary();
      return { all, shown: wrappedData().w.club.matches, scoped: getAllApprovedMatches().length };
    });
    assert.strictEqual(r.shown, r.all);
    assert.ok(r.scoped < r.all, 'the 2027 season itself holds fewer');
  } finally { await app.close(); }
});

maybe('Year Wrapped: the April–May games are left out unless ticked; Share all makes a picture of the cover and every card, then shares them together', async () => {
  const app = await H.open({ now: '2026-12-31T10:00:00.000Z', viewport: { width: 390, height: 844 } });
  try {
    const r = await app.run(async () => {
      const shared = [];
      CardPainter.share = async (files) => { shared.push(files.map((f) => f.name)); return 'shared'; };
      document.querySelector('#tabrow .tab-btn[data-tab="summary"]').click();
      summaryMode = 'wrapped'; renderSummary();
      const before = wrappedData().w.club.matches;
      const box = document.getElementById('wrEarly');
      const unticked = !box.checked;
      box.checked = true; box.dispatchEvent(new Event('change'));
      const withEarly = wrappedData().w.club.matches;
      box.checked = false; document.getElementById('wrEarly').checked = false; wrappedWithEarly = false; renderWrapped();
      const cards = document.querySelectorAll('#summaryContent .wr-card').length;
      document.getElementById('wrShareAll').click();
      for (let k = 0; k < 300 && !document.querySelector('[data-wr-share]'); k++) await new Promise((res) => setTimeout(res, 50));
      const thumbs = document.querySelectorAll('.wr-share-strip img').length;
      document.querySelector('[data-wr-share]').click();
      await new Promise((res) => setTimeout(res, 50));
      return { unticked, before, withEarly, early: HISTORICAL_DISPLAY_MATCHES.length, cards, thumbs, shared };
    });
    assert.ok(r.unticked, 'off by default');
    assert.strictEqual(r.withEarly - r.before, r.early);
    assert.strictEqual(r.thumbs, r.cards + 1, 'the cover and every card');
    assert.strictEqual(r.shared.length, 1);
    assert.strictEqual(r.shared[0].length, r.cards + 1, 'shared together, in one go');
    assert.match(r.shared[0][0], /2026-wrapped-01-hero\.png$/);
    assert.deepStrictEqual(app.pageErrors, []);
  } finally { await app.close(); }
});

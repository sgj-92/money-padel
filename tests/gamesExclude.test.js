// ===================== GAMES › LEAVE OUT (JUST FOR FUN) =====================
// Shaun, 10 Dec: "Just for fun, allow me to exclude a player/tier when looking
// at a players results. For example, I'd want to see what Shaun's record is
// when he doesn't play games against Jermaine etc"

const test = require('node:test');
const assert = require('node:assert');
const H = require('./helpers/uiHarness.js');
const GF = require('../assets/js/domain/matches/gamesFilter.js');

const maybe = H.available() ? test : test.skip;
const deps = { gameTypeOf: () => null, toId: (n) => n, GameType: null, tierAt: (n) => ({ J: 'S' }[n] || 'B') };
const g = (id, w, l) => ({ id, date: '2026-11-0' + id, winners: w, losers: l });
const GAMES = [g(1, ['S', 'A'], ['J', 'B']), g(2, ['S', 'J'], ['A', 'B']), g(3, ['A', 'B'], ['S', 'C']), g(4, ['C', 'D'], ['A', 'J'])];
const ids = (f) => GF.apply(GAMES, f, deps).games.map((m) => m.id).sort();

test('leave out: against the chosen player, as their partner, either side; with no one chosen, any game they are in; tiers on the day', () => {
  assert.deepStrictEqual(ids({ playerIds: ['S'], exclude: { playerIds: ['J'], side: 'against' } }), [2, 3]);
  assert.deepStrictEqual(ids({ playerIds: ['S'], exclude: { playerIds: ['J'], side: 'with' } }), [1, 3]);
  assert.deepStrictEqual(ids({ playerIds: ['S'], exclude: { playerIds: ['J'], side: 'any' } }), [3]);
  assert.deepStrictEqual(ids({ exclude: { playerIds: ['J'] } }), [3]);
  assert.deepStrictEqual(ids({ playerIds: ['S'], exclude: { tiers: ['S'], side: 'against' } }), [2, 3], 'J is Tier S on the day');
  assert.deepStrictEqual(ids({ playerIds: ['S'], exclude: {} }), [1, 2, 3]);
});

maybe('Games › Leave out: the record, the list and the words follow; the picture says so', async () => {
  const app = await H.open({ now: '2026-12-10T10:00:00.000Z', viewport: { width: 390, height: 844 } });
  try {
    const r = await app.run(() => {
      document.querySelector('#tabrow .tab-btn[data-tab="games"]').click();
      gamesFiltersOpen = true; leaveOutOpen = true;
      // The player and the opponent they met most.
      const counts = {};
      const me = PLAYERS[0].name;
      setGamesPlayerFilter([me]); renderGamesTab();
      getFilteredGamesViewModel().games.forEach((m) => { const mine = m.winners.includes(me) ? m.winners : m.losers; (mine === m.winners ? m.losers : m.winners).forEach((n) => { counts[n] = (counts[n] || 0) + 1; }); });
      const rival = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
      const before = getFilteredGamesViewModel();
      document.getElementById('gxPlayer').value = rival;
      document.getElementById('gxAdd').click();
      const after = getFilteredGamesViewModel();
      const listed = document.querySelectorAll('#gamesView .game-card-clickable').length;
      const againstRival = after.games.filter((m) => { const mine = m.winners.includes(me) ? m.winners : m.losers; return (mine === m.winners ? m.losers : m.winners).includes(rival); }).length;
      return { me, rival, met: counts[rival], before: before.games.length, after: after.games.length, againstRival, listed,
        record: document.getElementById('gamesRecord').textContent.replace(/\s+/g, ' '), played: after.record.played,
        summary: gamesFilterSummary(after.typeOptions), picture: gamesPicturePages(after)[0].context,
        side: !!document.getElementById('gxSide'), chip: !!document.querySelector('[data-gx-remove]') };
    });
    assert.strictEqual(r.before - r.after, r.met, `every game against ${r.rival} is left out`);
    assert.strictEqual(r.againstRival, 0);
    assert.strictEqual(r.listed, r.after);
    assert.strictEqual(r.played, r.after, 'the record is over what is listed');
    assert.ok(r.record.includes(`not against ${r.rival}`), r.record);
    assert.ok(r.summary.includes(`not against ${r.rival}`));
    assert.ok(r.picture.includes(`not against ${r.rival}`), 'the picture says what was left out');
    assert.ok(r.side && r.chip);
  } finally { await app.close(); }
});

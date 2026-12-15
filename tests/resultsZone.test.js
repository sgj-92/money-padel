// ===================== RESULTS: THE DATA ZONE =====================
// Shaun, 13 Dec: "I think I want a dedicated data centre/zone where we can
// look at all the previous results, split by player, do head to head
// comparisons etc. right now it's scattered between: compare players and
// filtering in played games" -- a sixth bottom tab, Results: Games |
// Players | Head to head, with each player's games split four ways.

const test = require('node:test');
const assert = require('node:assert');
const H = require('./helpers/uiHarness.js');
const PB = require('../assets/js/domain/matches/playerBreakdown.js');

const maybe = H.available() ? test : test.skip;

const g = (id, date, w, l, extra) => Object.assign({ id, date, winners: w, losers: l }, extra || {});
const GAMES = [
  g(1, '2026-10-03', ['S', 'A'], ['J', 'B']),
  g(2, '2026-10-20', ['S', 'J'], ['A', 'B']),
  g(3, '2026-11-02', ['A', 'B'], ['S', 'C']),
  g(4, '2026-11-09', ['S', 'A'], ['J', 'J2'], { outcome: 'draw' }),
  g(5, '2026-11-12', ['C', 'D'], ['A', 'J']),
];
const MO = {
  WIN: 'win', DRAW: 'draw', LOSS: 'loss',
  outcomeFor: (m, n) => (m.outcome === 'draw' ? 'draw' : (m.winners.includes(n) ? 'win' : 'loss')),
};
const deps = { MatchOutcome: MO, tierAt: (n) => ({ J: 'S', J2: 'S', A: 'A' }[n] || 'B'), monthOf: (d) => d.slice(0, 7), label: (id) => id };

test('a player breakdown: partners, opponents (once each per game), tiers on the day, calendar months', () => {
  const b = PB.build(GAMES, 'S', deps);
  assert.deepStrictEqual({ p: b.record.played, w: b.record.wins, d: b.record.draws, l: b.record.losses, pct: b.record.winpct }, { p: 4, w: 2, d: 1, l: 1, pct: 50 });
  const row = (list, id) => list.find((r) => r.id === id || r.tier === id || r.month === id);
  assert.deepStrictEqual(b.partners.map((r) => r.id), ['a', 'j', 'c'], 'most played first, then the better win rate');
  assert.deepStrictEqual([row(b.partners, 'a').played, row(b.partners, 'a').wins, row(b.partners, 'a').draws], [2, 1, 1]);
  assert.strictEqual(b.partners.reduce((n, r) => n + r.played, 0), b.record.played, 'partner rows add up to the doubles played');
  assert.deepStrictEqual([row(b.opponents, 'j').played, row(b.opponents, 'j').wins], [2, 1]);
  assert.deepStrictEqual([row(b.opponents, 'b').played, row(b.opponents, 'b').losses], [3, 1]);
  assert.deepStrictEqual(b.tiers.map((r) => r.tier), ['S', 'A', 'B'], 'S to C');
  assert.strictEqual(row(b.tiers, 'S').played, 2, 'two Tier S opponents in one game count once');
  assert.deepStrictEqual(b.months.map((r) => [r.month, r.played]), [['2026-11', 2], ['2026-10', 2]], 'newest first');
  assert.deepStrictEqual(PB.build(GAMES, 'Z', deps).record.played, 0);
});

maybe('Results is a bottom tab of its own: Games | Players | Head to head, and Players keeps the Directory', async () => {
  const app = await H.open({ now: '2026-12-13T10:00:00.000Z', viewport: { width: 390, height: 844 } });
  try {
    const r = await app.run(() => {
      document.querySelector('.shell-nav-item[data-section="results"]').click();
      const out = { lands: activeTab, section: activeSection,
        subnav: [...document.querySelectorAll('#sectionSubnav [data-tab]')].map((b) => b.textContent.trim()),
        title: document.getElementById('shellSectionTitle').textContent.trim() };
      goToSection('players');
      out.players = [...document.querySelectorAll('#sectionSubnav [data-tab]')].map((b) => b.textContent.trim());
      document.querySelector('#tabrow .tab-btn[data-tab="h2h"]').click();
      out.h2hSection = activeSection;
      out.navHighlight = document.querySelector('.shell-nav-item.active').dataset.section;
      return out;
    });
    assert.strictEqual(r.lands, 'games');
    assert.strictEqual(r.section, 'results');
    assert.deepStrictEqual(r.subnav, ['Games', 'Players', 'Head to head']);
    assert.strictEqual(r.title, 'Results');
    assert.deepStrictEqual(r.players, [], 'the Directory alone: no sub-navigation');
    assert.strictEqual(r.h2hSection, 'results');
    assert.strictEqual(r.navHighlight, 'results');
    assert.deepStrictEqual(app.pageErrors, []);
  } finally { await app.close(); }
});

maybe('Results › Players: the headline is the Games record; the shared When and Leave out; rows open Games and Head to head', async () => {
  const app = await H.open({ now: '2026-12-13T10:00:00.000Z', viewport: { width: 390, height: 844 } });
  try {
    const r = await app.run(() => {
      Object.keys(resultsPartOpen).forEach((k) => { resultsPartOpen[k] = true; }); leaveOutOpen = true;
      document.querySelector('#tabrow .tab-btn[data-tab="pstats"]').click();
      const me = resultsCurrentPlayer();
      const rec = () => { const el = document.getElementById('prRecord'); return { p: +el.dataset.played, w: +el.dataset.wins, d: +el.dataset.draws, l: +el.dataset.losses }; };
      const games = (names) => { setGamesPlayerFilter(names); const v = getFilteredGamesViewModel(); return v; };
      const out = { me, shown: document.getElementById('pstatsView').style.display, all: rec() };
      const v = games([me]);
      out.gamesAll = { p: v.record.played, w: v.record.wins, d: v.record.draws, l: v.record.losses };
      out.parts = [...document.querySelectorAll('#pstatsView .lg-tier-head')].map((b) => b.childNodes[0].textContent.trim());
      out.overflow = document.documentElement.scrollWidth > window.innerWidth + 1;

      // When: one calendar month, set here, is the Games log's When too.
      resultsFiltersOpen = true; renderPlayerResults();
      const sel = document.getElementById('prGamesMonthSelect');
      sel.value = '__months'; sel.dispatchEvent(new Event('change'));
      out.mode = gamesWhenMode;
      out.monthRows = document.querySelectorAll('#pstatsView [data-pr-part="months"] tbody tr').length;
      out.oneMonth = rec();
      out.gamesOneMonth = games([me]).record.played;
      out.noGamesIds = !document.getElementById('gamesMonthSelect') || !document.getElementById('pstatsView').querySelector('#gamesMonthSelect');
      gamesWhenMode = 'period'; gamesMonth = 'all'; gamesMonths = []; renderPlayerResults();

      // Leave out the most-met opponent: against them only, as on Games.
      const opp = document.querySelector('#pstatsView [data-pr-opponent]').dataset.prOpponent;
      const met = +document.querySelector(`#pstatsView [data-pr-part="opponents"] tr[data-player="${CSS.escape(opp)}"] td:nth-child(2)`).textContent;
      document.getElementById('prGxPlayer').value = opp;
      document.getElementById('prGxAdd').click();
      out.left = { before: out.all.p, after: rec().p, met, words: document.getElementById('prRecord').textContent.includes(`not against ${opp}`), still: !!document.querySelector(`#pstatsView [data-pr-opponent="${CSS.escape(opp)}"]`) };
      gamesExcludeIds = []; renderPlayerResults();

      // A partner row opens the Games log for the two of them.
      const partner = document.querySelector('#pstatsView [data-pr-partner]').dataset.prPartner;
      const together = +document.querySelector(`#pstatsView [data-pr-part="partners"] tr[data-player="${CSS.escape(partner)}"] td:nth-child(2)`).textContent;
      document.querySelector(`#pstatsView [data-pr-partner="${CSS.escape(partner)}"]`).click();
      out.partner = { tab: activeTab, players: gamesPlayerLabels(), together, listed: getFilteredGamesViewModel().games.length };

      // An opponent row opens Head to head on the pair.
      document.querySelector('#tabrow .tab-btn[data-tab="pstats"]').click();
      document.querySelector(`#pstatsView [data-pr-opponent="${CSS.escape(opp)}"]`).click();
      out.h2h = { tab: activeTab, a: h2hPlayerA, b: h2hPlayerB };
      return out;
    });
    assert.strictEqual(r.shown, 'block');
    assert.ok(r.all.p > 0, 'the viewer-less default player has games');
    assert.deepStrictEqual(r.all, r.gamesAll, 'the headline is the Games log record for the same player');
    assert.deepStrictEqual(r.parts,
      ['Filters', 'With each partner', 'Against each opponent', 'Against each tier', 'Each calendar month']);
    assert.strictEqual(r.overflow, false);
    assert.strictEqual(r.mode, 'months');
    assert.strictEqual(r.monthRows, 1, 'one month chosen, one month row');
    assert.strictEqual(r.oneMonth.p, r.gamesOneMonth, 'the Games log follows the same When');
    assert.ok(r.oneMonth.p <= r.all.p);
    assert.ok(r.noGamesIds, 'no element id is shared with the Games screen');
    assert.strictEqual(r.left.before - r.left.after, r.left.met, 'every game against them is left out');
    assert.ok(r.left.words && !r.left.still);
    assert.strictEqual(r.partner.tab, 'games');
    assert.strictEqual(r.partner.players.length, 2);
    assert.strictEqual(r.partner.listed, r.partner.together, 'the Games log lists exactly the games the row counted');
    assert.deepStrictEqual(r.h2h, { tab: 'h2h', a: r.me, b: r.h2h.b });
    assert.ok(r.h2h.b);
    assert.deepStrictEqual(app.pageErrors, []);
  } finally { await app.close(); }
});

// Shaun, 14 Dec: "On each section that shows results, allow me to see the
// last 5, 10 results etc or even a show X number of results filter".
const GF = require('../assets/js/domain/matches/gamesFilter.js');
test('Show the latest N: the newest N of what the other filters leave', () => {
  const deps = { gameTypeOf: () => null, toId: (n) => n, GameType: null };
  const ids = (f) => GF.apply(GAMES, f, deps).games.map((m) => m.id);
  assert.deepStrictEqual(ids({ last: 2 }), [5, 4]);
  assert.deepStrictEqual(ids({ playerIds: ['S'], last: 3 }), [4, 3, 2], 'the player\'s newest three, not the club\'s');
  assert.deepStrictEqual(ids({ last: 0 }).length, 5);
  assert.deepStrictEqual(ids({ last: 99 }).length, 5);
});

maybe('Show: one setting for Games, Players and Head to head; a number of your own; the words say it', async () => {
  const app = await H.open({ now: '2026-12-14T10:00:00.000Z', viewport: { width: 390, height: 844 } });
  try {
    const r = await app.run(() => {
      const out = {};
      document.querySelector('#tabrow .tab-btn[data-tab="games"]').click();
      gamesFiltersOpen = true; setGamesPlayerFilter([]); renderGamesTab();
      out.allGames = getFilteredGamesViewModel().games.length;
      const sel = document.getElementById('gamesLastSelect');
      out.options = [...sel.options].map((o) => o.textContent);
      sel.value = '5'; sel.dispatchEvent(new Event('change'));
      out.games5 = { listed: document.querySelectorAll('#gamesView .game-card-clickable').length, summary: gamesFilterSummary(getFilteredGamesViewModel().typeOptions) };

      // A number of your own.
      const s2 = document.getElementById('gamesLastSelect');
      s2.value = 'custom'; s2.dispatchEvent(new Event('change'));
      const input = document.getElementById('gamesLastInput');
      input.value = '7'; input.dispatchEvent(new Event('change'));
      out.custom = { n: resultsLastN, listed: document.querySelectorAll('#gamesView .game-card-clickable').length, stillCustom: document.getElementById('gamesLastSelect').value };

      // Players: the same 7, of that player's games.
      document.querySelector('#tabrow .tab-btn[data-tab="pstats"]').click();
      Object.keys(resultsPartOpen).forEach((k) => { resultsPartOpen[k] = true; });
      resultsFiltersOpen = true; renderPlayerResults();
      out.players = { played: +document.getElementById('prRecord').dataset.played, select: document.getElementById('prGamesLastSelect').value,
        words: document.getElementById('prRecord').textContent.includes('latest 7') };

      // Head to head: the pair the player met most, latest 2.
      const opp = document.querySelector('#pstatsView [data-pr-opponent]').dataset.prOpponent;
      h2hPlayerA = resultsCurrentPlayer(); h2hPlayerB = opp; h2hMonth = 'all';
      resultsLastN = 0; resultsLastCustom = false;
      document.querySelector('#tabrow .tab-btn[data-tab="h2h"]').click();
      const before = document.querySelectorAll('#h2hView .h2h-list')[0].querySelectorAll('.h2h-row').length;
      const hs = document.getElementById('h2hGamesLastSelect');
      hs.value = 'custom'; hs.dispatchEvent(new Event('change'));
      const hi = document.getElementById('h2hGamesLastInput'); hi.value = '1'; hi.dispatchEvent(new Event('change'));
      out.h2h = { before, after: document.querySelectorAll('#h2hView .h2h-list')[0].querySelectorAll('.h2h-row').length,
        note: document.getElementById('h2hMeetings').textContent.trim(), month: h2hExportView(h2hLatest(h2hOpponentMatches(h2hPlayerA, h2hPlayerB)), [], false).month };
      resultsLastN = 0; resultsLastCustom = false;
      return out;
    });
    assert.deepStrictEqual(r.options, ['Every game', 'Latest 5', 'Latest 10', 'Latest 20', 'Latest 50', 'Choose a number…']);
    assert.ok(r.allGames > 7);
    assert.strictEqual(r.games5.listed, 5);
    assert.ok(r.games5.summary.includes('latest 5'), r.games5.summary);
    assert.deepStrictEqual(r.custom, { n: 7, listed: 7, stillCustom: 'custom' });
    assert.ok(r.players.played > 0 && r.players.played <= 7);
    assert.strictEqual(r.players.select, 'custom');
    assert.ok(r.players.words);
    assert.ok(r.h2h.before >= 2, `the pair met ${r.h2h.before} times`);
    assert.strictEqual(r.h2h.after, 1);
    assert.strictEqual(r.h2h.note, `Latest 1 of ${r.h2h.before} meetings as opponents`);
    assert.ok(r.h2h.month.includes('latest 1'), 'the picture says so');
    assert.deepStrictEqual(app.pageErrors, []);
  } finally { await app.close(); }
});

// Shaun, 15 Dec: the breakdown starts folded; same-tier games; Leave out
// folded everywhere; who submitted a game lives behind Manage.
test('same-tier games: everyone on court, the player included, in one tier on the day', () => {
  const tierAt = (n) => ({ S: 'B', A: 'B', J: 'B', B: 'B', C: 'C', D: 'C', J2: 'B' }[n] || 'B');
  const b = PB.build(GAMES, 'S', Object.assign({}, deps, { tierAt }));
  assert.deepStrictEqual(b.sameTier.map((r) => [r.tier, r.played, r.wins, r.draws, r.losses]), [['B', 3, 2, 1, 0]], 'game 3 has a Tier C player, so it is not same-tier');
});

maybe('folded by default: the breakdown parts and Leave out; Games cards keep who submitted behind Manage', async () => {
  const app = await H.open({ now: '2026-12-15T10:00:00.000Z', viewport: { width: 390, height: 844 } });
  try {
    const r = await app.run(() => {
      const out = {};
      document.querySelector('#tabrow .tab-btn[data-tab="pstats"]').click();
      out.openParts = document.querySelectorAll('#pstatsView .pr-part').length;
      out.heads = document.querySelectorAll('#pstatsView .lg-tier-head[aria-expanded="false"]').length;
      document.getElementById('prPart_tiers').click();
      out.sameTier = !!document.querySelector('#pstatsView .pr-subhead');
      resultsFiltersOpen = true; renderPlayerResults();
      out.leaveOutShut = !document.getElementById('prGxPlayer') && !!document.getElementById('prGxToggle');
      document.getElementById('prGxToggle').click();
      out.leaveOutOpens = !!document.getElementById('prGxPlayer');
      leaveOutOpen = false;
      isUnlocked = true; adminRole = 'owner';
      document.querySelector('#tabrow .tab-btn[data-tab="games"]').click();
      gamesMonth = 'all'; setGamesPlayerFilter([]); renderGamesTab();
      const card = document.querySelector('#gamesView [data-game-card]');
      out.hidden = !/Submitted by|Historical record/.test(card.textContent);
      card.querySelector('.game-manage-btn').click();
      const again = document.querySelector(`#gamesView [data-game-card="${card.dataset.gameCard}"]`);
      out.behindManage = /Submitted by|Historical record/.test(again.querySelector('.game-manage-body').textContent);
      return out;
    });
    assert.strictEqual(r.openParts, 0);
    assert.strictEqual(r.heads, 5, 'Filters and the four parts, all shut');
    assert.ok(r.sameTier);
    assert.ok(r.leaveOutShut && r.leaveOutOpens);
    assert.ok(r.hidden, 'the card does not say who submitted it');
    assert.ok(r.behindManage, 'Manage does');
    assert.deepStrictEqual(app.pageErrors, []);
  } finally { await app.close(); }
});

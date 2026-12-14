// ===================== GAMES: SEVERAL MONTHS, ANY DATES, FROM CLUB, SHARED WHOLE =====================
// Shaun, 7 Dec: "In the Played games & results section, I need to be able to
// share a full picture of the games played with that filter on. Also "Club"
// should be able to access the games played section too. Allow for a custom
// date range and to be able to select more than one month at a time."

const test = require('node:test');
const assert = require('node:assert');
const H = require('./helpers/uiHarness.js');
const GF = require('../assets/js/domain/matches/gamesFilter.js');

const maybe = H.available() ? test : test.skip;
const deps = { gameTypeOf: () => null, toId: (n) => n, GameType: null };
const g = (date, w, l) => ({ date, winners: w, losers: l });
const GAMES = [g('2026-08-31', ['A', 'B'], ['C', 'D']), g('2026-09-01', ['A', 'C'], ['B', 'D']), g('2026-09-15', ['A', 'D'], ['B', 'C']),
  g('2026-10-02', ['B', 'C'], ['A', 'D']), g('2026-11-30', ['C', 'D'], ['A', 'B'])];

test('the filter: several calendar months, or a date range (inclusive); a range wins over months', () => {
  const dates = (f) => GF.apply(GAMES, f, deps).games.map((m) => m.date);
  assert.deepStrictEqual(dates({ months: ['2026-09', '2026-11'] }), ['2026-11-30', '2026-09-15', '2026-09-01']);
  assert.deepStrictEqual(dates({ from: '2026-08-31', to: '2026-09-15' }), ['2026-09-15', '2026-09-01', '2026-08-31']);
  assert.deepStrictEqual(dates({ from: '2026-10-01' }), ['2026-11-30', '2026-10-02']);
  assert.deepStrictEqual(dates({ months: ['2026-08'], from: '2026-11-01', to: '2026-11-30' }), ['2026-11-30']);
  assert.deepStrictEqual(dates({ months: ['2026-09'], playerIds: ['D'] }), ['2026-09-15', '2026-09-01']);
});

maybe('Games › When: Months ticks several months, Dates sets a range; the list, the label and the picture follow', async () => {
  const app = await H.open({ now: '2026-12-07T10:00:00.000Z', viewport: { width: 390, height: 844 } });
  try {
    const r = await app.run(async () => {
      document.querySelector('#tabrow .tab-btn[data-tab="games"]').click();
      gamesFiltersOpen = true; renderGamesTab();
      const count = () => getFilteredGamesViewModel().games.length;
      const months = gamesAvailableMonths();
      const [m1, m2] = [months[0], months[1]];
      const mode = document.getElementById('gamesMonthSelect'); const opts = [...mode.options].map((o) => o.textContent); mode.value = '__months'; mode.dispatchEvent(new Event('change'));
      const afterOne = { ticked: gamesMonths.slice(), n: count() };
      document.querySelector(`[data-gw-month="${m2}"]`).click();
      const both = { ticked: gamesMonths.slice().sort(), n: count(), label: gamesMonthText(),
        want: getDisplayMatches().filter((m) => m._status === 'approved' && [m1, m2].includes(Period.calendar.of(m.date))).length,
        heading: document.querySelector('#gamesView .section-heading:last-of-type') && document.getElementById('gamesFiltersToggle').textContent };
      const mode2 = document.getElementById('gamesMonthSelect'); mode2.value = '__range'; mode2.dispatchEvent(new Event('change'));
      const one = { selects: document.querySelectorAll('#gamesFiltersToggleBody select').length, shows: mode2.options[mode2.selectedIndex].textContent };
      const from = document.getElementById('gwFrom'); from.value = '2026-09-01'; from.dispatchEvent(new Event('change'));
      const to = document.getElementById('gwTo'); to.value = '2026-09-30'; to.dispatchEvent(new Event('change'));
      const range = { n: count(), label: gamesMonthText(), want: getDisplayMatches().filter((m) => m._status === 'approved' && m.date >= '2026-09-01' && m.date <= '2026-09-30').length,
        picture: gamesPicturePages(getFilteredGamesViewModel()).map((p) => p.context) };
      return { m1, m2, afterOne, both, range, one, opts, wide: document.documentElement.scrollWidth };
    });
    assert.strictEqual(r.opts[0], 'All time');
    assert.deepStrictEqual(r.opts.slice(-2), ['Choose from calendar…', 'Custom dates…'], 'one dropdown: the periods, then calendar and dates (Shaun, 7 Dec)');
    assert.deepStrictEqual(r.one, { selects: 3, shows: 'Custom dates…' }, 'When, Show and Game type: no second When control');
    assert.deepStrictEqual(r.afterOne.ticked, [r.m1], 'starts on the latest month with games');
    assert.deepStrictEqual(r.both.ticked, [r.m1, r.m2].sort());
    assert.strictEqual(r.both.n, r.both.want);
    assert.match(r.both.label, / & /);
    assert.strictEqual(r.range.n, r.range.want);
    assert.strictEqual(r.range.label, '1 Sep – 30 Sep 2026');
    assert.ok(r.range.picture.every((c) => c.includes('1 Sep – 30 Sep 2026')), 'the picture says which dates');
    assert.strictEqual(r.wide, 390);
    assert.deepStrictEqual(app.pageErrors, []);
  } finally { await app.close(); }
});

maybe('Club has Played games & results; a long list shares as several pictures, every game in them', async () => {
  const app = await H.open({ now: '2026-12-07T10:00:00.000Z', mobile: true, viewport: { width: 390, height: 844 } });
  try {
    const r = await app.run(async () => {
      goToSection('play');
      await new Promise((res) => setTimeout(res, 200));
      [...document.querySelectorAll('#sectionSubnav .mp-seg-item')].find((b) => /Club/.test(b.textContent)).click();
      await new Promise((res) => setTimeout(res, 200));
      const link = document.querySelector('#clubView [data-play="results"]');
      const has = !!link;
      if (link) link.click();
      await new Promise((res) => setTimeout(res, 200));
      const onGames = !!document.getElementById('gamesPicture');
      const vm = getFilteredGamesViewModel();
      const pages = gamesPicturePages(vm);
      let shared = null;
      const real = CardPainter.share;
      CardPainter.share = async (files) => { shared = files.length; return 'shared'; };
      document.getElementById('gamesPicture').click();
      for (let k = 0; k < 600 && shared === null; k++) await new Promise((res) => setTimeout(res, 20));
      CardPainter.share = real;
      const cv = CardPainter.gamesRecord(pages[0], {});
      return { has, onGames, total: vm.games.length, inPictures: pages.reduce((n, p) => n + p.rows.length, 0), pages: pages.length, shared,
        last: pages[pages.length - 1].moreText, first: pages[0].moreText, size: [cv.width, cv.height] };
    });
    assert.ok(r.has, 'Club › More › Played games & results');
    assert.ok(r.onGames, 'it opens the games, with Share picture');
    assert.strictEqual(r.inPictures, r.total, 'every game, none cut off');
    assert.ok(r.pages > 1, 'the whole record needs more than one picture');
    assert.strictEqual(r.shared, r.pages);
    assert.strictEqual(r.last, '');
    assert.match(r.first, /^Continued in picture 2 of \d+$/);
    assert.ok(r.size[0] * r.size[1] < 16.7e6, 'each fits what an iPhone can draw');
  } finally { await app.close(); }
});

maybe('the From and To boxes say the dates in view; changing one makes it Custom dates (Shaun, 7 Dec)', async () => {
  const app = await H.open({ now: '2026-12-07T10:00:00.000Z', viewport: { width: 390, height: 844 } });
  try {
    const r = await app.run(() => {
      document.querySelector('#tabrow .tab-btn[data-tab="games"]').click();
      gamesFiltersOpen = true; renderGamesTab();
      const sel = () => document.getElementById('gamesMonthSelect');
      const boxes = () => [document.getElementById('gwFrom').value, document.getElementById('gwTo').value];
      const shown = () => sel().options[sel().selectedIndex].textContent;
      const all = boxes();
      sel().value = '2026-09'; sel().dispatchEvent(new Event('change'));
      const sep = { boxes: boxes(), shown: shown() };
      const to = document.getElementById('gwTo'); to.value = '2026-09-15'; to.dispatchEvent(new Event('change'));
      const custom = { boxes: boxes(), shown: shown(), selectedAttr: [...sel().options].filter((o) => o.hasAttribute('selected')).map((o) => o.value), n: getFilteredGamesViewModel().games.length,
        want: getDisplayMatches().filter((m) => m._status === 'approved' && m.date >= '2026-09-01' && m.date <= '2026-09-15').length };
      sel().value = '2026-08'; sel().dispatchEvent(new Event('change'));
      return { all, first: getDisplayMatches().filter((m) => m._status === 'approved').map((m) => m.date).sort()[0], sep, custom, aug: { boxes: boxes(), shown: shown() } };
    });
    assert.deepStrictEqual(r.all, [r.first, '2026-12-07'], 'All time: the first game to today');
    assert.deepStrictEqual(r.sep, { boxes: ['2026-09-01', '2026-09-30'], shown: 'September 2026' });
    assert.deepStrictEqual(r.custom.boxes, ['2026-09-01', '2026-09-15']);
    assert.strictEqual(r.custom.shown, 'Custom dates…');
    assert.deepStrictEqual(r.custom.selectedAttr, ['__range'], 'only Custom dates is marked selected');
    assert.strictEqual(r.custom.n, r.custom.want);
    assert.deepStrictEqual(r.aug, { boxes: ['2026-08-01', '2026-08-31'], shown: 'August 2026' }, 'picking a month again puts its dates back');
  } finally { await app.close(); }
});

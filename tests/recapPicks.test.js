// ===================== WEEKLY RECAP › PICKS =====================
// Shaun, 15 Dec: "In the weekly recap, allow me to add a highlight game that
// was big for the group. I can select the game from the ones played that
// week. In Biggest Shock too, allow me to add/amend the game too. Sometimes
// as a group we know what the biggest shock was."

const test = require('node:test');
const assert = require('node:assert');
const R = require('../assets/js/domain/recap/weeklyRecap.js');
const H = require('./helpers/uiHarness.js');

const maybe = H.available() ? test : test.skip;

const m = (id, date, winners, losers, sets, isDraw) => ({ id, date, winners, losers, sets, isDraw: !!isDraw });
const MATCHES = [
  m('a', '2026-11-09', ['Kaz', 'Len'], ['Osh', 'Eli'], [[6, 0], [6, 2]]),
  m('c', '2026-11-15', ['Osh', 'Rishi'], ['Kaz', 'Len'], [[7, 5]]),
  m('d', '2026-11-13', ['Len', 'Rishi'], ['Kaz', 'Osh'], [[3, 6]], true),
  m('x', '2026-11-16', ['Eli', 'Rishi'], ['Kaz', 'Len'], [[6, 0]]),
];
const ev = (matchId, playerId, pre) => ({ eventType: 'MATCH_UPDATE', matchId, effectiveDate: MATCHES.find((g) => g.id === matchId).date, playerId, preMatchRating: pre, ratingDelta: 0 });
const JOURNEY = [ev('a', 'Kaz', 1500), ev('a', 'Len', 1500), ev('a', 'Osh', 1600), ev('a', 'Eli', 1600),
  ev('c', 'Osh', 1300), ev('c', 'Rishi', 1400), ev('c', 'Kaz', 1700), ev('c', 'Len', 1600)];

test('picks: a game of the week; the group\'s shock replaces the rating-gap one; a game from another week is ignored', () => {
  const none = R.build({ matches: MATCHES, journey: JOURNEY, start: '2026-11-09' });
  assert.strictEqual(none.highlight, null);
  assert.strictEqual(none.shock.match.id, 'c');
  const r = R.build({ matches: MATCHES, journey: JOURNEY, start: '2026-11-09',
    picks: { highlight: { matchId: 'd', note: ' the comeback ' }, shock: { matchId: 'a', note: 'nobody saw it coming' } } });
  assert.deepStrictEqual([r.highlight.match.id, r.highlight.note, r.highlight.gap], ['d', 'the comeback', null]);
  assert.deepStrictEqual([r.shock.match.id, r.shock.picked, r.shock.gap, r.shock.note], ['a', true, 100, 'nobody saw it coming'], 'the gap still said when there is one');
  assert.strictEqual(r.autoShock.match.id, 'c', 'the automatic one is still known, for the picker');
  const other = R.build({ matches: MATCHES, journey: JOURNEY, start: '2026-11-09', picks: { highlight: { matchId: 'x' }, shock: { matchId: 'x' } } });
  assert.strictEqual(other.highlight, null);
  assert.strictEqual(other.shock.match.id, 'c');
});

// Shaun, 21 Dec: "In the Game of the week in weekly recap, I want to be able
// to add multiple games. This includes Biggest Shock".
test('several games of the week and several shocks, in date order, each with its gap', () => {
  const r = R.build({ matches: MATCHES, journey: JOURNEY, start: '2026-11-09',
    picks: { highlight: { matchIds: ['d', 'a', 'x'], note: 'two classics' }, shock: { matchIds: ['c', 'a'] } } });
  assert.deepStrictEqual(r.highlight.items.map((i) => i.match.id), ['a', 'd'], 'next week\'s game is ignored');
  assert.strictEqual(r.highlight.note, 'two classics');
  assert.deepStrictEqual(r.shock.items.map((i) => [i.match.id, i.gap]), [['a', 100], ['c', 300]]);
  assert.strictEqual(r.shock.picked, true);
});

maybe('Weekly recap: an Admin picks the game of the week and the biggest shock; saved for everyone; players see them, not the picker', async () => {
  const app = await H.open({ now: '2026-12-15T10:00:00.000Z', viewport: { width: 390, height: 844 } });
  try {
    const r = await app.run(async () => {
      const copied = [];
      window.copyText = async (t) => { copied.push(t); return true; };
      isUnlocked = true; adminRole = 'owner';
      document.querySelector('#tabrow .tab-btn[data-tab="summary"]').click();
      summaryMode = 'weekly'; renderSummary();
      await ensureRecapPicks();
      const out = { closed: !document.querySelector('[data-recap-pick]') && !!document.getElementById('recapPicksToggle') };
      document.getElementById('recapPicksToggle').click();
      const hl = [...document.querySelectorAll('[data-recap-pick="highlight"]')], sh = [...document.querySelectorAll('[data-recap-pick="shock"]')];
      out.options = hl.length;
      out.weekGames = getAllApprovedMatches().filter((m) => m.date >= recapWeek && m.date <= WeeklyRecap.weekEnd(recapWeek)).length;
      out.autoLabel = document.querySelector('[data-recap-pick="shock"]').closest('.fg-row').querySelector('.section-sub').textContent;
      hl[0].checked = true; hl[1].checked = true;
      document.getElementById('recapPickHighlightNote').value = 'The rematch everyone wanted';
      sh[sh.length - 1].checked = true; sh[0].checked = true;
      document.getElementById('recapPickShockNote').value = 'We all called it';
      const pickedShock = [sh[0].value, sh[sh.length - 1].value];
      out.pickedHighlight = [hl[0].value, hl[1].value];
      document.getElementById('recapPicksSave').click();
      await new Promise((res) => setTimeout(res, 50));
      const writes = window.__writes.filter((w) => w.id === 'moneypadel_recap_picks').map((w) => JSON.parse(w.doc.value));
      out.saved = writes.at(-1)[recapWeek];
      out.pickedShock = pickedShock;
      out.items = [...document.querySelectorAll('#weeklyRecap .recap-item')].map((e) => e.innerText.replace(/\s+/g, ' ').trim());
      out.msg = document.getElementById('recapPicksMsg').textContent;
      document.getElementById('recapCopy').click();
      await new Promise((res) => setTimeout(res, 50));
      out.copied = copied.at(-1);
      // A player sees the picks, and no picker.
      isUnlocked = false; renderWeeklyRecap();
      out.player = { picker: !!document.getElementById('recapPicksToggle'), items: [...document.querySelectorAll('#weeklyRecap .recap-item')].map((e) => e.innerText.replace(/\s+/g, ' ').trim()) };
      return out;
    });
    assert.ok(r.closed, 'the picker starts folded');
    assert.strictEqual(r.options, r.weekGames, 'every game of the week, and only those');
    assert.match(r.autoLabel, /None ticked: the biggest rating upset/);
    assert.strictEqual(r.saved.highlight.note, 'The rematch everyone wanted');
    assert.deepStrictEqual(r.saved.highlight.matchIds, r.pickedHighlight);
    assert.deepStrictEqual(r.saved.shock.matchIds, r.pickedShock);
    assert.strictEqual(r.msg, 'Saved.');
    assert.ok(r.items.some((t) => /Game\(s\) of the week .*; .*The rematch everyone wanted/i.test(t)), r.items.join(' | '));
    assert.ok(r.items.some((t) => /Biggest Shock\(s\) .*; .*We all called it/i.test(t)));
    assert.match(r.copied, /⭐ Game\(s\) of the week: .*; .*The rematch everyone wanted/);
    assert.match(r.copied, /😱 Biggest Shock\(s\): .*; .*We all called it/);
    assert.strictEqual(r.player.picker, false);
    assert.ok(r.player.items.some((t) => /Game\(s\) of the week/i.test(t)));
    assert.deepStrictEqual(app.pageErrors, []);
  } finally { await app.close(); }
});

// Shaun, 15 Dec: "Add a section called 'Community Work' too where I can
// select the games that fall into this category. Allow me to select more than one".
test('community work: any number of the week\'s games, in date order; others ignored', () => {
  const r = R.build({ matches: MATCHES, journey: JOURNEY, start: '2026-11-09', picks: { community: { matchIds: ['c', 'a', 'x'], note: ' giving back ' } } });
  assert.deepStrictEqual(r.community.matches.map((g) => g.id), ['a', 'c']);
  assert.strictEqual(r.community.note, 'giving back');
  assert.strictEqual(R.build({ matches: MATCHES, journey: JOURNEY, start: '2026-11-09', picks: { community: { matchIds: ['x'] } } }).community, null);
});

maybe('Weekly recap › Community work: tick several games; saved; one line listing them all', async () => {
  const app = await H.open({ now: '2026-12-15T10:00:00.000Z', viewport: { width: 390, height: 844 } });
  try {
    const r = await app.run(async () => {
      isUnlocked = true; adminRole = 'owner';
      document.querySelector('#tabrow .tab-btn[data-tab="summary"]').click();
      summaryMode = 'weekly'; renderSummary();
      await ensureRecapPicks();
      recapPicksOpen = true; renderWeeklyRecap();
      const boxes = [...document.querySelectorAll('[data-recap-pick="community"]')];
      boxes.slice(0, 2).forEach((b) => { b.checked = true; });
      document.getElementById('recapPickCommunityNote').value = 'Tier A helping out';
      document.getElementById('recapPicksSave').click();
      await new Promise((res) => setTimeout(res, 50));
      const saved = window.__writes.filter((w) => w.id === 'moneypadel_recap_picks').map((w) => JSON.parse(w.doc.value)).at(-1)[recapWeek];
      const line = [...document.querySelectorAll('#weeklyRecap .recap-item')].map((e) => e.innerText.replace(/\s+/g, ' ').trim()).find((t) => /community work/i.test(t));
      return { boxes: boxes.length, saved: saved.community, chosen: boxes.slice(0, 2).map((b) => b.value), line,
        stillTicked: [...document.querySelectorAll('[data-recap-pick="community"]')].filter((b) => b.checked).length, text: recapText(recapData().recap) };
    });
    assert.ok(r.boxes >= 2);
    assert.deepStrictEqual(r.saved.matchIds, r.chosen);
    assert.strictEqual(r.saved.note, 'Tier A helping out');
    assert.ok(r.line && (r.line.match(/; /g) || []).length === 1 && /Tier A helping out/.test(r.line), r.line);
    assert.strictEqual(r.stillTicked, 2, 'the picker shows what is saved');
    assert.match(r.text, /🤝 Community work: .*; .*— Tier A helping out/);
  } finally { await app.close(); }
});

// ===================== HEAD TO HEAD: COMPACT, AND TAKEN AWAY =====================
// Shaun, 1 Nov: condense the meeting cards and drop the amendment line so a
// phone screenshot holds more, and export the whole head-to-head as text to
// paste or a picture to share.

const test = require('node:test');
const assert = require('node:assert');
const H = require('./helpers/uiHarness.js');

const maybe = H.available() ? test : test.skip;

maybe('one line per meeting, no amendment note, and the export says exactly what the screen lists', async () => {
  const app = await H.open({ viewport: { width: 390, height: 844 }, mobile: true });
  try {
    const r = await app.run(() => {
      // The pair who met most often, so there is plenty to list.
      const names = PLAYERS.map((p) => p.name);
      let best = null;
      names.forEach((a) => names.forEach((b) => { if (a < b) { const n = h2hOpponentMatches(a, b).length; if (!best || n > best.n) best = { a, b, n }; } }));
      isUnlocked = true;
      document.querySelector('#tabrow .tab-btn[data-tab="h2h"]').click();
      h2hPlayerA = best.a; h2hPlayerB = best.b; h2hMonth = 'all'; renderH2H();
      const view = document.getElementById('h2hView');
      const rows = [...view.querySelectorAll('.h2h-list')[0].querySelectorAll('.h2h-row')];
      const opp = h2hOpponentMatches(best.a, best.b).sort((x, y) => x.date < y.date ? 1 : -1);
      const team = h2hTeammateMatches(best.a, best.b).sort((x, y) => x.date < y.date ? 1 : -1);
      const pic = h2hExportView(opp, team, false);
      return {
        best, rows: rows.length, rowHeight: rows[0].getBoundingClientRect().height,
        amend: /To correct or remove this game/.test(view.textContent),
        buttons: [!!document.getElementById('h2hCopy'), !!document.getElementById('h2hPicture')],
        text: h2hExportText(opp, team, false),
        sheetRows: pic.rows.length, tones: pic.rows.map((x) => x.tone),
        tally: MatchOutcome.tally(opp, best.a),
        firstTeams: h2hOpponentRow(opp[0], best.a, best.b).teams,
      };
    });
    assert.ok(r.best.n >= 3);
    assert.strictEqual(r.rows, r.best.n, 'every meeting, one row each');
    assert.ok(r.rowHeight < 60, `a row is compact (${r.rowHeight}px)`);
    assert.strictEqual(r.amend, false, 'no amendment line, even for an Admin');
    assert.deepStrictEqual(r.buttons, [true, true]);
    assert.match(r.text, new RegExp(`As opponents: ${r.best.a} ${r.tally.wins} – ${r.tally.losses} ${r.best.b}`));
    assert.strictEqual(r.text.split('\n').filter((l) => / · (\w+ won|Drew) · /.test(l)).length, r.best.n, 'the text lists every meeting');
    assert.ok(r.text.includes(r.firstTeams));
    assert.strictEqual(r.sheetRows, r.best.n, 'and so does the picture');
    // Drawn as the screen is: each result in its colour (Shaun, 2 Nov).
    assert.ok(r.tones.every((t) => ['win', 'loss', 'draw'].includes(t)) && r.tones.includes('win') && r.tones.includes('loss'));
    assert.deepStrictEqual(app.pageErrors, []);
  } finally { await app.close(); }
});

maybe('the pictures are drawn in the app\'s look, sized to their rows: a pair and a player against everyone', async () => {
  const app = await H.open();
  try {
    const r = await app.run(async () => {
      const names = PLAYERS.map((p) => p.name);
      let best = null;
      names.forEach((a) => names.forEach((b) => { if (a < b) { const n = h2hOpponentMatches(a, b).length; if (!best || n > best.n) best = { a, b, n }; } }));
      h2hPlayerA = best.a; h2hPlayerB = best.b; h2hMonth = 'all';
      const opp = h2hOpponentMatches(best.a, best.b);
      const pair = CardPainter.headToHead(h2hExportView(opp, h2hTeammateMatches(best.a, best.b), false), {});
      h2hPlayerB = H2H_EVERYONE;
      const d = h2hEveryoneData();
      const all = CardPainter.headToHeadAll(h2hEveryoneView(d), {});
      const opponents = d.groups.reduce((n, g) => n + g.opponents.length, 0);
      return { n: best.n, pair: [pair.width, pair.height], all: [all.width, all.height], opponents };
    });
    assert.strictEqual(r.pair[0], 1080);
    assert.ok(r.pair[1] > 600 + r.n * 100, `tall enough for ${r.n} meetings (${r.pair[1]}px)`);
    assert.strictEqual(r.all[0], 1080);
    assert.ok(r.all[1] > 500 + r.opponents * 70, `tall enough for ${r.opponents} opponents (${r.all[1]}px)`);
    assert.deepStrictEqual(app.pageErrors, []);
  } finally { await app.close(); }
});

// Shaun, 10 Dec: "The output from the picture isn't of a high enough quality
// now to see the results. I also need a condensed version too with maybe the
// most recent 5 or 10 games included."
maybe('pictures: Latest 5 / 10 is one picture; Every game splits into pictures short enough to stay sharp, every game in them', async () => {
  const app = await H.open({ viewport: { width: 390, height: 844 }, mobile: true });
  try {
    const r = await app.run(async () => {
      const names = PLAYERS.map((p) => p.name);
      let best = null;
      names.forEach((a) => names.forEach((b) => { if (a < b) { const n = h2hOpponentMatches(a, b).length + h2hTeammateMatches(a, b).length; if (!best || n > best.n) best = { a, b, n }; } }));
      document.querySelector('#tabrow .tab-btn[data-tab="h2h"]').click();
      h2hPlayerA = best.a; h2hPlayerB = best.b; h2hMonth = 'all'; renderH2H();
      const opp = h2hOpponentMatches(best.a, best.b).sort((x, y) => x.date < y.date ? 1 : -1);
      const team = h2hTeammateMatches(best.a, best.b).sort((x, y) => x.date < y.date ? 1 : -1);
      const full = h2hExportView(opp, team, false);
      const size = (views) => views.map((v) => { const cv = CardPainter.headToHead(v, {}); return [cv.width, cv.height]; });
      const five = h2hPictureViews(full, '5'), ten = h2hPictureViews(full, '10'), all = h2hPictureViews(full, 'all');
      // The button shares what the choice says.
      let shared = null; const real = CardPainter.share;
      CardPainter.share = async (files) => { shared = files.length; return 'shared'; };
      const sel = document.getElementById('h2hPictureSize'); sel.value = 'all'; sel.dispatchEvent(new Event('change'));
      document.getElementById('h2hPicture').click();
      for (let k = 0; k < 400 && shared === null; k++) await new Promise((res) => setTimeout(res, 20));
      CardPainter.share = real;
      return { n: best.n, opp: opp.length, team: team.length, five: { n: five.length, rows: five[0].rows.length, note: five[0].note, score: !!five[0].score, team: five[0].teammates },
        ten: ten[0].rows.length, allRows: all.reduce((a, v) => a + v.rows.length + (v.teammates ? v.teammates.rows.length : 0), 0),
        pages: all.length, sizes: size(all), fiveSize: size(five)[0], scoreOnFirstOnly: all.map((v) => !!v.score), shared, opts: [...sel.options].map((o) => o.textContent) };
    });
    assert.deepStrictEqual(r.opts, ['Latest 5', 'Latest 10', 'Every game']);
    assert.strictEqual(r.five.n, 1);
    assert.strictEqual(r.five.rows, Math.min(5, r.opp));
    assert.ok(r.five.score, 'the scoreline over every meeting');
    if (r.opp > 5) assert.strictEqual(r.five.note, `Latest 5 of ${r.opp} meetings`);
    if (r.team) assert.deepStrictEqual(r.five.team.rows, [], 'teammates as a line, not rows');
    assert.strictEqual(r.ten, Math.min(10, r.opp));
    assert.ok(r.fiveSize[1] <= 1750, `Latest 5 is phone-shaped (${r.fiveSize})`);
    assert.strictEqual(r.allRows, r.opp + r.team, 'every game, none dropped');
    assert.ok(r.sizes.every(([w, h]) => w === 1080 && h <= 1750), `each picture short enough to stay sharp: ${JSON.stringify(r.sizes)}`);
    assert.deepStrictEqual(r.scoreOnFirstOnly, r.scoreOnFirstOnly.map((_, i) => i === 0));
    assert.strictEqual(r.shared, r.pages);
  } finally { await app.close(); }
});

// Shaun, 10 Dec: "shareable links ... alongside it a link which wraps and
// contains the results between those two players. The link could sit within
// mprstandings and have the player names in the url. So it's a live link."
maybe('a live link: ?h2h=A,B opens the standings on that pair; Copy link gives it; the picture goes with it', async () => {
  const pick = await (async () => {
    const app = await H.open({ viewport: { width: 390, height: 844 }, mobile: true });
    try {
      return await app.run(() => {
        const names = PLAYERS.map((p) => p.name); let best = null;
        names.forEach((a) => names.forEach((b) => { if (a < b) { const n = h2hOpponentMatches(a, b).length; if (!best || n > best.n) best = { a, b, n }; } }));
        h2hPlayerA = best.a; h2hPlayerB = best.b; h2hMonth = 'all';
        document.querySelector('#tabrow .tab-btn[data-tab="h2h"]').click(); renderH2H();
        return { ...best, link: h2hStandingsLink(best.a, best.b), button: !!document.getElementById('h2hLink'), spaced: h2hStandingsLink('Ant Slicer', 'Kaz') };
      });
    } finally { await app.close(); }
  })();
  assert.strictEqual(pick.link, `https://mpstandings.sgj.luxe/?h2h=${encodeURIComponent(pick.a)},${encodeURIComponent(pick.b)}`);
  assert.strictEqual(pick.spaced, 'https://mpstandings.sgj.luxe/?h2h=Ant+Slicer,Kaz', 'readable: spaces as +');
  assert.ok(pick.button, 'Copy link beside Share picture');

  const q = `h2h=${encodeURIComponent(pick.a.toLowerCase())},${encodeURIComponent(pick.b)}`;
  const app = await H.open({ viewport: { width: 390, height: 844 }, mobile: true, path: `index.html?standings&${q}` });
  try {
    await app.run(() => new Promise((res) => setTimeout(res, 400)));
    const r = await app.run(() => ({
      tab: activeTab, a: h2hPlayerA, b: h2hPlayerB,
      score: (document.querySelector('#h2hView') || {}).textContent.replace(/\s+/g, ' '),
      subnav: [...document.querySelectorAll('#sectionSubnav .mp-seg-item, #sectionSubnav button, #sectionSubnav a')].map((x) => x.textContent.trim()).filter(Boolean),
      admin: isUnlocked,
    }));
    assert.strictEqual(r.tab, 'h2h');
    assert.deepStrictEqual([r.a, r.b], [pick.a, pick.b], 'names matched whatever their case');
    assert.match(r.score, new RegExp(`${pick.n} meetings? as opponents`));
    assert.ok(r.subnav.includes('H2H'), `the standings offer it: ${r.subnav}`);
    assert.strictEqual(r.admin, false);
    assert.deepStrictEqual(app.pageErrors, []);
  } finally { await app.close(); }
});

// Shaun, 13 Dec: "Add the exclude player into this section as well"
maybe('Compare › Leave out: games with that player, or tier, on either side are left out of the head-to-head and its picture', async () => {
  const app = await H.open({ viewport: { width: 390, height: 844 }, mobile: true });
  try {
    const r = await app.run(() => {
      const names = PLAYERS.map((p) => p.name); let best = null;
      names.forEach((a) => names.forEach((b) => { if (a < b) { const n = h2hOpponentMatches(a, b).length; if (!best || n > best.n) best = { a, b, n }; } }));
      document.querySelector('#tabrow .tab-btn[data-tab="h2h"]').click();
      h2hPlayerA = best.a; h2hPlayerB = best.b; h2hMonth = 'all'; leaveOutOpen = true; renderH2H();
      // The player who appears most in their meetings.
      const counts = {};
      h2hOpponentMatches(best.a, best.b).forEach((m) => [...m.winners, ...m.losers].filter((n) => n !== best.a && n !== best.b).forEach((n) => { counts[n] = (counts[n] || 0) + 1; }));
      const other = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
      const without = h2hOpponentMatches(best.a, best.b).filter((m) => ![...m.winners, ...m.losers].includes(other)).length;
      document.getElementById('hxPlayer').value = other;
      document.getElementById('hxAdd').click();
      const text = document.getElementById('h2hView').textContent.replace(/\s+/g, ' ');
      const opp = h2hOpponentMatches(best.a, best.b).filter(h2hKept);
      const pic = h2hPictureViews(h2hExportView(opp, [], false), '5')[0];
      return { best, other, without, text, kept: opp.length, note: pic.note, title: h2hExportTitle(false), chip: !!document.querySelector('[data-hx-remove]') };
    });
    assert.strictEqual(r.kept, r.without);
    assert.match(r.text, new RegExp(`${r.without} meetings? as opponents`));
    assert.ok(r.chip);
    assert.match(r.note, new RegExp(`no games with ${r.other}`), 'the picture says so');
    assert.match(r.title, new RegExp(`no games with ${r.other}`), 'and the copied text');
  } finally { await app.close(); }
});

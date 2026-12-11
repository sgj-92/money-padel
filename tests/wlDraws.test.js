// ===================== WIN / LOSS: WIN % WITHOUT DRAWS =====================
// Shaun, 11 Dec: "On win %, add an option to show it only as wins and losses,
// ignoring draws."

const test = require('node:test');
const assert = require('node:assert');
const H = require('./helpers/uiHarness.js');

const maybe = H.available() ? test : test.skip;

maybe('Win %: "Wins & losses only" is W ÷ (W + L), sorts by it, says how many draws are not counted, and goes back', async () => {
  const app = await H.open({ now: '2026-12-11T10:00:00.000Z', mobile: true, viewport: { width: 390, height: 844 } });
  try {
    const r = await app.run(() => {
      document.querySelector('#tabrow .tab-btn[data-tab="wl"]').click();
      document.querySelector('#sortbar [data-sort="winpct"]').click();
      minGames = 0; includeIdle = true; render();
      const read = () => [...document.querySelectorAll('#list .row')].map((row) => ({
        name: row.querySelector('.nm').textContent, pct: parseFloat(row.querySelector('.pct').textContent), meta: row.querySelector('.meta').textContent,
        w: parseInt(row.querySelector('.rec .w').textContent, 10), l: parseInt(row.querySelector('.rec .l').textContent, 10),
        d: row.querySelector('.rec .d') ? parseInt(row.querySelector('.rec .d').textContent, 10) : 0 }));
      const before = read();
      const row = document.getElementById('wlDrawsRow');
      const shown = row && row.style.display !== 'none';
      row.querySelector('[data-wl-draws="out"]').click();
      const after = read();
      const dot = document.getElementById('openFiltersBtn').classList.contains('has-filters');
      row.querySelector('[data-wl-draws="in"]').click();
      return { before, after, shown, dot, back: read() };
    });
    assert.ok(r.shown, 'offered on Win / Loss');
    r.after.forEach((x) => {
      const want = x.w + x.l ? Math.round(1000 * x.w / (x.w + x.l)) / 10 : 0;
      assert.strictEqual(x.pct, want, `${x.name}: ${x.w}W ${x.l}L`);
      if (x.d) assert.match(x.meta, new RegExp(`${x.d}D not counted`));
    });
    const pcts = r.after.map((x) => x.pct);
    assert.deepStrictEqual(pcts, pcts.slice().sort((a, b) => b - a), 'sorted by the new figure');
    assert.ok(r.after.some((x) => x.d), 'the record has draws to leave out');
    assert.ok(r.dot, 'the filter button shows a filter is on');
    assert.deepStrictEqual(r.back, r.before, 'and back again');
  } finally { await app.close(); }
});

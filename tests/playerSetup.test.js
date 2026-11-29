// ===================== ADMIN › PLAYER SETUP =====================
// Shaun, 29 Nov: "As admin, I want to be able to see who's set up their
// profile and their times."

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const H = require('./helpers/uiHarness.js');

const maybe = H.available() ? test : test.skip;
const RULES = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8');

test('the rules: when a player was last in is read by Admins only, written by that player alone, two fields', () => {
  const b = RULES.slice(RULES.indexOf('match /playerSeen/{player}'), RULES.indexOf('// Messages (Shaun, 25 Nov'));
  assert.match(b, /allow read: if isAdmin\(\);/);
  assert.match(b, /allow write: if isAdmin\(\) \|\| \(isMe\(player\)\s*&& request\.resource\.data\.keys\(\)\.hasOnly\(\['firstAt', 'lastAt'\]\)\);/);
});

const KAZ = { accounts: { 'pkaz@players.sgj.luxe': { password: 'AAAABBBB', uid: 'uid-kaz' } }, signedIn: 'pkaz@players.sgj.luxe' };

maybe('a player opening the app is recorded as seen (once a day)', async () => {
  const app = await H.open({ now: '2026-11-29T10:00:00.000Z', path: 'index.html?club=padelchampionships', ...KAZ,
    documents: { playerAccounts: { 'uid-kaz': { player: 'Kaz' } }, playerLogins: { Kaz: { email: 'pkaz@players.sgj.luxe' } } } });
  try {
    const r = await app.run(async () => {
      await new Promise((res) => setTimeout(res, 400));
      const w = window.__writes.filter((x) => x.collection === 'playerSeen');
      await notePlayerSeen();
      return { w, again: window.__writes.filter((x) => x.collection === 'playerSeen').length };
    });
    assert.strictEqual(r.w.length, 1);
    assert.strictEqual(r.w[0].id, 'Kaz');
    assert.deepStrictEqual(Object.keys(r.w[0].doc).sort(), ['firstAt', 'lastAt']);
    assert.strictEqual(r.again, 1, 'not written again the same day');
  } finally { await app.close(); }
});

maybe('Admin › Player setup: counts, each player\'s sign-in, hours in words and phones; filters; Set hours opens their times', async () => {
  const app = await H.open({ now: '2026-11-29T10:00:00.000Z', path: 'index.html?club=padelchampionships', mobile: true, documents: {
    playerSeen: { Kaz: { firstAt: '2026-11-20T10:00:00.000Z', lastAt: '2026-11-27T10:00:00.000Z' } },
    playerCodes: { Kaz: { code: 'AAAABBBB' }, Len: { code: 'CCCCDDDD' }, Osh: { code: 'EEEEFFFF' } },
    playerLogins: { Kaz: { email: 'k@x' }, Len: { email: 'l@x' }, Osh: { email: 'o@x', own: true } },
    pushSubscriptions: { s1: { player: 'Kaz' }, s2: { player: 'Kaz' } },
    availability: { Kaz: { weekly: { mon: [18, 19, 20], thu: [18, 19, 20] }, by: 'Kaz', updatedAt: '2026-11-21T10:00:00.000Z' } },
  } });
  try {
    const r = await app.run(async () => {
      const wait = (ms) => new Promise((res) => setTimeout(res, ms));
      signedInAdmin = { name: 'Shaun', role: 'owner' }; isUnlocked = true;
      availabilityState = { Kaz: { weekly: { mon: [18, 19, 20], thu: [18, 19, 20] }, by: 'Kaz' } };
      adminOpenSections.playersetup = true;
      document.querySelector('#tabrow .tab-btn[data-tab="manage"]').click(); await wait(200); if(!document.querySelector('[data-acc="playersetup"] .admin-acc-body')) document.querySelector('[data-acc-toggle="playersetup"]').click(); await wait(400);
      const box = () => document.querySelector('[data-acc="playersetup"] .admin-acc-body');
      const row = (n) => { const e = box().querySelector(`[data-ps-player="${n}"]`); return e ? [...e.querySelectorAll('.ps-name, .ps-badge, .ps-fact-label, .ps-fact-detail')].map((x) => x.textContent.trim()).join(' ') : null; };
      const out = { stats: [...box().querySelectorAll('.ps-stat')].map((s) => s.textContent.replace(/\s+/g, ' ').trim()), kaz: row('Kaz'), len: row('Len'), osh: row('Osh') };
      box().querySelector('[data-ps-filter="notin"]').click(); await wait(50);
      out.notin = [...box().querySelectorAll('[data-ps-player]')].map((e) => e.dataset.psPlayer);
      box().querySelector('[data-ps-times]').click(); await wait(100);
      out.sheet = !!document.querySelector('.shell-more-sheet.show, .overlay.show');
      return out;
    });
    assert.match(r.kaz, /Kaz All set Signed in last seen 2 days ago Hours Mon, Thu 6–9pm Notifications 2 phones/);
    assert.match(r.len, /Len Not started Signed in has a code, not used yet Hours not set Notifications off/);
    assert.match(r.osh, /Osh 1 of 3 Signed in/, 'chose their own code: plainly signed in');
    assert.ok(r.stats[0].startsWith('2') || r.stats[0].startsWith('3'), r.stats[0]);
    assert.ok(r.notin.includes('Len') && !r.notin.includes('Kaz') && !r.notin.includes('Osh'));
    assert.ok(r.sheet, 'their hours open');
    assert.deepStrictEqual(app.pageErrors, []);
  } finally { await app.close(); }
});

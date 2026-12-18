// ===================== WHO WILL WIN? POLLS ON UPCOMING GAMES =====================
// Shaun, 18 Dec: "the ability to create an anonymous poll for ongoing/upcoming
// games as to who the wider group thinks will win the game. This would then
// link to the actual result so we can see who everyone thought would win."
// Decided: an Admin opens each poll; the four don't vote; Admins can see
// votes, other players can't; an Admin decides when the totals are shown;
// Money Padel votes as the "Who are you?" player.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const H = require('./helpers/uiHarness.js');

const maybe = H.available() ? test : test.skip;
const RULES = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8');
const NOW = '2026-09-21T10:00:00.000Z';

test('the rules: polls are read by anyone and written by Admins; a vote is private to Admins and its voter, only while open, never by the four', () => {
  const polls = RULES.slice(RULES.indexOf('match /gamePolls/{id}'), RULES.indexOf('match /gamePollVotes/{id}'));
  assert.match(polls, /allow read: if true;/);
  assert.match(polls, /allow write: if isAdmin\(\);/);
  const votes = RULES.slice(RULES.indexOf('match /gamePollVotes/{id}'), RULES.indexOf('match /gamePollVotes/{id}') + 1400);
  assert.match(votes, /allow read: if isAdmin\(\) \|\| isMe\(resource\.data\.voter\);/);
  assert.match(votes, /data\.open == true/);
  assert.match(votes, /!\(request\.resource\.data\.voter in get\(.*\)\.data\.players\)/);
  assert.match(votes, /request\.resource\.data\.pick in \[0, 1\]/);
  assert.match(votes, /isMe\(request\.resource\.data\.voter\)\s*\|\| !exists\(\/databases\/\$\(database\)\/documents\/playerLogins/, 'a player with a code votes only as themselves');
  assert.match(votes, /allow delete: if isAdmin\(\);/);
});

maybe('an Admin opens a poll; another player votes; the four cannot; totals only once shown; the result says what the group thought', async () => {
  const app = await H.open({ now: NOW, viewport: { width: 390, height: 844 } });
  try {
    const r = await app.run(async () => {
      const wait = (ms) => new Promise((res) => setTimeout(res, ms));
      const out = {};
      const four = ['Shaun', 'Max', 'KC', 'Tom'];
      gameRequestsState = [FixtureFlow.createAgreed({ id: 'fx-poll', players: four, by: 'Shaun', at: '2026-09-20T09:00:00.000Z', preferredDate: '2026-09-25', courtBookingMade: true })];
      const voter = PLAYERS.map((p) => p.name).find((n) => !four.includes(n));
      // Admin opens it.
      isUnlocked = true; adminRole = 'owner';
      await ensureGamePolls();
      openGameSheet('fx-poll'); await wait(30);
      const sheet = () => document.getElementById('gameSheet');
      out.adminNoPoll = !!sheet().querySelector('.gpoll-open');
      sheet().querySelector('.gpoll-open').click(); await wait(60);
      out.pollDoc = window.__writes.filter((w) => w.collection === 'gamePolls').map((w) => w.doc).at(-1);
      // A player not in the game votes (Money Padel: as Who are you?).
      isUnlocked = false; setCurrentViewer(voter); renderGameSheet(false); await wait(10);
      out.choices = [...sheet().querySelectorAll('[data-gpoll-pick]')].map((b) => b.textContent.trim());
      out.hiddenBefore = /totals are hidden/.test(sheet().querySelector('.gpoll').textContent);
      sheet().querySelector('[data-gpoll-pick="1"]').click(); await wait(60);
      out.vote = window.__writes.filter((w) => w.collection === 'gamePollVotes').map((w) => ({ id: w.id, doc: w.doc })).at(-1);
      out.myPick = sheet().querySelector('.gpoll-choice.is-on') && sheet().querySelector('.gpoll-choice.is-on').textContent.trim();
      out.noVotersShown = !sheet().querySelector('.gpoll-votes');
      out.tag = (() => { goToSection('play'); document.querySelector('#tabrow .tab-btn[data-tab="upcoming"]').click(); return !!document.querySelector('#upcomingView .fx-tag-poll'); })();
      // One of the four: no vote.
      setCurrentViewer('Max'); renderGameSheet(false); await wait(10);
      out.fourCant = !sheet().querySelector('[data-gpoll-pick]') && /rest of the group votes/.test(sheet().querySelector('.gpoll').textContent);
      // Admin sees the vote and shows the totals.
      isUnlocked = true; renderGameSheet(false); await wait(60);
      out.adminVotes = [...sheet().querySelectorAll('.gpoll-vote')].map((v) => v.textContent.replace(/\s+/g, ' ').trim());
      sheet().querySelector('.gpoll-toggle-shown').checked = true;
      sheet().querySelector('.gpoll-toggle-shown').dispatchEvent(new Event('change')); await wait(60);
      out.shownDoc = window.__writes.filter((w) => w.collection === 'gamePolls').map((w) => w.doc).at(-1);
      isUnlocked = false; setCurrentViewer(voter); renderGameSheet(false); await wait(10);
      out.playerTotals = sheet().querySelector('.gpoll-bar') && sheet().querySelector('.gpoll-bar').dataset.total;
      sheet().classList.remove('show');

      // The result: a poll on a game already played, linked to it.
      const m = matchesIncludingDraws().find((x) => !x.isDraw && x.winners.length === 2);
      gamePollsState['fx-old'] = { fixtureId: 'fx-old', sides: [m.losers.slice(), m.winners.slice()], players: m.losers.concat(m.winners), open: false, shown: true,
        tally: { a: 5, b: 2 }, createdAt: `${m.date}T08:00:00.000Z`, matchId: null };
      openMatchScorecard(m.id); await wait(60);
      out.result = document.querySelector('#matchScorecardModal .msc-poll').textContent.replace(/\s+/g, ' ').trim();
      gamePollsState['fx-old'].shown = false; openMatchScorecard(m.id); await wait(30);
      out.resultHidden = document.querySelector('#matchScorecardModal .msc-poll').textContent.replace(/\s+/g, ' ').trim();
      return { ...out, voter, winners: m.winners.join(' & ') };
    });
    assert.ok(r.adminNoPoll, 'an Admin is offered Open a poll');
    assert.deepStrictEqual(r.pollDoc.sides, [['Shaun', 'Max'], ['KC', 'Tom']]);
    assert.strictEqual(r.pollDoc.open, true);
    assert.strictEqual(r.pollDoc.shown, false, 'totals start hidden');
    assert.deepStrictEqual(r.choices, ['Shaun & Max', 'KC & Tom']);
    assert.ok(r.hiddenBefore);
    assert.deepStrictEqual(r.vote, { id: `fx-poll__${r.voter}`, doc: { poll: 'fx-poll', voter: r.voter, pick: 1, at: r.vote.doc.at } });
    assert.strictEqual(r.myPick, 'KC & Tom', 'the voter sees their own pick');
    assert.ok(r.noVotersShown, 'a player never sees who voted');
    assert.ok(r.tag, 'Upcoming says a poll is open');
    assert.ok(r.fourCant, 'the four do not vote');
    assert.ok(r.adminVotes.some((t) => t.includes(r.voter) && t.includes('KC & Tom')), r.adminVotes.join(' | '));
    assert.strictEqual(r.shownDoc.shown, true);
    assert.deepStrictEqual(r.shownDoc.tally, { a: 0, b: 1 });
    assert.strictEqual(r.playerTotals, '1', 'once shown, players see the totals');
    assert.match(r.result, /The group’s call/);
    assert.match(r.result, new RegExp(`Against the group: only 2 of 7 picked ${r.winners}`));
    assert.match(r.resultHidden, /haven’t been shown yet/);
    assert.deepStrictEqual(app.pageErrors, []);
  } finally { await app.close(); }
});

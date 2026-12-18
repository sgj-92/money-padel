// ===================== WHO WILL WIN? A POLL ON AN UPCOMING GAME =====================
// Shaun, 18 Dec: "the ability to create an anonymous poll for ongoing/upcoming
// games as to who the wider group thinks will win the game. This would then
// link to the actual result so we can see who everyone thought would win."
// Decided (AskUserQuestion): an Admin opens a poll per game; the four in the
// game don't vote, the rest of the group does, one vote each; other players
// never see who voted for whom, Admins can; an Admin decides when the totals
// are shown. Money Padel has no player codes, so a vote there is cast as the
// "Who are you?" player (not verified; Admins see and can remove any vote);
// at Padel Championships a player with a code votes signed in as themselves.
//
//   gamePolls/{fixtureId}               { fixtureId, sides[2][], players[], date,
//                                         open, shown, tally{a,b}, tallyAt,
//                                         matchId, createdBy, createdAt }
//   gamePollVotes/{fixtureId}__{voter}  { poll, voter, pick (0|1), at }
//
// Anyone reads a poll; only Admins write one (firestore.rules). A vote is
// read by Admins and its own voter only, so players see the split only as
// the totals an Admin's app writes into the poll (and only once shown).
// The result is the first approved game on or after the poll was opened with
// the same four (the submitted fixture's id first).
//
// This is the group's own opinion, not one of the app's predictions (those
// stay Admin-only, permissions.js); its totals are shown only when an Admin
// chooses. Declarations only.

const gamePollsState = {};      // fixtureId -> poll
let gamePollsLoaded = null;
const gamePollVotes = {};       // fixtureId -> [{ voter, pick, at }] (Admins only)
let gamePollMessage = '';
const GAME_POLL_MINE_KEY = 'gamePollMine';

const gamePollVoteId = (poll, voter) => `${poll}__${voter}`.replace(/\//g, '_');
function gamePollAdmin(){ return !!isUnlocked; }

// Who is voting: a signed-in player, else the "Who are you?" choice.
function gamePollVoter(){
  const verified = typeof verifiedPlayerName === 'function' ? verifiedPlayerName() : null;
  if(verified) return verified;
  const v = typeof getCurrentViewer === 'function' ? getCurrentViewer() : null;
  return v ? v.name : null;
}

// This phone's own votes, so a voter sees their choice (they can't read it back).
function gamePollMine(){
  try { return JSON.parse(localStorage.getItem(GAME_POLL_MINE_KEY) || '{}') || {}; } catch(e){ return {}; }
}
function setGamePollMine(id, voter, pick){
  const all = gamePollMine();
  all[id] = { voter, pick };
  try { localStorage.setItem(GAME_POLL_MINE_KEY, JSON.stringify(all)); } catch(e){ /* not kept: fine */ }
}
function myGamePollPick(id){
  const mine = gamePollMine()[id], voter = gamePollVoter();
  if(gamePollAdmin() && gamePollVotes[id]){
    const v = gamePollVotes[id].find(x => x.voter === voter);
    if(v) return v.pick;
  }
  return mine && mine.voter === voter ? mine.pick : null;
}

// ---- Loading ------------------------------------------------------------------------
function ensureGamePolls(force){
  if(gamePollsLoaded && !force) return gamePollsLoaded;
  gamePollsLoaded = (async () => {
    try {
      const snap = await db.collection('gamePolls').get();
      Object.keys(gamePollsState).forEach(k => delete gamePollsState[k]);
      snap.docs.forEach(d => { gamePollsState[d.id] = d.data(); });
    } catch(e){ /* none readable */ }
    if(gamePollAdmin()) await gamePollAdminSweep();
    gamePollRedraw();
  })();
  return gamePollsLoaded;
}
async function loadGamePollVotes(id){
  if(!gamePollAdmin()) return [];
  try {
    const snap = await db.collection('gamePollVotes').where('poll', '==', id).get();
    gamePollVotes[id] = snap.docs.map(d => d.data()).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  } catch(e){ gamePollVotes[id] = gamePollVotes[id] || []; }
  return gamePollVotes[id];
}
function gamePollRedraw(){
  const sheet = document.getElementById('gameSheet');
  if(sheet && sheet.classList.contains('show') && typeof renderGameSheet === 'function') renderGameSheet(false);
  const msc = document.querySelector('#matchScorecardModal .msc-poll');
  if(msc) mountGamePollResult(document.getElementById('matchScorecardModal'), msc.dataset.matchId);
  if(typeof activeTab !== 'undefined' && activeTab === 'upcoming' && typeof renderActiveTab === 'function') renderActiveTab();
}

// ---- The result ---------------------------------------------------------------------
const gpKey = (n) => String(typeof playerIdFor === 'function' ? playerIdFor(n) : n).toLowerCase();
const gpSame = (a, b) => a.length === b.length && a.map(gpKey).sort().join('|') === b.map(gpKey).sort().join('|');

function gamePollMatch(poll){
  if(!poll) return null;
  const all = typeof matchesIncludingDraws === 'function' ? matchesIncludingDraws() : getAllApprovedMatches();
  if(poll.matchId){ const m = all.find(x => x.id === poll.matchId); if(m) return m; }
  const from = String(poll.createdAt || '').slice(0, 10);
  const four = poll.players || [];
  const hits = all.filter(m => m.date >= from && gpSame((m.winners || []).concat(m.losers || []), four));
  const byFixture = hits.find(m => m.fixtureId === poll.fixtureId);
  return byFixture || hits.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))[0] || null;
}

// Which side won, as the poll named them: 0, 1, 'draw', or 'changed' when the
// game was played in other pairs.
function gamePollOutcome(poll, m){
  if(!m) return null;
  const [a, b] = poll.sides;
  const sideOf = (team) => gpSame(team, a) ? 0 : gpSame(team, b) ? 1 : null;
  const w = sideOf(m.winners || []), l = sideOf(m.losers || []);
  if(w === null || l === null) return 'changed';
  return m.isDraw ? 'draw' : w;
}

function gamePollTally(votes){
  const t = { a: 0, b: 0 };
  (votes || []).forEach(v => { if(v.pick === 0) t.a++; else if(v.pick === 1) t.b++; });
  return t;
}

// An Admin's app keeps the published totals current and closes a poll once
// its game has a result.
async function gamePollAdminSweep(){
  for(const id of Object.keys(gamePollsState)){
    const poll = gamePollsState[id];
    const votes = await loadGamePollVotes(id);
    const tally = gamePollTally(votes);
    const m = gamePollMatch(poll);
    const patch = {};
    if(!poll.tally || poll.tally.a !== tally.a || poll.tally.b !== tally.b){ patch.tally = tally; patch.tallyAt = new Date().toISOString(); }
    if(m && poll.matchId !== m.id) patch.matchId = m.id;
    if(m && poll.open){ patch.open = false; patch.closedAt = new Date().toISOString(); }
    if(Object.keys(patch).length){
      try { await db.collection('gamePolls').doc(id).set({ ...poll, ...patch }); gamePollsState[id] = { ...poll, ...patch }; } catch(e){ /* next time */ }
    }
  }
}

// ---- Writing ------------------------------------------------------------------------
async function openGamePoll(req){
  if(!gamePollAdmin()) return { ok: false, message: 'Only an Admin can open a poll.' };
  const sides = requestTeams(req);
  if(sides[0].length !== sides[1].length || !sides[0].length) return { ok: false, message: 'Both sides need their players first.' };
  const poll = { fixtureId: req.id, sides, players: sides[0].concat(sides[1]), date: req.preferredDate || null,
    open: true, shown: false, tally: { a: 0, b: 0 }, tallyAt: new Date().toISOString(), matchId: null,
    createdBy: typeof fixtureAdminName === 'function' ? fixtureAdminName() : 'Admin', createdAt: new Date().toISOString() };
  try { await db.collection('gamePolls').doc(req.id).set(poll); }
  catch(e){ return { ok: false, message: 'Couldn’t open the poll. Publish the latest database rules, then try again.' }; }
  gamePollsState[req.id] = poll;
  gamePollVotes[req.id] = [];
  return { ok: true };
}

async function updateGamePoll(id, patch){
  const poll = gamePollsState[id];
  if(!poll || !gamePollAdmin()) return { ok: false, message: 'Only an Admin can change a poll.' };
  let next = { ...poll, ...patch };
  if('shown' in patch || 'open' in patch){ const votes = await loadGamePollVotes(id); next = { ...next, tally: gamePollTally(votes), tallyAt: new Date().toISOString() }; }
  try { await db.collection('gamePolls').doc(id).set(next); }
  catch(e){ return { ok: false, message: 'Couldn’t save the poll. Try again.' }; }
  gamePollsState[id] = next;
  return { ok: true };
}

async function deleteGamePoll(id){
  if(!gamePollAdmin()) return { ok: false };
  const votes = await loadGamePollVotes(id);
  try {
    for(const v of votes) await db.collection('gamePollVotes').doc(gamePollVoteId(id, v.voter)).delete();
    await db.collection('gamePolls').doc(id).delete();
  } catch(e){ return { ok: false, message: 'Couldn’t remove the poll. Try again.' }; }
  delete gamePollsState[id]; delete gamePollVotes[id];
  return { ok: true };
}

async function removeGamePollVote(id, voter){
  if(!gamePollAdmin()) return { ok: false };
  try { await db.collection('gamePollVotes').doc(gamePollVoteId(id, voter)).delete(); }
  catch(e){ return { ok: false, message: 'Couldn’t remove the vote.' }; }
  gamePollVotes[id] = (gamePollVotes[id] || []).filter(v => v.voter !== voter);
  return updateGamePoll(id, {});
}

// Why this reader can't vote, or null when they can.
function gamePollCantVote(poll){
  if(!poll.open) return 'Voting has closed.';
  if(gamePollMatch(poll)) return 'The result is in: voting has closed.';
  const voter = gamePollVoter();
  if(!voter) return 'Choose who you are (Me) to vote.';
  if((poll.players || []).some(n => gpKey(n) === gpKey(voter))) return 'You’re in this game: the rest of the group votes.';
  return null;
}

async function castGamePollVote(id, pick){
  const poll = gamePollsState[id];
  if(!poll) return { ok: false, message: 'This poll has gone.' };
  const why = gamePollCantVote(poll);
  if(why) return { ok: false, message: why };
  const voter = gamePollVoter();
  const doc = { poll: id, voter, pick, at: new Date().toISOString() };
  try { await db.collection('gamePollVotes').doc(gamePollVoteId(id, voter)).set(doc); }
  catch(e){ return { ok: false, message: 'Couldn’t save your vote. Try again.' }; }
  setGamePollMine(id, voter, pick);
  if(gamePollAdmin()){
    gamePollVotes[id] = (gamePollVotes[id] || []).filter(v => v.voter !== voter).concat([doc]);
    await updateGamePoll(id, {});
  } else delete gamePollVotes[id];   // an Admin on this phone later reads them afresh
  return { ok: true };
}

// ---- Drawing --------------------------------------------------------------------------
const GAME_POLL_ICON = '🗳';

function gamePollBarHtml(poll, tally, highlight){
  const t = tally || { a: 0, b: 0 }, total = t.a + t.b;
  const pct = (n) => total ? Math.round(100 * n / total) : 0;
  const side = (i) => escapeHtml(poll.sides[i].join(' & '));
  return `<div class="gpoll-bar" data-total="${total}">
    <div class="gpoll-bar-row${highlight === 0 ? ' is-won' : ''}"><span class="gpoll-side">${side(0)}</span><span class="gpoll-n">${t.a}${total ? ` · ${pct(t.a)}%` : ''}</span></div>
    <div class="gpoll-track"><span style="width:${total ? pct(t.a) : 50}%"></span></div>
    <div class="gpoll-bar-row${highlight === 1 ? ' is-won' : ''}"><span class="gpoll-side">${side(1)}</span><span class="gpoll-n">${t.b}${total ? ` · ${pct(t.b)}%` : ''}</span></div>
    <div class="gpoll-total">${total} vote${total === 1 ? '' : 's'}</div>
  </div>`;
}

// "Poll open" on a fixture card.
function gamePollTagHtml(req){
  ensureGamePolls();
  const poll = gamePollsState[req.id];
  return poll && poll.open ? `<span class="fx-tag fx-tag-poll">${GAME_POLL_ICON} Poll open</span>` : '';
}

// The poll in the game sheet: vote, totals when shown, and an Admin's controls.
function gamePollSectionHtml(req){
  ensureGamePolls();
  const poll = gamePollsState[req.id];
  const admin = gamePollAdmin();
  const msg = gamePollMessage ? `<div class="section-sub gpoll-msg" role="status">${escapeHtml(gamePollMessage)}</div>` : '';
  if(!poll){
    if(!admin) return '';
    const sides = requestTeams(req);
    const ready = sides[0].length && sides[0].length === sides[1].length;
    return `<div class="gpoll" data-poll="${escapeHtml(req.id)}"><div class="gpoll-head">${GAME_POLL_ICON} Who will win?</div>
      <div class="section-sub">Open a poll for the rest of the group to call this game.</div>
      <button type="button" class="preset-btn gpoll-open"${ready ? '' : ' disabled'}>Open a poll</button>${ready ? '' : '<div class="section-sub">Both sides need their players first.</div>'}${msg}</div>`;
  }
  const mine = myGamePollPick(req.id);
  const why = gamePollCantVote(poll);
  const showTotals = poll.shown || admin;
  const changed = !gpSame(requestTeams(req)[0], poll.sides[0]) && !gpSame(requestTeams(req)[0], poll.sides[1]);
  let html = `<div class="gpoll" data-poll="${escapeHtml(req.id)}"><div class="gpoll-head">${GAME_POLL_ICON} Who will win? <span class="gpoll-state">${poll.open ? 'Voting open' : 'Voting closed'}</span></div>`;
  if(!why){
    html += `<div class="gpoll-choices" role="group" aria-label="Who will win?">${[0, 1].map(i => `<button type="button" class="gpoll-choice${mine === i ? ' is-on' : ''}" data-gpoll-pick="${i}" aria-pressed="${mine === i}">${escapeHtml(poll.sides[i].join(' & '))}</button>`).join('')}</div>
      <div class="section-sub gpoll-note">${mine === null ? 'Tap who you think will win.' : 'Your vote is in — tap the other side to change it.'} Other players can’t see who you voted for; Admins can.</div>`;
  } else {
    html += `<div class="section-sub gpoll-note">${escapeHtml(why)}${mine !== null ? ` You picked ${escapeHtml(poll.sides[mine].join(' & '))}.` : ''}</div>`;
  }
  if(showTotals) html += (admin && !poll.shown ? '<div class="section-sub gpoll-note">Only Admins see these totals until you show them.</div>' : '') + gamePollBarHtml(poll, poll.tally);
  else html += `<div class="section-sub gpoll-note">The totals are hidden until an Admin shows them.</div>`;
  if(admin){
    const votes = gamePollVotes[req.id];
    html += `<div class="gpoll-admin">
      <label class="gpoll-switch"><input type="checkbox" class="gpoll-toggle-open"${poll.open ? ' checked' : ''}> Voting open</label>
      <label class="gpoll-switch"><input type="checkbox" class="gpoll-toggle-shown"${poll.shown ? ' checked' : ''}> Show the totals to everyone</label>
      ${changed ? '<div class="section-sub gpoll-warn">The sides have changed since the poll opened. Remove it and open a new one to poll the new sides.</div>' : ''}
      <div class="gpoll-votes-head">Votes (Admins only)</div>
      ${!votes ? '<div class="section-sub">Loading…</div>' : votes.length ? `<div class="gpoll-votes">${votes.map(v => `<div class="gpoll-vote" data-voter="${escapeHtml(v.voter)}"><span>${escapeHtml(v.voter)}</span><span class="gpoll-vote-pick">${escapeHtml(poll.sides[v.pick] ? poll.sides[v.pick].join(' & ') : '?')}</span><button type="button" class="gx-chip-x gpoll-vote-x" data-gpoll-remove="${escapeHtml(v.voter)}" aria-label="Remove ${escapeHtml(v.voter)}’s vote">×</button></div>`).join('')}</div>` : '<div class="section-sub">No votes yet.</div>'}
      <button type="button" class="preset-btn gpoll-delete">Remove this poll</button>
    </div>`;
  }
  return html + msg + `</div>`;
}

function wireGamePoll(root, req){
  const sec = root.querySelector('.gpoll');
  if(!sec) return;
  const id = req.id;
  const redraw = () => renderGameSheet(false);
  const run = async (btn, fn) => { if(btn) btn.disabled = true; const r = await fn(); gamePollMessage = r && !r.ok ? (r.message || 'That didn’t work.') : ''; redraw(); };
  const open = sec.querySelector('.gpoll-open');
  if(open) open.onclick = () => run(open, () => openGamePoll(req));
  sec.querySelectorAll('[data-gpoll-pick]').forEach(b => { b.onclick = () => run(b, () => castGamePollVote(id, Number(b.dataset.gpollPick))); });
  const tOpen = sec.querySelector('.gpoll-toggle-open');
  if(tOpen) tOpen.onchange = () => run(null, () => updateGamePoll(id, { open: tOpen.checked }));
  const tShown = sec.querySelector('.gpoll-toggle-shown');
  if(tShown) tShown.onchange = () => run(null, () => updateGamePoll(id, { shown: tShown.checked }));
  sec.querySelectorAll('[data-gpoll-remove]').forEach(b => { b.onclick = () => run(b, () => removeGamePollVote(id, b.dataset.gpollRemove)); });
  const del = sec.querySelector('.gpoll-delete');
  if(del) del.onclick = () => {
    if(del.dataset.armed !== '1'){ del.dataset.armed = '1'; del.textContent = 'Tap again to remove the poll and its votes'; return; }
    run(del, () => deleteGamePoll(id));
  };
  if(gamePollAdmin() && gamePollsState[id] && !gamePollVotes[id]) loadGamePollVotes(id).then(redraw);
}

// ---- On the result: what the group thought --------------------------------------------
function gamePollForMatch(matchId){
  ensureGamePolls();
  return Object.values(gamePollsState).find(p => { const m = gamePollMatch(p); return m && m.id === matchId; }) || null;
}

function gamePollResultHtml(matchId){
  const poll = gamePollForMatch(matchId);
  if(!poll) return '';
  const admin = gamePollAdmin();
  if(!poll.shown && !admin) return `<div class="gpoll gpoll-result"><div class="gpoll-head">${GAME_POLL_ICON} The group’s call</div><div class="section-sub">There was a poll on this game; its totals haven’t been shown yet.</div></div>`;
  const m = gamePollMatch(poll);
  const out = gamePollOutcome(poll, m);
  const t = poll.tally || { a: 0, b: 0 }, total = t.a + t.b;
  const fav = t.a === t.b ? null : (t.a > t.b ? 0 : 1);
  let verdict = '';
  if(!total) verdict = 'Nobody voted.';
  else if(out === 'changed') verdict = 'The game was played in different pairs from the poll.';
  else if(out === 'draw') verdict = `It finished level${fav === null ? ', as the group was split.' : ` — ${t[fav ? 'b' : 'a']} of ${total} had picked ${poll.sides[fav].join(' & ')}.`}`;
  else if(fav === null) verdict = `The group was split ${t.a}–${t.b}; ${poll.sides[out].join(' & ')} won.`;
  else verdict = fav === out
    ? `The group called it: ${t[out ? 'b' : 'a']} of ${total} picked ${poll.sides[out].join(' & ')}.`
    : `Against the group: only ${t[out ? 'b' : 'a']} of ${total} picked ${poll.sides[out].join(' & ')}.`;
  return `<div class="gpoll gpoll-result"><div class="gpoll-head">${GAME_POLL_ICON} The group’s call</div>
    ${admin && !poll.shown ? '<div class="section-sub gpoll-note">Only Admins see this until the totals are shown.</div>' : ''}
    ${gamePollBarHtml(poll, t, typeof out === 'number' ? out : null)}
    <div class="gpoll-verdict">${escapeHtml(verdict)}</div></div>`;
}

function mountGamePollResult(root, matchId){
  const host = root && root.querySelector('.msc-poll');
  if(!host) return;
  host.dataset.matchId = matchId;
  host.innerHTML = gamePollResultHtml(matchId);
}

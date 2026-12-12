// ===================== ADMIN: START A NEW SEASON =====================
// Shaun, 12 Dec 2026: "We are preparing for a fresh start in Money Padel where
// we will freeze the data and start everything fresh. So all the players tiers
// ranking points will reset back to their baseline". Decided: from 1 Jan 2027;
// each player restarts at the seed of the tier they hold at the end of 2026
// (C 1100, B 1400, A 1700, S 2000) and moves like a new player again.
//
// One SEASON_RESET event per player, dated the season's first day, recorded
// through the same replay-forward path as every other club decision. It can
// be previewed now but recorded only from the day itself: the engine applies
// a future-dated event at the end of the replay, so recorded early it would
// show everyone at their seed in December. Recorded any time from the day,
// it is exact: every approval replays the whole record in date order, so a
// 2027 game approved first is replayed after it, a 2026 result approved
// later lands before it, and the reset works its numbers out from the tier on
// the day (ratingEngine.js) -- a late promotion never leaves it stale.
// Declarations only.

let seasonStartPlan = null;      // the planned change, once previewed
let seasonStartBusy = false;
let seasonStartMessage = '';

// The season whose start is next to record: the first with a reset date
// some player who was in the club before it has not been given.
function seasonStartTarget(stored){
  const starts = typeof Season !== 'undefined' ? Season.resets() : [];
  const journey = (stored && stored.journey) || [];
  for(const date of starts){
    const missing = seasonStartMissing(journey, date);
    if(missing.length) return { date, missing, done: seasonStartDone(journey, date) };
  }
  return starts.length ? { date: starts[starts.length - 1], missing: [], done: seasonStartDone(journey, starts[starts.length - 1]) } : null;
}
function seasonStartToday(){ return typeof localIsoToday === 'function' ? localIsoToday() : new Date().toISOString().slice(0, 10); }
function seasonStartDone(journey, date){
  return journey.filter(e => e.eventType === 'SEASON_RESET' && e.effectiveDate === date).length;
}
// Everyone initialised before the season's first day without its reset.
function seasonStartMissing(journey, date){
  const reset = new Set(journey.filter(e => e.eventType === 'SEASON_RESET' && e.effectiveDate === date).map(e => e.playerId));
  return [...new Set(journey.filter(e => e.eventType === 'PLAYER_INITIALISED' && (!e.effectiveDate || e.effectiveDate < date)).map(e => e.playerId))]
    .filter(id => !reset.has(id)).sort();
}

function seasonStartEvents(target){
  const at = new Date().toISOString();
  const by = typeof reviewActor === 'function' ? reviewActor() : 'Admin';
  return target.missing.map(playerId => ({
    playerId, eventType: 'SEASON_RESET', effectiveDate: target.date,
    decisionType: 'SEASON_START', reasonCode: `SEASON_${target.date.slice(0, 4)}`,
    notes: `New season from ${target.date}: restart at the tier's seed, as a new player.`,
    createdBy: by, recordedAt: at, source: 'Start a new season',
  }));
}

// The preview: who restarts where, read from the planned replay.
function seasonStartRows(plan, date){
  const toDisplay = (V3_STATE && V3_STATE.alias && V3_STATE.alias.toDisplay) || {};
  return ((plan && plan.replay && plan.replay.journey) || [])
    .filter(e => e.eventType === 'SEASON_RESET' && e.effectiveDate === date)
    .map(e => ({ name: toDisplay[e.playerId] || e.playerId, tier: e.newTier, from: e.previousPowerRating, to: e.newPowerRating }))
    .sort((a, b) => TIER_ORDER_LIST.indexOf(a.tier) - TIER_ORDER_LIST.indexOf(b.tier) || b.from - a.from);
}

function buildSeasonStartHtml(){
  if(typeof Season === 'undefined' || !Season.resets().length) return `<div class="section-sub">This club has one season; there is nothing to start.</div>`;
  const target = seasonStartTarget(V3_RECORD);
  if(!target) return '';
  const day = typeof fmtSeasonDay === 'function' ? fmtSeasonDay(target.date) : target.date;
  const label = (Season.of(target.date) || {}).label || target.date.slice(0, 4);
  const early = seasonStartToday() < target.date;
  let html = `<div class="section-sub" style="margin-top:0;">The <b>${escapeHtml(label)}</b> starts on <b>${escapeHtml(day)}</b>. Every player restarts at the starting rating of the tier they hold that day — C 1100, B 1400, A 1700, S 2000 — and their rating moves like a new player’s until it settles. Games before then stay as they were, in the season they belong to. ${early ? `Preview it now; it can be recorded from ${escapeHtml(day)} (recording it sooner would show everyone at their starting rating straight away).` : `Record it now: games already approved from ${escapeHtml(day)} are re-rated from the fresh start, and a result from before then approved later still counts in its own season.`}</div>`;
  if(!target.missing.length){
    return html + `<div class="ss-done">✓ Recorded for ${target.done} player${target.done === 1 ? '' : 's'}. Players who join after ${escapeHtml(day)} start the season new anyway.</div>`
      + (seasonStartMessage ? `<div class="section-sub" role="status">${escapeHtml(seasonStartMessage)}</div>` : '');
  }
  if(target.done) html += `<div class="section-sub">Already recorded for ${target.done}; ${target.missing.length} more need it (players added since).</div>`;
  if(!seasonStartPlan){
    html += `<button type="button" class="preset-btn" id="seasonStartPreview"${seasonStartBusy ? ' disabled' : ''}>${seasonStartBusy ? 'Working it out…' : `Preview the ${escapeHtml(label)} start`}</button>`;
  } else {
    const rows = seasonStartRows(seasonStartPlan, target.date);
    html += `<div class="ss-list">${rows.map(r => `<div class="ss-row"><span class="ss-name">${escapeHtml(r.name)}</span><span class="ss-tier">Tier ${escapeHtml(r.tier)}</span><span class="ss-move">${Math.round(r.from)} → <b>${Math.round(r.to)}</b></span></div>`).join('')}</div>
      <div class="section-sub">${rows.length} player${rows.length === 1 ? '' : 's'} restart${rows.length === 1 ? 's' : ''} as shown · ${seasonStartPlan.documentsToWrite} record${seasonStartPlan.documentsToWrite === 1 ? '' : 's'} to write. Tiers are as they stand ${early ? 'today; a tier change before ' + escapeHtml(day) + ' is used instead' : 'on ' + escapeHtml(day)}.</div>
      <div class="difficulty-row"><button type="button" class="tab-btn active" id="seasonStartCommit"${seasonStartBusy || early ? ' disabled' : ''} style="flex:2;">${seasonStartBusy ? 'Recording…' : early ? `Can be recorded from ${escapeHtml(day)}` : `Record the ${escapeHtml(label)} start`}</button>
        <button type="button" class="preset-btn" id="seasonStartCancel" style="flex:1;">Cancel</button></div>`;
  }
  if(seasonStartMessage) html += `<div class="section-sub" role="status">${escapeHtml(seasonStartMessage)}</div>`;
  return html;
}

function redrawSeasonStart(){
  const body = document.querySelector('[data-acc="season"] .admin-acc-body');
  if(!body) return;
  body.innerHTML = buildSeasonStartHtml();
  wireSeasonStart();
}

function wireSeasonStart(){
  const prev = document.getElementById('seasonStartPreview');
  if(prev) prev.onclick = async () => {
    if(!isUnlocked){ seasonStartMessage = 'Sign in as an Admin first.'; redrawSeasonStart(); return; }
    seasonStartBusy = true; seasonStartMessage = ''; redrawSeasonStart();
    try {
      const backend = RatingStore.firestoreCompatBackend(db);
      const stored = await readStoredRecord(backend);
      const target = seasonStartTarget(stored);
      if(!target || !target.missing.length){ seasonStartMessage = 'Already recorded.'; }
      else seasonStartPlan = ReplayForward.plan({ stored, change: { type: 'clubDecision', events: seasonStartEvents(target) },
        provenance: { createdBy: typeof reviewActor === 'function' ? reviewActor() : 'Admin', recordedAt: new Date().toISOString(), source: 'Start a new season' } });
    } catch(e){ seasonStartPlan = null; seasonStartMessage = e.message; }
    seasonStartBusy = false; redrawSeasonStart();
  };
  const cancel = document.getElementById('seasonStartCancel');
  if(cancel) cancel.onclick = () => { seasonStartPlan = null; seasonStartMessage = ''; redrawSeasonStart(); };
  const commit = document.getElementById('seasonStartCommit');
  if(commit) commit.onclick = async () => {
    if(!seasonStartPlan) return;
    const target = seasonStartTarget(V3_RECORD);
    if(target && seasonStartToday() < target.date){ seasonStartMessage = 'Not yet: it can be recorded from ' + target.date + '.'; redrawSeasonStart(); return; }
    seasonStartBusy = true; seasonStartMessage = ''; redrawSeasonStart();
    try {
      const n = seasonStartPlan.change.events.length;
      await ReplayForward.commit(RatingStore.firestoreCompatBackend(db), seasonStartPlan);
      seasonStartPlan = null;
      await loadV3State();
      dataChanged();
      seasonStartMessage = `Recorded for ${n} player${n === 1 ? '' : 's'}.`;
    } catch(e){ seasonStartMessage = 'Could not record it: ' + e.message; }
    seasonStartBusy = false; redrawSeasonStart();
  };
}

// From the season's first day until it is recorded: which season to start
// (shown beside Admin in Me, so it is not forgotten), else ''.
function seasonStartDue(){
  if(typeof Season === 'undefined' || !Season.started() || !V3_RECORD) return '';
  const t = seasonStartTarget(V3_RECORD);
  return t && t.missing.length && seasonStartToday() >= t.date ? t.date.slice(0, 4) : '';
}

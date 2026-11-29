// ===================== ADMIN: WHO HAS SET UP, AND THEIR TIMES =====================
// Shaun, 29 Nov: "As admin, I want to be able to see who's set up their
// profile and their times."
//
// One row per player: signed in (and when last seen), their playing hours in
// words, notifications (how many phones), and whether they've asked for a
// game. A filter for who still needs chasing; tap a player's hours to see or
// set them. Read from:
//   playerSeen/{player}        { firstAt, lastAt }  written by that player's phone
//                              on opening the app; Admins only read it
//   playerLogins / playerCodes  has a code; chose their own 6 digits
//   pushSubscriptions           phones on the notification list
//   availability                their hours (already loaded)
// Before playerSeen existed (or before the rules are published) a player who
// chose their own code, set their own hours or turned on notifications has
// plainly signed in, and is shown so. Declarations only.

const PLAYER_SEEN_COLLECTION = 'playerSeen';
let playerSetupState = null;     // { seen, codes, phones } once read
let playerSetupFilter = 'all';   // all | notin | nohours | nonotify
let playerSetupLoading = false;

// ---- Recording that a player has been here (their own phone) ----------------
// Once a day per phone is plenty.
async function notePlayerSeen(){
  const name = typeof verifiedPlayerName === 'function' ? verifiedPlayerName() : null;
  if(!name || !playerAccountsOn() || typeof db === 'undefined' || !db) return;
  const today = new Date().toISOString().slice(0, 10);
  const key = `playerSeen:${CLUB.id || CLUB.name}:${name}`;
  try { if(localStorage.getItem(key) === today) return; } catch(e){ /* not kept: write anyway */ }
  const now = new Date().toISOString();
  try {
    const ref = db.collection(PLAYER_SEEN_COLLECTION).doc(name);
    const had = await ref.get().then(d => d.exists ? d.data() : null, () => null);
    await ref.set({ firstAt: (had && had.firstAt) || now, lastAt: now });
    try { localStorage.setItem(key, today); } catch(e){ /* fine */ }
  } catch(e){ /* the rules may not be published yet: nothing to tell the player */ }
}

// ---- Reading it all (Admin) ---------------------------------------------------
async function loadPlayerSetup(){
  const out = { seen: {}, codes: {}, phones: {} };
  const read = async (fn) => { try { await fn(); } catch(e){ /* that part unknown */ } };
  await Promise.all([
    read(async () => { (await db.collection(PLAYER_SEEN_COLLECTION).get()).docs.forEach(d => { out.seen[d.id] = d.data(); }); }),
    read(async () => { const c = await loadPlayerCodes(); Object.keys(c || {}).forEach(n => { out.codes[n] = { own: !!c[n].own }; }); }),
    read(async () => { (await db.collection(PUSH_SUBSCRIPTIONS_COLLECTION).get()).docs.forEach(d => { const p = d.data().player; if(p) out.phones[p] = (out.phones[p] || 0) + 1; }); }),
  ]);
  return out;
}

// One player, in plain facts.
function playerSetupRow(name, st){
  const av = availabilityState[name];
  const hours = !!(av && Availability.hasAny(av));
  const seen = st.seen[name] || null;
  const code = st.codes[name] || null;
  const phones = st.phones[name] || 0;
  const isAdminPlayer = !!(signedInAdmin && signedInAdmin.name === name);
  // Signed in for certain, or plainly so from what only they could have done.
  const signedIn = !!seen || isAdminPlayer || !!(code && code.own) || phones > 0 || !!(av && av.by === name);
  const asked = gameRequestsState.some(r => r && r.requestedBy === name);
  const done = [signedIn, hours, phones > 0].filter(Boolean).length;
  return { name, hours, hoursText: hours ? Availability.summary(av) : '', seen, code: !!code, own: !!(code && code.own), phones, signedIn, asked, done,
    hoursBy: av && av.by && av.by !== name ? av.by : null, isAdminPlayer };
}

function playerSetupAgo(iso){
  if(!iso) return '';
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86400000);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : days < 14 ? `${days} days ago` : new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' });
}

const PLAYER_SETUP_FILTERS = [
  ['all', 'Everyone'], ['notin', 'Not signed in'], ['nohours', 'No hours'], ['nonotify', 'No notifications'],
];

function buildPlayerSetupHtml(){
  if(!signedInAdmin) return `<div class="section-sub">Sign in with your own Admin account to see who has set up.</div>`;
  if(playerSetupState === null) return skeletonHtml('Reading who has set up…', 6);
  const rows = entryPlayerNames().map(n => playerSetupRow(n, playerSetupState));
  const n = rows.length;
  const count = (f) => rows.filter(f).length;
  const keep = { all: () => true, notin: r => !r.signedIn, nohours: r => !r.hours, nonotify: r => !r.phones }[playerSetupFilter] || (() => true);
  const shown = rows.filter(keep).sort((a, b) => a.done - b.done || a.name.localeCompare(b.name));
  const tick = (on, label, detail, extra) => `<div class="ps-fact${on ? ' is-on' : ''}"><span class="ps-dot" aria-hidden="true">${on ? '✓' : ''}</span><span class="ps-fact-label">${label}</span><span class="ps-fact-detail">${detail || ''}</span>${extra || ''}</div>`;
  return `<div class="ps-summary">
      <div class="ps-stat"><b>${count(r => r.signedIn)}</b><span>signed in</span></div>
      <div class="ps-stat"><b>${count(r => r.hours)}</b><span>set hours</span></div>
      <div class="ps-stat"><b>${count(r => r.phones)}</b><span>notifications</span></div>
      <div class="ps-stat"><b>${count(r => r.done === 3)}</b><span>all set</span></div>
    </div>
    <div class="section-sub ps-of">of ${n} players</div>
    <div class="ps-filters" role="radiogroup" aria-label="Show">${PLAYER_SETUP_FILTERS.map(([k, label]) => `<button type="button" role="radio" class="ps-filter${playerSetupFilter === k ? ' is-on' : ''}" aria-checked="${playerSetupFilter === k}" data-ps-filter="${k}">${label}</button>`).join('')}</div>
    <div class="ps-list">${shown.length ? shown.map(r => `<div class="ps-row" data-ps-player="${escapeHtml(r.name)}">
        <div class="ps-head"><b class="ps-name">${escapeHtml(r.name)}</b>
          <span class="ps-badge ps-badge-${r.done === 3 ? 'done' : r.done ? 'part' : 'none'}">${r.done === 3 ? 'All set' : r.done ? `${r.done} of 3` : 'Not started'}</span></div>
        ${tick(r.signedIn, 'Signed in', r.isAdminPlayer ? 'as Admin' : r.seen ? `last seen ${escapeHtml(playerSetupAgo(r.seen.lastAt))}` : r.signedIn ? '' : (r.code ? 'has a code, not used yet' : 'no code yet'))}
        ${tick(r.hours, 'Hours', r.hours ? escapeHtml(r.hoursText) + (r.hoursBy ? ` · set by ${escapeHtml(r.hoursBy)}` : '') : 'not set',
          `<button type="button" class="ps-times" data-ps-times="${escapeHtml(r.name)}" aria-label="${r.hours ? 'See' : 'Set'} ${escapeHtml(r.name)}’s hours">${r.hours ? 'See' : 'Set'} ›</button>`)}
        ${tick(r.phones > 0, 'Notifications', r.phones ? `${r.phones} phone${r.phones === 1 ? '' : 's'}` : 'off')}
        ${r.asked ? '<div class="ps-asked">Has asked for a game</div>' : ''}
      </div>`).join('') : `<div class="section-sub">Nobody here: everyone has done that.</div>`}</div>
    <div class="section-sub ps-note">“Last seen” is recorded from when you publish the latest database rules (docs/PLAYER_CODES.md). Before that, a player shows as signed in once they’ve chosen their own code, set their own hours or turned on notifications.</div>`;
}

function redrawPlayerSetup(){
  const body = document.querySelector('[data-acc="playersetup"] .admin-acc-body');
  if(!body) return;
  body.innerHTML = buildPlayerSetupHtml();
  wirePlayerSetup();
}

function wirePlayerSetup(){
  const body = document.querySelector('[data-acc="playersetup"] .admin-acc-body');
  if(!body) return;
  if(signedInAdmin && playerSetupState === null && !playerSetupLoading){
    playerSetupLoading = true;
    loadPlayerSetup().then(st => { playerSetupState = st; }).finally(() => { playerSetupLoading = false; redrawPlayerSetup(); });
    return;
  }
  body.querySelectorAll('[data-ps-filter]').forEach(b => { b.onclick = () => { playerSetupFilter = b.dataset.psFilter; redrawPlayerSetup(); }; });
  body.querySelectorAll('[data-ps-times]').forEach(b => { b.onclick = () => openAvailabilitySheet(b.dataset.psTimes); });
}

// ===================== GAMES: SCREEN =====================
// Play › Games: the filters, the one-player record line, Add a game, the
// pending list and the history feed. Presentation and screen wiring only --
// the filtered set and the record come from the view-model
// (gamesViewModel.js -> domain/matches/gamesFilter.js), and the admin write
// paths (approve, edit, correct, remove) live in gamesAdmin.js.
//
// Extracted from app.js unchanged (docs/architecture/PARALLEL_DEVELOPMENT_SPLIT.md).
// Owning stream: redesign. Its state (gamesMonth, gamesPlayerIds, ...) is
// declared in app.js with the other per-screen months; this file only
// declares functions and loads before app.js.

// What the filters are set to, in the words the controls themselves use. It
// reads the same module state the selects are built from, so it cannot say one
// thing while the list shows another.
// The one way the Games player filter is set, from wherever: the filter panel,
// a "see their games" link, or a reset. Takes what is on screen (labels) and
// stores what the record uses (ids).
function setGamesPlayerFilter(names){
  gamesPlayerIds = PlayerFilter.normalise((names || []).map(n => playerIdFor(n)));
  gamesPlayersNote = '';
}

// Exactly one player selected means the list is THEIR list: the heading says
// so, the cards are tinted by their result and the scores are read from their
// side. Two or more is a group, which has no single point of view, so the list
// goes back to being neutral.
function gamesFocusName(){
  return gamesPlayerIds.length === 1 ? displayNameFor(gamesPlayerIds[0]) : null;
}

// What the filter is set to, as labels, for the selector and the summary.
function gamesPlayerLabels(){
  return gamesPlayerIds.map(id => displayNameFor(id));
}

// The game type as the select names it. One function, so the collapsed
// heading and the record line can never call the same filter two things.
function gamesTypeLabel(typeOptions){
  if(gamesType === 'all') return 'All game types';
  const found = typeOptions
    ? (typeOptions.categories || []).concat(typeOptions.matchups || []).find(o => o.value === gamesType)
    : null;
  return found ? found.label : gamesType;
}

function gamesMonthText(){
  const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  if(gamesWhenMode === 'months' && gamesMonths.length){
    const ms = gamesMonths.slice().sort();
    if(ms.length === 1) return Period.calendar.label(ms[0]);
    const years = [...new Set(ms.map(m => m.split('-')[0]))];
    const one = (m, withYear) => `${MON[Number(m.split('-')[1]) - 1]}${withYear ? ` ${m.split('-')[0]}` : ''}`;
    if(years.length === 1){
      const names = ms.map(m => one(m, false));
      return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]} ${years[0]}`;
    }
    return ms.map(m => one(m, true)).join(', ');
  }
  if(gamesWhenMode === 'range' && (gamesFrom || gamesTo)){
    const day = (iso) => { const [y, m, d] = iso.split('-'); return { y, text: `${Number(d)} ${MON[Number(m) - 1]}` }; };
    if(gamesFrom && gamesTo){
      const a = day(gamesFrom), b = day(gamesTo);
      return a.y === b.y ? `${a.text} – ${b.text} ${b.y}` : `${a.text} ${a.y} – ${b.text} ${b.y}`;
    }
    const one = day(gamesFrom || gamesTo);
    return `${gamesFrom ? 'From' : 'Up to'} ${one.text} ${one.y}`;
  }
  return gamesMonth === 'all' ? 'All time' : monthLabel(gamesMonth);
}

// Whether a date is inside the Games "When" filter, for lists the domain
// filter does not draw (rotation sessions).
function gamesDateInScope(date){
  if(gamesWhenMode === 'range' && (gamesFrom || gamesTo)) return (!gamesFrom || date >= gamesFrom) && (!gamesTo || date <= gamesTo);
  if(gamesWhenMode === 'months' && gamesMonths.length) return gamesMonths.includes(Period.calendar.of(date));
  return gamesMonth === 'all' || Period.of(date) === gamesMonth;
}

// The calendar months there are games in, newest first, for the month chips.
function gamesAvailableMonths(){
  const set = new Set(getDisplayMatches().filter(m => m._status === 'approved' && m.date).map(m => Period.calendar.of(m.date)));
  return [...set].sort().reverse();
}

// The When control (Shaun, 7 Dec: "Can't the when just be included or merged
// with the all time/date picker that's already there"): the one dropdown --
// All time, each period, then "Choose from calendar…" and "Custom dates…",
// which open the month ticks or the From / To boxes under it. (Worded
// without "month": the Padel Championships wording would make it "quarter".)
const GAMES_WHEN_MONTHS = '__months', GAMES_WHEN_RANGE = '__range';

// The When and Leave out controls are drawn on more than one Results screen
// (Games, and a player's breakdown), over the same state. `ctx` says which:
//   prefix   put before each element id, so two screens never share one
//   root()   the screen's element, so a screen wires only its own buttons
//   rerender redraws that screen
//   focusId  the one player the screen is about (Leave out's "side"), or null
//   list     the datalist of player names the Leave out box offers
// With no ctx, the Games screen.
function gamesFilterCtx(ctx){
  const c = ctx || {};
  const prefix = c.prefix || '';
  return {
    id: (x) => prefix ? prefix + x.charAt(0).toUpperCase() + x.slice(1) : x,
    root: (c.root ? c.root() : document.getElementById('gamesView')) || document,
    rerender: c.rerender || (() => renderGamesTab()),
    focusId: ('focusId' in c) ? c.focusId : (gamesPlayerIds.length === 1 ? gamesPlayerIds[0] : null),
    list: c.list || 'gamesPlayerNamesList',
  };
}

function gamesWhenHtml(ctx){
  const k = gamesFilterCtx(ctx);
  const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const mode = gamesWhenMode;
  let body = '';
  if(mode === 'months'){
    const byYear = {};
    gamesAvailableMonths().forEach(m => { (byYear[m.split('-')[0]] = byYear[m.split('-')[0]] || []).push(m); });
    body = `<div class="gw-months">${Object.keys(byYear).sort().reverse().map(y => `<div class="gw-year"><span class="gw-year-label">${y}</span>
      <div class="gw-chips">${byYear[y].slice().sort().map(m => `<button type="button" class="gw-chip${gamesMonths.includes(m) ? ' is-on' : ''}" data-gw-month="${m}" aria-pressed="${gamesMonths.includes(m)}">${MON[Number(m.split('-')[1]) - 1]}</button>`).join('')}</div></div>`).join('')}
      ${gamesMonths.length ? `<button type="button" class="gp-clear-all" id="${k.id('gwMonthsClear')}">Clear</button>` : '<div class="section-sub" style="margin:2px 0 0; font-size:10.5px;">Tick as many as you like.</div>'}</div>`;
  } else {
    // The boxes always say the dates in view (Shaun, 7 Dec: "when June is
    // selected, the boxes should say 1st June to 30th June. Then if the dates
    // are changed, it should switch to 'Custom Dates'").
    const [from, to] = gamesShownDates();
    body = `<div class="gw-range">
      <label class="gw-field"><span>From</span><input type="date" id="${k.id('gwFrom')}" class="fg-select" value="${escapeHtml(from)}"${to ? ` max="${escapeHtml(to)}"` : ''}></label>
      <label class="gw-field"><span>To</span><input type="date" id="${k.id('gwTo')}" class="fg-select" value="${escapeHtml(to)}"${from ? ` min="${escapeHtml(from)}"` : ''}></label>
    </div>`;
  }
  return `<div class="fg-row"><label class="fg-label" for="${k.id('gamesMonthSelect')}">When</label>
    <select id="${k.id('gamesMonthSelect')}" class="fg-select" data-native="1" aria-label="When"></select>
    ${body ? `<div class="gw-body">${body}</div>` : ''}
  </div>`;
}

// The From and To the When filter stands for: a period's first and last day,
// All time's first game to today, or the custom dates themselves.
function gamesShownDates(){
  if(gamesWhenMode === 'range') return [gamesFrom, gamesTo];
  if(gamesMonth !== 'all') return [Period.start(gamesMonth), Period.end(gamesMonth)];
  const dates = getDisplayMatches().filter(m => m._status === 'approved' && m.date).map(m => m.date).sort();
  return [dates[0] || '', localIsoToday()];
}

function wireGamesWhen(ctx){
  const k = gamesFilterCtx(ctx);
  const $ = (x) => k.root.querySelector('#' + k.id(x));
  const renderGamesTab = k.rerender;
  const sel = $('gamesMonthSelect');
  if(!sel) return;
  populateMonthSelect(sel, gamesMonth);
  [[GAMES_WHEN_MONTHS, 'Choose from calendar…'], [GAMES_WHEN_RANGE, 'Custom dates…']].forEach(([v, t]) => {
    const o = document.createElement('option'); o.value = v; o.textContent = t; sel.appendChild(o);
  });
  // Marked on the options themselves too: iPhone Safari showed the period
  // (built "selected") above Custom dates (Shaun's screenshot, 7 Dec).
  const want = gamesWhenMode === 'months' ? GAMES_WHEN_MONTHS : gamesWhenMode === 'range' ? GAMES_WHEN_RANGE : gamesMonth;
  [...sel.options].forEach(o => { o.defaultSelected = o.selected = o.value === want; });
  sel.value = want;
  sel.onchange = () => {
    const v = sel.value;
    const shown = gamesWhenMode === 'months' ? null : gamesShownDates();
    gamesWhenMode = v === GAMES_WHEN_MONTHS ? 'months' : v === GAMES_WHEN_RANGE ? 'range' : 'period';
    if(gamesWhenMode === 'period') gamesMonth = v;
    // Starting points that show something: this month, or the last 30 days.
    if(gamesWhenMode === 'months' && !gamesMonths.length){ const a = gamesAvailableMonths(); if(a.length) gamesMonths = [a[0]]; }
    // Custom dates start from the dates that were showing (else the last 30 days).
    if(gamesWhenMode === 'range' && shown && shown[0]){ gamesFrom = shown[0]; gamesTo = shown[1]; }
    else if(gamesWhenMode === 'range' && !gamesFrom && !gamesTo){
      gamesTo = localIsoToday();
      const f = new Date(Date.parse(gamesTo + 'T12:00:00Z') - 30 * 86400000); gamesFrom = f.toISOString().slice(0, 10);
    }
    renderGamesTab();
  };
  k.root.querySelectorAll('[data-gw-month]').forEach(b => {
    b.onclick = () => {
      const m = b.dataset.gwMonth;
      gamesMonths = gamesMonths.includes(m) ? gamesMonths.filter(x => x !== m) : gamesMonths.concat([m]);
      renderGamesTab();
    };
  });
  const clear = $('gwMonthsClear');
  if(clear) clear.onclick = () => { gamesMonths = []; renderGamesTab(); };
  // Changing either date makes it Custom dates, from what the boxes showed.
  const from = $('gwFrom'), to = $('gwTo');
  const toCustom = () => { const [f, t] = gamesShownDates(); gamesFrom = f; gamesTo = t; gamesWhenMode = 'range'; };
  if(from) from.onchange = () => { toCustom(); gamesFrom = from.value; if(gamesTo && gamesFrom > gamesTo) gamesTo = gamesFrom; renderGamesTab(); };
  if(to) to.onchange = () => { toCustom(); gamesTo = to.value; if(gamesFrom && gamesTo < gamesFrom) gamesFrom = gamesTo; renderGamesTab(); };
}

// Show: every game, or only the newest N (Shaun, 14 Dec). Drawn on Games,
// Players and Head to head over the one setting (resultsLastN).
const RESULTS_LAST_PRESETS = [5, 10, 20, 50];
function resultsLastText(){
  return resultsLastN > 0 ? `latest ${resultsLastN}` : '';
}
function gamesLastHtml(ctx){
  const k = gamesFilterCtx(ctx);
  const custom = resultsLastCustom || (resultsLastN > 0 && !RESULTS_LAST_PRESETS.includes(resultsLastN));
  const want = custom ? 'custom' : String(resultsLastN || 0);
  const opts = [['0', 'Every game']].concat(RESULTS_LAST_PRESETS.map(n => [String(n), `Latest ${n}`])).concat([['custom', 'Choose a number…']]);
  return `<div class="fg-row gl"><label class="fg-label" for="${k.id('gamesLastSelect')}">Show</label>
    <div class="gl-pick"><select id="${k.id('gamesLastSelect')}" class="fg-select" data-native="1" aria-label="Show">
      ${opts.map(([v, t]) => `<option value="${v}"${v === want ? ' selected' : ''}>${t}</option>`).join('')}
    </select>
    ${custom ? `<label class="gl-n"><span>Latest</span><input type="number" inputmode="numeric" min="1" step="1" id="${k.id('gamesLastInput')}" class="fg-select" value="${resultsLastN > 0 ? resultsLastN : ''}" aria-label="How many games"></label>` : ''}</div>
  </div>`;
}
function wireGamesLast(ctx){
  const k = gamesFilterCtx(ctx);
  const $ = (x) => k.root.querySelector('#' + k.id(x));
  const sel = $('gamesLastSelect');
  if(sel) sel.onchange = () => {
    if(sel.value === 'custom'){ resultsLastCustom = true; if(!resultsLastN) resultsLastN = 15; }
    else { resultsLastCustom = false; resultsLastN = Number(sel.value) || 0; }
    k.rerender();
  };
  const input = $('gamesLastInput');
  if(input) input.onchange = () => {
    const n = Math.floor(Number(input.value));
    resultsLastN = n > 0 ? n : 0;
    if(!resultsLastN) resultsLastCustom = false;
    k.rerender();
  };
}

function gamesFilterSummary(typeOptions){
  const playerPart = PlayerFilter.summary(gamesPlayerLabels()) || 'All players';
  return [gamesMonthText(), playerPart, gamesTypeLabel(typeOptions)].concat(gamesExcludeText() ? [gamesExcludeText()] : []).concat(resultsLastText() ? [resultsLastText()] : []).map(escapeHtml).join(' · ');
}

// "without Jermaine, Tier S opponents" -- the Leave out filter in words.
function gamesExcludeText(ctx){
  const focusOne = gamesFilterCtx(ctx).focusId !== null;
  const list = gamesExcludeIds.map(id => displayNameFor(id)).concat(gamesExcludeTiers.slice().sort().map(t => `Tier ${t}`));
  if(!list.length) return '';
  const words = list.length > 1 ? `${list.slice(0, -1).join(', ')} or ${list[list.length - 1]}` : list[0];
  if(!focusOne || gamesExcludeSide === 'any') return `no games with ${words}`;
  return gamesExcludeSide === 'with' ? `not partnered with ${words}` : `not against ${words}`;
}

// Leave out (Shaun, 10 Dec, "just for fun": "what Shaun's record is when he
// doesn't play games against Jermaine").
function gamesExcludeHtml(ctx){
  const k = gamesFilterCtx(ctx);
  const focus = k.focusId !== null ? displayNameFor(k.focusId) : null;
  const chips = gamesExcludeIds.map(id => `<span class="gx-chip">${escapeHtml(displayNameFor(id))}<button type="button" class="gx-chip-x" data-gx-remove="${escapeHtml(id)}" aria-label="Put ${escapeHtml(displayNameFor(id))} back">×</button></span>`).join('');
  const any = gamesExcludeIds.length || gamesExcludeTiers.length;
  const head = leaveOutHeadHtml(k.id('gxToggle'), any ? gamesExcludeText(ctx) : '',
    any ? `<button type="button" class="gp-clear-all" id="${k.id('gxClear')}">Clear</button>` : '');
  if(!leaveOutOpen) return `<div class="fg-row gx">${head}</div>`;
  return `<div class="fg-row gx">
    ${head}
    <div class="section-sub" style="margin:0 0 6px; font-size:10.5px;">${focus ? `Games where these were in ${escapeHtml(focus)}’s match are left out of the list and the record.` : 'Games with these players or tiers in them are left out.'}</div>
    ${chips ? `<div class="gx-chips">${chips}</div>` : ''}
    <div class="gx-add"><input id="${k.id('gxPlayer')}" list="${k.list}" class="fg-select" placeholder="A player to leave out">
      <button type="button" class="preset-btn" id="${k.id('gxAdd')}">Leave out</button></div>
    <div class="gx-tiers" role="group" aria-label="Leave out tiers">${['S', 'A', 'B', 'C'].map(t => `<button type="button" class="gw-chip${gamesExcludeTiers.includes(t) ? ' is-on' : ''}" data-gx-tier="${t}" aria-pressed="${gamesExcludeTiers.includes(t)}">Tier ${t}</button>`).join('')}</div>
    ${focus ? `<select id="${k.id('gxSide')}" class="fg-select" aria-label="Which side">
      <option value="against"${gamesExcludeSide === 'against' ? ' selected' : ''}>Against ${escapeHtml(focus)}</option>
      <option value="with"${gamesExcludeSide === 'with' ? ' selected' : ''}>As ${escapeHtml(focus)}’s partner</option>
      <option value="any"${gamesExcludeSide === 'any' ? ' selected' : ''}>Either side</option>
    </select>` : ''}
    <div class="section-sub gx-msg" id="${k.id('gxMsg')}" role="status"></div>
  </div>`;
}

// The Leave out heading: folded by default, saying what is left out.
function leaveOutHeadHtml(id, summary, extra){
  return `<div class="gp-head"><button type="button" class="gx-toggle" id="${id}" aria-expanded="${leaveOutOpen}">
      <span class="fg-label" style="margin:0;">Leave out</span> <span class="gx-fun">just for fun</span>
      ${!leaveOutOpen && summary ? `<span class="gx-sum">${escapeHtml(summary)}</span>` : ''}
      <span class="lg-inline-chev" aria-hidden="true">${leaveOutOpen ? '⌄' : '›'}</span></button>${extra || ''}</div>`;
}

function wireGamesExclude(ctx){
  const k = gamesFilterCtx(ctx);
  const $ = (x) => k.root.querySelector('#' + k.id(x));
  const renderGamesTab = k.rerender;
  const toggle = $('gxToggle');
  if(toggle) toggle.onclick = () => { leaveOutOpen = !leaveOutOpen; renderGamesTab(); };
  const say = (t) => { const el = $('gxMsg'); if(el) el.textContent = t; };
  const add = $('gxAdd'), input = $('gxPlayer');
  const addIt = () => {
    const typed = (input.value || '').trim();
    if(!typed) return;
    const p = PLAYERS.find(x => x.name.toLowerCase() === typed.toLowerCase());
    if(!p){ say(`No player called ${typed}.`); return; }
    const id = playerIdFor(p.name);
    if(gamesPlayerIds.includes(id) && !ctx){ say(`${p.name} is chosen above — take them out there first.`); return; }
    if(k.focusId !== null && String(k.focusId).toLowerCase() === String(id).toLowerCase()){ say(`${p.name} is the player these results are about.`); return; }
    if(!gamesExcludeIds.includes(id)) gamesExcludeIds = gamesExcludeIds.concat([id]);
    renderGamesTab();
  };
  if(add) add.onclick = addIt;
  if(input) input.onkeydown = (e) => { if(e.key === 'Enter'){ e.preventDefault(); addIt(); } };
  k.root.querySelectorAll('[data-gx-remove]').forEach(b => { b.onclick = () => { gamesExcludeIds = gamesExcludeIds.filter(x => x !== b.dataset.gxRemove); renderGamesTab(); }; });
  k.root.querySelectorAll('[data-gx-tier]').forEach(b => { b.onclick = () => {
    const t = b.dataset.gxTier;
    gamesExcludeTiers = gamesExcludeTiers.includes(t) ? gamesExcludeTiers.filter(x => x !== t) : gamesExcludeTiers.concat([t]);
    renderGamesTab();
  }; });
  const side = $('gxSide');
  if(side) side.onchange = () => { gamesExcludeSide = side.value; renderGamesTab(); };
  const clear = $('gxClear');
  if(clear) clear.onclick = () => { gamesExcludeIds = []; gamesExcludeTiers = []; renderGamesTab(); };
}

// The selected player's record over `matches`. The rule lives in
// domain/matches/gamesFilter.js (GamesFilter.record); this remains for callers
// that already hold a list, and is exactly what the screen shows.
function gamesFocusRecord(matches){
  if(gamesPlayerIds.length !== 1) return null;
  return GamesFilter.record(matches, gamesPlayerIds[0], playerIdFor, MatchOutcome);
}

// One compact line under the list heading, not another card. It names the
// filters it describes, so a number is never read without its context, and
// with nothing to count it says so rather than printing 0% as if it meant
// something.
function gamesRecordHtml(rec, typeOptions){
  if(!rec) return '';
  const context = [gamesFocusName()]
    .concat(gamesType === 'all' ? [] : [gamesTypeLabel(typeOptions)])
    .concat([gamesMonthText()])
    .concat(gamesExcludeText() ? [gamesExcludeText()] : [])
    .concat(resultsLastText() ? [resultsLastText()] : [])
    .map(escapeHtml).join(' · ');
  const attrs = `data-played="${rec.played}" data-wins="${rec.wins}" data-draws="${rec.draws}" data-losses="${rec.losses}"`;
  if(!rec.played){
    return `<div class="gp-record gp-record-empty" id="gamesRecord" ${attrs}>
      <div class="gp-record-context">${context}</div>
      <div class="gp-record-line">No games match these filters</div>
    </div>`;
  }
  const count = (n, one, many) => `<b>${n}</b> ${n === 1 ? one : many}`;
  return `<div class="gp-record" id="gamesRecord" ${attrs} data-winpct="${rec.winpct}">
    <div class="gp-record-context">${context}</div>
    <div class="gp-record-line">${[
      count(rec.played, 'played', 'played'),
      count(rec.wins, 'win', 'wins'),
      count(rec.draws, 'draw', 'draws'),
      count(rec.losses, 'loss', 'losses'),
    ].join(' · ')}</div>
    <div class="gp-record-pct">${rec.winpct}% win rate</div>
  </div>`;
}

// Two to four players (Shaun, 14 Nov: the breakdown "regardless of number of
// players"): each one's record over the same games, a row each. Partnerships
// and sides are ignored, as the filter ignores them.
function gamesGroupRecordHtml(records, typeOptions){
  if(!records || records.length < 2) return '';
  const context = [gamesType === 'all' ? null : gamesTypeLabel(typeOptions), gamesMonthText()].filter(Boolean).map(escapeHtml).join(' · ');
  return `<div class="gp-record gp-group-record" id="gamesGroupRecord">
    <div class="gp-record-context">${context}</div>
    <table class="gp-group-table"><thead><tr><th>Player</th><th>P</th><th>W</th><th>D</th><th>L</th><th>Win</th></tr></thead><tbody>
    ${records.map(r => `<tr data-player="${escapeHtml(r.name)}"><td>${escapeHtml(r.name)}</td><td>${r.rec.played}</td>
      <td style="color:var(--green);">${r.rec.wins}</td><td style="color:var(--text-dim);">${r.rec.draws}</td><td style="color:var(--red);">${r.rec.losses}</td>
      <td class="gp-group-pct">${r.rec.played ? `${r.rec.winpct}%` : '–'}</td></tr>`).join('')}
    </tbody></table>
  </div>`;
}

// A picture of the breakdown and the games behind it, to share (14 Nov).
// Shaun, 7 Dec: "share a full picture of the games played with that filter
// on" -- with or without players chosen, every game the filters show.
function gamesPictureButtonHtml(vm){
  if(!vm || !vm.games || !vm.games.length) return '';
  const pages = Math.ceil(vm.games.length / GAMES_PICTURE_MAX);
  return `<div class="gp-picture-row"><button type="button" class="preset-btn gp-picture-btn" id="gamesPicture">${GAMES_PICTURE_ICON}<span>Share ${pages > 1 ? `${pages} pictures` : 'picture'}</span></button>
    <span class="section-sub" id="gamesPictureMsg" role="status">${vm.games.length} game${vm.games.length === 1 ? '' : 's'}${pages > 1 ? `, ${GAMES_PICTURE_MAX} to a picture` : ''}</span></div>`;
}
const GAMES_PICTURE_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';

// A phone can only hold a picture so tall: 60 games to a picture, and as
// many pictures as the list needs (page 1 newest).
const GAMES_PICTURE_MAX = 60;
function gamesPicturePages(vm){
  const n = Math.max(1, Math.ceil(vm.games.length / GAMES_PICTURE_MAX));
  return Array.from({ length: n }, (_, i) => gamesPictureView(vm, i, n));
}
function gamesPictureView(vm, page, pages){
  const shortDate = (date) => {
    const [y, m, d] = date.split('-');
    return `${Number(d)} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(m) - 1]}${Number(y) !== new Date().getFullYear() ? ` ${y}` : ''}`;
  };
  const focus = vm.records.length === 1 ? vm.records[0].name : null;
  const word = { win: 'Won', draw: 'Drew', loss: 'Lost' };
  const names = vm.records.map(r => r.name);
  const p = page || 0, of = pages || 1;
  const draws = vm.games.filter(m => m.isDraw).length;
  return {
    title: focus ? `${focus}'s games` : names.length ? `Games with ${PlayerFilter.summary(names)}` : 'Games played',
    month: gamesMonthText(),
    context: [gamesType === 'all' ? 'All game types' : gamesTypeLabel(vm.typeOptions), gamesMonthText()].concat(gamesExcludeText() ? [gamesExcludeText()] : []).concat(resultsLastText() ? [resultsLastText()] : []).concat(of > 1 ? [`${p + 1} of ${of}`] : []).join(' · '),
    // With no players chosen, the count instead of a table.
    summary: names.length ? '' : `${vm.games.length} game${vm.games.length === 1 ? '' : 's'}${draws ? ` · ${draws} draw${draws === 1 ? '' : 's'}` : ''}`,
    // The players' figures once, on the first picture.
    players: p === 0 ? vm.records.map(r => ({ name: r.name, p: r.rec.played, w: r.rec.wins, d: r.rec.draws, l: r.rec.losses, pct: r.rec.played ? `${r.rec.winpct}%` : '–' })) : [],
    more: 0,
    moreText: p < of - 1 ? `Continued in picture ${p + 2} of ${of}` : '',
    rows: vm.games.slice(p * GAMES_PICTURE_MAX, (p + 1) * GAMES_PICTURE_MAX).map(m => {
      const o = focus ? MatchOutcome.outcomeFor(m, focus) : null;
      return { date: shortDate(m.date), teams: MatchOutcome.describe(m, { perspective: focus || undefined }),
        score: (m.sets || []).map(s => s.join('-')).join(' ') + MatchNote.mark(MatchNote.forMatch(matchNotesState, m.id)),
        result: o ? word[o] : '', tone: o || 'draw' };
    }),
  };
}

function wireGamesPicture(vm){
  const btn = document.getElementById('gamesPicture');
  if(!btn) return;
  btn.onclick = async () => {
    const msg = (t) => { const el = document.getElementById('gamesPictureMsg'); if(el) el.textContent = t; };
    btn.disabled = true;
    try {
      const brand = await CardPainter.loadImage(CLUB.logo);
      const views = gamesPicturePages(vm);
      const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const base = `${CLUB.fileSlug}-games-${slug([vm.records.map(r => r.name).join('-'), gamesMonthText()].filter(Boolean).join('-'))}`;
      const files = [];
      for(let i = 0; i < views.length; i++){
        files.push(await CardPainter.toFile(CardPainter.gamesRecord(views[i], { brand }), `${base}${views.length > 1 ? `-${i + 1}` : ''}.png`));
      }
      const outcome = await CardPainter.share(files, { title: `${CLUB.name} — ${views[0].title}` });
      msg(outcome === 'shared' ? 'Picture shared.' : outcome === 'saved' ? 'Picture saved — post it from your photos.' : outcome === 'ready' ? 'Picture ready: tap Share picture again.' : '');
    } catch(e){ msg('Could not make the picture.'); }
    btn.disabled = false;
  };
}

// ---- Editing a game in place -------------------------------------------------
// The edit form opens inside the game's own card, straight under the game, and
// every redraw while editing (open, cancel, save, confirm a correction) keeps
// that card where it was on screen. It used to be appended after the whole
// list and scrolled to, so editing a game took the reader to the bottom of the
// tab and left them there.

function gameCardEl(id){
  if(!id) return null;
  return [...document.querySelectorAll('#gamesView [data-game-card]')].find(el => el.dataset.gameCard === id) || null;
}

// Runs `fn` (which redraws) and puts the game's card back at the same height
// in the viewport. If the card is no longer listed -- a filter now hides it --
// the page keeps its scroll offset instead. Works with a promise too.
function withGameAnchor(id, fn){
  const card = gameCardEl(id);
  const before = card ? card.getBoundingClientRect().top : null;
  const y = window.scrollY;
  const settle = () => {
    const now = gameCardEl(id);
    if(now && before !== null) window.scrollBy(0, now.getBoundingClientRect().top - before);
    else window.scrollTo(0, y);
  };
  const out = fn();
  if(out && typeof out.then === 'function') return out.then(v => { settle(); return v; }, e => { settle(); throw e; });
  settle();
  return out;
}

// The form must be usable without scrolling. Only when the card sat so low that
// the form starts in the bottom of the screen is the card brought up -- to the
// top, under the header (scroll-margin-top), so the game stays the anchor.
function bringEditFormIntoReach(id){
  const form = document.getElementById('editFormAnchor');
  const card = gameCardEl(id);
  if(!form || !card) return;
  if(form.getBoundingClientRect().top > window.innerHeight * 0.6) card.scrollIntoView({ block: 'start' });
}

// Where the reader was when they opened the editor: the game's height on
// screen and the page offset. Closing it -- Cancel, Save, or a confirmed
// correction -- puts them back there, however far down the form they
// scrolled to reach its buttons.
let gameEditReturn = null;

function openGameEditor(id){
  const card = gameCardEl(id);
  gameEditReturn = { id, top: card ? card.getBoundingClientRect().top : null, y: window.scrollY };
  withGameAnchor(id, ()=>{ editingMatchId = id; armedDeleteId = null; renderGamesTab(); });
  bringEditFormIntoReach(id);
}

// Closes the editor through `fn` and returns the reader to where they started.
// With no recorded start (the editor was opened from a profile), the game is
// simply kept where it is.
function closeGameEditor(id, fn){
  const back = gameEditReturn && gameEditReturn.id === id ? gameEditReturn : null;
  if(!back) return withGameAnchor(id, fn);
  const was = gameCardEl(id);
  const nowTop = was ? was.getBoundingClientRect().top : null;
  const settle = () => {
    if(editingMatchId === id){
      // Still open -- a refusal, or a correction waiting to be confirmed: the
      // game stays exactly where it is.
      const card = gameCardEl(id);
      if(card && nowTop !== null) window.scrollBy(0, card.getBoundingClientRect().top - nowTop);
      // The next stage is the confirmation under the form: bring it, or the
      // reason it was refused, into view (12 Nov: "not sure where it's went").
      const next = document.getElementById('matchFixCommitBtn') || document.getElementById('edMessage');
      if(next && next.scrollIntoView){
        const r = next.getBoundingClientRect();
        if(r.top < 0 || r.bottom > window.innerHeight - 80) next.scrollIntoView({ block: 'center' });
      }
      return;
    }
    gameEditReturn = null;
    const card = gameCardEl(id);
    if(card && back.top !== null) window.scrollBy(0, card.getBoundingClientRect().top - back.top);
    else window.scrollTo(0, back.y);
  };
  const out = fn();
  if(out && typeof out.then === 'function') return out.then(v => { settle(); return v; }, e => { settle(); throw e; });
  settle();
  return out;
}

// "Submitted by Tom", "Historical record", "Approved by Shaun"... for a rated game.
function matchAttributionLine(m){
  if(m.submittedBy) return `Submitted by ${m.submittedBy}`;
  return MatchAttribution.describe(m.id, { stored: matchAttributionState, history: MATCH_SUBMITTER_HISTORY, journey: V3_JOURNEY }).text;
}

function gameEditFormHtml(id){
  return `<div class="game-edit-inline" id="editFormAnchor" data-editing="${escapeHtml(id)}">${buildEditFormHtml(id)}</div>`;
}

function renderGamesTab(){
  const box = document.getElementById('gamesView');
  const pending = extraMatchesState.filter(m=>m.status==='pending' && !deletedIdsState.includes(m.id));
  // The filtered set and the one player's record come from the view-model
  // (features/games/gamesViewModel.js -> domain/matches/gamesFilter.js); this
  // screen only draws them. A game type that no longer exists under the
  // current month/player selection has already fallen back to 'all' there,
  // BEFORE filtering -- kept in this screen's state so the select agrees.
  const gamesVm = getFilteredGamesViewModel();
  gamesType = gamesVm.type;
  const gamesTypeOptions = gamesVm.typeOptions;
  const display = gamesVm.games;

  let html = '';

  html += foldHeading('gamesFiltersToggle', 'Filters', gamesFiltersOpen,
    { summary: gamesFilterSummary(gamesTypeOptions) });
  if(gamesFiltersOpen){
    html += `<div id="gamesFiltersToggleBody"><div class="fg-controls">
      ${gamesWhenHtml()}
      ${gamesLastHtml()}
      <div class="fg-row">
        <div class="gp-head">
          <label class="fg-label" style="margin:0;">Players in match</label>
          ${gamesPlayerIds.length ? `<button type="button" class="gp-clear-all" id="gamesPlayersClear">Clear all</button>` : ''}
        </div>
        <div class="section-sub" style="margin:0 0 6px; font-size:10.5px;">Any combination — partnerships and sides are ignored. One name finds their games; four finds that exact group.</div>
        ${[0,1,2,3].map(i=>{
          const value = gamesPlayerLabels()[i] || '';
          return `<div class="gp-slot">
            <input id="gamesPlayer${i}" list="gamesPlayerNamesList" class="fg-select gp-field"
              placeholder="Player ${i+1}" value="${escapeHtml(value)}" />
            ${value ? `<button type="button" class="gp-remove" data-remove-player="${i}"
              aria-label="Remove ${escapeHtml(value)}">×</button>` : ''}
          </div>`;
        }).join('')}
        <datalist id="gamesPlayerNamesList">${allPlayerNames().map(n=>`<option value="${escapeHtml(n)}">`).join('')}</datalist>
        <div id="gamesPlayersMessage" class="section-sub" style="margin:2px 0 0; font-size:10.5px; color:var(--gold-bright);">${escapeHtml(gamesPlayersNote)}</div>
      </div>
      ${gamesExcludeHtml()}
      <div class="fg-row"><label class="fg-label">Game type</label>
        <select id="gamesTypeSelect" class="fg-select"></select>
      </div>
    </div></div>`;
  }

  // The standings site lists results and nothing else (siteMode.js): no
  // Add a game, no admin, no pending submissions.
  const standingsOnly = isStandingsMode();
  if(!standingsOnly){
  // Bigger and plainer than a fold (Shaun, 15 Nov: "more obvious").
  html += `<button type="button" class="add-game-cta${addGameExpanded ? ' is-open' : ''}" id="addGameToggle" aria-expanded="${addGameExpanded}" aria-controls="addGameBody">
    <span class="add-game-cta-icon" aria-hidden="true">＋</span>
    <span class="add-game-cta-text"><b>Add a game</b><span>${linkedRequestId ? 'Recording a game from Upcoming' : 'Submit a result, or record a rotation'}</span></span>
    <span class="add-game-cta-chev" aria-hidden="true">${addGameExpanded ? '▴' : '▾'}</span>
  </button>`;
  html += `<div id="addGameBody" class="add-game-body" style="display:${addGameExpanded ? 'block' : 'none'};">`;
  html += `<div class="fg-toggle add-game-kind" style="margin-bottom:10px;">
    <button type="button" class="fg-toggle-btn${addGameKind === 'game' ? ' active' : ''}" data-add-kind="game">Game</button>
    <button type="button" class="fg-toggle-btn${addGameKind === 'rotation' ? ' active' : ''}" data-add-kind="rotation">Rotation</button>
  </div>`;
  if(addGameKind === 'rotation') html += `<div id="agRotation">${rotationAddHtml()}</div>`;
  html += `<div id="agGameForm" style="display:${addGameKind === 'rotation' ? 'none' : 'block'};">`;
  html += identityLineHtml('Adding');
  // The one place the lifecycle is visible to the person in it: this form is
  // finishing a game that already exists in Upcoming, and submitting it will
  // clear that entry rather than leave a second copy behind.
  if(linkedRequestId){
    const linked = gameRequestsState.find(r => r.id === linkedRequestId);
    if(linked){
      const [sideA, sideB] = requestTeams(linked);
      html += `<div class="section-sub" style="color:var(--gold-bright);">Recording the agreed game
        ${escapeHtml(sideA.join(' & '))} v ${escapeHtml(sideB.join(' & '))} — submitting it removes it from Upcoming.</div>`;
    }
  }
  html += `<div class="section-sub">Anyone can submit a result — it lands below as pending until an admin approves it. Paste or type the result however it was written and it fills in the form for you to check before submitting.</div>`;
  html += `<div class="fg-controls">
    <div class="fg-row"><label class="fg-label">Quick paste</label>
      <textarea id="agQuickPaste" class="fg-select" rows="5" style="width:100%; font-family:monospace; resize:vertical;" placeholder="Any of these work:
Rishi &amp; Fatch beat Tom &amp; Topsy 6-0 6-2
Tom/Topsy lost to Rishi/Fatch 6-0, 6-2
Rishi Fatch v Tom Topsy 6-0 6-2
or a team per line with 🏆 and the sets"></textarea>
    </div>
    <div class="fg-row"><button class="preset-btn" id="agQuickParse" style="width:100%;">Read result &amp; fill the form</button></div>
    <div id="agQuickMessage" class="section-sub"></div>
  </div>`;
  html += `<div class="section-sub">Or fill in the fields directly. New games go into Pending below until an admin approves them — nothing here affects ratings until then.</div>`;
  html += `<div class="fg-controls">
    <div class="fg-row"><label class="fg-label">Date</label><input id="agDate" type="date" class="fg-select" /></div>
    <div class="fg-row"><label class="fg-label">Match type</label>
      <div class="fg-toggle" id="agTypeToggle">
        <button class="fg-toggle-btn active" data-type="doubles">Doubles</button>
        <button class="fg-toggle-btn" data-type="singles">Singles</button>
      </div>
    </div>
    <div class="fg-row"><label class="fg-label">Outcome</label>
      <div class="fg-toggle" id="agOutcomeToggle">
        <button class="fg-toggle-btn active" data-outcome="decisive">Finished</button>
        <button class="fg-toggle-btn" data-outcome="draw">Not finished / draw</button>
      </div>
    </div>
    <div class="fg-row"><label class="fg-label" id="agTeamALabel">Team A (winners)</label>
      <input id="agA1" list="playerNamesList" class="fg-select" placeholder="Player name" style="margin-bottom:6px;" />
      <input id="agA2" list="playerNamesList" class="fg-select" placeholder="Partner (leave blank for singles)" />
    </div>
    ${swapTeamsButtonHtml('agSwapTeams')}
    <div class="fg-row"><label class="fg-label" id="agTeamBLabel">Team B (losers)</label>
      <input id="agB1" list="playerNamesList" class="fg-select" placeholder="Player name" style="margin-bottom:6px;" />
      <input id="agB2" list="playerNamesList" class="fg-select" placeholder="Partner (leave blank for singles)" />
    </div>
    <datalist id="playerNamesList">${entryPlayerNames().map(n=>`<option value="${n}">`).join('')}</datalist>
    <div class="fg-row"><label class="fg-label" id="agSetsLabel">Set scores (Team A – Team B)</label>
      <div id="agSets"></div>
      <button class="preset-btn" id="agAddSet" style="margin-top:6px;">+ Add set</button>
    </div>
    <div class="fg-row" id="agNewPlayerRow" style="display:none;">
      <label class="fg-label" style="color:var(--gold-bright);">New player(s) detected — pick a starting tier</label>
      <div id="agNewPlayerTiers"></div>
    </div>
    <div class="fg-row">
      <button class="tab-btn active" id="agSubmit" style="width:100%;">Submit for approval</button>
    </div>
    <div id="agMessage" class="section-sub"></div>
  </div>`;
  html += `</div>`; // close agGameForm
  html += `</div>`; // close addGameBody

  }
  if(standingsOnly){ /* no admin on the standings site */ }
  else if(!isUnlocked){
    html += `<div class="section-heading">🔒 Admin actions</div>`;
    html += `<div class="section-sub">Approving, editing, or deleting a game needs the admin password.</div>`;
    html += buildLockScreenHtml();
  } else {
    html += `<div class="fg-controls">
      <div class="fg-row"><button class="preset-btn" id="gamesLockNowBtn">🔒 Lock admin area</button></div>
      <div id="gamesMessage" class="section-sub"></div>
    </div>`;
  }

  const pendingFiltered = PlayerFilter.filter(pending, gamesPlayerIds, playerIdFor);

  // Approving the last submission empties the list above, and the outcome of
  // that approval (and its scorecard) must not vanish with it.
  if(!pendingFiltered.length && approvalMessage && isUnlocked){
    html += `<div class="section-sub approval-outcome" style="color:var(--gold-bright);">${approvalMessage}</div>`;
  }

  if(pendingFiltered.length > 0 && !standingsOnly){
    html += `<div class="section-heading">⏳ Pending approval (${pendingFiltered.length})</div>`;
    html += `<div class="section-sub">Submitted but not yet counted in any rating. Approving a game rates it: it joins the record and moves the four players' ratings.</div>`;
    if(approvalMessage) html += `<div class="section-sub" style="color:var(--gold-bright);">${approvalMessage}</div>`;
    pendingFiltered.forEach(m=>{
      const titleText = m.isDraw
        ? `${m.winners.join(' & ')} vs ${m.losers.join(' & ')} <span class="strength-pill" style="margin-left:6px;">DRAW</span>`
        : `<span style="color:var(--green);">${m.winners.join(' & ')}</span> <span style="color:var(--text-dim); font-weight:400;">def</span> <span style="color:var(--red);">${m.losers.join(' & ')}</span>`;
      let pendingCardStyle = '';
      const pendingFocus = gamesFocusName();
      if(pendingFocus && !m.isDraw){
        const playerWon = m.winners.includes(pendingFocus);
        pendingCardStyle = playerWon
          ? 'background:rgba(90,156,90,0.12); border-color:rgba(90,156,90,0.4);'
          : 'background:rgba(181,69,63,0.12); border-color:rgba(181,69,63,0.4);';
      }
      html += `<div class="callout-card" data-game-card="${escapeHtml(m.id)}" style="${pendingCardStyle}">
        <div class="cc-title">${titleText}</div>
        <div class="cc-detail">${m.date} · ${m.sets.map(s=>s.join('-')).join(', ')} · submitted by ${m.submittedBy} (${fmtRelative(m.submittedAt)})</div>
        ${isUnlocked ? `<div class="difficulty-row" style="margin-top:8px;">
          <button class="preset-btn" data-approve="${m.id}" style="flex:1; color:var(--green); border-color:var(--green);">Approve</button>
          <button class="preset-btn" data-reject="${m.id}" style="flex:1; color:#e8a5a1; border-color:var(--red);">Reject</button>
          <button class="preset-btn" data-edit="${m.id}" style="flex:1;">Edit</button>
        </div>` : `<div class="section-sub" style="margin-top:6px;">🔒 Unlock above to approve, reject, or edit</div>`}
        ${isUnlocked && editingMatchId === m.id ? gameEditFormHtml(m.id) : ''}
        ${approvalPlan && approvalPlan.submissionId === m.id ? buildApprovalConfirmHtml() : ''}
      </div>`;
    });
  }

  const focusName = gamesFocusName();
  const groupLabel = PlayerFilter.summary(gamesPlayerLabels());
  const gamesHeading = focusName
    ? `📋 ${escapeHtml(focusName)}'s games (${display.length})`
    : (groupLabel
      ? `📋 Games with ${escapeHtml(groupLabel)} (${display.length})`
      : `📋 All games (${display.length})`);
  html += `<div class="section-heading">${gamesHeading}</div><!--games-list-->`;
  // Counted by the view-model from `display` itself -- the list drawn below --
  // never re-queried.
  html += gamesRecordHtml(gamesVm.record, gamesTypeOptions);
  html += gamesGroupRecordHtml(gamesVm.records, gamesTypeOptions);
  html += gamesPictureButtonHtml(gamesVm);
  html += `<div class="section-sub">Newest first, grouped by day. Tap a game to see the full breakdown.</div>`;
  const idToIdx = {};
  ALL_MATCHES.forEach((m,i)=>{ idToIdx[m.id] = i; });
  let lastDate = null;
  const dayHead = (date) => {
    if(date === lastDate) return;
    html += `<div class="section-heading" style="margin-top:16px; font-size:12px; color:var(--gold-soft); text-transform:uppercase; letter-spacing:.04em;">${dayLabel(date)}</div>`;
    lastDate = date;
  };
  // Rotations sit in the list on their day (Shaun, 15 Nov), first on that
  // day; they are never counted in the figures above (rotations.js).
  const sessions = rotationSessionsShownSafe();
  const flushSessions = (beforeOrOn) => {
    while(sessions.length && sessions[0].date >= beforeOrOn){
      const s = sessions.shift();
      dayHead(s.date);
      html += rotationCardHtml(s);
    }
  };
  display.forEach(m=>{
    flushSessions(m.date);
    dayHead(m.date);
    const isBase = m.id.startsWith('base_');
    const edit = matchEditsState[m.id];
    let metaLine = isBase ? 'Historical record' : escapeHtml(matchAttributionLine(m));
    if(edit) metaLine += ` · edited by ${edit.editedBy} (${fmtRelative(edit.editedAt)})`;
    const unverifiedTag = m.verified === false ? `<span class="strength-pill" style="color:#e8a5a1; border-color:var(--red); margin-left:6px;">Pre-June · single-sourced</span>` : '';
    const isExpanded = expandedGameId === m.id;
    // Draws are deliberately absent from MATCHES: they are not wins or losses
    // and must not enter any record. They ARE rated, though, so their detail
    // comes straight from the engine's recorded facts instead.
    const enriched = m.isDraw ? null : (MATCHES[idToIdx[m.id]] || null);
    const drawTag = m.isDraw ? `<span class="strength-pill" style="margin-left:6px;">DRAW · not finished</span>` : '';
    // Tiers as they were ON THE DAY. A player promoted in August shows as B on
    // a June card, because that is the match that was played.
    const sideA = namesWithHistoricalTier(m.winners, m.date);
    const sideB = namesWithHistoricalTier(m.losers, m.date);
    const titleText = m.isDraw
      ? `${sideA} vs ${sideB}${drawTag}${unverifiedTag}`
      : `<span style="color:var(--green);">${sideA}</span> <span style="color:var(--text-dim); font-weight:400;">def</span> <span style="color:var(--red);">${sideB}</span>${unverifiedTag}`;
    // A draw is not a win or a loss for anyone, but it IS rated: the engine
    // scores the result at 0.5 and moves every player accordingly. Saying it
    // "doesn't affect any rating" was simply untrue.
    // The scorecard is the canonical card for a played match; the expanded
    // detail opens it rather than repeating it.
    const detailContent = isExpanded
      ? (isUnlocked ? '' : `<div class="cc-meta cc-meta-open">${metaLine}</div>`)
        + `<div class="msc-open-row">${scorecardButtonHtml(m.id)}</div>`
        + (m.isDraw ? buildDrawDetailBlock(m) : (enriched ? buildMatchDetailBlock(enriched, false) : ''))
      : '';
    let cardStyle = '';
    if(focusName && !m.isDraw){
      const playerWon = m.winners.includes(focusName);
      cardStyle = playerWon
        ? 'background:rgba(90,156,90,0.12); border-color:rgba(90,156,90,0.4);'
        : 'background:rgba(181,69,63,0.12); border-color:rgba(181,69,63,0.4);';
    }
    // Filtering to one player makes this list that player's -- the card is even
    // tinted by their result -- so the score is read from their side. With no
    // filter the list is neutral: winner order, said out loud.
    const gamesViewerName = focusName;
    const scoreText = gamesViewerName
      ? scoreForViewer(m, playerIsOnStoredWinningSide(m, gamesViewerName))
      : m.sets.map(s=>s.join('-')).join(', ');
    // A decisive card's title already reads "X def Y", which binds the score
    // order on its own -- repeating it under every card is noise. A draw says
    // "X vs Y" and binds nothing, and a filtered list is read from one
    // player's side, so those two say it out loud.
    const scoreBinding = gamesViewerName
      ? ` <span style="font-size:10.5px; color:var(--text-dim);">(${gamesViewerName}'s games first)</span>`
      : (m.isDraw ? ` <span style="font-size:10.5px; color:var(--text-dim);">(${m.winners.join(' & ')} first)</span>` : '');
    // A staged correction keeps its own card open, so the blast-radius panel
    // can never be collapsed out of sight while it is waiting to be confirmed.
    const hasStagedFix = !!(matchFixPlan && matchFixPlan.change
      && (matchFixPlan.change.matchId === m.id
        || (matchFixPlan.change.match && matchFixPlan.change.match.id === m.id)));
    const isEditing = isUnlocked && editingMatchId === m.id;
    const isManaging = isUnlocked && (managingGameId === m.id || hasStagedFix || isEditing);

    // Manage sits on the score line, not beside the matchup. On a narrow
    // iPhone a button in the title row squeezed four names into a column and
    // wrapped them. Who submitted it lives behind Manage, and in the opened
    // card for everyone else (Shaun, 15 Dec: "The aim is to get more games
    // shown on the screen").
    html += `<div class="callout-card" data-game-card="${escapeHtml(m.id)}" data-attribution="${metaLine.replace(/"/g, '&quot;')}" style="${cardStyle}">
      <div class="game-card-head">
        <div class="game-card-clickable" data-gameid="${m.id}" style="cursor:pointer; min-width:0; flex:1;">
          <div class="cc-title">${titleText}</div>
          <div class="cc-meta-row">
            <div class="cc-detail">${scoreText}${matchNoteMarkHtml(m.id)}${scoreBinding}${m.note?' · '+m.note:''}</div>
            ${isUnlocked ? `<button class="game-manage-btn${isManaging ? ' open' : ''}" data-manage="${m.id}"
              aria-expanded="${isManaging}" title="${isManaging ? 'Hide admin actions' : 'Correct or remove this game'}">${isManaging ? 'Close' : '··· Manage'}</button>` : ''}
          </div>
          ${matchNoteLineHtml(m.id)}
          ${detailContent}
        </div>
      </div>
      ${isManaging ? `<div class="game-manage-body">
        <div class="cc-meta cc-meta-open">${metaLine}</div>
        ${isEditing ? gameEditFormHtml(m.id) : `<div class="difficulty-row match-action-row">
          <button class="preset-btn match-action" data-edit="${m.id}" style="flex:1;">Correct match<span class="match-action-sub">Change the score or the players</span></button>
          <button class="preset-btn match-action match-action-destructive" data-delete="${m.id}" style="flex:1;">Remove and replay<span class="match-action-sub">Delete this match from the record</span></button>
        </div>
        <div class="section-sub" style="margin-top:4px; font-size:10.5px;">${MATCH_CORRECTION_NOTE}</div>
        ${matchForfeitPanelHtml(m)}
        ${matchLatePanelHtml(m)}
        ${matchNoteEditorHtml(m.id)}`}
        ${hasStagedFix ? buildMatchFixConfirmHtml() : ''}
      </div>` : ''}
    </div>`;
  });
  flushSessions('');

  // A game being edited that the current filters do not list still gets its
  // form, at the head of the list rather than out of reach.
  if(isUnlocked && editingMatchId && !html.includes(`data-editing="${escapeHtml(editingMatchId)}"`) && findMatchById(editingMatchId)){
    const form = `<div class="callout-card" data-game-card="${escapeHtml(editingMatchId)}">${gameEditFormHtml(editingMatchId)}</div>`;
    html = html.includes('<!--games-list-->') ? html.replace('<!--games-list-->', form) : html + form;
  }

  box.innerHTML = html;
  wireGamesPicture(gamesVm);
  wireRotations();
  box.querySelectorAll('[data-add-kind]').forEach(b => {
    b.onclick = () => { addGameKind = b.dataset.addKind; if(addGameKind === 'rotation') ensureRotationDraft(); else { rotationEditing = null; rotationDraft = null; rotationPlan = null; } renderGamesTab(); };
  });

  box.querySelectorAll('.game-card-clickable').forEach(el=>{
    el.onclick = (ev)=>{
      // A disclosure inside the card is its own control. Without this, clicking
      // "See full calculation" bubbled up here, collapsed the card and
      // re-rendered it -- so the disclosure looked completely inert. It worked
      // on the profile card only because that card has no click handler.
      if(ev.target.closest && ev.target.closest('details')) return;
      // The scorecard button opens its own sheet (one delegated listener);
      // it must not also collapse the card behind it.
      if(ev.target.closest && ev.target.closest('[data-scorecard]')) return;
      const id = el.dataset.gameid;
      expandedGameId = (expandedGameId === id) ? null : id;
      renderGamesTab();
    };
  });

  document.getElementById('gamesFiltersToggle').onclick = ()=>{
    gamesFiltersOpen = !gamesFiltersOpen;
    renderGamesTab();
  };

  // A shut panel has no selects, so every one of these has to tolerate being
  // absent. The values they read and write are module state, not DOM state,
  // so nothing is lost while they are away.
  const typeSelect = document.getElementById('gamesTypeSelect');
  if(typeSelect){
    const opt = (v, label, count) => `<option value="${v}" ${v===gamesType?'selected':''}>${label}${count===undefined?'':` (${count})`}</option>`;
    let html = opt('all', 'All game types');
    if(gamesTypeOptions.categories.length){
      html += `<optgroup label="Tier make-up">` + gamesTypeOptions.categories.map(o=>opt(o.value, o.label, o.count)).join('') + `</optgroup>`;
    }
    if(gamesTypeOptions.matchups.length){
      html += `<optgroup label="Matchup">` + gamesTypeOptions.matchups.map(o=>opt(o.value, o.label, o.count)).join('') + `</optgroup>`;
    }
    typeSelect.innerHTML = html;
    typeSelect.value = gamesType;
    typeSelect.addEventListener('change', e=>{
      gamesType = e.target.value;
      renderGamesTab();
    });
  }

  wireGamesWhen();
  wireGamesLast();
  wireGamesExclude();

  const playerFields = [0,1,2,3].map(i => document.getElementById(`gamesPlayer${i}`)).filter(Boolean);
  if(playerFields.length){
    const known = new Map(PLAYERS.map(p => [p.name.toLowerCase(), p.name]));
    const applyFields = ()=>{
      const message = document.getElementById('gamesPlayersMessage');
      const typed = playerFields.map(el => el.value.trim());
      const unknown = [];
      const repeated = [];
      const chosen = [];
      const seen = new Set();
      typed.forEach(v=>{
        if(!v) return;
        const canonicalLabel = known.get(v.toLowerCase());
        if(!canonicalLabel){ unknown.push(v); return; }
        // "A player must not appear twice in the selector": a repeat is a
        // filter that can never match anything, so it is refused rather than
        // quietly narrowed to nothing.
        if(seen.has(canonicalLabel)){ repeated.push(canonicalLabel); return; }
        seen.add(canonicalLabel);
        chosen.push(canonicalLabel);
      });
      setGamesPlayerFilter(chosen);   // clears the note; the new one is set below
      const notes = [];
      if(unknown.length) notes.push(`Not a player: ${unknown.join(', ')}`);
      if(repeated.length) notes.push(`${repeated.join(', ')} can only be picked once`);
      gamesPlayersNote = notes.join(' · ');
      if(message) message.textContent = gamesPlayersNote;
      return notes.length === 0;
    };
    playerFields.forEach(el=>{
      // `change` rather than `input`, so the list does not re-filter (and the
      // panel re-render does not steal focus) on every keystroke.
      el.addEventListener('change', ()=>{ applyFields(); renderGamesTab(); });
    });
    // Clear all. Only rendered while something is selected, so tapping it
    // always does something -- and it leaves Month and Game type exactly
    // where they were: this clears the player selection, not the filters.
    const clearBtn = document.getElementById('gamesPlayersClear');
    if(clearBtn) clearBtn.onclick = ()=>{
      gamesPlayerIds = [];
      gamesPlayersNote = '';
      renderGamesTab();
    };

    // And one at a time. A four-player search is usually wrong by one name,
    // and emptying a text field by hand on a phone to fix that is not a
    // remove affordance -- it is a chore with a keyboard in the way.
    document.querySelectorAll('[data-remove-player]').forEach(btn=>{
      btn.onclick = ()=>{
        const i = Number(btn.dataset.removePlayer);
        const kept = gamesPlayerLabels().filter((_, idx) => idx !== i);
        setGamesPlayerFilter(kept);
        renderGamesTab();
      };
    });
  }

  // ===== Add a game (always available, not gated by admin lock) =====
  if(standingsOnly) return;
  document.getElementById('addGameToggle').onclick = ()=>{
    addGameExpanded = !addGameExpanded;
    if(!addGameExpanded) linkedRequestId = null; // abandoning the form -- don't carry the link into an unrelated later submission
    // Re-rendered rather than shown/hidden, so the heading's chevron and its
    // summary are drawn from the same state as the body.
    renderGamesTab();
  };

  wireIdentityLines(box);

  const today = new Date().toISOString().slice(0,10);
  document.getElementById('agDate').value = today;

  document.querySelectorAll('#agTypeToggle .fg-toggle-btn').forEach(b=>{
    b.onclick = ()=>{
      document.querySelectorAll('#agTypeToggle .fg-toggle-btn').forEach(x=>x.classList.remove('active'));
      b.classList.add('active');
      const isSingles = b.dataset.type==='singles';
      document.getElementById('agA2').style.display = isSingles ? 'none' : 'block';
      document.getElementById('agB2').style.display = isSingles ? 'none' : 'block';
    };
  });

  function updateOutcomeLabels(isDraw){
    document.getElementById('agTeamALabel').textContent = isDraw ? 'Team A' : 'Team A (winners)';
    document.getElementById('agTeamBLabel').textContent = isDraw ? 'Team B' : 'Team B (losers)';
    document.getElementById('agSetsLabel').textContent = isDraw ? 'Set scores (Team A – Team B) — as played, doesn\'t need a winning side' : 'Set scores (Team A – Team B)';
  }
  document.querySelectorAll('#agOutcomeToggle .fg-toggle-btn').forEach(b=>{
    b.onclick = ()=>{
      document.querySelectorAll('#agOutcomeToggle .fg-toggle-btn').forEach(x=>x.classList.remove('active'));
      b.classList.add('active');
      updateOutcomeLabels(b.dataset.outcome === 'draw');
    };
  });

  renderAddGameSets();
  document.getElementById('agAddSet').onclick = ()=>{
    if(addGameSets.length>=5) return;
    addGameSets.push({w:'',l:''});
    renderAddGameSets();
  };

  const readQuickPaste = ()=>{
    const msg = document.getElementById('agQuickMessage');
    const raw = document.getElementById('agQuickPaste').value;
    const result = parseQuickEntryText(raw);
    msg.style.color = '';
    // How it was read, and anything to check -- so a misreading is obvious
    // before anyone submits.
    const list = (items, cls) => items.length ? `<ul class="ag-read-list ${cls}">${items.map(t => `<li>${escapeHtml(t)}</li>`).join('')}</ul>` : '';
    if(!result.winners){
      msg.innerHTML = `<div class="ag-read is-problem">${list(result.problems, 'is-problem')}</div>`;
      return;
    }
    msg.innerHTML = `<div class="ag-read${result.ok ? '' : ' is-problem'}">
      <div class="ag-read-line">${escapeHtml(ResultParse.describe(result))}</div>
      ${list(result.problems, 'is-problem')}${list(result.warnings, 'is-warning')}${list(result.notes, 'is-note')}
      <div class="ag-read-foot">${result.ok ? 'Filled in below — check it, then Submit.' : 'Filled in what it could below — fix the above, then Submit.'}</div>
    </div>`;
    if(result.date){ const d = document.getElementById('agDate'); if(d) d.value = result.date; }

    const typeBtn = document.querySelector(`#agTypeToggle .fg-toggle-btn[data-type="${result.isSingles ? 'singles' : 'doubles'}"]`);
    if(typeBtn) typeBtn.click();

    const outcomeBtn = document.querySelector(`#agOutcomeToggle .fg-toggle-btn[data-outcome="${result.isDraw ? 'draw' : 'decisive'}"]`);
    if(outcomeBtn) outcomeBtn.click();

    document.getElementById('agA1').value = result.winners[0] || '';
    document.getElementById('agA2').value = result.winners[1] || '';
    document.getElementById('agB1').value = result.losers[0] || '';
    document.getElementById('agB2').value = result.losers[1] || '';

    addGameSets = result.sets.length ? result.sets.map(([w,l])=>({ w: String(w), l: String(l) })) : [{w:'', l:''}];
    renderAddGameSets();
    checkForNewPlayers();

  };
  document.getElementById('agQuickParse').onclick = readQuickPaste;
  // A paste is read straight away; typing waits for the button.
  document.getElementById('agQuickPaste').addEventListener('paste', ()=> setTimeout(readQuickPaste, 0));

  ['agA1','agA2','agB1','agB2'].forEach(id=>{
    document.getElementById(id).addEventListener('input', checkForNewPlayers);
  });
  document.getElementById('agSwapTeams').onclick = ()=>{
    swapTeamInputs('ag');
    addGameSets = addGameSets.map(x => ({ w: x.l, l: x.w }));
    renderAddGameSets();
    checkForNewPlayers();
  };

  document.getElementById('agSubmit').onclick = submitNewGame;

  if(!isUnlocked){
    wireLockScreen(renderGamesTab);
    return;
  }

  document.getElementById('gamesLockNowBtn').onclick = async ()=>{
    await lockAdminArea();
    renderGamesTab();
  };

  wireMatchFix();
  wireMatchNoteEditors(document.getElementById('gamesView'));
  if(matchFixMessage){
    const msg = document.getElementById('gamesMessage');
    if(msg) msg.innerHTML = `<span style="color:${/failed|cannot|Nothing was changed/.test(matchFixMessage)?'var(--red)':'var(--gold-bright)'};">${matchFixMessage}</span>`;
    // And beside what was pressed: the top of the screen is out of sight from
    // a game being edited or managed further down (12 Nov: Save changes
    // "isn't showing the next stage" -- it had been refused, up there).
    if(!matchFixBusy && !matchFixPlan && !/^(Corrected|Removed) and replayed/.test(matchFixMessage)){
      const ed = editingMatchId && document.getElementById('edMessage');
      const card = managingGameId && gameCardEl(managingGameId);
      const slot = ed || (card && (card.querySelector('[data-late-panel]') || card.querySelector('[data-forfeit-panel]')));
      if(slot){
        const near = ed || slot.appendChild(Object.assign(document.createElement('div'), { className: 'section-sub match-fix-near' }));
        near.innerHTML = `<span style="color:var(--red);">${escapeHtml(matchFixMessage)}</span>`;
      }
    }
  }

  box.querySelectorAll('[data-approve]').forEach(btn=>{
    btn.onclick = ()=> prepareApproval(btn.dataset.approve);
  });
  const approveConfirm = document.getElementById('approveConfirmBtn');
  if(approveConfirm) approveConfirm.onclick = commitApproval;
  box.querySelectorAll('input[name="fxChoice"]').forEach(r=>{
    r.onchange = ()=>{ if(approvalPlan){ approvalPlan.fixtureChoice = r.value; renderGamesTab(); } };
  });
  const approveCancel = document.getElementById('approveCancelBtn');
  if(approveCancel) approveCancel.onclick = ()=>{ approvalPlan = null; approvalMessage = 'Cancelled — nothing was rated.'; renderGamesTab(); };
  box.querySelectorAll('[data-reject]').forEach(btn=>{
    btn.onclick = ()=> rejectMatch(btn.dataset.reject);
  });
  box.querySelectorAll('[data-forfeit-stage]').forEach(btn=>{
    btn.onclick = ()=>{
      const who = btn.closest('[data-forfeit-panel]').querySelector('[data-forfeit-who]').value;
      if(!who){ matchFixMessage = 'Choose who quit.'; renderGamesTab(); return; }
      managingGameId = btn.dataset.forfeitStage;
      withGameAnchor(btn.dataset.forfeitStage, () => stageForfeit(btn.dataset.forfeitStage, who));
    };
  });
  box.querySelectorAll('[data-late-stage]').forEach(btn=>{
    btn.onclick = ()=>{
      const who = [...btn.closest('[data-late-panel]').querySelectorAll('[data-late-who]:checked')].map(x => x.value);
      if(!who.length){ matchFixMessage = 'Tick who was late.'; renderGamesTab(); return; }
      managingGameId = btn.dataset.lateStage;
      withGameAnchor(btn.dataset.lateStage, () => stageLate(btn.dataset.lateStage, who));
    };
  });
  box.querySelectorAll('[data-late-remove]').forEach(btn=>{
    btn.onclick = ()=>{ managingGameId = btn.dataset.lateRemove; withGameAnchor(btn.dataset.lateRemove, () => removeLate(btn.dataset.lateRemove)); };
  });
  box.querySelectorAll('[data-forfeit-remove]').forEach(btn=>{
    btn.onclick = ()=>{ managingGameId = btn.dataset.forfeitRemove; withGameAnchor(btn.dataset.forfeitRemove, () => removeForfeit(btn.dataset.forfeitRemove)); };
  });
  box.querySelectorAll('[data-edit]').forEach(btn=>{
    // A forfeit's sides leave the partner out, so the ordinary correction
    // form cannot see him: remove the forfeit first, then correct the match.
    if(matchForfeitOf(btn.dataset.edit)){ btn.onclick = ()=>{ matchFixMessage = 'This match is a forfeit. Remove the forfeit first, then correct it.'; renderGamesTab(); }; return; }
    if(matchLateOf(btn.dataset.edit)){ btn.onclick = ()=>{ matchFixMessage = 'This match has a late penalty. Remove it first, then correct the match.'; renderGamesTab(); }; return; }
    btn.onclick = ()=> openGameEditor(btn.dataset.edit);
  });
  // One card's actions open at a time. Tapping Manage again closes it, and a
  // staged correction is cancelled rather than left hanging invisibly behind a
  // collapsed card.
  box.querySelectorAll('[data-manage]').forEach(btn=>{
    btn.onclick = ()=>{
      const id = btn.dataset.manage;
      // Close on a game being edited closes the editor too, as Cancel would.
      if(editingMatchId === id){
        closeGameEditor(id, ()=>{ managingGameId = null; editingMatchId = null; matchFixReset(); renderGamesTab(); });
        return;
      }
      if(managingGameId === id){ managingGameId = null; matchFixReset(); }
      else { managingGameId = id; matchFixPlan = null; matchFixMessage = ''; }
      renderGamesTab();
    };
  });

  // Only rated matches carry [data-delete]; a pending submission is rejected,
  // not removed. Removal no longer arms the button first: the blast-radius
  // panel IS the confirmation, and it now says "Remove and replay" in as many
  // words. Two confirmations, one of them invisible, is how a first click
  // came to look like nothing happening.
  box.querySelectorAll('[data-delete]').forEach(btn=>{
    btn.onclick = ()=>{ deleteMatch(btn.dataset.delete); };
  });

  if(editingMatchId) wireEditForm(editingMatchId);
}

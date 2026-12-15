// ===================== RESULTS › PLAYERS =====================
// One player's games, split by partner, by opponent, by the opponents' tier
// on the day and by month (Shaun, 13 Dec: "a dedicated data centre/zone where
// we can look at all the previous results, split by player, do head to head
// comparisons etc."). The Results tab holds it between the Games log and
// Head to head.
//
// It shares the Games log's When and Leave out filters (one state, drawn on
// both screens through gamesFilterCtx), so moving between Games and Players
// keeps the period and what is left out. The games come from the same
// view-model as the log (getFilteredGamesViewModel, every game type) and the
// counting from domain/matches/playerBreakdown.js, so this screen's headline
// is the Games log's record line for the same player.
//
// A partner row opens the Games log for the two of them; an opponent row
// opens Head to head.

let resultsPlayerName = null;          // whose breakdown; null = the viewer, else the first player
let resultsFiltersOpen = false;
const resultsShowAll = { partners: false, opponents: false };
// Every part starts folded (Shaun, 15 Dec: "Have this screen auto collapsed as default").
const resultsPartOpen = { partners: false, opponents: false, tiers: false, months: false };
const RESULTS_ROWS_SHOWN = 8;

const RESULTS_FILTER_CTX = {
  prefix: 'pr',
  root: () => document.getElementById('pstatsView'),
  rerender: () => renderPlayerResults(),
  list: 'prPlayerNamesList',
};

function resultsPlayerChoices(){
  return allPlayerNames().slice().sort((a, b) => a.localeCompare(b));
}

function resultsCurrentPlayer(){
  const names = resultsPlayerChoices();
  if(resultsPlayerName && names.includes(resultsPlayerName)) return resultsPlayerName;
  const viewer = typeof getCurrentViewer === 'function' ? getCurrentViewer() : null;
  if(viewer && names.includes(viewer.name)) return viewer.name;
  return names[0] || null;
}

// The filtered games for one player and the breakdown over them.
function playerResultsModel(name){
  const id = playerIdFor(name);
  const f = Object.assign(gamesFilterState(), { playerIds: [id], type: 'all' });
  const vm = getFilteredGamesViewModel(f);
  const b = PlayerBreakdown.build(vm.games, id, {
    toId: playerIdFor,
    label: (key, shown) => displayNameFor(playerIdFor(shown)),
    tierAt: (n, date) => (typeof historicalTierOf === 'function' ? historicalTierOf(n, date) : null),
    monthOf: (date) => Period.calendar.of(date),
    MatchOutcome,
  });
  return { id, games: vm.games, breakdown: b };
}

function resultsRecordCells(r){
  return `<td>${r.played}</td><td style="color:var(--green);">${r.wins}</td><td style="color:var(--text-dim);">${r.draws}</td>`
    + `<td style="color:var(--red);">${r.losses}</td><td class="gp-group-pct">${r.played ? `${r.winpct}%` : '–'}</td>`;
}

function resultsTableHtml(part, firstHead, rows, rowHtml, note){
  const all = part in resultsShowAll ? resultsShowAll[part] : true;
  const shown = all ? rows : rows.slice(0, RESULTS_ROWS_SHOWN);
  const more = rows.length - shown.length;
  return `${note ? `<div class="section-sub pr-note">${note}</div>` : ''}
    <table class="gp-group-table pr-table" data-pr-part="${part}"><thead><tr><th>${firstHead}</th><th>P</th><th>W</th><th>D</th><th>L</th><th>Win</th></tr></thead><tbody>
    ${shown.map(rowHtml).join('')}
    </tbody></table>
    ${more > 0 ? `<button type="button" class="preset-btn pr-more" data-pr-more="${part}">Show all ${rows.length}</button>`
      : (part in resultsShowAll && all && rows.length > RESULTS_ROWS_SHOWN ? `<button type="button" class="preset-btn pr-more" data-pr-more="${part}">Show fewer</button>` : '')}`;
}

function resultsPartHtml(part, label, count, body){
  const open = resultsPartOpen[part];
  return foldHeading(`prPart_${part}`, label, open, { summary: String(count), bodyId: `prPart_${part}Body` })
    + (open ? `<div id="prPart_${part}Body" class="pr-part">${body}</div>` : '');
}

// Same-tier games (Shaun, 15 Dec): all four on court in one tier on the day.
function resultsSameTierHtml(rows){
  const head = `<div class="pr-subhead">Same-tier games</div>`;
  if(!rows.length) return head + `<div class="section-sub pr-note">No games with all four in the same tier.</div>`;
  return head + resultsTableHtml('sameTier', 'All four', rows,
    (r) => `<tr data-same-tier="${escapeHtml(r.tier)}"><td>All Tier ${escapeHtml(r.tier)}</td>${resultsRecordCells(r)}</tr>`,
    'Games where everyone on court, this player included, was in the same tier on the day.');
}

function renderPlayerResults(){
  const box = document.getElementById('pstatsView');
  if(!box) return;
  const name = resultsCurrentPlayer();
  let html = `<div class="pr-inner">`;
  if(!name){
    box.innerHTML = html + `<div class="section-sub">No players yet.</div></div>`;
    return;
  }
  const ctx = Object.assign({ focusId: playerIdFor(name) }, RESULTS_FILTER_CTX);
  const model = playerResultsModel(name);
  const b = model.breakdown, rec = b.record;
  const exText = gamesExcludeText(ctx);

  html += `<div class="fg-controls pr-pick"><div class="fg-row"><label class="fg-label" for="prPlayer">Player</label>
    <select id="prPlayer" class="fg-select" data-native="1">${resultsPlayerChoices().map(n => `<option value="${escapeHtml(n)}"${n === name ? ' selected' : ''}>${escapeHtml(n)}</option>`).join('')}</select></div></div>`;

  html += foldHeading('prFiltersToggle', 'Filters', resultsFiltersOpen,
    { summary: [gamesMonthText()].concat(resultsLastText() ? [resultsLastText()] : []).concat(exText ? [exText] : []).map(escapeHtml).join(' · ') });
  if(resultsFiltersOpen){
    html += `<div id="prFiltersToggleBody"><div class="fg-controls">
      ${gamesWhenHtml(ctx)}
      ${gamesLastHtml(ctx)}
      ${gamesExcludeHtml(ctx)}
      <datalist id="prPlayerNamesList">${allPlayerNames().map(n => `<option value="${escapeHtml(n)}">`).join('')}</datalist>
    </div></div>`;
  }

  const context = [name, gamesMonthText()].concat(resultsLastText() ? [resultsLastText()] : []).concat(exText ? [exText] : []).map(escapeHtml).join(' · ');
  const attrs = `data-played="${rec.played}" data-wins="${rec.wins}" data-draws="${rec.draws}" data-losses="${rec.losses}"`;
  if(!rec.played){
    html += `<div class="gp-record gp-record-empty" id="prRecord" ${attrs}><div class="gp-record-context">${context}</div>
      <div class="gp-record-line">No games match these filters</div></div></div>`;
    box.innerHTML = html;
    wirePlayerResults(ctx);
    return;
  }
  const count = (n, one, many) => `<b>${n}</b> ${n === 1 ? one : many}`;
  html += `<div class="gp-record" id="prRecord" ${attrs} data-winpct="${rec.winpct}">
    <div class="gp-record-context">${context}</div>
    <div class="gp-record-line">${[count(rec.played, 'played', 'played'), count(rec.wins, 'win', 'wins'), count(rec.draws, 'draw', 'draws'), count(rec.losses, 'loss', 'losses')].join(' · ')}</div>
    <div class="gp-record-pct">${rec.winpct}% win rate</div>
  </div>
  <button type="button" class="preset-btn pr-games-btn" id="prSeeGames">See the ${rec.played} game${rec.played === 1 ? '' : 's'}</button>`;

  const person = (kind) => (r) => `<tr data-player="${escapeHtml(r.label)}"><td><button type="button" class="pr-link" data-pr-${kind}="${escapeHtml(r.label)}">${escapeHtml(r.label)}</button></td>${resultsRecordCells(r)}</tr>`;
  if(b.partners.length){
    html += resultsPartHtml('partners', 'With each partner', b.partners.length,
      resultsTableHtml('partners', 'Partner', b.partners, person('partner'), 'Tap a partner for your games together.'));
  }
  if(b.opponents.length){
    html += resultsPartHtml('opponents', 'Against each opponent', b.opponents.length,
      resultsTableHtml('opponents', 'Opponent', b.opponents, person('opponent'), 'A game counts once against each of the two. Tap a name for Head to head.'));
  }
  if(b.tiers.length){
    html += resultsPartHtml('tiers', 'Against each tier', b.tiers.length,
      resultsTableHtml('tiers', 'Opponents', b.tiers, (r) => `<tr data-tier="${escapeHtml(r.tier)}"><td>Tier ${escapeHtml(r.tier)}</td>${resultsRecordCells(r)}</tr>`,
        'Tiers as they were on the day. A game against two tiers counts once for each.')
      + resultsSameTierHtml(b.sameTier));
  }
  if(b.months.length){
    html += resultsPartHtml('months', 'Each calendar month', b.months.length,
      resultsTableHtml('months', 'Month', b.months, (r) => `<tr data-month="${escapeHtml(r.month)}"><td>${escapeHtml(Period.calendar.label(r.month))}</td>${resultsRecordCells(r)}</tr>`));
  }
  html += `</div>`;
  box.innerHTML = html;
  wirePlayerResults(ctx);
}

function wirePlayerResults(ctx){
  const box = document.getElementById('pstatsView');
  const sel = document.getElementById('prPlayer');
  if(sel) sel.onchange = () => { resultsPlayerName = sel.value; renderPlayerResults(); };
  const filters = document.getElementById('prFiltersToggle');
  if(filters) filters.onclick = () => { resultsFiltersOpen = !resultsFiltersOpen; renderPlayerResults(); };
  if(resultsFiltersOpen){ wireGamesWhen(ctx); wireGamesLast(ctx); wireGamesExclude(ctx); }
  Object.keys(resultsPartOpen).forEach(part => {
    const h = document.getElementById(`prPart_${part}`);
    if(h) h.onclick = () => { resultsPartOpen[part] = !resultsPartOpen[part]; renderPlayerResults(); };
  });
  box.querySelectorAll('[data-pr-more]').forEach(b => { b.onclick = () => {
    resultsShowAll[b.dataset.prMore] = !resultsShowAll[b.dataset.prMore]; renderPlayerResults();
  }; });
  const name = resultsCurrentPlayer();
  const seeGames = document.getElementById('prSeeGames');
  if(seeGames) seeGames.onclick = () => resultsOpenGames([name]);
  box.querySelectorAll('[data-pr-partner]').forEach(b => { b.onclick = () => resultsOpenGames([name, b.dataset.prPartner]); });
  box.querySelectorAll('[data-pr-opponent]').forEach(b => { b.onclick = () => {
    h2hPlayerA = name; h2hPlayerB = b.dataset.prOpponent; h2hMonth = 'all';
    const t = legacyTabBtn('h2h'); if(t) t.click();
  }; });
}

// The Games log for these players, with the same When and Leave out.
function resultsOpenGames(names){
  setGamesPlayerFilter(names);
  gamesType = 'all';
  const t = legacyTabBtn('games'); if(t) t.click();
}

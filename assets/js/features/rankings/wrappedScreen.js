// ===================== RANKINGS › THIS MONTH › WRAPPED =====================
// Shaun, 31 Dec 2026: "a 2026 wrapped for both Money Padel and Padel
// Championships ... similar to the Monthly but showing the totals for all
// 2026 data. Include things like longest win/lose streaks and other metrics
// one would consider useful re. partnerships etc. I will add as we go."
//
// The year's story as cards: the year in numbers, the leaders, streaks,
// partnerships, rivalries, ratings, doughnuts and drama, the honours, and
// one player's own year. Every card has its own camera (share a picture).
// The counting is domain/recap/yearWrapped.js; this file draws it.
//
// The year's games are read past the Season setting (Me › Season), so the
// 2026 Wrapped still shows 2026 once the 2027 season has begun. Money Padel's
// April–May games (unverified, display-only, HISTORICAL_DISPLAY_MATCHES) are
// left out by default and can be ticked in; they never reach a rating figure.
// Loads before leagueScreen.js; declarations only.

let wrappedYear = null;            // null = the latest year with games
let wrappedWithEarly = false;      // include the unverified April–May block (off by default: Shaun, 31 Dec)
let wrappedPlayer = null;          // the "Your year" player; null = the viewer

function wrappedEarlyMatches(year){
  const early = typeof HISTORICAL_DISPLAY_MATCHES === 'undefined' ? [] : HISTORICAL_DISPLAY_MATCHES;
  return early.filter(m => m.date && m.date.slice(0, 4) === String(year));
}

function wrappedYears(){
  const all = (typeof V3_MATCHES !== 'undefined' ? V3_MATCHES : []).concat(typeof HISTORICAL_DISPLAY_MATCHES === 'undefined' ? [] : HISTORICAL_DISPLAY_MATCHES);
  return [...new Set(all.filter(m => m.date).map(m => m.date.slice(0, 4)))].sort().reverse();
}

function wrappedData(){
  const years = wrappedYears();
  if(!wrappedYear || !years.includes(String(wrappedYear))) wrappedYear = years[0] || null;
  if(!wrappedYear) return { years, w: null };
  const y = String(wrappedYear);
  const rated = (typeof V3_MATCHES !== 'undefined' ? V3_MATCHES : []).filter(m => m.date && m.date.slice(0, 4) === y);
  const early = wrappedWithEarly ? wrappedEarlyMatches(y) : [];
  const MO = MatchOutcome;
  const w = YearWrapped.build({
    matches: rated.concat(early), year: y,
    toId: (n) => (typeof playerIdFor === 'function' ? playerIdFor(n) : n),
    nameOf: (n) => { const d = typeof displayNameFor === 'function' ? displayNameFor(playerIdFor(n)) : n; return d || n; },
    journey: typeof V3_JOURNEY !== 'undefined' ? V3_JOURNEY : [],
    outcomeFor: (m, n) => { const o = MO.outcomeFor(m, n); return o === MO.WIN ? 'win' : o === MO.DRAW ? 'draw' : 'loss'; },
  });
  w.earlyCount = wrappedEarlyMatches(y).length;
  w.honours = wrappedHonours(rated);
  w.yearEnd = wrappedYearEnd(y);
  return { years, w };
}

// Each tier's champion of every period in the year, counted; and the Player
// of the Month awards.
function wrappedHonours(games){
  const periods = [...new Set(games.map(m => Period.of(m.date)))].sort();
  const titles = {}, potm = {};
  periods.forEach(p => {
    let c = null;
    try { c = typeof championsFor === 'function' ? championsFor(p) : null; } catch(e){ c = null; }
    if(c && c._final !== false) TIER_ORDER_LIST.forEach(t => {
      if(!c[t]) return;
      const n = c[t].name;
      (titles[n] = titles[n] || { name: n, periods: [] }).periods.push(`${Period.label ? Period.label(p) : p} · Tier ${t}`);
    });
    let a = null;
    try { a = typeof potmWinnerOf === 'function' ? potmWinnerOf(p) : null; } catch(e){ a = null; }
    if(a && a.name) (potm[a.name] = potm[a.name] || { name: a.name, periods: [] }).periods.push(Period.label ? Period.label(p) : p);
  });
  const sort = (o) => Object.values(o).sort((a, b) => b.periods.length - a.periods.length || a.name.localeCompare(b.name));
  return { titles: sort(titles), potm: sort(potm), periods: periods.length };
}

// The ratings as the year ended: the top three of each tier.
function wrappedYearEnd(y){
  if(typeof seasonStandingAt !== 'function') return null;
  const s = seasonStandingAt(`${y}-12-31`);
  const byTier = {};
  Object.keys(s).forEach(n => { const t = s[n].tier; if(!t) return; (byTier[t] = byTier[t] || []).push({ name: n, rating: s[n].rating }); });
  Object.keys(byTier).forEach(t => byTier[t].sort((a, b) => b.rating - a.rating));
  return byTier;
}

// ---- Drawing ----------------------------------------------------------------------
const wrNames = (rows, key) => {
  const names = rows.map(r => (key ? key(r) : r.label));
  return names.length < 2 ? names.join('') : names.length > 3 ? `${names.slice(0, 3).join(', ')} +${names.length - 3}` : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
};
const wrQuarterly = () => !!(CLUB.period && CLUB.period.noun === 'quarter');
const wrPlural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const WR_MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const wrDay = (iso) => { const [, m, d] = iso.split('-'); return `${Number(d)} ${WR_MON[Number(m) - 1]}`; };
const wrSpan = (s) => s.from === s.to ? wrDay(s.from) : `${wrDay(s.from)} – ${wrDay(s.to)}`;

function wrRow(icon, title, who, detail){
  return `<div class="wr-row"><span class="wr-row-icon" aria-hidden="true">${icon}</span>
    <span class="wr-row-body"><span class="wr-row-title">${escapeHtml(title)}</span>
    <b class="wr-row-who">${escapeHtml(who || '—')}</b>${detail ? `<span class="wr-row-detail">${escapeHtml(detail)}</span>` : ''}</span></div>`;
}
function wrLeader(icon, title, t, detail){
  return t ? wrRow(icon, title, wrNames(t.rows), detail(t)) : wrRow(icon, title, 'Nobody yet', '');
}
function wrCard(id, heading, body, label){
  return `<section class="wr-card" id="${id}">${headingWithShare(`<div class="section-heading wr-heading">${heading}</div>`, id, label)}${body}</section>`;
}
function wrStat(n, label){ return `<div class="wr-stat"><b>${escapeHtml(String(n))}</b><span>${escapeHtml(label)}</span></div>`; }

function wrTable(heads, rows){
  return `<table class="gp-group-table wr-table"><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

function wrappedYourHtml(w){
  const names = w.players.map(p => p.label).sort((a, b) => a.localeCompare(b));
  if(!names.length) return '';
  const viewer = typeof getCurrentViewer === 'function' ? getCurrentViewer() : null;
  const who = (wrappedPlayer && names.includes(wrappedPlayer)) ? wrappedPlayer : (viewer && names.includes(viewer.name) ? viewer.name : names[0]);
  const me = YearWrapped.forPlayer(w, playerIdFor(who));
  const pick = `<div class="fg-row wr-pick"><label class="fg-label" for="wrPlayer">Player</label><select id="wrPlayer" class="fg-select" data-native="1">${names.map(n => `<option value="${escapeHtml(n)}"${n === who ? ' selected' : ''}>${escapeHtml(n)}</option>`).join('')}</select></div>`;
  if(!me) return wrCard('wrYou', `👤 Your ${w.year}`, pick, 'Your year');
  const rec = `${me.wins}W${me.draws ? ` ${me.draws}D` : ''} ${me.losses}L`;
  const body = pick + `<div class="wr-you-name">${escapeHtml(me.label)}</div>
    <div class="wr-stats">${wrStat(me.played, 'matches')}${wrStat(rec, 'record')}${wrStat(me.winpct === null ? '–' : `${me.winpct}%`, 'win rate')}${wrStat(me.ratingChange === null ? '–' : `${me.ratingChange > 0 ? '+' : ''}${me.ratingChange}`, 'rating')}</div>
    ${wrLeader('🤝', 'Best partner', me.bestPartner, t => `${wrPlural(t.value, 'win', 'wins')} together`)}
    ${wrLeader('👯', 'Most played with', me.mostPartnered, t => wrPlural(t.value, 'match', 'matches'))}
    ${wrLeader('😈', 'Nemesis', me.nemesis, t => `lost to ${t.value} time${t.value === 1 ? '' : 's'}`)}
    ${wrLeader('🎯', 'Favourite opponent', me.favouriteOpponent, t => `beat ${t.value} time${t.value === 1 ? '' : 's'}`)}
    ${wrRow('🔥', 'Longest winning streak', me.winStreak ? wrPlural(me.winStreak.length, 'win', 'wins') : 'None', me.winStreak ? wrSpan(me.winStreak) : '')}
    ${wrRow('🧊', 'Longest losing streak', me.loseStreak ? wrPlural(me.loseStreak.length, 'loss', 'losses') : 'None', me.loseStreak ? wrSpan(me.loseStreak) : '')}
    ${wrRow('🍩', 'Doughnuts', `${me.gave} given · ${me.got} taken`, '')}
    ${wrRow('📅', 'Busiest month', me.busiestMonth ? me.busiestMonth.label : '—', me.busiestMonth ? wrPlural(me.busiestMonth.count, 'match', 'matches') : '')}
    ${wrRow('🌐', 'Partners · opponents', `${me.partnerCount} · ${me.opponentCount}`, 'different people')}`;
  return wrCard('wrYou', `👤 Your ${w.year}`, body, `${me.label}'s year`);
}

function renderWrapped(){
  const content = document.getElementById('summaryContent');
  const { years, w } = wrappedData();
  if(!w){ content.innerHTML = `<div class="section-sub">No games recorded yet.</div>`; return; }
  const y = w.year, c = w.club, L = w.leaders, P = w.partnerships, R = w.rivalries;
  const yearSel = years.length > 1 ? `<div class="fg-row"><label class="fg-label" for="wrYear">Year</label><select id="wrYear" class="fg-select">${years.map(v => `<option value="${v}"${String(v) === String(y) ? ' selected' : ''}>${v}</option>`).join('')}</select></div>` : '';
  const early = w.earlyCount ? `<label class="recap-with-fixtures"><input type="checkbox" id="wrEarly"${wrappedWithEarly ? ' checked' : ''}> Include the ${w.earlyCount} April–May games (not verified; never in a rating)</label>` : '';
  let html = `<div class="wr">${yearSel}
    <div class="wr-hero" id="wrHero"><div class="wr-hero-kicker">${escapeHtml(CLUB.name)}</div><div class="wr-hero-title">${y} Wrapped</div>
      <div class="wr-hero-sub">${wrPlural(c.matches, 'match', 'matches')} · ${wrPlural(c.players, 'player', 'players')}</div></div>
    <div class="wr-share-all"><button type="button" class="tab-btn active" id="wrShareAll">🖼 Share all of ${y} Wrapped</button>
      <div class="section-sub" id="wrShareAllMsg" role="status"></div></div>
    ${early}`;

  html += wrCard('wrNumbers', `🎉 ${y} in numbers`, `<div class="wr-stats">
      ${wrStat(c.matches, 'matches')}${wrStat(c.players, 'players')}${wrStat(c.sets, 'sets')}${wrStat(c.gamesWon.toLocaleString('en-GB'), 'games')}
      ${wrStat(c.doughnuts, 'doughnuts')}${wrStat(c.deciders, 'three-setters')}${wrStat(c.draws, 'draws')}${wrStat(c.months, 'active months')}
    </div>
    ${c.busiestMonth ? wrRow('📅', 'Busiest month', c.busiestMonth.label, wrPlural(c.busiestMonth.count, 'match', 'matches')) : ''}
    ${c.busiestDay ? wrRow('🗓', 'Favourite day', c.busiestDay.label, wrPlural(c.busiestDay.count, 'match', 'matches')) : ''}
    ${c.busiestDate ? wrRow('⚡', 'Biggest day', wrDay(c.busiestDate.date), wrPlural(c.busiestDate.count, 'match', 'matches')) : ''}`, `${y} in numbers`);

  html += wrCard('wrLeaders', '🏆 The leaders', `
    ${wrLeader('🎾', 'Most matches', L.mostPlayed, t => wrPlural(t.value, 'match', 'matches'))}
    ${wrLeader('🏆', 'Most wins', L.mostWins, t => wrPlural(t.value, 'win', 'wins'))}
    ${wrLeader('📊', `Best win rate (${w.minGames}+ matches)`, L.bestWinRate, t => `${t.value}% · ${t.rows.map(r => `${r.wins} of ${r.played}`).join(', ')}`)}
    ${wrLeader('😓', 'Most losses', L.mostLosses, t => wrPlural(t.value, 'loss', 'losses'))}`, 'The leaders');

  const span = (t, key) => t.rows.map(r => `${t.rows.length > 1 ? `${r.label} ` : ''}${wrSpan(r[key])}`).join(' · ');
  html += wrCard('wrStreaks', '🔥 Streaks', `
    ${wrLeader('🔥', 'Longest winning streak', L.winStreak, t => `${wrPlural(t.value, 'win', 'wins')} in a row · ${span(t, 'winStreak')}`)}
    ${wrLeader('🛡', 'Longest unbeaten run', L.unbeaten, t => `${wrPlural(t.value, 'match', 'matches')} without a loss · ${span(t, 'unbeaten')}`)}
    ${wrLeader('🧊', 'Longest losing streak', L.loseStreak, t => `${wrPlural(t.value, 'loss', 'losses')} in a row · ${span(t, 'loseStreak')}`)}
    <div class="section-sub wr-note">A draw ends a winning or losing streak; an unbeaten run counts wins and draws.</div>`, 'Streaks');

  const pairRow = (r) => `<tr><td>${escapeHtml(r.label)}</td><td>${r.played}</td><td style="color:var(--green);">${r.wins}</td><td style="color:var(--text-dim);">${r.draws}</td><td style="color:var(--red);">${r.losses}</td><td class="gp-group-pct">${r.winpct === null ? '–' : `${r.winpct}%`}</td></tr>`;
  html += wrCard('wrPairs', '🤝 Partnerships', `
    ${wrLeader('👯', 'Most matches together', P.mostTogether, t => wrPlural(t.value, 'match', 'matches'))}
    ${wrLeader('🏆', 'Most wins together', P.mostWins, t => wrPlural(t.value, 'win', 'wins'))}
    ${wrLeader('💎', `Best partnership (${w.minPair}+ together)`, P.best, t => `${t.value}% · ${t.rows.map(r => `${r.wins} of ${r.played}`).join(', ')}`)}
    ${P.unbeaten ? wrLeader('🛡', 'Unbeaten together', P.unbeaten, t => `${wrPlural(t.value, 'match', 'matches')}, never lost`) : ''}
    ${P.table.length ? `<div class="wr-sub">Most played partnerships</div>${wrTable(['Pair', 'P', 'W', 'D', 'L', 'Win'], P.table.map(pairRow))}` : ''}`, 'Partnerships');

  const rivalRow = (r) => `<tr><td>${escapeHtml(r.label)}</td><td>${r.meetings}</td><td>${escapeHtml(r.leadWins === r.trailWins ? `Level ${r.leadWins}–${r.trailWins}` : `${r.lead} ${r.leadWins}–${r.trailWins}`)}${r.draws ? ` <span class="wr-dim">(${r.draws}D)</span>` : ''}</td></tr>`;
  html += wrCard('wrRivals', '⚔️ Rivalries', `
    ${wrLeader('⚔️', 'Most meetings', R.mostMeetings, t => `${wrPlural(t.value, 'meeting', 'meetings')} as opponents`)}
    ${wrLeader('👑', `Most one-sided (${w.minRivalry}+ meetings)`, R.oneSided, t => t.rows.map(r => `${r.lead} won ${r.leadWins} of ${r.leadWins + r.trailWins}`).join(' · '))}
    ${R.closest ? wrLeader('⚖️', 'Dead level', R.closest, t => t.rows.map(r => `${r.leadWins}–${r.trailWins} after ${r.meetings}`).join(' · ')) : ''}
    ${R.table.length ? `<div class="wr-sub">Most played rivalries</div>${wrTable(['Players', 'Met', 'Score'], R.table.map(rivalRow))}` : ''}
    <div class="section-sub wr-note">A rivalry is two players on opposite sides, whoever their partners were.</div>`, 'Rivalries');

  const up = w.upset;
  const yearEnd = w.yearEnd ? TIER_ORDER_LIST.filter(t => w.yearEnd[t] && w.yearEnd[t].length).map(t => `<div class="wr-tier"><span class="wr-tier-badge">${t}</span>${w.yearEnd[t].slice(0, 3).map((r, i) => `<span class="wr-tier-p"><b>${i + 1}.</b> ${escapeHtml(r.name)} <span class="wr-dim">${Math.round(r.rating)}</span></span>`).join('')}</div>`).join('') : '';
  html += wrCard('wrRatings', '📈 Ratings', `
    ${wrLeader('🚀', 'Biggest climber', L.climber, t => `+${t.value} rating over the year`)}
    ${wrLeader('📉', 'Biggest fall', L.faller, t => `−${t.value} rating over the year`)}
    ${up ? wrRow('😱', 'Upset of the year', `${up.match.winners.join(' & ')} beat ${up.match.losers.join(' & ')}`, `${wrDay(up.match.date)} · ${(up.match.sets || []).map(s => s.join('-')).join(' ')} · rated ${up.gap} points below them`) : ''}
    ${yearEnd ? `<div class="wr-sub">How the year ended: top 3 in each tier</div>${yearEnd}` : ''}`, 'Ratings');

  html += wrCard('wrDrama', '🍩 Doughnuts & drama', `
    ${wrLeader('🍩', 'Most doughnuts given', L.doughnutsGiven, t => wrPlural(t.value, '6-0 set', '6-0 sets'))}
    ${wrLeader('😬', 'Most doughnuts taken', L.doughnutsTaken, t => wrPlural(t.value, '6-0 set', '6-0 sets'))}
    ${wrLeader('🔄', 'Comeback king', L.comebacks, t => `${wrPlural(t.value, 'win', 'wins')} after losing the first set`)}
    ${wrLeader('🎢', 'Three-set specialist', L.deciderWins, t => `${wrPlural(t.value, 'win', 'wins')} in matches that went the distance`)}
    ${wrLeader('🦋', 'Social butterfly', L.mostPartners, t => `${t.value} different partners`)}
    ${wrLeader('🌍', 'Played the most people', L.mostOpponents, t => `${t.value} different opponents`)}`, 'Doughnuts & drama');

  const H = w.honours;
  if(H.titles.length || H.potm.length){
    html += wrCard('wrHonours', '🎖 Honours', `
      ${H.titles.length ? wrRow('🏅', `Most ${wrQuarterly() ? 'Quarterly' : 'Monthly'} Champion titles`, wrNames(H.titles.filter(x => x.periods.length === H.titles[0].periods.length), r => r.name), wrPlural(H.titles[0].periods.length, 'title', 'titles')) : ''}
      ${H.potm.length ? wrRow('⭐', 'Most Player of the Month awards', wrNames(H.potm.filter(x => x.periods.length === H.potm[0].periods.length), r => r.name), wrPlural(H.potm[0].periods.length, 'award', 'awards')) : ''}
      ${H.titles.length ? `<div class="wr-sub">Champion titles</div>${wrTable(['Player', 'Titles'], H.titles.map(t => `<tr><td>${escapeHtml(t.name)}</td><td>${t.periods.length}</td></tr>`))}` : ''}`, 'Honours');
  }

  html += wrappedYourHtml(w);
  html += `<div class="section-sub wr-note">Counted from every ${y} match${w.earlyCount && wrappedWithEarly ? ', the April–May games included' : ''}. Rating figures are the engine’s own moves, from rated matches only. Tap a camera to share that card as a picture, or Share all for every card.</div></div>`;
  content.innerHTML = html;

  wireSectionShare(content);
  const all = document.getElementById('wrShareAll');
  if(all) all.onclick = () => wrappedShareAll(all, y);
  const ys = document.getElementById('wrYear');
  if(ys) ys.onchange = () => { wrappedYear = ys.value; renderWrapped(); };
  const e = document.getElementById('wrEarly');
  if(e) e.onchange = () => { wrappedWithEarly = e.checked; renderWrapped(); };
  const p = document.getElementById('wrPlayer');
  if(p) p.onchange = () => { wrappedPlayer = p.value; renderWrapped(); const you = document.getElementById('wrYou'); if(you) you.scrollIntoView({ block: 'start' }); };
}

// ---- Share all (Shaun, 31 Dec: "Add a share-all button for the whole
// Wrapped") -------------------------------------------------------------------
// One picture per card, the cover first, so each stays readable in WhatsApp
// (one tall picture is shrunk until it can't be read). They are made first,
// then a second tap shares them all at once: a phone opens its share sheet
// only straight from a tap.
async function wrappedPictures(year){
  const ids = ['wrHero'].concat([...document.querySelectorAll('#summaryContent .wr-card')].map(c => c.id));
  const files = [];
  for(const id of ids){
    const el = document.getElementById(id);
    if(!el) continue;
    const head = el.querySelector('.wr-heading');
    const title = id === 'wrHero' ? '' : `${year} Wrapped · ${head ? head.textContent.replace(/^[^\p{L}\p{N}]+/u, '').trim() : ''}`;
    const cv = await capturePicture(el, { title, clean: true });
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    files.push({ file: new File([blob], `${CLUB.fileSlug}-${year}-wrapped-${String(files.length + 1).padStart(2, '0')}-${id.replace(/^wr/, '').toLowerCase()}.png`, { type: 'image/png' }), url: cv.toDataURL('image/png') });
  }
  return files;
}

async function wrappedShareAll(btn, year){
  const say = (t) => { const m = document.getElementById('wrShareAllMsg'); if(m) m.textContent = t; };
  btn.disabled = true; say('Making the pictures…');
  let made;
  try { made = await wrappedPictures(year); }
  catch(e){ btn.disabled = false; say('Could not make the pictures.'); return; }
  btn.disabled = false; say('');
  const sheet = document.createElement('div');
  sheet.className = 'capture-sheet wr-share-sheet';
  sheet.innerHTML = `<div class="capture-sheet-panel">
      <div class="wr-share-strip">${made.map((f, i) => `<img alt="Picture ${i + 1}" src="${f.url}">`).join('')}</div>
      <div class="capture-size">${made.length} pictures</div>
      <div class="capture-actions">
        <button type="button" class="capture-go" data-wr-share>${navigator.share ? `Share all ${made.length}` : `Save all ${made.length}`}</button>
        <button type="button" data-wr-close>Done</button>
      </div>
      <div class="capture-msg" data-wr-msg></div>
    </div>`;
  document.body.appendChild(sheet);
  const msg = (t) => { sheet.querySelector('[data-wr-msg]').textContent = t; };
  sheet.querySelector('[data-wr-close]').onclick = () => sheet.remove();
  sheet.querySelector('[data-wr-share]').onclick = async () => {
    const how = await CardPainter.share(made.map(f => f.file), { title: `${CLUB.name} — ${year} Wrapped` });
    msg(how === 'shared' ? 'Shared.' : how === 'saved' ? 'Saved to your downloads.' : how === 'ready' ? 'Tap Share again.' : '');
  };
}

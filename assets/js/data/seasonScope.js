// ===================== WHICH SEASON THE APP SHOWS =====================
// Shaun, 12 Dec 2026: Money Padel's fresh start on 1 Jan 2027 -- "head to heads
// can be separated between 2026 and 2027, most wins etc." (config/season.js).
//
// A setting, like Data range, and applied in the same one place
// (getAllApprovedMatches, app.js), so every screen agrees: the current season
// by default; a past season, frozen as it ended, with every player's rating
// and tier as they stood on its last day; or all time. Until a second season
// has begun there is nothing to choose and nothing is filtered.
// Loads before app.js; declarations only.

const SEASON_SCOPE_KEY = () => `seasonScope:${(typeof CLUB !== 'undefined' && (CLUB.id || CLUB.name)) || 'club'}`;
let seasonScope = (() => { try { return localStorage.getItem(SEASON_SCOPE_KEY()) || 'current'; } catch(e){ return 'current'; } })();

function seasonsOn(){ return typeof Season !== 'undefined' && Season.started(); }

// The season being shown, or null for all of it.
function seasonScopeSeason(){
  if(!seasonsOn() || seasonScope === 'all') return null;
  if(seasonScope === 'current') return Season.current();
  return Season.byId(seasonScope) || Season.current();
}
function inSeasonScope(date){
  const s = seasonScopeSeason();
  return !s || Season.contains(s.id, date);
}
// A season that has ended: its ratings are read as they were on its last day.
function seasonScopePast(){
  const s = seasonScopeSeason();
  return s && s.end && s.id !== Season.current().id ? s : null;
}
function seasonScopeLabel(){
  const s = seasonScopeSeason();
  return s ? s.label : 'All time';
}

// Every player's rating, tier and reliability at the close of `date`, read
// back from the Rating Journey (labels), in the order the engine applied it.
function seasonStandingAt(date){
  const journey = (typeof V3_JOURNEY !== 'undefined' && V3_JOURNEY) || [];
  const events = journey.filter(e => e.effectiveDate && e.effectiveDate <= date);
  const ordered = typeof JourneyView !== 'undefined' && JourneyView.chronological ? JourneyView.chronological(events) : events.slice().sort((a, b) => a.effectiveDate < b.effectiveDate ? -1 : 1);
  const out = {};
  ordered.forEach(e => {
    const rating = e.eventType === 'MATCH_UPDATE' ? e.postMatchRating : e.newPowerRating;
    const cur = out[e.playerId] || {};
    if(typeof rating === 'number') cur.rating = rating;
    if(e.newTier) cur.tier = e.newTier;
    if(typeof e.newReliability === 'number') cur.reliability = e.newReliability;
    out[e.playerId] = cur;
  });
  Object.keys(out).forEach(n => { if(typeof out[n].rating !== 'number') delete out[n]; });
  return out;
}

function setSeasonScope(value){
  const next = value === 'all' || value === 'current' || (typeof Season !== 'undefined' && Season.byId(value)) ? value : 'current';
  // The current season is 'current', so the app moves on by itself next year.
  seasonScope = (typeof Season !== 'undefined' && Season.current() && next === Season.current().id) ? 'current' : next;
  try { localStorage.setItem(SEASON_SCOPE_KEY(), seasonScope); } catch(e){ /* this device only, this visit */ }
}

// Change it and redraw everything that reads the record.
function applySeasonScope(value){
  const before = seasonScope;
  setSeasonScope(value);
  if(seasonScope === before) return false;
  recomputeAll();
  if(typeof reconcileSelectedMonth === 'function') reconcileSelectedMonth();
  // A month from the other season would show nothing: back to the season's whole.
  const months = typeof getAvailableMonths === 'function' ? getAvailableMonths() : [];
  if(typeof gamesMonth !== 'undefined' && gamesMonth !== 'all' && !months.includes(gamesMonth)) gamesMonth = 'all';
  if(typeof h2hMonth !== 'undefined' && h2hMonth !== 'all' && !months.includes(h2hMonth)) h2hMonth = 'all';
  if(typeof gamesWhenMode !== 'undefined') gamesWhenMode = 'period';
  const sel = document.getElementById('monthSelect');
  if(sel && typeof populateMonthSelect === 'function') populateMonthSelect(sel, selectedMonth);
  if(typeof syncSeasonIndicator === 'function') syncSeasonIndicator();
  if(typeof renderActiveTab === 'function') renderActiveTab();
  if(typeof renderHomeDashboard === 'function') renderHomeDashboard();
  if(typeof refreshShellScreen === 'function') refreshShellScreen();
  return true;
}

// ===================== SEASONS =====================
// Shaun, 12 Dec 2026: "We are preparing for a fresh start in Money Padel where
// we will freeze the data and start everything fresh ... head to heads can be
// separated between 2026 and 2027, most wins etc." Decided (AskUserQuestion):
// the 2027 season starts on 1 January 2027; ratings restart at each player's
// tier seed (tier at the end of 2026) and move like a new player's; 2026 stays
// readable, an Admin may still correct it.
//
// A community lists the dates its seasons start (CLUB.seasonStarts, e.g.
// ['2027-01-01']). Everything before the first start is one season, named by
// its year; each start begins a season named by its own year. A community
// with none has one season and never sees any of this.
//
//   Season.list()            [{ id, label, start, end }]   oldest first
//   Season.of(date)          the season a date is in
//   Season.current(today)    the season today is in
//   Season.started(today)    more than one season has begun
//   Season.contains(id, d)   is that date in it
//
// Loads after config/club.js. Declarations only.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Season = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const club = () => (typeof CLUB !== 'undefined' ? CLUB : require('./club.js').CLUB);

  function make(starts) {
    const s = (starts || []).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
    const dayBefore = (iso) => { const t = new Date(Date.parse(iso + 'T12:00:00Z') - 86400000); return t.toISOString().slice(0, 10); };
    const seasons = [];
    if (s.length) seasons.push({ id: String(Number(s[0].slice(0, 4)) - 1), start: null, end: dayBefore(s[0]) });
    s.forEach((start, i) => seasons.push({ id: start.slice(0, 4), start, end: s[i + 1] ? dayBefore(s[i + 1]) : null }));
    seasons.forEach((x) => { x.label = `${x.id} season`; });

    const list = () => seasons.slice();
    const byId = (id) => seasons.find((x) => x.id === id) || null;
    const of = (date) => {
      const d = String(date || '').slice(0, 10);
      for (let i = seasons.length - 1; i >= 0; i--) if (!seasons[i].start || d >= seasons[i].start) return seasons[i];
      return null;
    };
    const today = () => new Date().toISOString().slice(0, 10);
    const current = (now) => of(now || today());
    const started = (now) => seasons.length > 1 && !!seasons[1].start && (now || today()) >= seasons[1].start;
    const contains = (id, date) => { const x = of(date); return !!x && x.id === id; };
    const resets = () => seasons.filter((x) => x.start).map((x) => x.start);
    return { list, byId, of, current, started, contains, resets, make };
  }

  return make(club().seasonStarts);
});

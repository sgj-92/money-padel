// ===================== PLAYER BREAKDOWN =====================
// One player's record over a set of games, split four ways: with each
// partner, against each opponent, against each tier (on the day) and by
// calendar month. Results › Players draws it (Shaun, 13 Dec: "look at all the
// previous results, split by player").
//
// PURE, like GamesFilter: the games are already filtered (GamesFilter.apply,
// with this player chosen), and everything else is passed in. Every row is
// counted the way GamesFilter.record counts -- MatchOutcome reads each result
// from the player's own side, and win rate is wins over games played, draws
// included, to 0.1 -- so the rows and the headline can never disagree.
//
// A game counts once in each row it belongs to: a game against an S and a B
// player counts once against Tier S and once against Tier B, and a game
// against two S players once against Tier S. So partner rows add up to the
// doubles played, but opponent and tier rows can add up to more than the
// games played.

(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PlayerBreakdown = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const lib = (name, file) => {
    if (root && root[name]) return root[name];
    if (typeof require === 'function') return require(file);
    throw new Error(`PlayerBreakdown needs ${name}`);
  };

  const blank = () => ({ played: 0, wins: 0, draws: 0, losses: 0, winpct: null });
  function tally(rec, o, MO) {
    rec.played++;
    if (o === MO.WIN) rec.wins++;
    else if (o === MO.DRAW) rec.draws++;
    else if (o === MO.LOSS) rec.losses++;
  }
  function finish(rec) {
    rec.winpct = rec.played ? Math.round(1000 * rec.wins / rec.played) / 10 : null;
    return rec;
  }

  //   games     the filtered games (any order)
  //   playerId  the canonical id of the player they are about
  //   deps      { toId(name) -> id, label(id, name) -> shown name,
  //               tierAt(name, date) -> 'S'|'A'|'B'|'C'|null,
  //               monthOf(date) -> 'YYYY-MM', MatchOutcome? }
  //
  // Returns { record, partners, opponents, tiers, sameTier, months }; sameTier
  // has a row for each tier the player played an all-that-tier game in. Partner and
  // opponent rows are { id, label, ...record }, most played first; tier rows
  // run S to C; month rows newest first. Rows with no games are left out.
  function build(games, playerId, deps) {
    const d = deps || {};
    const MO = d.MatchOutcome || lib('MatchOutcome', '../../matchOutcome.js');
    const toId = d.toId || ((n) => n);
    const key = (n) => String(toId(n)).toLowerCase();
    const me = String(playerId).toLowerCase();
    const label = d.label || ((id, name) => name);

    const record = blank();
    const partners = new Map(), opponents = new Map(), tiers = new Map(), sameTier = new Map(), months = new Map();
    const row = (map, k, make) => { if (!map.has(k)) map.set(k, make()); return map.get(k); };

    (games || []).forEach((m) => {
      const w = m.winners || [], l = m.losers || [];
      const mine = w.some((n) => key(n) === me) ? w : l.some((n) => key(n) === me) ? l : null;
      if (!mine) return;
      const theirs = mine === w ? l : w;
      const myName = mine.find((n) => key(n) === me);
      const o = MO.outcomeFor(m, myName);
      tally(record, o, MO);

      mine.filter((n) => key(n) !== me).forEach((n) => {
        tally(row(partners, key(n), () => Object.assign({ id: key(n), name: n }, blank())), o, MO);
      });
      const seen = new Set();
      theirs.forEach((n) => {
        if (seen.has(key(n))) return;
        seen.add(key(n));
        tally(row(opponents, key(n), () => Object.assign({ id: key(n), name: n }, blank())), o, MO);
      });
      if (d.tierAt) {
        const ts = new Set(theirs.map((n) => d.tierAt(n, m.date)).filter(Boolean));
        ts.forEach((t) => tally(row(tiers, t, () => Object.assign({ tier: t }, blank())), o, MO));
        // Same-tier games (Shaun, 15 Dec): everyone on court, the player
        // included, in one tier on the day.
        const all = w.concat(l).map((n) => d.tierAt(n, m.date));
        if (all.length && all[0] && all.every((t) => t === all[0])) {
          tally(row(sameTier, all[0], () => Object.assign({ tier: all[0] }, blank())), o, MO);
        }
      }
      if (d.monthOf && m.date) {
        const mo = d.monthOf(m.date);
        tally(row(months, mo, () => Object.assign({ month: mo }, blank())), o, MO);
      }
    });

    const people = (map) => [...map.values()].map((r) => {
      const out = finish(r);
      out.label = label(r.id, r.name);
      delete out.name;
      return out;
    }).sort((a, b) => b.played - a.played || (b.winpct || 0) - (a.winpct || 0) || a.label.localeCompare(b.label));
    const ORDER = ['S', 'A', 'B', 'C'];
    const byTier = (a, b) => {
      const ia = ORDER.indexOf(a.tier), ib = ORDER.indexOf(b.tier);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || String(a.tier).localeCompare(String(b.tier));
    };
    return {
      record: finish(record),
      partners: people(partners),
      opponents: people(opponents),
      tiers: [...tiers.values()].map(finish).sort(byTier),
      sameTier: [...sameTier.values()].map(finish).sort(byTier),
      months: [...months.values()].map(finish).sort((a, b) => (a.month < b.month ? 1 : -1)),
    };
  }

  return { build };
});

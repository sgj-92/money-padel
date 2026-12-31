// ===================== THE YEAR, WRAPPED =====================
// Shaun, 31 Dec 2026: "I need to do a 2026 wrapped for both Money Padel and
// Padel Championships. Design a new section for this yearly review. It will
// be similar to the Monthly but showing the totals for all 2026 data. Include
// things like longest win/lose streaks and other metrics one would consider
// useful re. partnerships etc. I will add as we go."
//
// Everything is counted from the year's games as the app holds them, each
// result read from the player's own side (a draw is neither a win nor a
// loss). Rating figures come only from the engine's own moves (journey
// MATCH_UPDATE events), so games without a rating never move one.
//
//   * Streaks run through a player's games in date order (same-day games in
//     the order they were recorded). A draw ends a winning or losing streak;
//     an unbeaten run counts wins and draws.
//   * A comeback is a win after losing the first set; a decider is a match
//     that went to a third (or later) set.
//   * Rates need a minimum number of games (opts.minGames, default 10; pairs
//     opts.minPair, default 5; rivalries opts.minRivalry, default 4).
//
// PURE: matches, journey and helpers are passed in. Ties are lists.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.YearWrapped = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.id).localeCompare(String(b.id), undefined, { numeric: true }));
  const blank = () => ({ played: 0, wins: 0, draws: 0, losses: 0, winpct: null });
  const pct = (r) => (r.played ? Math.round(1000 * r.wins / r.played) / 10 : null);

  // Everyone tied at the top of `rows` by `value`, or null.
  function top(rows, value, opts) {
    const o = opts || {};
    const list = rows.filter((r) => (o.filter ? o.filter(r) : true)).map((r) => ({ r, v: value(r) })).filter((x) => x.v !== null && x.v !== undefined && (o.allowZero || x.v > 0));
    if (!list.length) return null;
    const best = o.low ? Math.min(...list.map((x) => x.v)) : Math.max(...list.map((x) => x.v));
    return { value: best, rows: list.filter((x) => x.v === best).map((x) => x.r) };
  }
  // The top N by `value` (ties kept in), for a short table.
  function ranked(rows, value, n, filter) {
    const list = rows.filter((r) => (filter ? filter(r) : true)).filter((r) => value(r) > 0)
      .sort((a, b) => value(b) - value(a) || (b.played || 0) - (a.played || 0) || String(a.label).localeCompare(String(b.label)));
    if (list.length <= n) return list;
    const cut = value(list[n - 1]);
    return list.filter((r, i) => i < n || value(r) === cut);
  }

  function build({ matches, year, toId, nameOf, journey, outcomeFor, opts }) {
    const o = Object.assign({ minGames: 10, minPair: 5, minRivalry: 4 }, opts || {});
    const id = (n) => String(toId ? toId(n) : n).toLowerCase();
    const label = (n) => (nameOf ? nameOf(n) : n);
    const y = String(year);
    const games = (matches || []).filter((m) => m && m.date && m.date.slice(0, 4) === y).slice().sort(byDate);
    const out = (m, n) => {
      if (outcomeFor) return outcomeFor(m, n);
      if (m.isDraw) return 'draw';
      return (m.winners || []).includes(n) ? 'win' : 'loss';
    };

    // ---- The club's year in numbers ----
    const club = { matches: games.length, players: 0, sets: 0, gamesWon: 0, doughnuts: 0, draws: 0, deciders: 0, busiestMonth: null, busiestDay: null, busiestDate: null };
    const perMonth = {}, perDay = {}, perDate = {};

    // ---- Per player, per pair, per rivalry ----
    const P = {};
    const player = (n) => {
      const k = id(n);
      return P[k] || (P[k] = Object.assign({ id: k, label: label(n), seq: [], partners: {}, opponents: {}, gave: 0, got: 0, comebacks: 0, deciderWins: 0, deciders: 0, months: {} }, blank()));
    };
    const pairs = {}, rivals = {};
    const pairOf = (a, b) => {
      const [x, y2] = [id(a), id(b)].sort();
      const k = `${x}|${y2}`;
      return pairs[k] || (pairs[k] = Object.assign({ key: k, names: [label(a), label(b)].sort((p, q) => p.localeCompare(q)), label: '' }, blank()));
    };
    const rivalOf = (a, b) => {
      const [x, y2] = [id(a), id(b)].sort();
      const k = `${x}|${y2}`;
      return rivals[k] || (rivals[k] = { key: k, a: x, b: y2, names: { [x]: label(id(a) === x ? a : b), [y2]: label(id(a) === y2 ? a : b) }, meetings: 0, wins: { [x]: 0, [y2]: 0 }, draws: 0 });
    };

    games.forEach((m) => {
      const w = m.winners || [], l = m.losers || [];
      const sets = m.sets || [];
      const month = m.date.slice(5, 7);
      perMonth[month] = (perMonth[month] || 0) + 1;
      const dow = new Date(`${m.date}T12:00:00Z`).getUTCDay();
      perDay[dow] = (perDay[dow] || 0) + 1;
      perDate[m.date] = (perDate[m.date] || 0) + 1;
      club.sets += sets.length;
      sets.forEach(([a, b]) => { club.gamesWon += (Number(a) || 0) + (Number(b) || 0); });
      if (m.isDraw) club.draws++;
      const decider = sets.length >= 3;
      if (decider) club.deciders++;

      [[w, l, 0], [l, w, 1]].forEach(([mine, theirs, side]) => {
        mine.forEach((n) => {
          const p = player(n);
          const r = out(m, n);
          p.played++;
          if (r === 'win') p.wins++; else if (r === 'draw') p.draws++; else p.losses++;
          p.seq.push({ r, date: m.date, id: m.id });
          p.months[month] = (p.months[month] || 0) + 1;
          if (decider) { p.deciders++; if (r === 'win') p.deciderWins++; }
          // The first set from this side: the stored order is winners first.
          if (r === 'win' && sets.length) {
            const [a, b] = sets[0];
            const mineFirst = side === 0 ? a : b, theirsFirst = side === 0 ? b : a;
            if (mineFirst < theirsFirst) p.comebacks++;
          }
          sets.forEach(([a, b]) => {
            const mineS = side === 0 ? a : b, theirsS = side === 0 ? b : a;
            if (mineS === 6 && theirsS === 0) p.gave++;
            if (mineS === 0 && theirsS === 6) p.got++;
          });
          mine.filter((x) => id(x) !== id(n)).forEach((x) => {
            const t = p.partners[id(x)] || (p.partners[id(x)] = Object.assign({ id: id(x), label: label(x) }, blank()));
            t.played++; if (r === 'win') t.wins++; else if (r === 'draw') t.draws++; else t.losses++;
          });
          theirs.forEach((x) => {
            const t = p.opponents[id(x)] || (p.opponents[id(x)] = Object.assign({ id: id(x), label: label(x) }, blank()));
            t.played++; if (r === 'win') t.wins++; else if (r === 'draw') t.draws++; else t.losses++;
          });
        });
        if (mine.length === 2) {
          const pr = pairOf(mine[0], mine[1]);
          const r = out(m, mine[0]);
          pr.played++; if (r === 'win') pr.wins++; else if (r === 'draw') pr.draws++; else pr.losses++;
        }
      });
      sets.forEach(([a, b]) => { if ((a === 6 && b === 0) || (a === 0 && b === 6)) club.doughnuts++; });
      w.forEach((a) => l.forEach((b) => {
        const rv = rivalOf(a, b);
        rv.meetings++;
        if (m.isDraw) rv.draws++;
        else rv.wins[id(a)]++;
      }));
    });

    const players = Object.values(P);
    club.players = players.length;
    club.months = Object.keys(perMonth).length;   // calendar months with a match
    const busiest = (obj) => { const k = Object.keys(obj).sort((a, b) => obj[b] - obj[a] || a.localeCompare(b))[0]; return k === undefined ? null : { key: k, count: obj[k] }; };
    const bm = busiest(perMonth); club.busiestMonth = bm ? { month: `${y}-${bm.key}`, label: MONTHS[Number(bm.key) - 1], count: bm.count } : null;
    const bd = busiest(perDay); club.busiestDay = bd ? { label: DAYS[Number(bd.key)], count: bd.count } : null;
    const bdt = busiest(perDate); club.busiestDate = bdt ? { date: bdt.key, count: bdt.count } : null;

    // ---- Streaks ----
    const streak = (seq, ok) => {
      let best = null, cur = null;
      seq.forEach((g) => {
        if (ok(g.r)) {
          cur = cur ? { length: cur.length + 1, from: cur.from, to: g.date } : { length: 1, from: g.date, to: g.date };
          if (!best || cur.length > best.length) best = cur;
        } else cur = null;
      });
      return best;
    };
    players.forEach((p) => {
      p.winpct = pct(p);
      p.winStreak = streak(p.seq, (r) => r === 'win');
      p.loseStreak = streak(p.seq, (r) => r === 'loss');
      p.unbeaten = streak(p.seq, (r) => r !== 'loss');
      p.partnerCount = Object.keys(p.partners).length;
      p.opponentCount = Object.keys(p.opponents).length;
    });

    // ---- Rating moves over the year (the engine's own) ----
    const change = {}, firstPre = {};
    (journey || []).forEach((e) => {
      if (e.eventType !== 'MATCH_UPDATE' || !e.effectiveDate || e.effectiveDate.slice(0, 4) !== y) return;
      const k = id(e.playerId);
      change[k] = (change[k] || 0) + (e.ratingDelta || 0);
    });
    players.forEach((p) => { p.ratingChange = p.id in change ? Math.round(change[p.id] * 10) / 10 : null; });

    // Biggest upset: the win by the pair rated furthest below their
    // opponents going in (as the weekly recap's Biggest shock).
    const pre = {};
    (journey || []).forEach((e) => {
      if (e.eventType !== 'MATCH_UPDATE' || !e.matchId) return;
      (pre[e.matchId] = pre[e.matchId] || {})[id(e.playerId)] = e.preMatchRating;
    });
    let upset = null;
    games.filter((m) => !m.isDraw).forEach((m) => {
      const r = pre[m.id] || {};
      const avg = (side) => { const v = side.map((n) => r[id(n)]).filter((x) => typeof x === 'number'); return v.length === side.length && v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
      const wr = avg(m.winners || []), lr = avg(m.losers || []);
      if (wr === null || lr === null || lr <= wr) return;
      if (!upset || lr - wr > upset.gap) upset = { match: m, gap: Math.round(lr - wr) };
    });

    // ---- Pairs and rivalries ----
    const pairList = Object.values(pairs).map((pr) => Object.assign(pr, { winpct: pct(pr), label: pr.names.join(' & ') }));
    const rivalList = Object.values(rivals).map((rv) => {
      const [x, y2] = [rv.a, rv.b];
      const lead = rv.wins[x] >= rv.wins[y2] ? x : y2, trail = lead === x ? y2 : x;
      const decided = rv.wins[x] + rv.wins[y2];
      return Object.assign(rv, { label: `${rv.names[x]} v ${rv.names[y2]}`, lead: rv.names[lead], trail: rv.names[trail], leadWins: rv.wins[lead], trailWins: rv.wins[trail],
        share: decided ? Math.round(1000 * rv.wins[lead] / decided) / 10 : null });
    });

    const leaders = {
      mostPlayed: top(players, (p) => p.played),
      mostWins: top(players, (p) => p.wins),
      mostLosses: top(players, (p) => p.losses),
      bestWinRate: top(players, (p) => p.winpct, { filter: (p) => p.played >= o.minGames }),
      winStreak: top(players, (p) => p.winStreak && p.winStreak.length),
      loseStreak: top(players, (p) => p.loseStreak && p.loseStreak.length),
      unbeaten: top(players, (p) => p.unbeaten && p.unbeaten.length),
      doughnutsGiven: top(players, (p) => p.gave),
      doughnutsTaken: top(players, (p) => p.got),
      comebacks: top(players, (p) => p.comebacks),
      deciderWins: top(players, (p) => p.deciderWins),
      mostPartners: top(players, (p) => p.partnerCount),
      mostOpponents: top(players, (p) => p.opponentCount),
      climber: top(players, (p) => p.ratingChange),
      faller: top(players, (p) => (p.ratingChange === null ? null : -p.ratingChange)),
    };
    const partnerships = {
      mostTogether: top(pairList, (r) => r.played),
      mostWins: top(pairList, (r) => r.wins),
      best: top(pairList, (r) => r.winpct, { filter: (r) => r.played >= o.minPair }),
      unbeaten: top(pairList, (r) => r.played, { filter: (r) => r.losses === 0 && r.played >= 3 }),
      table: ranked(pairList, (r) => r.played, 10),
    };
    const rivalries = {
      mostMeetings: top(rivalList, (r) => r.meetings),
      // The highest win share, and of those the most meetings (8 of 8 beats 4 of 4).
      oneSided: (() => {
        const t = top(rivalList, (r) => r.share, { filter: (r) => r.meetings >= o.minRivalry && r.leadWins > r.trailWins });
        if (!t) return null;
        const most = Math.max(...t.rows.map((r) => r.meetings));
        return { value: t.value, rows: t.rows.filter((r) => r.meetings === most) };
      })(),
      closest: top(rivalList, (r) => r.meetings, { filter: (r) => r.meetings >= o.minRivalry && r.leadWins === r.trailWins }),
      table: ranked(rivalList, (r) => r.meetings, 10),
    };
    return { year: Number(year), club, players, leaders, partnerships, rivalries, upset, minGames: o.minGames, minPair: o.minPair, minRivalry: o.minRivalry };
  }

  // One player's year, from a built year.
  function forPlayer(wrapped, playerId) {
    const p = (wrapped.players || []).find((x) => x.id === String(playerId).toLowerCase());
    if (!p) return null;
    const partners = Object.values(p.partners).map((t) => Object.assign(t, { winpct: pct(t) }));
    const opponents = Object.values(p.opponents).map((t) => Object.assign(t, { winpct: pct(t) }));
    const busiest = Object.keys(p.months).sort((a, b) => p.months[b] - p.months[a] || a.localeCompare(b))[0];
    return Object.assign({}, p, {
      partnersList: partners, opponentsList: opponents,
      bestPartner: top(partners, (t) => t.wins),
      mostPartnered: top(partners, (t) => t.played),
      nemesis: top(opponents, (t) => t.losses),
      favouriteOpponent: top(opponents, (t) => t.wins),
      busiestMonth: busiest ? { label: MONTHS[Number(busiest) - 1], count: p.months[busiest] } : null,
    });
  }

  return { build, forPlayer, MONTHS };
});

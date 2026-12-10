// ===================== SITE MODE: STANDINGS =====================
// mpstandings.sgj.luxe is the same app in a read-only "standings" mode for the
// group's WhatsApp (Shaun, 30 Oct): League (this month and every month before
// it), Power and Results -- nothing personal, nothing to submit, no Admin, and
// no way through to the full app. vercel.json sends every other path on that
// address back to the standings.
//
// It is the address that decides; `?standings` does the same anywhere, so it
// can be checked on a laptop or in tests.
//
// This hides the full app from the link; it does not secure the record. The
// shared storage is still open (Ledger, Section 3) -- the Admin sign-in for
// writes is the protection, and is planned before the full app goes to members.
//
// Loads before app.js; declarations only.

// The community's standings addresses come from config/club.js.
function isStandingsHost(host){
  return (CLUB.standingsHosts || []).some(re => re.test(String(host || '')));
}

// Where a shared standings link points: the redesign's standings from the
// redesign (mpr.… / pcr.… and their standings, the `redesign` deploys), else
// the community's own.
function standingsLinkDomain(){
  const host = typeof location !== 'undefined' ? String(location.hostname || '') : '';
  const preview = /^(mpr|pcr|mprstandings|pcrstandings)\./i.test(host) || /git-redesign/i.test(host);
  return (preview && CLUB.previewStandingsDomain) || CLUB.standingsDomain;
}

// A live head-to-head on the standings site, the two names in the address
// (Shaun, 10 Dec: "a link which wraps and contains the results between those
// two players ... with the player names in the url. So it's a live link").
function h2hStandingsLink(a, b){
  const name = (n) => encodeURIComponent(String(n)).replace(/%20/g, '+');
  return `https://${standingsLinkDomain()}/?h2h=${name(a)},${name(b)}`;
}

function isStandingsMode(){
  if(typeof location === 'undefined') return false;
  return isStandingsHost(location.hostname)
    || /(?:^|&)standings(?:=[^&]*)?(?:&|$)/.test(String(location.search || '').replace(/^\?/, ''));
}

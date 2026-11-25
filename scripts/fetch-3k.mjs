// Holt die Ligadaten von der 3kDarts-API und schreibt sie nach data.json.
// Saison und Ligen der Nord-Fighter-Teams werden automatisch gefunden.
// Läuft per GitHub Action (siehe .github/workflows/update-data.yml), weil die
// API keine CORS-Header für fremde Origins mehr sendet.
import { readFile, writeFile } from 'node:fs/promises';

const API = 'https://backend-dsab.3k-darts.com/2k-backend-dsab/api/v1/frontend';
const NF_SEARCH = 'nord fighter';
// DSAB-Datenbank/Mandant und Region Berlin (aus den Event-Daten der API)
const MANDANT_KEY = 1758;
const REGION_ID = 221;
// Nach so vielen Tagen über das Saisonende hinaus wird neu gesucht, auch
// wenn die Ligen noch nicht als beendet markiert sind.
const SEASON_GRACE_DAYS = 45;
// Die API drosselt bei vielen Anfragen (403). Daher: eine Anfrage nach der
// anderen mit Pause, und bei 403/429 mit wachsendem Abstand erneut versuchen.
const DELAY_MS = 250;
const RETRIES = 4;
const HEADERS = {
  'Accept': 'application/json',
  'User-Agent': 'NordFighterBerlin-Website/1.0 (+https://github.com/Ljuelch/Nordfighter-Dart-Website)'
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function fetchJSON(path) {
  for (let attempt = 0; ; attempt++) {
    await sleep(DELAY_MS);
    const r = await fetch(`${API}${path}`, { headers: HEADERS });
    if (r.ok) return r.json();
    if ((r.status === 403 || r.status === 429) && attempt < RETRIES) {
      const wait = 5000 * 2 ** attempt;
      console.warn(`${r.status} ${path}, neuer Versuch in ${wait / 1000}s`);
      await sleep(wait);
      continue;
    }
    throw new Error(`${r.status} ${path}`);
  }
}

async function mapLimited(items, fn) {
  const out = [];
  for (const item of items) out.push(await fn(item));
  return out;
}

const isNf = p => (p.team?.name || p.displayName || '').toLowerCase().includes(NF_SEARCH);

async function loadLeague({ eventId, label }, prevLeague) {
  const reuse = prevLeague?.eventId === eventId ? prevLeague : null;
  const prevFinished = new Map((reuse?.matches || []).filter(m => m.statusCd === 'FINISH').map(m => [m.id, m]));
  const eventInfo = await fetchJSON(`/event/${eventId}`);
  const event = eventInfo.event || eventInfo;
  const phases = eventInfo.phases || [];
  if (!phases.length) throw new Error(`Event ${eventId}: keine Phasen`);

  const round = await fetchJSON(`/event/${eventId}/phase/${phases[0].id}/round/0`);
  // Beendete Matches ändern sich nicht mehr, und Spiele, die laut Plan noch nicht
  // begonnen haben, auch nicht → nur Matches ab Anstoß bis zum Ergebnis neu laden.
  const prevAll = new Map((reuse?.matches || []).map(m => [m.id, m]));
  const now = Date.now();
  const cached = id => {
    if (prevFinished.has(id)) return prevFinished.get(id);
    const pm = prevAll.get(id);
    if (pm?.datePlanned && new Date(pm.datePlanned).getTime() > now) return pm;
    return null;
  };
  let fetched = 0;
  const matches = (await mapLimited(round.matches.map(m => m.id),
    id => cached(id) || (fetched++, fetchJSON(`/match/${id}`).catch(() => null)))).filter(Boolean);

  const parts = await fetchJSON(`/event/${eventId}/participant`);
  const nfId = parts.find(isNf)?.id;
  if (!nfId) throw new Error(`Event ${eventId}: Nord Fighter nicht gefunden`);

  // NF-Spieler-IDs aus den Sub-Games eines beendeten Matches
  const nfPlayerIds = new Set(reuse?.nfPlayerIds || []);
  const tm = !nfPlayerIds.size && matches.find(m =>
    m.statusCd === 'FINISH' && !m.byeHome && !m.byeAway &&
    (m.participantHome?.id === nfId || m.participantGuest?.id === nfId));
  if (tm) {
    const nfIsHome = tm.participantHome?.id === nfId;
    for (let i = 1; i <= 10; i++) {
      const sub = await fetchJSON(`/match/${tm.id + i}`).catch(() => null);
      if (!sub || sub.parentMatch?.id !== tm.id) break;
      const p = nfIsHome ? sub.participantHome : sub.participantGuest;
      if (p?.id) nfPlayerIds.add(p.id);
    }
  }

  const perf = { t180: 0, t171: 0, shortgames: 0, highFinish: 0 };
  try {
    const perfData = await fetchJSON(`/event/${eventId}/performance`);
    for (const cat of perfData.performanceCatalog || []) {
      for (const pp of cat.playerPerformances || []) {
        if (!nfPlayerIds.has(pp.participant?.id)) continue;
        if (cat.performanceTypeCd === 'HS') {
          if (pp.value === 180) perf.t180 += pp.count;
          else if (pp.value === 171) perf.t171 += pp.count;
        } else if (cat.performanceTypeCd === 'HF') perf.highFinish += pp.count;
        else if (cat.performanceTypeCd === 'SG') perf.shortgames += pp.count;
      }
    }
  } catch (e) { console.warn(`Performance ${eventId}:`, e.message); }

  let members = [];
  try {
    const pd = await fetchJSON(`/participant/${nfId}`);
    members = (pd.participant?.teamSeason?.teamMembers || [])
      // tc1 = Teamcaptain, tc2 = Co-Captain (stellv. Teamcaptain)
      .map(m => ({ name: m.member?.player?.displayName || m.displayName, passNr: m.member?.player?.passNr,
        role: m.tc1 ? 'captain' : m.tc2 ? 'cocaptain' : undefined }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (e) { console.warn(`Spieler ${eventId}:`, e.message); }

  console.log(`${label}: ${event.name} (${event.saison?.name}), ${matches.length} Matches (${fetched} neu geladen), Status ${event.statusCd}`);
  return { eventId, label, event, matches, nfId, nfPlayerIds: [...nfPlayerIds], perf, members, finished: event.statusCd === 'FINISH' };
}

// ── Aktuelle Saison + NF-Ligen automatisch finden ──
const today = new Date().toISOString().slice(0, 10);
const daysBetween = (a, b) => (new Date(b) - new Date(a)) / 86400000;
const teamNumber = name => +(name.match(/\s(\d+)\s*$/)?.[1] || 1);

// Alle Ligen einer Saison in Berlin durchsuchen, in denen Nord Fighter spielt
async function findNfLeagues(season) {
  const page = await fetchJSON(`/event/page?mandantKey=${MANDANT_KEY}&seasonId=${season.id}&regionId=${REGION_ID}&size=200`);
  const events = (page.content || []).filter(e =>
    e.eventTypeCd === 'LEAGUE' && e.dartTypeCd === 'edart' && e.statusCd !== 'ARCHIV');
  const found = [];
  for (const e of events) {
    const parts = await fetchJSON(`/event/${e.id}/participant`).catch(() => []);
    for (const p of parts.filter(isNf)) {
      const name = p.team?.name || p.displayName;
      found.push({ eventId: e.id, name, nr: teamNumber(name) });
    }
  }
  return found.sort((a, b) => a.nr - b.nr);
}

const out = new URL('../data.json', import.meta.url);
const prev = await readFile(out, 'utf8').then(JSON.parse).catch(() => null);
const seasons = await fetchJSON(`/season?mandantKey=${MANDANT_KEY}`);
const prevSeason = seasons.find(s => s.id === (prev?.season?.id ?? prev?.leagues?.[0]?.event?.saison?.id));

// Saisonübernahme nur sonntags (einmal pro Sonntag, Zeit Berlin) – und nur, wenn
// die bisherigen Ligen beendet sind oder das Saisonende lange vorbei ist.
// Ohne bisherige Daten wird sofort gesucht. Sonst die bekannten Ligen nehmen.
const berlin = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' }).formatToParts(new Date());
const part = t => berlin.find(x => x.type === t).value;
const berlinDate = `${part('year')}-${part('month')}-${part('day')}`;
const isSunday = part('weekday') === 'Sun';
const searchDue = isSunday && prev?.lastSearch !== berlinDate;
const prevDone = prev?.leagues?.length && prev.leagues.every(l => ['FINISH', 'ARCHIV'].includes(l.event?.statusCd));
const prevExpired = prevSeason?.end && daysBetween(prevSeason.end, today) > SEASON_GRACE_DAYS;
const needSearch = process.env.FORCE_SEARCH || !prev?.leagues?.length || (searchDue && (prevDone || prevExpired));
const lastSearch = needSearch ? berlinDate : prev?.lastSearch;

let season = prevSeason;
let teams = prev?.leagues?.map(l => ({ eventId: l.eventId, name: l.event?.name, nr: 0 })) || [];
if (needSearch) {
  // Bereits begonnene Saisons, neueste zuerst; nicht älter als die bisherige
  const candidates = seasons
    .filter(s => s.start && s.start <= today)
    .sort((a, b) => b.start.localeCompare(a.start) || (a.end || '').localeCompare(b.end || ''));
  for (const s of candidates) {
    if (prevSeason && s.id === prevSeason.id && !process.env.FORCE_SEARCH) break;
    console.log(`Suche in Saison ${s.name} …`);
    const found = await findNfLeagues(s);
    if (found.length) { season = s; teams = found; break; }
  }
  console.log(`Saison: ${season?.name}, Teams: ${teams.map(t => `${t.name} → ${t.eventId}`).join(', ')}`);
}
if (!teams.length) throw new Error('Keine Nord-Fighter-Ligen gefunden');

const leagues = [];
for (const [i, t] of teams.entries()) {
  leagues.push(await loadLeague({ eventId: t.eventId, label: `${i + 1}. Mannschaft` }, prev?.leagues?.[i]));
}

// Nur schreiben, wenn sich die Daten geändert haben (vermeidet leere Commits)
const seasonOut = season && { id: season.id, name: season.name, start: season.start, end: season.end };
if (prev && JSON.stringify(prev.leagues) === JSON.stringify(leagues) &&
    JSON.stringify(prev.season) === JSON.stringify(seasonOut) && prev.lastSearch === lastSearch) {
  console.log('Keine Änderungen');
} else {
  await writeFile(out, JSON.stringify({ updated: new Date().toISOString(), lastSearch, season: seasonOut, leagues }));
  console.log('data.json geschrieben');
}

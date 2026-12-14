// Shared KPI logic. Used by the dashboard page and by the tests, so every tile
// number is exactly the length (or $ sum) of the list you see when you click it.

// ---------- time zone helpers (always the GHL account's time zone) ----------
const dtfCache = {};
function parts(ms, tz) {
  const f = dtfCache[tz] || (dtfCache[tz] = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  const p = {};
  for (const x of f.formatToParts(new Date(ms))) p[x.type] = x.value;
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second };
}
function offsetMs(ms, tz) {
  const p = parts(ms, tz);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000;
}
// UTC ms of local midnight y-m-d in tz
export function zonedMidnight(y, m, d, tz) {
  const guess = Date.UTC(y, m - 1, d);
  let t = guess - offsetMs(guess, tz);
  t = guess - offsetMs(t, tz);
  return t;
}
export function todayParts(tz, now = Date.now()) { return parts(now, tz); }
function addDays(y, m, d, n) { const t = new Date(Date.UTC(y, m - 1, d + n)); return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()]; }

// Returns {from, to} as UTC ms, to exclusive.
export function presetRange(preset, tz, now = Date.now()) {
  const p = parts(now, tz);
  const day = (n) => { const [y, m, d] = addDays(p.y, p.m, p.d, n); return zonedMidnight(y, m, d, tz); };
  switch (preset) {
    case 'today': return { from: day(0), to: day(1) };
    case 'yesterday': return { from: day(-1), to: day(0) };
    case 'last7': return { from: day(-6), to: day(1) };
    case 'last30': return { from: day(-29), to: day(1) };
    case 'thisWeek': { const dow = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay(); const back = (dow + 6) % 7; return { from: day(-back), to: day(1) }; }
    case 'thisMonth': return { from: zonedMidnight(p.y, p.m, 1, tz), to: day(1) };
    case 'lastMonth': { const [y, m] = p.m === 1 ? [p.y - 1, 12] : [p.y, p.m - 1]; return { from: zonedMidnight(y, m, 1, tz), to: zonedMidnight(p.y, p.m, 1, tz) }; }
    case 'thisYear': return { from: zonedMidnight(p.y, 1, 1, tz), to: day(1) };
    case 'all': return { from: 0, to: day(1) };
    default: throw new Error('unknown preset ' + preset);
  }
}
export function customRange(fromStr, toStr, tz) { // 'YYYY-MM-DD', inclusive dates
  const [fy, fm, fd] = fromStr.split('-').map(Number);
  const [ty, tm, td] = toStr.split('-').map(Number);
  const [ny, nm, nd] = addDays(ty, tm, td, 1);
  return { from: zonedMidnight(fy, fm, fd, tz), to: zonedMidnight(ny, nm, nd, tz) };
}
// ---------- business hours (Ann's working hours, account time zone) ----------
// hours = { days: [1..5] (0=Sun), start: 'HH:MM', end: 'HH:MM' }
export function zonedTime(y, m, d, hh, mm, tz) {
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let t = guess - offsetMs(guess, tz);
  t = guess - offsetMs(t, tz);
  return t;
}
const hm = s => { const [h, m] = String(s).split(':').map(Number); return [h, m || 0]; };
function dayWindow(ms, tz, hours) {
  const p = parts(ms, tz);
  const dow = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
  if (!hours.days.includes(dow)) return null;
  const [sh, sm] = hm(hours.start), [eh, em] = hm(hours.end);
  return [zonedTime(p.y, p.m, p.d, sh, sm, tz), zonedTime(p.y, p.m, p.d, eh, em, tz)];
}
export function isBusinessTime(ms, tz, hours) {
  const w = dayWindow(ms, tz, hours);
  return !!w && ms >= w[0] && ms < w[1];
}
// Minutes between two moments that fall inside business hours (the clock is paused nights and weekends).
export function businessMinutes(from, to, tz, hours) {
  if (to <= from) return 0;
  let total = 0, t = from, guard = 0;
  while (t < to && guard++ < 400) {
    const p = parts(t, tz);
    const w = dayWindow(t, tz, hours);
    if (w) total += Math.max(0, Math.min(w[1], to) - Math.max(w[0], t));
    const [ny, nm, nd] = addDays(p.y, p.m, p.d, 1);
    t = zonedMidnight(ny, nm, nd, tz);
  }
  return Math.round(total / 60000);
}

export function previousRange(r) { const len = r.to - r.from; return { from: r.from - len, to: r.from }; }

export function fmtDate(ms, tz, withTime = true) {
  if (!ms) return '';
  return new Intl.DateTimeFormat('en-US', { timeZone: tz, month: 'short', day: 'numeric', year: 'numeric', ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}) }).format(new Date(ms));
}

// ---------- lead sources (Mario's list, in display order) ----------
export const SOURCES = ['PPC', 'Facebook', 'Mailers', 'M Software', 'Outbound', 'MLS', 'Referral', 'Drive By'];
const SOURCE_RULES = [
  // v3g: Facebook lead ads are their own campaign (tag "facebook", or a facebook / fb / meta / instagram source)
  [/facebook|^fb\b|\bfb (lead|form|ad)|meta ads?|instagram/i, 'Facebook'],
  [/^ppc|pay.?per.?click|ppc launch|google ads/i, 'PPC'],
  [/mailer|direct mail|postcard/i, 'Mailers'],
  [/m.?software/i, 'M Software'],
  [/outbound|cold.?call|cold call|skip.?trace/i, 'Outbound'],
  [/^mls$|\bmls\b|listed/i, 'MLS'],
  [/referr?al/i, 'Referral'],
  [/drive.?by|d4d|driving for dollars/i, 'Drive By'],
];
// Phone-line tags added by the GHL "Call Details → In Phone Number" workflows.
export const LINE_TAGS = { 'line-ppc': 'PPC', 'line-mailers': 'Mailers' };
// Source tag first (Ann tags every lead), then the line the seller called, then the GHL source field.
export function canonicalSource(tags = [], rawSource = '') {
  for (const t of tags) { if (LINE_TAGS[t]) continue; for (const [re, s] of SOURCE_RULES) if (re.test(t)) return s; }
  for (const t of tags) if (LINE_TAGS[t]) return LINE_TAGS[t];
  // v3g: a lead created from a text to the PPC / mailer line (tag text-lead). GHL can't tell which line was
  // texted, and nearly all of these are mailer replies, so Mailers unless Ann adds line-ppc.
  if (tags.includes(TEXT_LEAD_TAG)) return 'Mailers';
  for (const [re, s] of SOURCE_RULES) if (re.test(rawSource || '')) return s;
  return 'Unknown';
}

// ---------- stage meaning ----------
// rank: 0 new / not engaged, 1 engaged, 2 warm, 3 presentation, 4 under contract, 5 closed (purchased),
//      -1 long-term follow up (nurture), -2 dead / lost
const STAGE_RULES = [
  [/did not consent/i, 0], [/not engaged/i, 0], [/drip/i, 0], [/new lead/i, 0],
  [/long.?term|nurture/i, -1], [/dead|lost|undesirable|disqualif/i, -2],
  [/under contract|contract/i, 4], [/closed|won|funded|purchased/i, 5],
  [/presentation|proposal|appointment|offer/i, 3], [/warm/i, 2],
  [/engaged|contacted|conversation/i, 1],
];
export function stageRank(name) {
  for (const [re, r] of STAGE_RULES) if (re.test(name || '')) return r;
  return 0;
}
export const OFFER_TAG = 'offer-made';
// v3g: leads tagged skip-speed-to-lead still count as leads and as contacted, but are left out of speed to
// lead (e.g. Ann called from her own phone, not GHL, so the call isn't logged).
export const SKIP_STL_TAG = 'skip-speed-to-lead';
export const TEXT_LEAD_TAG = 'text-lead';

// Reps hidden from the dashboard (e.g. owners / admins). Their leads and calls still
// count in every total; on the leaderboard they are grouped as "Other (admins)".
export const OTHER_REP = '__other';
export function prepare(data, opts = {}) {
  const hidden = new Set(opts.hiddenReps || []);
  if (hidden.size) {
    const m = id => (id && hidden.has(id) ? OTHER_REP : id);
    data = { ...data,
      users: [...data.users.filter(u => !hidden.has(u.id)), { id: OTHER_REP, name: 'Other (admins)', hidden: true }],
      leads: data.leads.map(l => ({ ...l, assignedTo: m(l.assignedTo), firstDialBy: m(l.firstDialBy) })),
      calls: (data.calls || []).map(c => ({ ...c, userId: m(c.userId) })),
      appointments: (data.appointments || []).map(a => ({ ...a, assignedTo: m(a.assignedTo) })) };
  }
  // v3j: team members' own phones are tests, never leads or calls.
  const team = opts.teamContacts || {};
  const isTeam = id => !!(id && Object.prototype.hasOwnProperty.call(team, id));
  data = { ...data,
    calls: (data.calls || []).filter(c => !isTeam(c.contactId)),
    voiceCalls: (data.voiceCalls || []).filter(v => !isTeam(v.contactId)),
    appointments: (data.appointments || []).filter(a => !isTeam(a.contactId)) };
  const stageById = {}, pipeById = {};
  for (const p of data.pipelines) { pipeById[p.id] = p; for (const s of p.stages) stageById[s.id] = { ...s, pipelineId: p.id, pipelineName: p.name, rank: stageRank(s.name) }; }
  const userById = Object.fromEntries(data.users.map(u => [u.id, u]));
  // Same rule as Premier Builders: a booked appointment counts as contact.
  const liveAppts = (data.appointments || []).filter(a => a.contactId && !/cancel|invalid/.test(a.status || ''));
  const bookedContacts = new Set(liveAppts.map(a => a.contactId));
  const firstApptAt = {};
  for (const a of liveAppts) { const t = Date.parse(a.createdAt) || a.createdAt; if (!firstApptAt[a.contactId] || t < firstApptAt[a.contactId]) firstApptAt[a.contactId] = t; }
  const tz = data.timezone, hours = opts.businessHours || { days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00' };
  const excludeTags = (opts.excludeTags || ['spam', 'not-a-seller', 'not a seller', 'repeat-caller', 'duplicate']).map(t => t.toLowerCase());
  // A contact only counts as a new lead the first time (repeat callers / duplicates count once).
  // Voice AI calls by contact: a call the AI answered (and didn't transfer to a person) doesn't stop
  // Ann's speed-to-lead clock. A transferred call does: the caller reached a person.
  const aiByContact = {};
  for (const v of data.voiceCalls || []) if (v.contactId) (aiByContact[v.contactId] ||= []).push(v);
  const aiOnly = c => (aiByContact[c.contactId] || []).some(v => !v.transferred && Math.abs(v.at - c.at) < 3 * 6e4);
  const callsByContact = {};
  for (const c of data.calls || []) (callsByContact[c.contactId] ||= []).push(c);
  const firstLeadOfContact = {};
  for (const l of [...data.leads].sort((a, b) => a.createdAt - b.createdAt)) if (l.contactId && !firstLeadOfContact[l.contactId]) firstLeadOfContact[l.contactId] = l.id;
  const leads = data.leads.map(l => {
    const st = stageById[l.stageId] || { name: 'Unknown stage', rank: 0 };
    const tags = (l.tags || []).map(t => String(t).toLowerCase());
    let rank = st.rank;
    if (l.status === 'won') rank = 5;
    const won = l.status === 'won' || rank === 5;
    const contract = rank >= 4 || won;
    // Offer = the Offer Script form was submitted (tag), or the card reached Perfect Presentation or later.
    const contractSent = tags.includes('contract-sent');
    const offered = tags.includes(OFFER_TAG) || !!l.offerLogged || rank >= 3 || contract || contractSent;
    const pipelineName = pipeById[l.pipelineId]?.name || '';
    const source = l.sourceOverride || canonicalSource(tags, /m.?software/i.test(pipelineName) ? 'M Software' : l.source);
    // Speed to lead: business-hours clock (nights/weekends don't count). A lead that booked a call before
    // anyone dialled is judged on show / no-show instead, so it's left out of speed to lead.
    // t0 = when the lead came in: their first inbound call (arrivedAt) or the opportunity's creation.
    const t0 = l.arrivedAt || l.createdAt;
    const apptAt = firstApptAt[l.contactId];
    const bookedFirst = !!apptAt && apptAt >= t0 - 60000 && (!l.firstDialAt || apptAt < l.firstDialAt);
    // "Called in first" = the seller phoned us and talked to a person (60s+) before any dial: 0 min.
    const talkIn = (callsByContact[l.contactId] || []).find(c => c.direction === 'inbound' && c.status === 'completed' && c.duration >= 60 && c.at >= t0 - 60000 && (!l.firstDialAt || c.at < l.firstDialAt));
    const calledInFirst = l.speedToLeadMin === 0 && (!l.firstDialAt || l.firstDialAt - t0 > 60000) && !(talkIn && aiOnly(talkIn));
    const afterHours = !isBusinessTime(t0, tz, hours);
    const skipStl = tags.includes(SKIP_STL_TAG);
    const stlBiz = bookedFirst || skipStl ? null : calledInFirst ? 0 : l.firstDialAt ? businessMinutes(t0, l.firstDialAt, tz, hours) : null;
    const stlRaw = bookedFirst || skipStl ? null : calledInFirst ? 0 : l.firstDialAt ? Math.max(0, Math.round((l.firstDialAt - t0) / 60000)) : null;
    const exTag = tags.find(t => excludeTags.includes(t));
    const excluded = isTeam(l.contactId) ? 'Team test' : exTag ? (/repeat|duplicate/.test(exTag) ? 'Repeat caller' : 'Spam / not a seller')
      : l.contactId && firstLeadOfContact[l.contactId] !== l.id ? 'Repeat caller' : null;
    return { ...l, tags, source, stageName: st.name, pipelineName, rank, won, contract: contract || contractSent, offered,
      t0, afterHours, bookedFirst, skipStl, stlBiz, stlRaw, excluded, contractSent,
      contacted: !!l.contactedAt || rank >= 1 || offered || bookedContacts.has(l.contactId),
      contactMethod: l.contactMethod || (bookedContacts.has(l.contactId) && !l.contactedAt ? 'Booked appointment' : l.contactMethod),
      lost: l.status === 'lost' || l.status === 'abandoned' || rank === -2,
      ownerName: l.assignedTo ? (userById[l.assignedTo]?.name || 'Former user') : 'Unassigned' };
  });
  const leadById = Object.fromEntries(leads.map(l => [l.id, l]));
  const calls = (data.calls || []).map(c => ({ ...c, lead: leadById[c.leadId], userName: c.userId ? (userById[c.userId]?.name || 'Former user') : 'Unassigned' }));
  const leadByContact = {};
  for (const l of leads) if (!leadByContact[l.contactId] || l.createdAt > leadByContact[l.contactId].createdAt) leadByContact[l.contactId] = l;
  const appts = (data.appointments || []).map(a => ({ ...a, lead: leadByContact[a.contactId], userName: a.assignedTo ? (userById[a.assignedTo]?.name || 'Former user') : 'Unassigned' }));
  // Voice AI calls: tie each to the contact's lead; "became a lead" = a lead for that contact created within 24h after the call.
  const leadsByContact = {};
  for (const l of leads) (leadsByContact[l.contactId] ||= []).push(l);
  const voice = (data.voiceCalls || []).map(v => {
    const ls = leadsByContact[v.contactId] || [];
    const became = ls.find(l => l.createdAt >= v.at - 10 * 6e4 && l.createdAt <= v.at + 864e5) || null;
    const lead = became || ls.slice().sort((a, b) => b.createdAt - a.createdAt)[0] || null;
    return { ...v, lead, becameLead: !!became, contactId: v.contactId, source: lead?.source || null };
  });
  // v3h: MLS offers (LOIs) from the Bot Log: public part is the sent date and status; address and amounts
  // come from the encrypted part (attachMoney).
  const dayAt = s => { const [y, m, d] = String(s || '').split('-').map(Number); return y && m && d ? zonedMidnight(y, m, d, tz) : null; };
  const mlsOffers = (data.mlsOffers || []).map(o => { const sentAt = dayAt(o.sent); return { ...o, sentAt, statusAt: dayAt(o.statusDate) ?? sentAt }; });
  return { ...data, leads, calls, appts, voice, mlsOffers, stageById, pipeById, userById, money: null };
}

// Money lives in the encrypted part of data.json. Call after unlocking.
// money: { deals: {oppId: {profit, value}}, spend: [{month:'YYYY-MM', source, amount}] }
export function attachMoney(P, money) {
  P.money = money || null;
  for (const l of P.leads) {
    const d = money?.deals?.[l.id];
    l.profit = d ? (d.profit ?? null) : null;
    l.dealValue = d ? (d.value ?? null) : null;
    l.offerAmount = d ? (d.offer ?? null) : null;
  }
  for (const o of P.mlsOffers || []) Object.assign(o, { address: '', offer: null, list: null, sentBy: '', counter: null }, money?.mlsOffers?.[o.id] || {});
  return P;
}

// Monthly spend spread evenly over the month's days, so "Last 7 days" gets 7/31 of October.
export function spendInRange(P, f, tz) {
  if (!P.money) return null;
  let total = 0, any = false;
  for (const row of P.money.spend || []) {
    if (f.source && f.source !== 'all' && row.source !== f.source) continue;
    any = true;
    const [y, m] = row.month.split('-').map(Number);
    const start = zonedMidnight(y, m, 1, tz);
    const monthEnd = m === 12 ? zonedMidnight(y + 1, 1, 1, tz) : zonedMidnight(y, m + 1, 1, tz);
    // The current month's spend is month-to-date (the Google Ads script updates it daily, mailer invoices
    // are added as they come), so spread it over the days so far, not the whole month.
    const end = P.generatedAt && P.generatedAt > start && P.generatedAt < monthEnd ? P.generatedAt : monthEnd;
    const overlap = Math.max(0, Math.min(end, f.to) - Math.max(start, f.from));
    total += (Number(row.amount) || 0) * (overlap / (end - start));
  }
  return any ? total : null;
}

// ---------- filtering ----------
// filters: {from, to, source:'all'|name, rep:'all'|'unassigned'|userId, pipeline:'all'|id}
function leadMatches(l, f) {
  if (f.source && f.source !== 'all' && l.source !== f.source) return false;
  if (f.pipeline && f.pipeline !== 'all' && l.pipelineId !== f.pipeline) return false;
  if (f.rep && f.rep !== 'all') { if (f.rep === 'unassigned' ? l.assignedTo : l.assignedTo !== f.rep) return false; }
  return true;
}
const inRange = (t, f) => t != null && t >= f.from && t < f.to;
const pct = (a, b) => (b ? (a / b) * 100 : null);
const div = (a, b) => (a == null || !b ? null : a / b);
const avg = arr => (arr.length ? arr.reduce((s, x) => s + x, 0) / arr.length : null);
const weekdays = f => { let n = 0; for (let t = f.from; t < f.to; t += 864e5) { const d = new Date(t + 12 * 36e5).getUTCDay(); if (d && d !== 6) n++; } return Math.max(1, n); };

export function computeAll(P, f, tz = P.timezone) {
  // v3m: a lead counts on the day it came in (first inbound call within 7 days before the card, else the card's
  // creation), so a card made a day late (e.g. Ann tags seller-lead the next morning) still lands on the right day.
  const all = P.leads.filter(l => inRange(l.t0 ?? l.createdAt, f) && leadMatches(l, f));
  const excludedRows = all.filter(l => l.excluded);
  const cohort = all.filter(l => !l.excluded); // only new, real sellers count as leads
  const after = cohort.filter(l => l.afterHours);
  const afterDialed = after.filter(l => l.stlBiz != null); // wait counted from Ann's next working hour
  const afterContacted = after.filter(l => l.contacted);
  const contacted = cohort.filter(l => l.contacted);
  const offers = cohort.filter(l => l.offered);
  const contracts = cohort.filter(l => l.contract);
  const purchased = cohort.filter(l => l.won);
  const dead = cohort.filter(l => l.lost);
  const dialed = cohort.filter(l => l.stlBiz != null);
  const within5 = dialed.filter(l => l.stlBiz <= 5);
  const notDialed = cohort.filter(l => l.stlBiz == null && !l.bookedFirst && !l.skipStl);
  const bookedFirstRows = cohort.filter(l => l.bookedFirst);

  // A dial not tied to a lead yet is cold outreach → it belongs to Outbound.
  const callMatches = c => inRange(c.at, f) &&
    (c.lead ? leadMatches(c.lead, { ...f, rep: 'all' }) : (!f.source || f.source === 'all' || f.source === 'Outbound') && (!f.pipeline || f.pipeline === 'all')) &&
    (!f.rep || f.rep === 'all' || (f.rep === 'unassigned' ? !c.userId : c.userId === f.rep));
  const callsIn = P.calls.filter(callMatches);
  const dials = callsIn.filter(c => c.direction === 'outbound');
  const connects = dials.filter(c => c.status === 'completed' && c.duration >= 60);
  const inbound = callsIn.filter(c => c.direction === 'inbound');
  const missed = inbound.filter(c => c.status !== 'completed');
  // Returning callers: inbound calls from sellers already in the pipeline (their lead came in more than
  // an hour before this call). They're not new leads; this shows Ann is getting them back on the phone.
  const returningCalls = inbound.filter(c => c.lead && !/spam/i.test(c.lead.excluded || '') && c.at > (c.lead.t0 || c.lead.createdAt) + 36e5);
  const returningPeople = new Set(returningCalls.map(c => c.contactId)).size;
  for (const m of missed) {
    const cb = P.calls.find(c => c.contactId === m.contactId && c.direction === 'outbound' && c.at > m.at);
    m.callbackAt = cb ? cb.at : null;
    m.callbackMin = cb ? Math.round((cb.at - m.at) / 60000) : null;
  }

  const apptMatches = a => inRange(Date.parse(a.createdAt) || a.createdAt, f) && (!a.lead || leadMatches(a.lead, f));
  const booked = (P.appts || []).filter(a => apptMatches(a) && !/cancel|invalid/.test(a.status));
  const showed = booked.filter(a => /showed/.test(a.status));
  // Voice AI: by call date; source via the caller's lead (calls with no lead only count under All sources). Not split by rep.
  const vIn = (P.voice || []).filter(v => inRange(v.at, f) && (!f.source || f.source === 'all' || v.source === f.source));
  const vDur = vIn.map(v => v.duration || 0);
  const vBooked = vIn.filter(v => v.booked), vTransfer = vIn.filter(v => v.transferred), vLead = vIn.filter(v => v.becameLead), vShort = vIn.filter(v => (v.duration || 0) < 30);
  const vCallers = new Set(vIn.map(v => v.contactId || v.fromNumber)).size;

  // Money: locked until the passphrase is entered. Spend isn't split by rep.
  const locked = !P.money;
  const repFiltered = f.rep && f.rep !== 'all';
  const spend = locked || repFiltered ? null : spendInRange(P, f, tz);
  const withProfit = purchased.filter(l => l.profit != null);
  const totalProfit = locked ? null : withProfit.reduce((s, l) => s + l.profit, 0);
  const money = (v, extra = {}) => ({ value: v, money: true, locked, repFiltered, ...extra });

  // v3h: MLS offers (LOIs) sent in these dates. Not tied to a GHL lead or rep, so only under All sources / MLS.
  const loiScope = (!f.source || f.source === 'all' || f.source === 'MLS') && !repFiltered;
  const lois = loiScope ? (P.mlsOffers || []).filter(o => inRange(o.sentAt, f)).sort((a, b) => b.sentAt - a.sentAt) : [];
  // v3q (Mario, Dec 7/10): counters, accepts and rejects count on the day the ANSWER came in (status date),
  // whatever week the LOI was sent — a counter that came in this week shows this week. Sent / waiting stay by sent date.
  const replies = loiScope ? (P.mlsOffers || []).filter(o => !/^sent$/i.test(o.status) && inRange(o.statusAt, f)).sort((a, b) => b.statusAt - a.statusAt) : [];

  const t = {
    lois: { value: loiScope ? lois.length : null, rows: lois, kind: 'mls', notScoped: !loiScope },
    loiOffered: { ...money(!loiScope || locked ? null : lois.reduce((s, o) => s + (o.offer || 0), 0)), unit: '$', rows: lois, kind: 'mls', notScoped: !loiScope },
    loiCountered: { value: loiScope ? replies.filter(o => o.status === 'Countered').length : null, rows: replies.filter(o => o.status === 'Countered'), kind: 'mls', notScoped: !loiScope },
    loiAccepted: { value: loiScope ? replies.filter(o => /^(accepted|under contract)$/i.test(o.status)).length : null, rows: replies.filter(o => /^(accepted|under contract)$/i.test(o.status)), kind: 'mls', notScoped: !loiScope },
    // v3k (Nov 30 call): rejected = turned down or taken off the list; waiting = sent, no answer yet.
    loiRejected: { value: loiScope ? replies.filter(o => /^(rejected|dead)$/i.test(o.status)).length : null, rows: replies.filter(o => /^(rejected|dead)$/i.test(o.status)), kind: 'mls', notScoped: !loiScope },
    loiWaiting: { value: loiScope ? lois.filter(o => /^sent$/i.test(o.status)).length : null, rows: lois.filter(o => /^sent$/i.test(o.status)), kind: 'mls', notScoped: !loiScope },
    newLeads: { value: cohort.length, rows: cohort, kind: 'lead' },
    speedToLead: { calledN: dialed.length, eligibleN: dialed.length + notDialed.length, value: avg(dialed.map(l => l.stlBiz)), unit: 'min', rows: [...notDialed, ...[...dialed].sort((a, b) => b.stlBiz - a.stlBiz), ...bookedFirstRows], kind: 'stl', lowerIsBetter: true },
    afterLeads: { value: after.length, rows: after, kind: 'stl' },
    afterSpeed: { value: avg(afterDialed.map(l => l.stlBiz)), unit: 'min', rows: [...after].sort((a, b) => (b.stlBiz ?? 1e12) - (a.stlBiz ?? 1e12)), kind: 'stl', lowerIsBetter: true },
    afterContactRate: { value: pct(afterContacted.length, after.length), unit: '%', rows: after, kind: 'contact', num: afterContacted.length, den: after.length },
    excluded: { value: excludedRows.length, rows: excludedRows, kind: 'excluded' },
    notCalled: { value: notDialed.length, rows: notDialed, kind: 'stl' },
    // v3p (Mario): out of ALL new leads (not only the ones already called) — an uncalled lead is not 'within 5 min'.
    within5: { value: pct(within5.length, dialed.length + notDialed.length), unit: '%', rows: [...notDialed, ...dialed], kind: 'stl', num: within5.length, den: dialed.length + notDialed.length },
    contactRate: { value: pct(contacted.length, cohort.length), unit: '%', rows: cohort, kind: 'contact', num: contacted.length, den: cohort.length },
    contacted: { value: contacted.length, rows: contacted, kind: 'contact' },
    offers: { value: offers.length, rows: offers, kind: 'deal' },
    contactToOffer: { value: pct(offers.length, contacted.length), unit: '%', rows: offers, kind: 'deal', num: offers.length, den: contacted.length },
    offerToContract: { value: pct(contracts.length, offers.length), unit: '%', rows: contracts, kind: 'deal', num: contracts.length, den: offers.length },
    contractToPurchase: { value: pct(purchased.length, contracts.length), unit: '%', rows: purchased, kind: 'deal', num: purchased.length, den: contracts.length },
    contracts: { value: contracts.length, rows: contracts, kind: 'deal' },
    purchased: { value: purchased.length, rows: purchased, kind: 'deal' },
    adSpend: { ...money(spend), unit: '$', rows: [], kind: 'spend' },
    costPerLead: { ...money(div(spend, cohort.length)), unit: '$', rows: cohort, kind: 'lead', lowerIsBetter: true },
    costPerAcq: { ...money(div(spend, purchased.length)), unit: '$', rows: purchased, kind: 'deal', lowerIsBetter: true },
    totalProfit: { ...money(totalProfit), unit: '$', rows: purchased, kind: 'deal' },
    profitPerDeal: { ...money(locked ? null : div(totalProfit, withProfit.length)), unit: '$', rows: purchased, kind: 'deal' },
    roas: { ...money(div(totalProfit, spend)), unit: 'x', rows: purchased, kind: 'deal' },
    dials: { value: dials.length, rows: dials, kind: 'call' },
    dialsPerDay: { value: dials.length / weekdays(f), unit: 'n1', rows: dials, kind: 'call' },
    connects: { value: connects.length, rows: connects, kind: 'call' },
    connectRate: { value: pct(connects.length, dials.length), unit: '%', rows: connects, kind: 'call', num: connects.length, den: dials.length },
    dialsPerLead: { value: cohort.length ? cohort.reduce((s, l) => s + (l.dialCount || 0), 0) / cohort.length : null, unit: 'x', rows: cohort, kind: 'stl' },
    missedRate: { value: pct(missed.length, inbound.length), unit: '%', rows: missed, kind: 'missed', num: missed.length, den: inbound.length, lowerIsBetter: true },
    dead: { value: dead.length, rows: dead, kind: 'lead', lowerIsBetter: true },
    returning: { value: returningPeople, rows: returningCalls, kind: 'call', countIsPeople: true },
    booked: { value: booked.length, rows: booked, kind: 'appt' },
    showRate: { value: pct(showed.length, booked.length), unit: '%', rows: showed, kind: 'appt', num: showed.length, den: booked.length },
    aiCalls: { value: vIn.length, rows: vIn, kind: 'voice', voice: true },
    aiAvgDuration: { value: vIn.length ? vDur.reduce((a, b) => a + b, 0) / vIn.length : null, unit: 'dur', rows: vIn, kind: 'voice', voice: true },
    aiTotalTime: { value: vDur.reduce((a, b) => a + b, 0), unit: 'dur', rows: vIn, kind: 'voice', voice: true },
    aiCallers: { value: vCallers, rows: vIn, kind: 'voice', voice: true, countIsPeople: true },
    aiBecameLead: { value: vLead.length, rows: vLead, kind: 'voice', voice: true },
    aiBooked: { value: vBooked.length, rows: vBooked, kind: 'voice', voice: true },
    aiTransferred: { value: vTransfer.length, rows: vTransfer, kind: 'voice', voice: true },
    aiShort: { value: vShort.length, rows: vShort, kind: 'voice', voice: true, lowerIsBetter: true },
  };
  return { tiles: t, cohort, callsIn };
}

// One row per lead source (all 7 always shown, in Mario's order) + the whole company.
export function sourceScorecard(P, f, tz) {
  const names = [...SOURCES];
  if (P.leads.some(l => l.source === 'Unknown' && inRange(l.t0 ?? l.createdAt, f))) names.push('Unknown');
  const rows = names.map(n => ({ key: n, label: n, ...computeAll(P, { ...f, source: n }, tz).tiles }));
  rows.push({ key: 'all', label: 'Whole company', total: true, ...computeAll(P, { ...f, source: 'all' }, tz).tiles });
  return rows;
}
export function repScorecard(P, f, tz) {
  const ids = new Set();
  for (const l of P.leads) if (inRange(l.t0 ?? l.createdAt, f) && leadMatches(l, { ...f, rep: 'all' })) ids.add(l.assignedTo || 'unassigned');
  for (const c of P.calls) if (inRange(c.at, f) && c.direction === 'outbound') ids.add(c.userId || 'unassigned');
  if (f.rep && f.rep !== 'all') { for (const id of [...ids]) if (id !== f.rep) ids.delete(id); }
  return [...ids].map(id => ({ key: id, label: id === 'unassigned' ? 'Unassigned' : (P.userById[id]?.name || 'Former user'), ...computeAll(P, { ...f, rep: id }, tz).tiles }))
    .sort((a, b) => (b.purchased.value - a.purchased.value) || (b.offers.value - a.offers.value) || (b.dials.value - a.dials.value) || (b.newLeads.value - a.newLeads.value));
}
export function funnel(P, f, tz) {
  const t = computeAll(P, f, tz).tiles;
  return [['New leads', t.newLeads], ['Contacted', t.contacted], ['Offer made', t.offers], ['Under contract', t.contracts], ['Purchased', t.purchased]];
}
export const sources = P => [...SOURCES, ...(P.leads.some(l => l.source === 'Unknown') ? ['Unknown'] : [])];

// ---------- executive summary (What's going well / Needs attention / Recommended focus) ----------
// Pure rules over the tiles, so the summary always matches the cards. Each item can point at a tile
// (clicking it opens that tile's list).
export const SUMMARY_GOALS = [
  { k: 'speedToLead', label: 'Speed to lead', goal: 5, lower: true, unit: 'min', focus: 'Call every new lead within 5 minutes during business hours; {rep} gets a text the moment a new lead comes in.' },
  { k: 'within5', label: 'Called within 5 min', goal: 80, unit: '%', focus: 'Call every new lead within 5 minutes during business hours; {rep} gets a text the moment a new lead comes in.' },
  { k: 'contactRate', label: 'Contact ratio', goal: 80, unit: '%', focus: 'Keep following up until each lead is reached: call, text, and call again the same day.' },
  { k: 'afterSpeed', label: 'After-hours speed to lead', goal: 5, lower: true, unit: 'min', focus: 'Call after-hours leads first thing at 9 AM, or let the Voice AI transfer or book them.' },
  { k: 'missedRate', label: 'Missed call rate', goal: 10, lower: true, unit: '%', focus: 'Answer or return every inbound call fast; a missed call is a lost seller.' },
  { k: 'contactToOffer', label: 'Contact → offer', goal: 40, unit: '%', focus: 'Make an offer to every qualified seller you talk to, and tag it offer-made.' },
  { k: 'offerToContract', label: 'Offer → contract', goal: 25, unit: '%', focus: 'Follow up on every open offer within 24 hours to get it under contract.' },
  { k: 'contractToPurchase', label: 'Contract → purchase', goal: 70, unit: '%', focus: 'Review contracts that haven’t closed and clear what’s blocking each one.' },
];
const fmtN = (v, unit) => unit === '%' ? `${Math.round(v * 10) / 10}%` : unit === 'min' ? (v >= 2880 ? `${Math.round(v / 144) / 10} days` : v >= 120 ? `${Math.round(v / 6) / 10} hr` : `${v < 10 ? Math.round(v * 10) / 10 : Math.round(v)} min`) : String(v);
const goalTxt = g => g.lower ? `≤ ${g.goal}${g.unit === '%' ? '%' : ' min'}` : `${g.goal}%`;
export function executiveSummary(tiles, fun, ctx = {}) {
  const rep = ctx.repName || 'the team';
  const good = [], perf = [], data = [], focus = [];
  const addFocus = s => { const t = s.replace('{rep}', rep); if (!focus.includes(t)) focus.push(t); };
  // biggest drop-off between funnel steps (needs at least 2 leads at the earlier step); in this funnel each
  // step after Contacted is also a goal card, so it's marked on that card's line instead of repeated.
  const STEP_KEYS = [null, null, 'contactToOffer', 'offerToContract', 'contractToPurchase'];
  let worst = null;
  for (let i = 1; i < fun.length - 1; i++) {
    const a = fun[i][1].value, b = fun[i + 1][1].value;
    if (a >= 2 && b / a < 0.5 && (!worst || b / a < worst.r)) worst = { r: b / a, k: STEP_KEYS[i + 1] };
  }
  if (!tiles.newLeads.value) {
    perf.push({ text: 'No new leads came in during these dates.', tile: 'newLeads' });
    addFocus('Check lead flow: every new seller who calls in should get an opportunity in the Seller Leads pipeline.');
  }
  const nc = tiles.notCalled?.value || 0;
  if (nc) {
    perf.push({ text: nc > 1 ? `${nc} new leads haven’t been called yet.` : '1 new lead hasn’t been called yet.', tile: 'notCalled' });
    addFocus(nc > 1 ? `Call the ${nc} new leads that haven’t been called yet.` : 'Call the new lead that hasn’t been called yet.');
  }
  for (const g of SUMMARY_GOALS) {
    const t = tiles[g.k];
    if (!t || t.value == null || (t.den != null && t.den === 0)) continue;
    const counts = t.den != null ? ` (${t.num} of ${t.den})` : '';
    const ok = g.lower ? t.value <= g.goal : t.value >= g.goal;
    const well = g.lower ? t.value <= g.goal / 2 : t.value >= g.goal * 1.2;
    if (ok) good.push({ text: `${g.label} is ${fmtN(t.value, g.unit)}${counts}, ${well ? 'well ahead of' : 'on target for'} the ${goalTxt(g)} goal.`, tile: g.k });
    else { perf.push({ text: `${g.label} is ${fmtN(t.value, g.unit)}${counts} vs the ${goalTxt(g)} goal.${worst?.k === g.k ? ' This is the biggest drop-off in the funnel.' : ''}`, tile: g.k }); addFocus(g.focus); }
  }
  if (tiles.lois?.value) good.push({ text: `${tiles.lois.value} MLS offer${tiles.lois.value > 1 ? 's (LOIs) were' : ' (LOI) was'} sent.`, tile: 'lois' });
  if (tiles.excluded?.value) { const n = tiles.excluded.value, tt = tiles.excluded.rows.filter(r => r.excluded === 'Team test').length, j = n - tt; const parts = [j ? `${j} junk or repeat call${j > 1 ? 's' : ''}` : '', tt ? `${tt} team test${tt > 1 ? 's' : ''}` : ''].filter(Boolean); good.push({ text: `${parts.join(' and ')} ${n > 1 ? 'were' : 'was'} kept out of the numbers.`, tile: 'excluded' }); }
  const unknown = (tiles.newLeads.rows || []).filter(l => l.source === 'Unknown').length;
  if (unknown) { data.push({ text: unknown > 1 ? `${unknown} leads have no source tag, so they don’t show under any lead source.` : '1 lead has no source tag, so it doesn’t show under any lead source.', tile: 'newLeads' }); addFocus('Tag every new lead with its source (ppc, mailers, mls, drive by, referral, outbound, m software).'); }
  if (ctx.spendMissing) { data.push({ text: ctx.spendMissing }); addFocus('Add the missing spend (Facebook in the ad spend sheet; Mailers and M Software invoices to the Bot Log) so cost per lead and ROAS fill in.'); }
  if (!focus.length) focus.push('Keep it up: hold speed to lead under 5 minutes and keep making offers.');
  const MAX = 5, extra = Math.max(0, perf.length - MAX);
  const attention = [...perf.slice(0, MAX), ...(extra ? [{ text: `…and ${extra} more card${extra > 1 ? 's' : ''} below goal (see below).`, more: true }] : []), ...data];
  return { good, attention, focus: focus.slice(0, 3) };
}

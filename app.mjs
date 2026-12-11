import { CONFIG } from './config.mjs?v=v3q';
import { OTHER_REP, SOURCES, prepare, attachMoney, spendInRange, computeAll, sourceScorecard, repScorecard, funnel, executiveSummary, sources, presetRange, customRange, previousRange, fmtDate, todayParts, SUMMARY_GOALS } from './kpi-core.mjs?v=v3q';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};

// ---------- KPI explanations (tile ⓘ and the "How this works" popup) ----------
const INFO = {
  newLeads: { t: 'New leads', what: 'New sellers who came in during the selected dates.', how: 'Sellers who came in during the dates: the day they first phoned us (if the opportunity was made within 7 days of that call), otherwise the day the opportunity was created. Each contact counts only the first time. Leads tagged spam / not-a-seller, and repeat callers, are left out and listed under “Not counted”.', src: 'GHL Opportunities + tags.', moves: 'A new seller from a form, ad, mailer call, MLS offer or a rep adding a lead.', needs: "Every real seller needs an opportunity in Seller Leads. PPC web forms do this automatically. For callers, the Voice AI (or Ann) adds the tag seller-lead, which creates the opportunity in Engaged and assigns Ann. Don't create a second opportunity for someone already in the pipeline." },
  speedToLead: { t: 'Speed to lead', goal: 'Goal: 5 min or less (business hours)', what: 'How fast a new lead gets its first call, counting business hours only (Mon–Fri 9 AM–6 PM Eastern).', how: 'Business-hours minutes from when the lead came in (their first call to us, or the lead being created) to the first outbound call. Nights and weekends don’t count: a Sunday lead called at 9:04 Monday = 4 min. A lead that booked a call before anyone dialled is judged on show / no-show instead, so it’s left out. If the lead called us and talked to a person, it counts as 0. A call the Voice AI answered without transferring doesn’t stop the clock.', src: 'GHL call logs + calendar.', moves: 'Calling new leads fast during working hours. Texts don’t count — only a real dial.', needs: "Ann calls from GHL (app or dialer), so the call is logged. Cell-phone calls aren't seen. For phone-in sellers the clock starts at their first call, as long as the seller-lead tag is added within 7 days." },
  within5: { t: 'Called within 5 min', goal: 'Goal: 80%+', what: 'Share of ALL new leads that got their first call within 5 business-hours minutes. A lead nobody has called yet counts as not within 5 min.', how: 'Leads called within 5 business-hours minutes ÷ all new leads (leads that booked a call first, or are tagged skip-speed-to-lead, are left out).', src: 'GHL call logs.', moves: 'Calling every lead within 5 minutes during working hours.', needs: "Same as speed to lead: dial new leads from GHL during Mon–Fri 9–6." },
  contactRate: { t: 'Contact ratio', goal: 'Goal: 80%+', what: 'Share of new leads we actually reached.', how: 'A lead counts as contacted at the first two-way contact: they replied, a call connected for 60 seconds or more, they booked an appointment, the card moved to Engaged or later, or an offer was made. Contacted ÷ new leads. Same rule as Premier Builders.', src: 'GHL Conversations + pipeline stage.', moves: 'Reaching the lead. Our own texts, voicemails and unanswered calls don’t count.', needs: "Log calls in GHL, keep the stage current (Engaged or later once you've talked), and book calls on Ann's GHL calendar." },
  afterLeads: { t: 'After-hours leads', what: 'New leads that came in outside business hours (nights, weekends).', how: 'New leads created outside Mon–Fri 9 AM–6 PM Eastern.', src: 'GHL Opportunities.', moves: 'Ads, mailers and the Voice AI working while the team is off.', needs: "Nothing to add: the time the lead came in decides it." },
  afterSpeed: { t: 'After-hours speed to lead', what: 'How fast after-hours leads were called once Ann was back at work.', how: 'For leads that came in outside business hours: minutes from the start of Ann’s next working hour (Mon–Fri 9 AM–6 PM Eastern) to the first outbound call. E.g. Saturday 2 PM lead, called Monday 9:20 AM = 20 min. Called before the office opened = 0. The lead list also shows the real wait.', goal: 'Goal: under 5 min', src: 'GHL call logs.', moves: 'Calling after-hours leads first thing in the morning, or the Voice AI transferring / booking them.', needs: "Call after-hours leads first thing at 9 AM, from GHL." },
  afterContactRate: { t: 'After-hours contact ratio', what: 'Share of after-hours leads we reached.', how: 'Contacted ÷ after-hours leads, same contact rule as the main contact ratio.', src: 'GHL Conversations + stage.', moves: 'Getting hold of after-hours leads quickly.', needs: "Same as contact ratio." },
  notCalled: { t: 'Not called yet', what: 'New leads that haven’t had an outbound call yet.', how: 'New leads in these dates with no outbound call logged, leaving out leads that booked a call first.', src: 'GHL call logs.', moves: 'Calling every new lead.', needs: "Dial every new lead from GHL. A lead that booked on Ann's calendar first isn't listed." },
  excluded: { t: 'Not counted', what: 'Calls and leads left out of every lead number: spam, not a seller, repeat callers, team test phones.', how: 'Leads tagged spam / not-a-seller / repeat-caller, any later lead for a contact who already came in before (they count once), and "Team test" leads from a team member\'s own phone (listed in the dashboard settings; their calls, AI calls and appointments are left out too).', src: 'GHL tags + opportunities.', moves: 'Tagging spam and non-sellers (the Voice AI will do this on the PPC and mailer numbers).', needs: "Tag junk calls spam and realtors, vendors and wholesalers not-a-seller (the Voice AI does this on the PPC and Mailers lines). Never tag a returning seller repeat-caller: that hides their original lead too. Use returning-lead instead." },
  returning: { t: 'Returning callers', what: 'Sellers already in the pipeline who called us again.', how: 'Inbound calls in these dates from a seller whose lead came in more than an hour earlier, counted once per person. They are not new leads, so they never add to New leads.', src: 'GHL call logs + opportunities.', moves: 'Follow-up, mailers and ads bringing past sellers back.', needs: "Nothing to tag: calls are matched to the seller's existing opportunity. The Voice AI adds returning-lead for reference." },
  contacted: { t: 'Contacted', what: 'New leads with two-way contact.', how: 'Same rule as Contact ratio, shown as a count.', src: 'GHL Conversations + pipeline stage.', moves: 'A reply, a 60s+ call or an offer.' },
  offers: { t: 'Offers made', what: 'New leads we made an offer to.', how: 'The rep submitted the Offer Script form (tag “offer-made”), or the card reached Perfect Presentation or later. MLS offers logged with the MLS button count here too.', src: 'GHL Offer Script form / tag + pipeline stage.', moves: 'Making offers and logging them with the Offer Script.', needs: "Add the tag offer-made (moves the card to Perfect Presentation) and type the amount in the Offer Amount field." },
  lois: { t: 'MLS offers sent', what: 'Letters of intent (LOIs) sent on MLS listings in the selected dates.', how: 'One row per LOI in the Bot Log sheet (MLS Offers tab), counted by the date it was sent. Rows with a blank status (never sent) are left out; a reply logged with no Date sent is counted on its status date (marked “(?)”). Shown under All sources and MLS; not split by rep.', src: 'Bot Log sheet, logged by Zacky from the team’s Signal messages.', moves: 'Sending offers on MLS listings and logging them.', needs: 'Zacky logs each LOI: date sent, address, offer, list price, sent by and status.' },
  loiOffered: { t: 'Total offered (LOIs)', what: 'The total of the offer amounts on the LOIs sent in these dates.', how: 'Sum of the Offer column for the LOIs counted in MLS offers sent. LOIs with no amount logged yet add nothing.', src: 'Bot Log sheet (MLS Offers tab).', moves: 'Logging the offer amount on every LOI.', needs: 'Zacky fills in the offer amount for each LOI.' },
  loiCountered: { t: 'LOIs countered', what: 'Counters that came in during these dates: the seller came back with a lower price (a counter below the list price), whenever the LOI was sent. Open the list to see each counter.', how: 'LOIs whose status is Countered and whose status date (the day the counter came in) falls in these dates. A “counter” at the full list price is logged as Rejected.', src: 'Bot Log sheet (MLS Offers tab).', moves: 'Sellers responding to offers.', needs: 'Zacky updates the status when a counter comes in.' },
  loiAccepted: { t: 'LOIs accepted', what: 'LOIs accepted or gone under contract during these dates, whenever they were sent.', how: 'LOIs whose status is Accepted or Under contract and whose status date falls in these dates.', src: 'Bot Log sheet (MLS Offers tab).', moves: 'Offers that turn into deals.', needs: 'Zacky updates the status when an offer is accepted or goes under contract.' },
  loiRejected: { t: 'LOIs rejected', what: 'LOIs turned down or taken off the list during these dates (too low, no counter, seller went elsewhere), whenever they were sent.', how: 'LOIs whose status is Rejected or Dead and whose status date falls in these dates.', src: 'Bot Log sheet (MLS Offers tab).', moves: 'Offers closer to what sellers will take.', needs: 'Zacky updates the status when the agent says no or the team takes it off the list.' },
  loiWaiting: { t: 'Still waiting', what: 'LOIs sent in these dates with no answer yet from the agent or seller.', how: 'LOIs counted in MLS offers sent whose status is still Sent.', src: 'Bot Log sheet (MLS Offers tab).', moves: 'Following up with the agents.', needs: 'Zacky updates the status as answers come in.' },
  contactToOffer: { t: 'Contact → offer', goal: 'Starting goal: 40%', what: 'Of the leads we reached, how many got an offer.', how: 'Offers made ÷ contacted leads.', src: 'GHL.', moves: 'Turning conversations into offers.', needs: "Tag offer-made on every offer." },
  offerToContract: { t: 'Offer → contract', goal: 'Starting goal: 25%', what: 'Of the offers we made, how many went under contract.', how: 'Under contract (or purchased) ÷ offers made.', src: 'GHL pipeline stage.', moves: 'Moving the card to Under Contract.', needs: "Add contract-sent when the contract goes out, and move the card to Under Contract when it's signed." },
  contractToPurchase: { t: 'Contract → purchase', goal: 'Starting goal: 70%', what: 'Of the contracts, how many we actually bought / closed.', how: 'Purchased ÷ under contract.', src: 'GHL pipeline stage / status.', moves: 'Moving the card to Closed (or marking it Won).', needs: "Move the card to Closed (or mark it Won) when the deal closes." },
  contracts: { t: 'Under contract', what: 'New leads that went under contract (or closed).', how: 'Stage is Under Contract or Closed, or Won.', src: 'GHL pipeline stage.', moves: 'Moving the card to Under Contract.', needs: "Move the card to Under Contract." },
  purchased: { t: 'Deals purchased', what: 'New leads whose deal closed — the acquisitions.', how: 'Stage is Closed, or the opportunity status is Won.', src: 'GHL pipeline stage / status.', moves: 'Moving the card to Closed or marking it Won.', needs: "Move the card to Closed or mark the opportunity Won." },
  adSpend: { t: 'Ad spend', what: 'What you spent on marketing in the selected dates.', how: 'From the monthly budget sheet (one number per lead source per month). A month’s spend is spread evenly over its days, so “Last 7 days” in October gets 7/31 of October. Spend can’t be split by sales rep.', src: 'MKM Ad Spend sheet (you fill it in).', moves: 'Typing each month’s spend per source into the sheet.', needs: "PPC: Jared's Google Ads script fills the spend sheet daily. Mailers and M Software: add a row per invoice in the sheet (Month | Source | Spend). Several rows in one month add up." },
  costPerLead: { t: 'Cost per lead', what: 'Average marketing cost of one lead.', how: 'Ad spend ÷ new leads, for the same dates and source.', src: 'Ad spend sheet + GHL.', moves: 'More leads for the same spend, or less spend.', needs: "Spend in the sheet + every lead tagged with its source." },
  costPerAcq: { t: 'Cost per acquisition', what: 'Average marketing cost of one purchased deal.', how: 'Ad spend ÷ deals purchased.', src: 'Ad spend sheet + GHL.', moves: 'Closing more of the leads you pay for.', needs: "Spend in the sheet + closed deals moved to Closed." },
  totalProfit: { t: 'Total profit', what: 'Profit from the deals purchased.', how: 'Sum of the “Deal Profit” field on purchased deals. Deals without a profit typed in are listed but not added.', src: 'GHL opportunity field “Deal Profit”.', moves: 'Typing the profit on the opportunity when the deal makes money.', needs: "Type the profit in the Deal Profit field on the opportunity when the deal closes." },
  profitPerDeal: { t: 'Profit per deal', what: 'Average profit per purchased deal (PPD).', how: 'Total profit ÷ deals that have a profit entered.', src: 'GHL “Deal Profit” field.', moves: 'Bigger spreads per deal.', needs: "Deal Profit field on each closed deal." },
  roas: { t: 'ROAS', goal: 'Return on ad spend', what: 'How many dollars of profit each $1 of ad spend brought back.', how: 'Total profit ÷ ad spend. Example: $30,000 spent, $300,000 profit = 10×.', src: 'Ad spend sheet + “Deal Profit” field.', moves: 'More profit from the same spend.', needs: "Spend in the sheet + Deal Profit on closed deals." },
  dials: { t: 'Dials', what: 'Outbound calls made in the selected dates.', how: 'Every outbound call logged in GHL, counted on the day it was made. With a sales rep picked, it shows the calls that rep made.', src: 'GHL call logs.', moves: 'Making calls from GHL.', needs: "Call from GHL so every dial is logged." },
  dialsPerDay: { t: 'Dials per day', goal: 'Outbound reps', what: 'Average outbound calls per working day.', how: 'Dials ÷ weekdays (Mon–Fri) in the selected dates.', src: 'GHL call logs.', moves: 'Dialling more each day.' },
  connects: { t: 'Connects', what: 'Dials where the person picked up and talked 60 seconds or more.', how: 'Outbound calls completed with a duration of 60s+.', src: 'GHL call logs.', moves: 'Better lists, better call times.' },
  connectRate: { t: 'Connect rate', what: 'Share of dials that turned into a real conversation.', how: 'Connects ÷ dials.', src: 'GHL call logs.', moves: 'Better lists, better call times.' },
  dialsPerLead: { t: 'Dials per lead', what: 'Average follow-up effort per new lead.', how: 'Outbound calls to the new leads since they came in ÷ new leads.', src: 'GHL call logs.', moves: 'Calling leads more than once.', needs: "Call from GHL." },
  missedRate: { t: 'Missed call rate', goal: 'Goal: 10% or less', what: 'Of the calls leads made to us, how many nobody picked up.', how: 'Inbound calls not answered ÷ all inbound calls from leads. The list shows whether and how fast we called back.', src: 'GHL call logs.', moves: 'Answering inbound calls (or calling back fast).', needs: "Answer from the GHL app; call back missed callers from GHL." },
  dead: { t: 'Dead / lost', what: 'New leads marked dead, lost or undesirable.', how: 'Stage is “Dead | Lost | Undesirable Leads” or the status is Lost.', src: 'GHL pipeline stage / status.', moves: 'Closing out bad leads.', needs: "Move bad leads to Dead | Lost | Undesirable or mark them Lost." },
  booked: { t: 'Appointments booked', what: 'Appointments created in the selected dates.', how: 'Appointments on any GHL calendar, excluding cancelled or invalid ones.', src: 'GHL Calendars.', moves: 'Booking on a GHL calendar (by a rep or the Voice AI).', needs: "Book on Ann's GHL calendar (Ann or the Voice AI's booking action)." },
  showRate: { t: 'Show rate', what: 'Share of booked appointments marked Showed.', how: 'Showed ÷ booked.', src: 'GHL appointment status.', moves: 'Marking each appointment Showed or No-show.', needs: "Mark each appointment Showed or No-show in GHL." },
  aiCalls: { t: 'AI calls handled', what: 'Calls the Voice AI agent picked up in the selected dates.', how: 'Every call in GHL’s Voice AI call log (inbound and outbound), counted on the call date. Test calls are left out.', src: 'GHL AI Agents → Voice AI call logs.', moves: 'Calls reaching the Voice AI numbers.', needs: "Both lines (PPC 561-461-2261, Mailers 689-329-1441) forward to the Voice AI after the rings." },
  aiAvgDuration: { t: 'Avg AI call length', what: 'How long a Voice AI call lasts on average.', how: 'Total talk time ÷ AI calls.', src: 'GHL Voice AI call logs.', moves: 'Callers staying on to answer the agent’s questions.' },
  aiTotalTime: { t: 'AI talk time', what: 'Total minutes the Voice AI spent on calls.', how: 'Sum of every AI call’s duration.', src: 'GHL Voice AI call logs.', moves: 'More or longer AI calls.' },
  aiCallers: { t: 'Unique AI callers', what: 'Different people who talked to the Voice AI.', how: 'Distinct contacts (or phone numbers) across the AI calls.', src: 'GHL Voice AI call logs.', moves: 'New callers. Repeat callers are counted once.' },
  aiBecameLead: { t: 'AI calls → new lead', what: 'AI calls where the caller became a lead.', how: 'The caller has a lead created from 10 minutes before to 24 hours after the call.', src: 'GHL Voice AI call logs + Opportunities.', moves: 'The agent qualifying callers and the intake workflow creating the lead.', needs: "The Voice AI adds seller-lead for new sellers, which creates the opportunity." },
  aiBooked: { t: 'Booked by AI', what: 'AI calls where the agent booked an appointment.', how: 'Calls whose triggered actions include an appointment booking.', src: 'GHL Voice AI “Actions triggered”.', moves: 'The agent’s booking action.', needs: "Voice AI agent: Appointment booking action on Ann's calendar." },
  aiTransferred: { t: 'Transferred to team', what: 'AI calls the agent handed to a person.', how: 'Calls whose triggered actions include a call transfer (“Transfer to a human”).', src: 'GHL Voice AI “Actions triggered”.', moves: 'The agent’s transfer action.', needs: "Voice AI agent: Call transfer action to Ann." },
  aiShort: { t: 'Short AI calls', goal: 'Under 30 seconds', what: 'AI calls that ended within 30 seconds: hang-ups, wrong numbers, robocalls.', how: 'AI calls with a duration under 30 seconds.', src: 'GHL Voice AI call logs.', moves: 'Fewer hang-ups on the agent’s greeting.', needs: "Watch this: lots of short calls means callers hang up on the greeting. Adjust the voice or opening line." },
  bySource: { t: 'Lead source scorecard', what: 'Every KPI for each lead source side by side, plus the whole company at the bottom.', how: 'Source comes from the lead’s source tag (ppc, mailers, m software, outbound, mls, referral, drive by) — Ann tags any lead that doesn’t come in tagged automatically. Untagged leads show as “Unknown”. Click a source name to filter the whole dashboard to it.', src: 'GHL tags + source field, ad spend sheet.', moves: 'Tagging every lead with one source.' },
  byRep: { t: 'Sales rep scorecard', what: 'Outbound activity and results per rep.', how: 'Dials, dials per day, connects and speed to lead use the calls that person made. Leads, contact ratio, offers, contracts and purchased use the lead’s owner (Assigned to).', src: 'GHL Users, opportunity owner, call logs.', moves: 'Assigning each lead to the rep working it.' },
};

const ROWS = [
  // v3g: Mario's order (Nov 23 call): leads in, deal funnel, ROAS, results, then after-hours & lead quality
  ['Leads in', ['newLeads', 'speedToLead', 'within5', 'contactRate']],
  ['Deal funnel', ['offers', 'contactToOffer', 'offerToContract', 'contractToPurchase']],
  ['Ad spend & ROAS', ['adSpend', 'costPerLead', 'costPerAcq', 'roas'], true],
  ['Results', ['contracts', 'purchased', 'totalProfit', 'profitPerDeal']],
  ['After hours & lead quality', ['afterLeads', 'afterSpeed', 'afterContactRate', 'excluded']],
  ['Activity & health', ['dials', 'dialsPerLead', 'missedRate', 'returning', 'dead', 'loiOffered']],
  // v3k (Nov 30 call): Sent → Countered → Accepted → Rejected (+ still waiting). v3q (Eli tracker 'Put LOI on the lower part'): moved down
  ['MLS offers (LOIs)', ['lois', 'loiCountered', 'loiAccepted', 'loiRejected', 'loiWaiting']],
  ['Voice AI', ['aiCalls', 'aiAvgDuration', 'aiTotalTime', 'aiCallers', 'aiBecameLead', 'aiBooked', 'aiTransferred', 'aiShort'], 'voice'],
];

// ---------- state ----------
let RAW = null, P = null, PII = null, KEY = null;
const st = { date: 'last7', from: '', to: '', source: 'all', rep: 'all', pipeline: 'all', compare: true };
try { Object.assign(st, JSON.parse(store.get('mkm.filters') || '{}')); } catch {}

// ---------- formatting ----------
const money = v => '$' + Math.round(v || 0).toLocaleString('en-US');
function fmtVal(t) {
  if (t.money && t.locked) return '🔒';
  if (t.value == null) return '—';
  if (t.unit === 'dur') { const sec = Math.round(t.value); return sec >= 60 ? `${Math.floor(sec / 60)}m ${String(sec % 60).padStart(2, '0')}s` : `${sec}s`; }
  if (t.unit === 'n1') return (Math.round(t.value * 10) / 10).toLocaleString('en-US');
  if (t.unit === '%') return (Math.round(t.value * 10) / 10) + '%';
  if (t.unit === '$') return money(t.value);
  if (t.unit === 'min') return t.value >= 2880 ? (Math.round(t.value / 144) / 10) + ' days' : t.value >= 120 ? (Math.round(t.value / 6) / 10) + ' hr' : (t.value < 10 ? (Math.round(t.value * 10) / 10) : Math.round(t.value)) + ' min';
  if (t.unit === 'x') return (Math.round(t.value * 10) / 10) + '×';
  return t.value.toLocaleString('en-US');
}
function dur(min) {
  if (min == null) return '';
  if (min < 60) return min + ' min';
  if (min < 1440) return (Math.round(min / 6) / 10) + ' hr';
  return (Math.round(min / 144) / 10) + ' days';
}
const tz = () => RAW.timezone;
const d = ms => fmtDate(ms, tz());

function person(contactId) {
  const p = PII?.contacts?.[contactId];
  return p || null;
}
function nameCell(row) {
  const cid = row.contactId || row.lead?.contactId;
  const p = person(cid);
  const label = p ? (p.name || PII.opps?.[row.id] || 'No name') : '🔒 Locked';
  const href = `${RAW.ghlBaseUrl}/v2/location/${RAW.locationId}/contacts/detail/${cid}`;
  return cid ? `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(label)}</a>` : esc(label);
}
const phone = row => { const p = person(row.contactId || row.lead?.contactId); return p ? (p.phone ? `<a href="tel:${esc(p.phone)}">${esc(p.phone)}</a>` : '') : '•••'; };
const email = row => { const p = person(row.contactId || row.lead?.contactId); return p ? (p.email ? `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : '') : '•••'; };
const plainName = row => { const p = person(row.contactId || row.lead?.contactId); return p ? (p.name || '') : 'Locked'; };

// ---------- filters ----------
function range() {
  if (st.date === 'custom' && st.from && st.to) return customRange(st.from, st.to, tz());
  return presetRange(st.date === 'custom' ? 'last7' : st.date, tz());
}
function filt(r = range()) { return { ...r, source: st.source, rep: st.rep, pipeline: st.pipeline }; }

function fillSelect(el, opts, val) {
  el.innerHTML = opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
  el.value = opts.some(o => o[0] === val) ? val : opts[0][0];
  return el.value;
}
function setupFilters() {
  $('#fDate').value = st.date;
  const srcList = sources(P);
  if (st.source !== 'all' && !srcList.includes(st.source)) st.source = 'all';
  $('#fSource').innerHTML = [['all', 'All sources'], ...srcList.map(s => [s, s])].map(([v, l]) => `<button type="button" class="chipbtn" data-src="${esc(v)}" aria-pressed="${st.source === v}">${esc(l)}</button>`).join('');
  $('#fSource').onclick = e => { const b = e.target.closest('[data-src]'); if (!b) return; setSource(b.dataset.src); };
  const reps = P.users.filter(u => u.id !== OTHER_REP).sort((a, b) => a.name.localeCompare(b.name));
  const hasOther = P.leads.some(l => l.assignedTo === OTHER_REP) || P.calls.some(c => c.userId === OTHER_REP);
  st.rep = fillSelect($('#fRep'), [['all', 'All reps'], ...reps.map(u => [u.id, u.name]), ...(hasOther ? [[OTHER_REP, 'Other (admins)']] : []), ['unassigned', 'Unassigned']], st.rep);
  st.pipeline = 'all';
  $('#fCompare').checked = st.compare;
  const t = todayParts(tz()); const today = `${t.y}-${String(t.m).padStart(2, '0')}-${String(t.d).padStart(2, '0')}`;
  if (!st.to) st.to = today; if (!st.from) st.from = today;
  $('#fFrom').value = st.from; $('#fTo').value = st.to;
  $('#customWrap').hidden = st.date !== 'custom';
  const on = () => {
    st.date = $('#fDate').value; st.rep = $('#fRep').value;
    st.compare = $('#fCompare').checked; st.from = $('#fFrom').value; st.to = $('#fTo').value;
    $('#customWrap').hidden = st.date !== 'custom';
    store.set('mkm.filters', JSON.stringify(st));
    render();
  };
  for (const id of ['#fDate', '#fRep', '#fCompare', '#fFrom', '#fTo']) $(id).onchange = on;
}
function setSource(v) {
  st.source = v; store.set('mkm.filters', JSON.stringify(st));
  for (const b of document.querySelectorAll('#fSource [data-src]')) b.setAttribute('aria-pressed', String(b.dataset.src === v));
  render();
}

// ---------- render ----------
let CUR = null;
function render() {
  const r = range(), f = filt(r);
  const cur = computeAll(P, f, tz());
  const prev = st.compare && st.date !== 'all' ? computeAll(P, filt(previousRange(r)), tz()) : null;
  CUR = { f, cur };
  const last = new Date(r.to - 1);
  $('#rangeLabel').textContent = `${fmtDate(r.from || P.leads.reduce((m, l) => Math.min(m, l.createdAt), Date.now()), tz(), false)} – ${fmtDate(last.getTime(), tz(), false)}`;

  const rows = [...ROWS];
  const scope = st.source === 'all' ? 'Whole company' : st.source;
  $('#scopeLabel').textContent = scope;
  if ((RAW.calendars || []).length) rows.splice(rows.findIndex(r => r[0] === 'Activity & health') + 1, 0, ['Appointments', ['booked', 'showRate']]);
  const voiceNote = !RAW.voiceAvailable ? ' <span class="muted small">· needs the Voice AI permission on the GHL token</span>' : st.rep !== 'all' ? ' <span class="muted small">· AI calls aren’t tied to a rep, so this shows all of them</span>' : st.source !== 'all' ? ' <span class="muted small">· calls from callers with a ' + esc(st.source) + ' lead</span>' : '';
  TILES = cur.tiles;
  $('#rows').innerHTML = rows.map(([title, keys, isMoney]) => `<section class="row${isMoney === 'voice' ? ' voice' : ''}"><h3>${esc(title)}${isMoney === 'voice' ? voiceNote : ''}${isMoney === true && !PII ? ' <button class="info-link" type="button" data-unlock-money>🔒 Unlock to see ad spend</button>' : ''}${isMoney === true && PII && st.rep !== 'all' ? ' <span class="muted small">· spend isn’t split by rep</span>' : ''}</h3><div class="tiles${keys.length === 5 ? ' n5' : ''}">${keys.map(k => tileHtml(k, cur.tiles[k], prev?.tiles[k])).join('')}</div></section>`).join('');

  const fun = funnel(P, f, tz()), top = Math.max(1, fun[0][1].value);
  renderSummary(cur.tiles, fun);
  $('#funnel').innerHTML = fun.map(([lab, t], i) => `<button class="fbar" type="button" data-funnel="${i}"><span>${esc(lab)}</span><span class="track"><span class="fill" style="width:${(t.value / top) * 100}%"></span></span><span class="n">${t.value}${i ? ` · ${fun[0][1].value ? Math.round((t.value / fun[0][1].value) * 100) : 0}%` : ''}</span></button>`).join('');
  $('#funnel').onclick = e => { const b = e.target.closest('[data-funnel]'); if (b) { const [lab, t] = fun[+b.dataset.funnel]; openList(lab, t); } };

  scoreTable('#srcTable', sourceScorecard(P, f, tz()), 'Lead source', SRC_COLS, true);
  scoreTable('#repTable', repScorecard(P, f, tz()), 'Sales rep', REP_COLS, false);

  const newest = [...cur.tiles.newLeads.rows].sort((a, b) => (b.t0 ?? b.createdAt) - (a.t0 ?? a.createdAt));
  $('#leadTable').innerHTML = !newest.length ? `<tr><td class="empty">No new leads in these dates.</td></tr>`
    : PII ? listTable('lead', newest.slice(0, 10))
    : `<tr><td class="empty">${newest.length} new lead${newest.length > 1 ? 's' : ''} in these dates. <button class="btn small primary" type="button" id="leadUnlock">🔒 Unlock to see the list</button></td></tr>`;
  if ($('#leadUnlock')) $('#leadUnlock').onclick = () => openList('New leads', cur.tiles.newLeads);
  $('#allLeadsBtn').onclick = () => openList('New leads', cur.tiles.newLeads);
}

// ---------- executive summary ----------
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function spendMissingNote() {
  if (st.rep !== 'all' || !['all', 'PPC', 'Facebook', 'Mailers', 'M Software'].includes(st.source)) return null;
  if (!RAW.hasSpendSheet) return 'No monthly ad spend has been entered yet, so cost per lead and ROAS are blank.';
  if (!P.money) return null; // locked: can't see the sheet rows
  const t = todayParts(tz()); const y = t.m === 1 ? t.y - 1 : t.y, m = t.m === 1 ? 12 : t.m - 1;
  const key = `${y}-${String(m).padStart(2, '0')}`;
  // v3i: a source isn't flagged for months before it started (Mailers and M Software began Nov 2026)
  const need = (st.source === 'all' ? ['PPC', 'Facebook', 'Mailers', 'M Software'] : [st.source]).filter(src => !CONFIG.spendStartMonth?.[src] || key >= CONFIG.spendStartMonth[src]);
  const missing = need.filter(src => !(P.money.spend || []).some(r => r.month === key && r.source === src));
  return missing.length ? `${MONTHS[m - 1]} ad spend hasn’t been entered for ${missing.join(', ')} yet.` : null;
}
function renderSummary(tiles, fun) {
  const repName = st.rep !== 'all' ? (P.userById[st.rep]?.name || '').split(' ')[0] || 'the rep' : (CONFIG.mainRepName || 'the team');
  const S = executiveSummary(tiles, fun, { repName, spendMissing: spendMissingNote() });
  const sel = $('#fDate'); const when = st.date === 'custom' ? $('#rangeLabel').textContent : sel.selectedOptions[0]?.text || '';
  const item = it => it.tile ? `<li><a href="#" role="button" class="ex-link" data-tile="${it.tile}">${esc(it.text)}</a></li>`
    : it.funnel != null ? `<li><a href="#" role="button" class="ex-link" data-exfunnel="${it.funnel}">${esc(it.text)}</a></li>` : `<li>${esc(it.text)}</li>`;
  const col = (cls, title, items, empty) => `<div class="ex-col"><h3><span class="ex-dot ${cls}" aria-hidden="true"></span>${title}</h3><ul>${items.length ? items.map(item).join('') : `<li class="muted">${empty}</li>`}</ul></div>`;
  $('#execSum').innerHTML = `<div class="ex-head"><h2>Executive summary</h2><span class="muted small">· ${esc(when)}${st.source !== 'all' ? ' · ' + esc(st.source) : ''}${st.rep !== 'all' ? ' · ' + esc(repName) : ''}</span></div>
    <div class="ex-grid">${col('good', 'What’s going well', S.good, 'Nothing to call out yet in these dates.')}${col('bad', 'Needs attention', S.attention, 'Nothing needs attention. Every goal is met.')}${col('focus', 'Recommended focus', S.focus.map(text => ({ text })), '')}</div>`;
  $('#execSum').onclick = e => { if (e.target.closest('a.ex-link')) e.preventDefault(); const b = e.target.closest('[data-exfunnel]'); if (b) { const [lab, t] = fun[+b.dataset.exfunnel]; openList(lab, t); } };
}

let TILES = {};
// v3o (PJ, Premier style): every tile gets one short plain sentence under the number.
const pl = (n, w, ws) => `${n} ${n === 1 ? w : (ws || w + 's')}`;
const SAY = {
  newLeads: (t, T) => t.value ? `${pl(t.value, 'new seller lead')} came in${T.notCalled?.value ? `; ${T.notCalled.value} not called yet` : ''}.` : 'No new leads came in during these dates.',
  speedToLead: t => t.value != null ? `Average wait for the first call (business hours), based on the ${t.calledN} of ${t.eligibleN} new leads we've called so far${t.eligibleN > t.calledN ? `; ${t.eligibleN - t.calledN} not called yet` : ''}.` : (t.eligibleN ? `None of the ${pl(t.eligibleN, 'new lead')} has been called yet.` : 'No new leads were called in these dates.'),
  afterLeads: t => t.value ? `${pl(t.value, 'lead')} came in at night or on the weekend.` : 'No leads came in outside business hours.',
  afterSpeed: t => t.value != null ? 'How long after-hours leads waited once the team was back at work.' : 'No after-hours leads were called in these dates.',
  excluded: t => t.value ? `${pl(t.value, 'lead')} kept out of the numbers (spam, not a seller, repeat or team test).` : 'Nothing was kept out of the numbers.',
  offers: t => t.value ? `${pl(t.value, 'seller')} got an offer.` : 'No offers to sellers in these dates.',
  contracts: t => t.value ? `${pl(t.value, 'deal')} went under contract.` : 'No deals went under contract.',
  purchased: t => t.value ? `${pl(t.value, 'deal')} closed.` : 'No deals closed in these dates.',
  lois: t => t.value != null ? `${pl(t.value, 'MLS offer')} (LOIs) sent.` : '',
  loiCountered: t => t.value != null ? `${pl(t.value, 'seller')} came back with a counter in these dates.` : '',
  loiAccepted: t => t.value != null ? `${pl(t.value, 'LOI')} accepted.` : '',
  loiRejected: t => t.value != null ? `${pl(t.value, 'LOI')} turned down or taken off the list.` : '',
  loiWaiting: t => t.value != null ? `${pl(t.value, 'LOI')} still waiting on an answer.` : '',
  loiOffered: () => 'Total of all LOI offers sent in these dates.',
  adSpend: () => 'Marketing spend counted in these dates.',
  costPerLead: (t, T) => `Ad spend ÷ ${pl(T.newLeads?.value ?? 0, 'new lead')}.`,
  costPerAcq: (t, T) => `Ad spend ÷ ${pl(T.purchased?.value ?? 0, 'closed deal')}.`,
  totalProfit: () => 'Profit from deals closed in these dates.',
  profitPerDeal: () => 'Average profit per closed deal.',
  roas: () => 'Profit for every $1 of ad spend.',
  dials: t => t.value ? `${pl(t.value, 'outbound call')} made.` : 'No outbound calls logged in GHL.',
  dialsPerLead: t => t.value != null ? 'Average number of calls per new lead.' : 'No new leads in these dates.',
  returning: t => t.value ? `${pl(t.value, 'past lead')} called us again.` : 'No past leads called back.',
  dead: t => t.value ? `${pl(t.value, 'lead')} moved to Dead / Lost.` : 'No leads were marked dead or lost.',
  aiCalls: t => t.value ? `${pl(t.value, 'call')} answered by the AI.` : 'The AI answered no calls.',
  aiAvgDuration: t => t.value != null ? 'Average length of an AI call.' : 'No AI calls in these dates.',
  aiTotalTime: () => 'Total time the AI spent on calls.',
  aiCallers: t => `${pl(t.value || 0, 'different caller')} talked to the AI.`,
  aiBecameLead: t => `${pl(t.value || 0, 'AI call')} turned into a lead.`,
  aiBooked: t => `${pl(t.value || 0, 'AI call')} booked an appointment.`,
  aiTransferred: t => `${pl(t.value || 0, 'AI call')} transferred to the team.`,
  aiShort: t => `${pl(t.value || 0, 'AI call')} ended in under 30 seconds.`,
};
const RATIO_TXT = {
  within5: '{n} of {d} new lead{s} got their first call within 5 min.',
  contactRate: 'We reached {n} of {d} new lead{s} (talked to them, or they replied).',
  afterContactRate: 'We reached {n} of the {d} lead{s} that came in after hours.',
  contactToOffer: '{n} of the {d} lead{s} we reached got an offer.',
  offerToContract: '{n} of {d} offer{s} went under contract.',
  contractToPurchase: '{n} of {d} contract{s} closed.',
  connectRate: '{n} of {d} dial{s} connected.',
  missedRate: '{n} of {d} call{s} from leads went unanswered.',
  showRate: '{n} of {d} booked appointment{s} showed up.',
};
const RATIO_NONE = { within5: 'No new leads in these dates.', contactRate: 'No new leads in these dates.', afterContactRate: 'No after-hours leads in these dates.', contactToOffer: 'No leads reached in these dates.', offerToContract: 'No offers in these dates.', contractToPurchase: 'No contracts in these dates.', missedRate: 'No calls from leads in these dates.', showRate: 'No appointments booked in these dates.' };
function tileHtml(k, t, p) {
  const info = INFO[k];
  let delta = '';
  if (p && t.value != null && p.value != null) {
    const diff = t.value - p.value;
    if (Math.abs(diff) > 1e-9) {
      const better = t.lowerIsBetter ? diff < 0 : diff > 0;
      const shown = t.unit === '%' ? `${Math.abs(Math.round(diff * 10) / 10)} pts` : t.unit === '$' ? money(Math.abs(diff)) : t.unit === 'min' ? `${Math.abs(Math.round(diff))} min` : t.unit === 'x' ? Math.abs(Math.round(diff * 10) / 10) : t.unit === 'dur' ? fmtVal({ value: Math.abs(diff), unit: 'dur' }) : t.unit === 'n1' ? Math.abs(Math.round(diff * 10) / 10) : Math.abs(diff);
      delta = `<span class="delta ${better ? 'up' : 'down'}">${diff > 0 ? '▲' : '▼'} ${shown}</span>`;
    } else delta = '<span>no change</span>';
  } else if (p) delta = '<span>—</span>';
  if ((t.money && (t.locked || t.value == null)) || (t.voice && !RAW.voiceAvailable)) delta = '';
  const sub = t.kind === 'mls' && t.notScoped ? 'All sources or MLS only' : t.kind === 'mls' && !RAW.hasBotLog ? 'Bot Log not connected' : t.voice && !RAW.voiceAvailable ? 'Not connected yet' : t.money && !t.locked && t.kind === 'spend' && t.value == null && !t.repFiltered ? 'No spend entered yet' : t.money && t.locked ? 'Passphrase needed' : t.money && t.repFiltered && t.value == null ? 'Not split by rep' : '';
  // v3n (Mario/PJ): % tiles lead with the count — "3 of 10" big, "30%" in a pill — then one plain sentence and an
  // on/off-goal badge (same look as the Premier Builders dashboard).
  const ratio = t.unit === '%' && t.den != null && !(t.money && t.locked);
  if (ratio) {
    const g = SUMMARY_GOALS.find(x => x.k === k);
    const has = t.den > 0 && t.value != null;
    const ok = g && has ? (g.lower ? t.value <= g.goal : t.value >= g.goal) : null;
    const badge = g && has ? `<span class="gbadge ${ok ? 'good' : 'bad'}">${ok ? '✓ On goal' : '! Off goal'} (${g.lower ? '≤ ' : ''}${g.goal}%)</span>` : '';
    const say = (RATIO_TXT[k] || '{n} of {d}.').replace('{n}', t.num).replace('{d}', t.den).replace('{s}', t.den === 1 ? '' : 's');
    return `<div class="tile ratio" role="button" tabindex="0" data-tile="${k}" aria-label="${esc(info.t)}: ${t.num} of ${t.den}, ${esc(fmtVal(t))}. Open list">
    <button class="i" type="button" data-info="${k}" aria-label="How ${esc(info.t)} works">i</button>
    <span class="lab">${esc(info.t)}</span>
    <span class="val">${has ? `${t.num}<span class="of2"> of ${t.den}</span> <span class="pct">${fmtVal(t)}</span>` : '—'}</span>
    <span class="say">${has ? esc(say) : esc(RATIO_NONE[k] || 'Nothing to measure in these dates.')}</span>
    <span class="meta"><span class="mrow">${[badge, delta && delta !== '<span>—</span>' ? `<span class="nowrap">${delta}${p && /class="delta/.test(delta) ? ' vs prior' : ''}</span>` : ''].filter(Boolean).join(' ')}</span><span class="view">View list →</span></span></div>`;
  }
  // v3o: same layout for count / time / money tiles — number, one sentence, goal badge (when there is a goal), change vs prior.
  const g2 = SUMMARY_GOALS.find(x => x.k === k);
  const has2 = t.value != null && !(t.money && t.locked);
  const ok2 = g2 && has2 ? (g2.lower ? t.value <= g2.goal : t.value >= g2.goal) : null;
  const badge2 = g2 && has2 ? `<span class="gbadge ${ok2 ? 'good' : 'bad'}">${ok2 ? '✓ On goal' : '! Off goal'} (${g2.lower ? '≤ ' : ''}${g2.goal}${g2.unit === 'min' ? ' min' : '%'})</span>` : '';
  const sayFn = SAY[k];
  const say2 = t.money && t.locked ? 'Unlock with the team passphrase to see this.' : sayFn ? sayFn(t, TILES) : '';
  const delta2 = delta && delta !== '<span>—</span>' ? `<span class="nowrap">${delta}${p && /class="delta/.test(delta) ? ' vs prior' : ''}</span>` : '';
  return `<div class="tile" role="button" tabindex="0" data-tile="${k}" aria-label="${esc(info.t)}: ${esc(fmtVal(t))}. Open list">
    <button class="i" type="button" data-info="${k}" aria-label="How ${esc(info.t)} works">i</button>
    <span class="lab">${esc(info.t)}</span>
    <span class="val">${fmtVal(t)}</span>
    ${say2 ? `<span class="say">${esc(say2)}</span>` : ''}
    <span class="meta"><span class="mrow">${[badge2, delta2, sub ? `<span>${esc(sub)}</span>` : ''].filter(Boolean).join(' ')}</span><span class="view">View list →</span></span></div>`;
}

const SRC_COLS = [['newLeads', 'Leads'], ['adSpend', 'Spend'], ['costPerLead', 'Cost / lead'], ['contactRate', 'Contact %'], ['speedToLead', 'Speed to lead'], ['offers', 'Offers'], ['contactToOffer', 'Contact→offer'], ['offerToContract', 'Offer→contract'], ['contractToPurchase', 'Contract→purchase'], ['purchased', 'Deals'], ['costPerAcq', 'Cost / acq.'], ['totalProfit', 'Profit'], ['profitPerDeal', 'Profit / deal'], ['roas', 'ROAS']];
const REP_COLS = [['dials', 'Dials'], ['dialsPerDay', 'Dials / day'], ['connects', 'Connects'], ['connectRate', 'Connect %'], ['newLeads', 'Leads owned'], ['contactRate', 'Contact %'], ['speedToLead', 'Speed to lead'], ['offers', 'Offers'], ['contracts', 'Contracts'], ['purchased', 'Purchased']];
function scoreTable(sel, rows, first, cols, isSource) {
  if (!rows.length) { $(sel).innerHTML = `<tr><td class="empty">Nothing in these dates.</td></tr>`; return; }
  const nameCellHtml = r => isSource && !r.total ? `<button class="cell srcname" type="button" data-pick="${esc(r.key)}" title="Show only ${esc(r.label)}">${esc(r.label)}</button>` : esc(r.label);
  $(sel).innerHTML = `<thead><tr><th>${first}</th>${cols.map(c => `<th class="num">${c[1]}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr class="${r.total ? 'total' : ''}${isSource && st.source === r.key ? ' picked' : ''}"><td>${nameCellHtml(r)}</td>${cols.map(([k]) => `<td class="num">${r[k].kind === 'spend' || r[k].value == null && !r[k].locked ? fmtVal(r[k]) : `<button class="cell" type="button" data-b="${i}" data-k="${k}">${fmtVal(r[k])}</button>`}</td>`).join('')}</tr>`).join('')}</tbody>`;
  $(sel).onclick = e => {
    const pick = e.target.closest('[data-pick]'); if (pick) { setSource(pick.dataset.pick); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    const b = e.target.closest('[data-b]'); if (!b) return; const r = rows[+b.dataset.b]; const k = b.dataset.k; openList(`${r.label} · ${cols.find(c => c[0] === k)[1]}`, r[k]);
  };
}

// ---------- list modal ----------
const COLS = {
  lead: [['Name', nameCell, plainName], ['Phone', phone], ['Email', email], ['Source', r => esc(r.source), r => r.source], ['Came in', r => d(r.t0 ?? r.createdAt) + (r.arrivedAt && r.createdAt - r.arrivedAt > 36e5 ? ` <span class="muted small" title="Card made ${esc(d(r.createdAt))}">(card later)</span>` : ''), r => r.t0 ?? r.createdAt], ['Rep', r => esc(r.ownerName), r => r.ownerName], ['Stage', r => esc(r.stageName), r => r.rank], ['Status', r => statusChip(r), r => r.status]],
  stl: [['Name', nameCell, plainName], ['Phone', phone], ['Came in at', r => d(r.t0 || r.createdAt), r => r.t0 || r.createdAt], ['Came in', r => r.bookedFirst ? '<span class="chip">Booked a call first</span>' : r.afterHours ? '<span class="chip">After hours</span>' : 'Business hours', r => (r.bookedFirst ? 2 : r.afterHours ? 1 : 0)], ['First dial', r => r.firstDialAt ? d(r.firstDialAt) : r.bookedFirst ? '' : r.stlBiz === 0 ? '<span class="chip good">Talked when they called</span>' : '<span class="chip bad">Not called yet</span>', r => r.firstDialAt || 0], ['Speed to lead (business hrs)', r => r.stlBiz == null ? '—' : `<span class="chip ${r.stlBiz <= 5 ? 'good' : 'bad'}">${dur(r.stlBiz)}</span>`, r => r.stlBiz ?? 1e12], ['Real wait', r => r.stlRaw == null ? '—' : dur(r.stlRaw), r => r.stlRaw ?? 1e12], ['Dials', r => r.dialCount || 0, r => r.dialCount || 0], ['Rep', r => esc(r.ownerName), r => r.ownerName]],
  contact: [['Name', nameCell, plainName], ['Phone', phone], ['Email', email], ['Contacted at', r => r.contactedAt ? d(r.contactedAt) : '', r => r.contactedAt || 0], ['Method', r => esc(r.contactMethod || (r.rank >= 1 || r.won ? 'Stage moved' : '')), r => r.contactMethod || ''], ['Rep', r => esc(r.ownerName), r => r.ownerName], ['Response', r => respChip(r), r => respText(r)]],
  deal: [['Name', nameCell, plainName], ['Phone', phone], ['Source', r => esc(r.source), r => r.source], ['Stage', r => esc(r.stageName), r => r.rank], ['Offer', r => r.offerAmount != null ? money(r.offerAmount) : r.offered ? '<span class="chip good">Yes</span>' : '', r => r.offerAmount ?? (r.offered ? 0 : -1)], ['Profit', r => r.profit == null ? (r.won ? '<span class="chip bad">Not entered</span>' : '') : money(r.profit), r => r.profit ?? -1], ['Rep', r => esc(r.ownerName), r => r.ownerName], ['Date in stage', r => d(r.statusChangedAt || r.stageChangedAt), r => r.statusChangedAt || r.stageChangedAt]],
  call: [['Name', nameCell, plainName], ['Phone', phone], ['Called at', r => d(r.at), r => r.at], ['Made by', r => esc(r.userName), r => r.userName], ['Result', r => esc(r.status || ''), r => r.status], ['Duration', r => r.duration ? `${Math.floor(r.duration / 60)}:${String(r.duration % 60).padStart(2, '0')}` : '0:00', r => r.duration], ['Lead stage', r => esc(r.lead?.stageName || ''), r => r.lead?.rank ?? -9]],
  missed: [['Name', nameCell, plainName], ['Phone', phone], ['Missed at', r => d(r.at), r => r.at], ['Called back?', r => r.callbackAt ? '<span class="chip good">Yes</span>' : '<span class="chip bad">No</span>', r => r.callbackAt ? 1 : 0], ['Callback at', r => r.callbackAt ? d(r.callbackAt) : '', r => r.callbackAt || 0], ['Callback wait', r => dur(r.callbackMin), r => r.callbackMin ?? 1e12], ['Lead stage', r => esc(r.lead?.stageName || ''), r => r.lead?.rank ?? -9], ['Rep', r => esc(r.lead?.ownerName || ''), r => r.lead?.ownerName || '']],
  excluded: [['Name', nameCell, plainName], ['Phone', phone], ['Why not counted', r => `<span class="chip">${esc(r.excluded)}</span>`, r => r.excluded], ['Source', r => esc(r.source), r => r.source], ['Created', r => d(r.createdAt), r => r.createdAt], ['Rep', r => esc(r.ownerName), r => r.ownerName], ['Stage', r => esc(r.stageName), r => r.rank]],
  voice: [['Caller', nameCell, plainName], ['Phone', r => { const p = person(r.contactId); return p ? (p.phone ? esc(p.phone) : esc(r.fromNumber || '')) : '•••'; }], ['Called at', r => d(r.at), r => r.at], ['Agent', r => esc(r.agentName || ''), r => r.agentName || ''], ['Length', r => fmtVal({ value: r.duration || 0, unit: 'dur' }), r => r.duration || 0], ['Actions', r => [r.transferred ? '<span class="chip">Transferred</span>' : '', r.booked ? '<span class="chip good">Booked</span>' : ''].join(' ') || '', r => (r.transferred ? 1 : 0) + (r.booked ? 2 : 0)], ['New lead?', r => r.becameLead ? '<span class="chip good">Yes</span>' : '', r => r.becameLead ? 1 : 0], ['Lead source', r => esc(r.source || ''), r => r.source || ''], ['Summary', r => esc(PII?.voice?.[r.id] || ''), r => PII?.voice?.[r.id] || '']],
  mls: [['Address', r => esc(r.address || '•••'), r => r.address], ['Offer', r => r.offer != null ? money(r.offer) : '', r => r.offer ?? -1], ['List price', r => r.list != null ? money(r.list) : '', r => r.list ?? -1], ['Offer ÷ list', r => r.offer != null && r.list ? Math.round(r.offer / r.list * 100) + '%' : '', r => r.offer != null && r.list ? r.offer / r.list : -1], ['Counter', r => r.counter != null ? money(r.counter) : '', r => r.counter ?? -1], ['Counter ÷ list', r => r.counter != null && r.list ? Math.round(r.counter / r.list * 100) + '%' : '', r => r.counter != null && r.list ? r.counter / r.list : -1], ['Sent', r => esc(r.sent) + (r.sentDateMissing ? ' <span class="muted small" title="No Date sent logged: shown on its Status date">(?)</span>' : ''), r => r.sent], ['Sent by', r => esc(r.sentBy), r => r.sentBy], ['Status', r => `<span class="chip ${/accepted|under contract/i.test(r.status) ? 'good' : /rejected|dead/i.test(r.status) ? 'bad' : ''}">${esc(r.status)}${/countered/i.test(r.status) ? (r.counter != null ? ' at ' + money(r.counter) : ' (amount not logged)') : ''}</span>`, r => r.status], ['Status date', r => esc(r.statusDate), r => r.statusDate]],
  appt: [['Name', nameCell, plainName], ['Phone', phone], ['Calendar', r => esc(r.calendarName), r => r.calendarName], ['Appointment', r => d(new Date(r.startTime).getTime()), r => new Date(r.startTime).getTime()], ['Booked on', r => d(new Date(r.createdAt).getTime()), r => new Date(r.createdAt).getTime()], ['Status', r => esc(r.status), r => r.status], ['Rep', r => esc(r.userName), r => r.userName]],
};
function statusChip(r) { const s = r.status; return `<span class="chip ${s === 'won' ? 'good' : s === 'lost' || s === 'abandoned' ? 'bad' : ''}">${esc(s)}</span>`; }
function respText(r) {
  if (/reply/i.test(r.contactMethod || '')) return 'Lead replied';
  if (r.contactedAt || r.rank >= 1 || r.won) return 'Successfully contacted';
  if (r.dialCount > 0) return 'Attempted, no response';
  return 'Not attempted yet';
}
function respChip(r) { const t = respText(r); return `<span class="chip ${/Success|replied/.test(t) ? 'good' : /Not attempted/.test(t) ? 'bad' : ''}">${t}</span>`; }

function listTable(kind, rows) {
  const cols = COLS[kind];
  return `<thead><tr>${cols.map(c => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${cols.map(c => `<td>${c[1](r)}</td>`).join('')}</tr>`).join('')}</tbody>`;
}

let M = null;
let PENDING = null; // list to open right after a successful unlock
function openList(title, tile) {
  if (!PII) { PENDING = [title, tile]; openUnlock('Enter the team passphrase to open this list.'); return; }
  M = { title, tile, kind: tile.kind === 'lead' && false ? 'lead' : tile.kind, q: '', sort: null, dir: 1, page: 0, rep: 'all', src: 'all' };
  const total = tile.rows.length;
  const people = tile.kind === 'mls' ? total : new Set(tile.rows.map(r => r.contactId || r.lead?.contactId)).size;
  if (tile.kind === 'spend') { openSpend(title); return; }
  const sumVal = tile.kind === 'deal' && tile.rows.some(r => r.profit != null) ? ` · profit ${money(tile.rows.reduce((s, r) => s + (r.profit || 0), 0))}` : tile.kind === 'mls' && tile.rows.some(r => r.offer != null) ? ` · ${money(tile.rows.reduce((s, r) => s + (r.offer || 0), 0))} offered` : '';
  $('#mTitle').textContent = title;
  $('#mSub').textContent = `${total} ${total === 1 ? 'row' : 'rows'}${people !== total ? ` (${people} unique people)` : ''}${sumVal} · ${$('#rangeLabel').textContent}${PII ? '' : ' · contact details locked'}`;
  drawList();
  $('#modal').showModal();
}
function openSpend(title) {
  // v3m (Mario): one line per lead source with its total, invoices folded underneath; months shown as "Nov total".
  const f = CUR.f, groups = {};
  for (const row of P.money?.spend || []) {
    if (f.source !== 'all' && row.source !== f.source) continue;
    const one = computeSpendRow(row, f);
    if (!(one > 0.005)) continue;
    const [y, m] = row.month.split('-').map(Number);
    const mon = new Date(Date.UTC(y, m - 1, 15)).toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
    const g = groups[row.source] ||= { source: row.source, inRange: 0, months: {}, items: [] };
    g.inRange += one; g.months[mon] = (g.months[mon] || 0) + (row.amount || 0);
    // v3p (Mario): same vendor in the same month = one line (14 × $20 Textmagic → 'Textmagic · 14 charges · $310').
    const vk = mon + '|' + (row.vendor || row.source);
    const it = g.items.find(x => x.vk === vk);
    if (it) { it.amount += row.amount || 0; it.inRange += one; it.n++; } else g.items.push({ vk, mon, vendor: row.vendor || '', source: row.source, amount: row.amount || 0, inRange: one, n: 1, invoice: row.invoice });
  }
  const list = Object.values(groups).sort((a, b) => b.inRange - a.inRange);
  const total = list.reduce((s, g) => s + g.inRange, 0);
  const monthsTxt = g => Object.entries(g.months).map(([k, v]) => `${money(v)} for ${k}`).join(' + ');
  const itemTxt = r => `${esc(r.mon)}: ${esc(r.vendor || r.source)}${r.n > 1 ? ` · ${r.n} charges` : r.invoice ? ' · invoice ' + esc(r.invoice) : ''} · ${money(r.amount)}`;
  $('#mTitle').textContent = title; $('#mSub').textContent = `${$('#rangeLabel').textContent} · ${money(total)} in these dates`;
  $('#mBody').innerHTML = `<div class="tablewrap"><table class="grid"><thead><tr><th>Lead source</th><th class="num">Counted in these dates</th><th>Month total (what was paid)</th></tr></thead><tbody>${list.length ? list.map(g => `<tr><td><b>${esc(g.source)}</b></td><td class="num"><b>${money(g.inRange)}</b></td><td>${monthsTxt(g)}${g.items.length > 3 ? `<details class="small"><summary>${g.items.length} line${g.items.length === 1 ? '' : 's'} (${g.items.reduce((a, r) => a + r.n, 0)} charges)</summary>${g.items.map(r => `<div class="muted">${itemTxt(r)}</div>`).join('')}</details>` : g.items.map(r => `<div class="muted small">${itemTxt(r)}</div>`).join('')}</td></tr>`).join('') + `<tr class="total"><td>Total</td><td class="num">${money(total)}</td><td></td></tr>` : '<tr><td class="empty" colspan="3">No spend entered for these dates.</td></tr>'}</tbody></table></div>
    <p class="muted small">Spend is entered per month. A past month's total is spread evenly over its days; this month's spend so far is spread over the days so far. So a week in a past month shows about a quarter of that month. ${CONFIG.spendSheetUrl ? `<a href="${esc(CONFIG.spendSheetUrl)}" target="_blank" rel="noopener">Open the ad spend sheet →</a>` : ''}</p>`;
  $('#modal').showModal();
}
// v3p (Mario): pass generatedAt so the current month's month-to-date spend is spread over the days so far, same as the tile
// (before, the list spread it over the whole month: Dec PPC $196 → '$25 counted' for Dec 1–4).
function computeSpendRow(row, f) { return spendInRange({ money: { spend: [row] }, generatedAt: P.generatedAt }, { ...f, source: 'all' }, tz()); }
function drawList() {
  const cols = COLS[M.kind];
  const repOf = r => r.ownerName || r.userName || r.lead?.ownerName || '';
  const srcOf = r => r.source || r.lead?.source || '';
  let rows = M.tile.rows.filter(r => (M.rep === 'all' || repOf(r) === M.rep) && (M.src === 'all' || srcOf(r) === M.src));
  if (M.q) { const q = M.q.toLowerCase(); rows = rows.filter(r => cols.some(c => String((c[2] || c[1])(r) ?? '').replace(/<[^>]+>/g, '').toLowerCase().includes(q))); }
  if (M.sort != null) { const c = cols[M.sort]; const key = c[2] || (r => String(c[1](r)).replace(/<[^>]+>/g, '')); rows = [...rows].sort((a, b) => { const x = key(a), y = key(b); return (x > y ? 1 : x < y ? -1 : 0) * M.dir; }); }
  const pages = Math.max(1, Math.ceil(rows.length / 25)); M.page = Math.min(M.page, pages - 1);
  const pageRows = rows.slice(M.page * 25, M.page * 25 + 25);
  const reps = [...new Set(M.tile.rows.map(repOf).filter(Boolean))].sort();
  const srcs = [...new Set(M.tile.rows.map(srcOf).filter(Boolean))].sort();
  $('#mBody').innerHTML = `<div class="mtools">
      <input type="search" id="mQ" placeholder="Search this list" value="${esc(M.q)}" aria-label="Search this list">
      <select id="mRep" aria-label="Filter by rep"><option value="all">All reps</option>${reps.map(r => `<option ${r === M.rep ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>
      ${srcs.length ? `<select id="mSrc" aria-label="Filter by source"><option value="all">All sources</option>${srcs.map(r => `<option ${r === M.src ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>` : ''}
      <span class="muted small">${rows.length} shown</span>
      <button class="btn small" id="mCsv" type="button">Export CSV</button>
    </div>
    <div class="tablewrap"><table class="grid"><thead><tr>${cols.map((c, i) => `<th data-s="${i}" aria-sort="${M.sort === i ? (M.dir > 0 ? 'ascending' : 'descending') : 'none'}">${c[0]}${M.sort === i ? (M.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead>
    <tbody>${pageRows.length ? pageRows.map(r => `<tr>${cols.map(c => `<td>${c[1](r)}</td>`).join('')}</tr>`).join('') : `<tr><td class="empty" colspan="${cols.length}">Nothing to show.</td></tr>`}</tbody></table></div>
    <div class="pager"><button class="btn small" id="mPrev" type="button" ${M.page ? '' : 'disabled'}>Previous</button><span>Page ${M.page + 1} of ${pages}</span><button class="btn small" id="mNext" type="button" ${M.page < pages - 1 ? '' : 'disabled'}>Next</button></div>`;
  const q = $('#mQ'); q.oninput = () => { M.q = q.value; M.page = 0; const pos = q.selectionStart; drawList(); const n = $('#mQ'); n.focus(); n.setSelectionRange(pos, pos); };
  $('#mRep').onchange = e => { M.rep = e.target.value; M.page = 0; drawList(); };
  if ($('#mSrc')) $('#mSrc').onchange = e => { M.src = e.target.value; M.page = 0; drawList(); };
  $('#mPrev').onclick = () => { M.page--; drawList(); };
  $('#mNext').onclick = () => { M.page++; drawList(); };
  $('#mBody thead').onclick = e => { const th = e.target.closest('[data-s]'); if (!th) return; const i = +th.dataset.s; M.dir = M.sort === i ? -M.dir : 1; M.sort = i; drawList(); };
  $('#mCsv').onclick = () => {
    const strip = h => String(h ?? '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    const csv = [cols.map(c => c[0]), ...rows.map(r => cols.map(c => strip(c[1](r))))].map(line => line.map(v => /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `${M.title.replace(/[^\w]+/g, '-').toLowerCase()}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
}

// ---------- info + how this works ----------
function infoBlock(k) {
  const i = INFO[k];
  return `<dl><dt>What it shows</dt><dd>${esc(i.what)}</dd><dt>How it’s calculated</dt><dd>${esc(i.how)}</dd>${i.goal ? `<dt>Target</dt><dd>${esc(i.goal.replace('Goal: ', ''))}</dd>` : ''}<dt>Where the data comes from</dt><dd>${esc(i.src)}</dd><dt>What moves it</dt><dd>${esc(i.moves)}</dd>${i.needs ? `<dt>To make it work</dt><dd>${esc(i.needs)}</dd>` : ''}</dl>`;
}
function openInfo(k) {
  $('#mTitle').textContent = INFO[k].t;
  $('#mSub').textContent = 'How this number works';
  $('#mBody').innerHTML = `<div class="help">${infoBlock(k)}${CUR?.cur.tiles[k] ? `<p><button class="btn small" id="infoList" type="button">See the ${CUR.cur.tiles[k].rows.length} rows behind it →</button></p>` : ''}</div>`;
  if ($('#infoList')) $('#infoList').onclick = () => openList(INFO[k].t, CUR.cur.tiles[k]);
  $('#modal').showModal();
}
function openHow() {
  $('#mTitle').textContent = 'How this dashboard works';
  $('#mSub').textContent = 'Plain-English guide to every number';
  const keys = ROWS.flatMap(r => r[1]).concat(['dialsPerDay', 'connects', 'connectRate']).concat((RAW?.calendars || []).length ? ['booked', 'showRate'] : []);
  $('#mBody').innerHTML = `<div class="help">
    <h3>The basics</h3>
    <ul>
      <li><b>Where the numbers come from:</b> GoHighLevel (MKM Luxury). A sync runs every hour and reads opportunities, contacts, users, calls and calendars. Nothing is changed in GHL.</li>
      <li><b>Dates:</b> every lead number uses the date the lead was <i>created</i>, so the rates line up (e.g. contact rate = contacted ÷ new leads from the same dates). Calls use the call date. Times are in the account’s time zone (${esc(RAW?.timezone || '')}).</li>
      <li><b>Whole company or one source:</b> “All sources” shows the whole company. Click PPC, Facebook, Mailers, M Software, Outbound, MLS, Referral or Drive By to see every number for just that source. A lead’s source comes from its source tag first, then the phone line the seller called (PPC line 561-461-2261, Mailer line 689-329-1441), then the GHL source field. The scorecard at the bottom shows all sources side by side.</li>
      <li><b>Sales rep:</b> pick a rep to see their dials, contacts, offers and deals. Spend isn’t split by rep.</li>
      <li><b>Compare:</b> the ▲▼ under each number compares to the same length of time just before (green = better).</li>
      <li><b>Click any number</b> to see exactly which leads or calls make it up. The tile number always equals the list length.</li>
      <li><b>Ad spend, ROAS and lead lists need the passphrase.</b> Anyone with the link sees the lead numbers; spend, profit, ROAS and the lists (names, phones, emails) ask for the team passphrase. Tick “Remember me” on your own device so you don’t have to type it every time, and use Lock to forget it.</li>
      <li><b>Executive summary:</b> the box at the top checks every card that has a goal for the dates, source and rep you picked. Cards meeting their goal go under “What’s going well”, cards missing it under “Needs attention” (with leads not called yet, leads missing a source tag and missing monthly ad spend), and “Recommended focus” gives the top actions. Click a line to open its list.</li>
      <li><b>What counts as a lead:</b> a new seller, counted once. Spam, non-sellers and repeat callers are left out of every lead number and listed under “Not counted” so you can check them.</li>
      <li><b>Speed to lead:</b> measured in business hours (Mon–Fri 9 AM–6 PM Eastern), so nights and weekends don’t count against the rep. After-hours leads also get their own row: their speed to lead counts from Ann’s next working hour, plus their contact ratio. Leads that booked a call before anyone dialled are judged on show / no-show instead.</li>
      <li><b>Funnel:</b> New lead → Contacted → Offer made → Under contract → Purchased. A lead counts toward a step when it reached that step or any later one.</li>
      <li><b>Voice AI:</b> read from GHL’s Voice AI call log (agent ${esc([...new Set((P?.voice || []).map(v => v.agentName).filter(Boolean))].join(', ') || 'not connected')}). Calls count on the call date; a call counts toward a lead source when the caller has a lead from that source.</li>
      <li><b>Ad spend &amp; ROAS:</b> spend comes from the monthly ad spend sheet; profit from the “Deal Profit” field on each purchased deal. Cost per lead = spend ÷ leads, cost per acquisition = spend ÷ deals, ROAS = profit ÷ spend.</li>
    </ul>
    <h3>Lead source scorecard</h3>${infoBlock('bySource')}
    <h3>Sales rep scorecard</h3>${infoBlock('byRep')}
    ${keys.map(k => `<h3>${esc(INFO[k].t)}</h3>${infoBlock(k)}`).join('')}
  </div>`;
  $('#modal').showModal();
}

// ---------- encryption / unlock ----------
const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function deriveKey(pass) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64d(RAW.pii.salt), iterations: RAW.pii.iterations, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['decrypt']);
}
async function decryptWith(key) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(RAW.pii.iv) }, key, b64d(RAW.pii.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}
async function tryRemembered() {
  const raw = store.get('mkm.key');
  if (!raw) return false;
  try {
    const key = await crypto.subtle.importKey('raw', b64d(raw), 'AES-GCM', true, ['decrypt']);
    setPII(await decryptWith(key)); KEY = key; return true;
  } catch { store.del('mkm.key'); return false; } // passphrase was changed → ask again
}
function setPII(v) { PII = v; attachMoney(P, PII?.money || null); }
function lockUi() {
  $('#lockBtn').textContent = PII ? 'Lock' : 'Unlock';
  $('#lockBtn').title = PII ? 'Hide contact details and forget this device' : 'Enter the team passphrase';
}
function openUnlock(msg) {
  const pass = $('#pass');
  $('#uMsg').textContent = msg || 'Lead lists, spend and profit are encrypted. Enter the team passphrase to see them. The lead numbers work without it.';
  $('#uErr').hidden = true;
  if (pass.type === 'text') $('#eye').click(); // start hidden, icon in sync
  $('#unlock').showModal(); pass.focus();
}
function setupUnlock() {
  $('#unlock').addEventListener('close', () => { if (!PII) PENDING = null; });
  const eye = $('#eye'), pass = $('#pass');
  eye.onclick = () => {
    const show = pass.type === 'password';
    pass.type = show ? 'text' : 'password';
    eye.setAttribute('aria-pressed', String(show));
    eye.setAttribute('aria-label', show ? 'Hide passphrase' : 'Show passphrase'); eye.title = eye.getAttribute('aria-label');
    $('#eyeIcon').setAttribute('d', show
      ? 'M2 4.3 3.3 3l17.7 17.7-1.3 1.3-3.2-3.2A11 11 0 0 1 12 19C6.5 19 2.7 14.9 1.5 12a13 13 0 0 1 4-5.1L2 4.3Zm10 3.7a4 4 0 0 1 4 4l-.1.8-4.7-4.7.8-.1Zm0-3c5.5 0 9.3 4.1 10.5 7a13 13 0 0 1-3.4 4.6l-2.9-2.9A5.5 5.5 0 0 0 9.3 6.8L7.7 5.2A11 11 0 0 1 12 5Z'
      : 'M12 5C6.5 5 2.7 9.1 1.5 12c1.2 2.9 5 7 10.5 7s9.3-4.1 10.5-7C21.3 9.1 17.5 5 12 5Zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8Z');
    pass.focus();
  };
  $('#unlockForm').onsubmit = async e => {
    e.preventDefault();
    $('#uErr').hidden = true; $('#unlockGo').disabled = true; $('#unlockGo').textContent = 'Unlocking…';
    try {
      const key = await deriveKey(pass.value);
      setPII(await decryptWith(key)); KEY = key;
      if ($('#remember').checked) store.set('mkm.key', btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey('raw', key)))));
      else store.del('mkm.key');
      pass.value = ''; $('#unlock').close(); lockUi(); render();
      if (PENDING) { const [t, tl] = PENDING; PENDING = null; openList(t, tl); }
    } catch { $('#uErr').hidden = false; pass.select(); }
    finally { $('#unlockGo').disabled = false; $('#unlockGo').textContent = 'Unlock'; }
  };
  $('#lockBtn').onclick = () => {
    if (PII) { setPII(null); KEY = null; store.del('mkm.key'); lockUi(); render(); }
    else openUnlock();
  };
}

// ---------- hover summary on each card ----------
// Hover (or keyboard focus) on a card shows a short "what it is / how it's counted" summary.
function setupHoverTips() {
  const tip = document.createElement('div');
  tip.id = 'kpiTip'; tip.className = 'kpi-tip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true;
  document.body.appendChild(tip);
  let timer = null, current = null;
  let pendingRef = () => {};
  const hide = () => { clearTimeout(timer); timer = null; pendingRef(); if (current) current.removeAttribute('aria-describedby'); current = null; tip.hidden = true; };
  const show = tile => {
    const k = tile.dataset.tile, i = INFO[k]; if (!i) return;
    const t = CUR?.cur?.tiles?.[k];
    const counts = t && t.den != null && !(t.money && t.locked) ? `<p class="tip-counts">Right now: ${esc(t.num)} of ${esc(t.den)}</p>` : '';
    tip.innerHTML = `<p class="tip-title">${esc(i.t)}</p><p>${esc(i.what)}</p><p class="tip-how"><b>How it’s counted:</b> ${esc(i.how)}</p>${i.goal ? `<p class="tip-goal">${esc(i.goal)}</p>` : ''}${counts}${i.needs ? `<p class="tip-needs"><b>To make it work:</b> ${esc(i.needs)}</p>` : ''}<p class="tip-foot">Click the card for the list · ⓘ for the full explanation</p>`;
    tip.hidden = false;
    const r = tile.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, gap = 8, pad = 12;
    let top = r.bottom + gap; if (top + h > window.innerHeight - pad && r.top - gap - h > pad) top = r.top - gap - h;
    let left = Math.min(Math.max(pad, r.left + r.width / 2 - w / 2), window.innerWidth - w - pad);
    tip.style.top = `${Math.round(top + window.scrollY)}px`; tip.style.left = `${Math.round(left + window.scrollX)}px`;
    tile.setAttribute('aria-describedby', 'kpiTip'); current = tile;
  };
  const canHover = window.matchMedia?.('(hover: hover)').matches;
  let pending = null; pendingRef = () => { pending = null; };
  const onMove = e => {
    if (!canHover) return;
    const tile = e.target.closest?.('[data-tile]');
    if (!tile || e.target.closest('.i')) { hide(); pending = null; return; }
    if (tile === current || tile === pending) return; // already showing / about to show
    hide(); pending = tile; timer = setTimeout(() => { pending = null; show(tile); }, 250);
  };
  document.addEventListener('mouseover', onMove);
  document.addEventListener('mousemove', onMove); // re-shows after a scroll hid it
  document.addEventListener('mouseout', e => { const tile = e.target.closest?.('[data-tile]'); if (tile && !tile.contains(e.relatedTarget)) hide(); });
  document.addEventListener('focusin', e => { const tile = e.target.closest?.('[data-tile]'); if (tile && e.target === tile) show(tile); });
  document.addEventListener('focusout', e => { if (e.target.closest?.('[data-tile]')) hide(); });
  document.addEventListener('click', hide, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
  window.addEventListener('resize', hide);
}

// ---------- What's new (changelog.json — only edited when PJ says "update the change log") ----------
let NEWS = [];
const NEWS_KEY = 'mkm-kpi-news-seen';
const newsId = e => e ? `${e.date}|${e.title}` : '';
async function loadNews() {
  try {
    const j = window.__MKM_CHANGELOG__ || await (await fetch('changelog.json?t=' + Date.now(), { cache: 'no-store' })).json();
    NEWS = (j.entries || []).filter(e => e && e.date).sort((a, b) => b.date.localeCompare(a.date));
  } catch { NEWS = []; }
  $('#newsBtn').hidden = !NEWS.length;
  $('#newsDot').hidden = !NEWS.length || store.get(NEWS_KEY) === newsId(NEWS[0]);
}
const newsDate = s => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(s + 'T12:00:00Z'));
function openNews() {
  $('#mTitle').textContent = 'What’s new';
  $('#mSub').textContent = NEWS.length ? `Latest update deployed ${newsDate(NEWS[0].date)}` : '';
  $('#mBody').innerHTML = `<div class="help news">${NEWS.map((e, i) => `<section class="news-entry"><h3>${i === 0 ? '<span class="chip good">Latest</span> ' : ''}${esc(e.title)}</h3><p class="muted small">${esc(newsDate(e.date))}</p><ul>${(e.items || []).map(t => `<li>${esc(t)}</li>`).join('')}</ul></section>`).join('')}</div>`;
  if (NEWS.length) store.set(NEWS_KEY, newsId(NEWS[0]));
  $('#newsDot').hidden = true;
  $('#modal').showModal();
}

// ---------- boot ----------
function syncInfo() {
  if (!RAW) return;
  const mins = Math.round((Date.now() - RAW.generatedAt) / 60000);
  $('#syncInfo').textContent = `Last synced ${mins < 1 ? 'just now' : mins < 60 ? mins + ' min ago' : fmtDate(RAW.generatedAt, RAW.timezone)} · ${RAW.leads.length} leads in GHL`;
}
async function load() {
  if (window.__MKM_DATA__) RAW = window.__MKM_DATA__;
  else {
    const res = await fetch('data.json?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error(res.status === 404 ? 'No data yet — the first sync hasn’t finished. Check back in a few minutes.' : 'Could not load data (' + res.status + ')');
    RAW = await res.json();
  }
  P = prepare(RAW, { hiddenReps: CONFIG.hiddenReps, businessHours: CONFIG.businessHours, excludeTags: CONFIG.excludeTags, teamContacts: CONFIG.teamContacts });
  if (PII) attachMoney(P, PII.money || null);
  syncInfo();
  $('#tzName').textContent = RAW.timezone;
  $('#warn').hidden = !(RAW.warnings || []).length;
  if (RAW.warnings?.length) {
    const plain = w => /voice ai/i.test(w) && /401|scope|authori/i.test(w) ? 'Voice AI: the GHL token needs the Voice AI permissions (View Voice AI Dashboard, View Voice AI Agents).'
      : /ad spend sheet/i.test(w) ? 'Ad spend sheet: ' + w.replace(/^ad spend sheet:?\s*/i, '')
      : /401|scope|authori/i.test(w) ? 'The GHL token is missing a permission: ' + w.split(':')[0] + '.' : w;
    const msgs = [...new Set(RAW.warnings.map(plain))];
    $('#warn').innerHTML = `<b>Last sync notes:</b> ${msgs.slice(0, 3).map(esc).join(' · ')}${msgs.length > 3 ? ` · and ${msgs.length - 3} more` : ''}`;
  }
}
async function boot() {
  document.addEventListener('click', e => {
    if (e.target.closest('[data-unlock-money]')) { openUnlock('Enter the team passphrase to see spend, profit and ROAS.'); return; }
    const info = e.target.closest('[data-info]'); if (info) { e.stopPropagation(); openInfo(info.dataset.info); return; }
    const tile = e.target.closest('[data-tile]'); if (tile) { openList(INFO[tile.dataset.tile].t, CUR.cur.tiles[tile.dataset.tile]); return; }
    if (e.target.closest('[data-close]')) e.target.closest('dialog').close();
  });
  setupHoverTips();
  document.addEventListener('keydown', e => { const tile = e.target.closest?.('[data-tile]'); if (tile && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tile.click(); } });
  for (const dl of document.querySelectorAll('dialog')) dl.addEventListener('click', e => { if (e.target === dl) dl.close(); });
  $('#howBtn').onclick = openHow;
  $('#newsBtn').onclick = openNews;
  loadNews();
  if (CONFIG.mlsOfferFormUrl) { $('#mlsBtn').href = CONFIG.mlsOfferFormUrl; $('#mlsBtn').hidden = false; }
  setupUnlock();
  try {
    await load();
    await tryRemembered();
    lockUi(); setupFilters(); render();
  } catch (err) {
    $('#syncInfo').textContent = err.message;
    $('#rows').innerHTML = `<div class="banner">${esc(err.message)}</div>`;
  }
  $('#refreshBtn').onclick = async () => {
    $('#refreshBtn').disabled = true;
    try { await load(); if (KEY) setPII(await decryptWith(KEY).catch(() => null)); lockUi(); setupFilters(); render(); }
    catch (err) { $('#syncInfo').textContent = err.message; }
    finally { $('#refreshBtn').disabled = false; }
  };
  // v3l: an open tab keeps itself current (Mario saw a tab loaded before Monday's lead came in).
  // Every 10 minutes, and when the tab comes back into view after 5+ minutes, reload data.json;
  // redraw only if the data changed or the day rolled over. Skipped while a list or dialog is open.
  let lastLoad = Date.now(), lastDay = new Date().toDateString();
  const autoRefresh = async () => {
    if (document.hidden || document.querySelector('dialog[open]') || $('#refreshBtn').disabled || !RAW) return;
    try {
      const prev = RAW.generatedAt;
      await load(); lastLoad = Date.now();
      const day = new Date().toDateString();
      if (RAW.generatedAt !== prev || day !== lastDay) {
        lastDay = day;
        if (KEY) setPII(await decryptWith(KEY).catch(() => null));
        lockUi(); setupFilters(); render();
      }
    } catch { /* keep showing what we have; the next try may work */ }
  };
  setInterval(autoRefresh, 10 * 60e3);
  setInterval(syncInfo, 60e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastLoad > 5 * 60e3) autoRefresh(); });
  window.__mkmAutoRefresh = autoRefresh; // for testing
}
boot();

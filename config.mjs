// Dashboard settings. Safe to publish: no secrets here.
export const CONFIG = {
  locationId: 'PtwrHyjn0q6KqAQ9yffW',
  locationName: 'MKM Luxury',
  // The dashboard uses the time zone set on the GHL account (read on every sync).
  // This is only used if GHL doesn't return one.
  timezoneFallback: 'US/Eastern',
  ghlBaseUrl: 'https://app.unleashed-leads.com',
  kdfSalt: 'mkm-luxury-kpi-dashboard:v1',
  kdfIterations: 250000,
  // Used only if the token can't read GHL Users (users scope missing). Keep in sync with GHL → Settings → Users.
  knownUsers: [
    { id: 'P7IJs6GdO0juFkimPprn', name: 'Angeli Magat' },
    { id: 'Wpp2JZ1ewqIqHIMhh2UW', name: 'Annemarie Lee' },
    { id: 'kJUTrZjENI7hY6Nxeggz', name: 'Christian Collins' },
    { id: 'oNSdqhkniqCxll31H3ND', name: 'Kristi Michael' },
    { id: 'tbRLBAsNTVfjZ2UdHoGR', name: 'Mario Michael' },
    { id: 'mHyQQ2PAwUU1GD8T3APS', name: 'PJ Edrozo' },
    { id: '8dYA5I0AVYBkfOlCvYRb', name: 'Soheela Ahsan' },
  ],
  // Not sales reps: hidden from the Sales rep filter and leaderboard (PJ Edrozo, Mario Michael).
  // Anything they own or dial still counts in the totals, shown as "Other (admins)".
  hiddenReps: ['mHyQQ2PAwUU1GD8T3APS', 'tbRLBAsNTVfjZ2UdHoGR'],
  // Monthly ad spend sheet (Month | Lead source | Amount). Read by the sync; linked from the Ad spend list.
  spendSheetUrl: 'https://docs.google.com/spreadsheets/d/10VRur_wo-Ii9WIAdBXNsRO1Adf9V5MWAzmhyR64EiFw/edit#gid=1611297888',
  // v3i: first month each source had spend; earlier months aren't flagged as missing.
  spendStartMonth: { Mailers: '2026-11', 'M Software': '2026-11', Facebook: '2026-12' },
  // v3h: Bot Log sheet tabs (the sheet link itself is the repo secret BOTLOG_SHEET_URL).
  botLog: { offersGid: 0, costsGid: 1 },
  // GHL form for logging an MLS offer by hand. Shows the "+ Log MLS offer" button when set.
  mlsOfferFormUrl: '',
  // Ann's working hours (account time zone). Speed to lead only counts minutes inside these.
  // Name used in the Executive summary's recommended focus when no rep is picked.
  mainRepName: 'Ann',
  businessHours: { days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00' },
  // v3j: team members' own phones (GHL contact IDs, no phone numbers here). Their test texts/calls are
  // "Team test": left out of leads, speed to lead, contact ratio, calls, AI calls and appointments.
  // Nothing is tagged in GHL, so they can keep testing. Add a contact ID to add a phone.
  teamContacts: {
    'd74CAmivajaXCJzEs5wG': 'Ann (test phone)',
  },
  // Leads with any of these tags are left out of every lead number ("Not counted").
  excludeTags: ['spam', 'not-a-seller', 'repeat-caller', 'duplicate'],
  sourceAliases: {
    'ppc launch': 'PPC Launch',
    'ppc': 'PPC Launch',
    'drive by': 'Drive By',
    'driveby': 'Drive By',
  },
};

/** RR ENCABO WMS v3.8 — UseThisSheet.gs
 *  Builds the whole database (17 data tabs + a Glossary tab, users, demo data) INSIDE a Google Sheet you already have.
 *
 *  HOW TO USE
 *  1. Open your Google Sheet → Extensions → Apps Script.
 *  2. In that project keep five files:  Code.gs · Seed.gs · Glossary.gs · UseThisSheet.gs (this file)  + Index (HTML).
 *  3. Reload the Sheet. A new menu "RR Encabo WMS" appears  →  "1. Set up this sheet".
 *     (Or in the editor choose  setupThisSheet  and press Run.)
 *     Running it on an EXISTING database is safe: it keeps your data and only adds what v3.3 needs
 *     (PriceHistory and Approvals tabs, new columns, a starting price for every item, decimal settings
 *     for measured units, the Glossary tab, and edit warnings on data tabs).
 *  4. Deploy → Manage deployments → edit → New version. The app reads/writes THIS sheet.
 *
 *  If your script is NOT attached to the sheet, paste the sheet ID below.
 */
const SHEET_ID_FALLBACK = '';   // e.g. '1AbC...xyz'  (the text between /d/ and /edit in the sheet URL)

function onOpen() {
  SpreadsheetApp.getUi().createMenu('RR Encabo WMS')
    .addItem('1. Set up this sheet', 'setupThisSheet')
    .addItem('2. Check data integrity', 'checkIntegrity')
    .addSeparator()
    .addItem('Reset to demo data (keeps users)', 'resetDemoData')
    .addToUi();
}

function setupThisSheet() {
  let id = SHEET_ID_FALLBACK;
  if (!id) { const a = SpreadsheetApp.getActiveSpreadsheet(); if (a) id = a.getId(); }
  if (!id) throw new Error('Not attached to a sheet. Paste your sheet ID into SHEET_ID_FALLBACK at the top of UseThisSheet.gs.');
  PropertiesService.getScriptProperties().setProperty('SS_ID', id);
  _ss = null;
  const ss = setupDatabase();
  const up = schemaUpgradeNote_(); const msg = 'Done. Tabs ready: ' + Object.keys(T).length + '.' + up + ' Demo users sign in with PIN 1234 — change it in the app.';
  try { SpreadsheetApp.getUi().alert('RR Encabo WMS', msg, SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) { Logger.log(msg); }
  return ss.getUrl();
}

function checkIntegrity() {
  begin_();
  const issues = integrity_();
  const txt = issues.length ? issues.map(i => '• [' + i.level + '] ' + i.msg).join('\n') : 'No problems found. Ledger and balances agree.';
  try { SpreadsheetApp.getUi().alert('Integrity check', txt.slice(0, 1500), SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) { Logger.log(txt); }
}

function resetDemoData() {
  const ui = SpreadsheetApp.getUi();
  begin_();
  const lk = liveLock_();
  if (lk.locked) { ui.alert('Reset is locked', 'Reset to demo data is locked: ' + lk.why + '\n\nReal data must never be wiped. Nothing was changed.', ui.ButtonSet.OK); return; }
  if (ui.alert('Replace ALL inventory data with the demo dataset? Users and PINs are kept. A full backup copy is made first.', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  withLock_(() => { begin_(); const name = backup_(null, 'before reset'); reseed_(); snapClear_(); ui.alert('Demo data restored. Backup saved first as "' + name + '".'); });
}

// v3.7: tells the owner when "Set up this sheet" also tidied an older database.
function schemaUpgradeNote_() {
  const a = read_('AuditLog').filter(x => x.action === 'DB_UPGRADED').pop();
  return a && Date.now() - ms_(a.ts) < 10 * 60 * 1000 ? ' The database was upgraded to the tidy v3.7 layout. A full backup was saved first: ' + (String(a.detail).match(/backup: ([^·]+)/) || [, ''])[1].trim() + '.' : '';
}

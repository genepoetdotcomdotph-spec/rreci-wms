/** RR ENCABO WMS v4.3 — Code.gs  (RR Encabo Constructors Inc.)
 *  Normalized Google Sheet · personal-PIN login · per-action server writes · double-entry stock ledger.
 *  Setup: run "1. Set up this sheet" from the RR Encabo WMS menu (or setupThisSheet in the editor).
 *  Default PIN for every demo user is 1234 (change it!).
 *
 *  v3.1 changes (see UPGRADE NOTES in the chat):
 *   - Item types: Tools · Equipment · Materials · Formworks (Tools & Equipment is split, nothing is deleted)
 *   - Partial returns: a loan can come back in pieces (good / damaged / lost), tracked separately
 *   - Every item now reports Available (on hand) and Borrowed (out on loan) quantities
 *   - Fixes: sheet row limit, leading-zero item codes, date shown off-by-one, lost columns in old sheets
 *  v3.8 (easier stock work and setup):
 *   - One Add / Deduct form; deducting for a project asks which project and who received it (stored in Transactions.party)
 *   - Reasons are checked against the direction (a delivery cannot be a deduction, a loss cannot be an addition)
 *   - Automatic item codes: Categories.code_prefix (FRM, MAT…) + the next free number, also for blank codes in Excel import
 *   - Admin → Data: inventory setup checklist and "Start with an empty inventory" (backup first; locked once live)
 *  v3.7 (tidy database — normalised):
 *   - Every loan return is its own row in a new LoanReturns tab (no more running totals on the loan)
 *   - Borrower type lives on the borrower, not repeated on every loan
 *   - Price log stores the supplier code; item code and % change are worked out, not stored twice
 *   - Approvals store the unit price; the peso value is worked out
 *   - Ledger keeps the reason and the typed note in separate columns
 *   - One-time upgrade of older Sheets from "1. Set up this sheet", with a full backup first
 *  v3.4 (go-live fixes from the simulation):
 *   - Decimal quantities for measured units (m, m², m³, kg, L, tons); counted units stay whole
 *   - Locations: Close / Reopen / Rename (never deleted), same-name warning
 *   - "Issuance to Project Site" deductions must name a project
 *   - Reverse a wrong entry (an opposite entry linked to the original; the original is never edited)
 *   - Big write-offs wait for a Manager / Administrator (limit set by the Administrator, default 50,000 pesos)
 *   - Reset to demo data locks once real data exists, and always backs up first
 *   - Excel import of items + opening stock, with an error preview
 *   - Issuance: Extend due date, Change borrower (audited)
 *   - Project Engineers can record materials used at project sites
 *   - Delivery price box on stock-in; price changes can carry an effective date; supplier in the price log
 *  v3.3: rebranded to RR Encabo Constructors Inc. (name, logo, colours). No behaviour change.
 *  v3.2 changes:
 *   - Price change log: new PriceHistory tab (old → new price, % change, reason, who, when)
 *   - Every stock movement keeps the price at that moment (Transactions.unit_cost), so old reports stay put
 *   - Price changes need a reason, ask before a jump of more than 20%, and only Admin / Warehouse Manager may make them
 *   - Glossary tab (see Glossary.gs) and "edit warning" protection on every data tab
 *   - System health for the Administrator, plus "Back up now"
 */
const TZ = 'Asia/Manila';
const T = {
  Users:         ['user_id','name','role','pin_hash','salt','active','pin_is_default','last_login'],
  Categories:    ['category_id','label','code_prefix'],
  Subcategories: ['subcategory_id','category_id','name'],
  Disciplines:   ['discipline_id','name'],
  Suppliers:     ['supplier_id','name'],
  Units:         ['uom','decimals'],
  Projects:      ['project_id','name'],
  Locations:     ['location_id','name','type','project_id','status','closed_at'],
  Borrowers:     ['borrower_id','name','type'],
  Items:         ['item_id','code','name','description','subcategory_id','discipline_id','supplier_id','uom','min_level','reorder_level','unit_cost','purchase_date','status','remarks','created_at','updated_at'],
  StockBalances: ['item_id','location_id','qty'],
  Transactions:  ['txn_id','ts','type','item_id','location_id','qty_delta','project_id','party','user_id','reference','reason','note','unit_cost','reverses'],
  Loans:         ['loan_id','item_id','location_id','qty','borrower_id','project_id','issued_at','due_at','returned_at','issued_by','remarks'],
  LoanReturns:   ['return_id','loan_id','ts','qty_good','qty_damaged','qty_lost','location_id','user_id','note'],
  AuditLog:      ['audit_id','ts','user_id','action','target','detail'],
  PriceHistory:  ['change_id','ts','item_id','old_cost','new_cost','reason','user_id','effective_date','supplier_id'],
  Approvals:     ['approval_id','ts','user_id','item_id','location_id','qty','reason','note','unit_cost','status','decided_by','decided_at','decision_note','txn_id','project_id']
};
// Tabs added in an upgrade. If the owner forgets to run setup again, these are created on the spot instead of breaking the app.
const NEW_TABS = ['PriceHistory', 'Approvals', 'LoanReturns'];
const SCHEMA = '3.8';   // database layout version (v3.7 tidy-up + v3.8 Categories.code_prefix)
const PRICE_JUMP_PCT = 20;   // ask "are you sure?" when a price moves more than this (percent, up or down)
// Measured units allow decimals (2.5 m³); counted units (pcs, bags, sets…) stay whole. Admin can change a unit in Admin → Reference data.
const DECIMAL_UNITS = ['m', 'm²', 'm³', 'kg', 'tons', 'L'];
const r2 = v => Math.round((+v || 0) * 100) / 100;   // quantities keep at most 2 decimals
// Deductions with these reasons above the limit wait for a Warehouse Manager or Administrator.
const WRITE_OFF_REASONS = ['Reported Lost', 'Damaged in Handling', 'Scrap / Waste'];
const WRITE_OFF_DEFAULT = 50000;
const SITE_USE_REASON = 'Issuance to Project Site';
const IMPORT_MAX_ROWS = 500;
const PRICE_REASONS = ['Supplier price increase','Supplier price decrease','New quotation / canvass','Change of supplier','Correction of an encoding error','Other'];
const DATE_COLS = {Users:['last_login'],Items:['purchase_date','created_at','updated_at'],Transactions:['ts'],Loans:['issued_at','due_at','returned_at'],AuditLog:['ts'],PriceHistory:['ts','effective_date'],Locations:['closed_at'],Approvals:['ts','decided_at'],LoanReturns:['ts']};
const DATE_ONLY = ['purchase_date','effective_date'];
// Columns that hold real numbers / TRUE-FALSE. Every other column is stored as plain text so codes like "001" keep their zeros.
const NUM_COLS = {Users:['active','pin_is_default'],Items:['min_level','reorder_level','unit_cost'],StockBalances:['qty'],Transactions:['qty_delta','unit_cost'],Loans:['qty'],LoanReturns:['qty_good','qty_damaged','qty_lost'],PriceHistory:['old_cost','new_cost'],Approvals:['qty','unit_cost']};
const ROLES = ['Administrator','Warehouse Manager','Inventory Clerk','Project Engineer','Equipment Custodian','Viewer'];
const PERMS = {
  'Administrator':['*'],
  'Warehouse Manager':['item.create','item.edit','item.price','txn.reverse','approve.writeoff','item.archive','item.delete','stock.adjust','item.transfer','loan.issue','loan.return','report.export','audit.view','ref.manage'],
  'Inventory Clerk':['item.create','item.edit','item.archive','stock.adjust','item.transfer','loan.issue','report.export'],
  'Project Engineer':['item.transfer','loan.issue','stock.useSite','report.export'],
  'Equipment Custodian':['stock.adjust','loan.issue','loan.return','report.export'],
  'Viewer':[]
};
// v3.8: reasons that only fit one direction (the rest fit both).
const IN_ONLY_REASONS = ['Purchase / Delivery', 'Return from Project Site', 'Reorder Top-up'];
const OUT_ONLY_REASONS = ['Issuance to Project Site', 'Damaged in Handling', 'Reported Lost', 'Scrap / Waste'];
const ADJ_REASONS = ['Purchase / Delivery','Issuance to Project Site','Return from Project Site','Inventory Count Correction','Damaged in Handling','Reported Lost','Scrap / Waste','Reorder Top-up','Other'];
const MAX_FAILS = 5, LOCK_SECS = 600, SESSION_SECS = 21600, AUDIT_KEEP = 500;

let _ss = null, _cache = {}, _raw = null, _pend = [], _last = {}, _grid = null, _fast = null;

/* ================= web app ================= */
// v4.3: the app page can now also live on GitHub Pages (https://genepoetdotcomdotph-spec.github.io/rreci-wms/).
// Opening this script's /exec link still shows the app as before; ?ping=1 answers with a short JSON "I'm alive".
function doGet(e) {
  if (e && e.parameter && e.parameter.ping) return json_({ok: true, app: 'RR Encabo WMS', api: API_VERSION, time: new Date().toISOString()});
  return HtmlService.createHtmlOutputFromFile('Index').setTitle('RR Encabo WMS')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/* ================= API front door (for the GitHub Pages page) =================
   The GitHub page cannot use google.script.run, so it sends a POST to this script's /exec link with a small JSON body:
   {"fn": "api_login", "args": ["U-01", "1234"]}. The body is sent as text/plain so browsers do not need a CORS
   pre-check. Only the eight app functions below can be called this way; everything else is refused.
   The reply is always JSON: {"ok": true, "v": <result>} or {"ok": false, "err": "<message shown to the user>"}.
   The same PIN sign-in, session token, roles, lock and checks apply exactly as when the page is served by Apps Script. */
const API_VERSION = '4.5';
const API_FNS = {
  api_users: () => api_users(),
  api_login: (a) => api_login(a[0], a[1]),
  api_logout: (a) => api_logout(a[0]),
  api_boot: (a) => api_boot(a[0]),
  api_changePin: (a) => api_changePin(a[0], a[1], a[2]),
  api_do: (a) => api_do(a[0], a[1], a[2]),
  api_photo: (a) => api_photo(a[0], a[1]),   // v4.4: one item photo, read on demand
  api_avatars: (a) => api_avatars(a[0])      // v4.4: profile photos
};
function doPost(e) {
  let req;
  try { req = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return json_({ok: false, err: 'Bad request.'}); }
  const fn = API_FNS.hasOwnProperty(req.fn) ? API_FNS[req.fn] : null;
  if (!fn) return json_({ok: false, err: 'Unknown request.'});
  const args = Array.isArray(req.args) ? req.args.slice(0, 3) : [];
  try { return json_({ok: true, v: fn(args)}); }
  catch (err) { return json_({ok: false, err: String((err && err.message) || err).replace(/^Error:\s*/, '')}); }
}
const json_ = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);

/* ================= sheet access layer ================= */
function ss_() {
  if (_ss) return _ss;
  const id = PropertiesService.getScriptProperties().getProperty('SS_ID');
  if (!id) throw new Error('Database not set up. Run "1. Set up this sheet" from the RR Encabo WMS menu.');
  return (_ss = SpreadsheetApp.openById(id));
}
const begin_ = () => { _cache = {}; _raw = null; _pend = []; _last = {}; _fast = null; };
const ssId_ = () => { const id = PropertiesService.getScriptProperties().getProperty('SS_ID'); if (!id) throw new Error('Database not set up. Run "1. Set up this sheet" from the RR Encabo WMS menu.'); return id; };

/* ================= FAST PATH: Google Sheets API (advanced service) =================
   Reading a tab with SpreadsheetApp is one round trip per tab, and every saved row is another. A single request used to
   cost 20–40 of them. When the "Google Sheets API" service is added to the project (Apps Script editor → Services ＋ →
   Google Sheets API → Add), the app instead reads ALL tabs in one call at the start and writes ALL its changes in one
   call at the end (inside the same lock). Without the service nothing breaks — the normal, slower calls are used. */
const GRID_KEY = 'grid:' + SCHEMA;
function fast_() { if (_fast === null) { try { _fast = typeof Sheets !== 'undefined' && !!(Sheets.Spreadsheets && Sheets.Spreadsheets.Values); } catch (e) { _fast = false; } } return _fast; }
function tzOff_(ms) { const z = Utilities.formatDate(new Date(ms), TZ, 'Z'); return (z[0] === '-' ? -1 : 1) * ((+z.slice(1, 3)) * 60 + (+z.slice(3, 5))) * 60000; }
const toSerial_ = d => { const ms = d.getTime(); return (ms + tzOff_(ms)) / 864e5 + 25569; };         // Sheets stores dates as days since 1899-12-30, in the Sheet's time zone
const fromSerial_ = n => { let ms = (n - 25569) * 864e5; ms -= tzOff_(ms); return new Date(Math.round(ms)); };
const colA1_ = n => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = (n - m - 1) / 26; } return s; };
function loadAll_() {   // every tab in one call
  if (_raw) return _raw;
  const names = Object.keys(T);
  const res = Sheets.Spreadsheets.Values.batchGet(ssId_(), {ranges: names.map(n => "'" + n + "'"), valueRenderOption: 'UNFORMATTED_VALUE', dateTimeRenderOption: 'SERIAL_NUMBER'});
  _raw = {}; (res.valueRanges || []).forEach((vr, i) => { _raw[names[i]] = vr.values || []; });
  return _raw;
}
function lastRow_(n) { if (_last[n] == null) _last[n] = sheet_(n).getLastRow(); return _last[n]; }
const cell_ = v => v instanceof Date ? toSerial_(v) : (v == null ? '' : v);
function grid_() {   // row counts of every tab (so we know when to grow one); cached, re-read on a failed write
  if (_grid) return _grid;
  try { const c = CacheService.getScriptCache().get(GRID_KEY); if (c) return (_grid = JSON.parse(c)); } catch (e) {}
  return gridFetch_();
}
function gridFetch_() {
  const meta = Sheets.Spreadsheets.get(ssId_(), {fields: 'sheets(properties(sheetId,title,gridProperties(rowCount)))'});
  const g = {}; (meta.sheets || []).forEach(x => g[x.properties.title] = {id: x.properties.sheetId, rows: x.properties.gridProperties.rowCount});
  _grid = g; try { CacheService.getScriptCache().put(GRID_KEY, JSON.stringify(g), 3600); } catch (e) {}
  return g;
}
function growGrid_(need) {
  const g = grid_(), reqs = [];
  Object.keys(need).forEach(n => { const t = g[n]; if (t && need[n] > t.rows) { const add = Math.max(need[n] - t.rows, 200); reqs.push({appendDimension: {sheetId: t.id, dimension: 'ROWS', length: add}}); t.rows += add; } });
  if (reqs.length) { Sheets.Spreadsheets.batchUpdate({requests: reqs}, ssId_()); try { CacheService.getScriptCache().put(GRID_KEY, JSON.stringify(g), 3600); } catch (e) {} }
}
function flush_() {   // write everything this request changed — one call
  if (!_pend.length) return;
  const items = _pend; _pend = [];
  if (!fast_()) { items.forEach(p => { const sh = sheet_(p.n); ensureRows_(sh, p.row); sh.getRange(p.row, 1, 1, p.vals.length).setValues([p.vals]); }); return; }
  const byKey = {}; items.forEach(p => byKey[p.n + '!' + p.row] = p);   // the last change to a row wins
  const list = Object.keys(byKey).map(k => byKey[k]), need = {};
  list.forEach(p => { if (!need[p.n] || p.row > need[p.n]) need[p.n] = p.row; });
  const body = {valueInputOption: 'RAW', data: list.map(p => ({range: "'" + p.n + "'!A" + p.row + ':' + colA1_(p.vals.length) + p.row, values: [p.vals.map(cell_)]}))};
  try { growGrid_(need); Sheets.Spreadsheets.Values.batchUpdate(body, ssId_()); return; }
  catch (e) { try { _grid = null; gridFetch_(); growGrid_(need); Sheets.Spreadsheets.Values.batchUpdate(body, ssId_()); return; } catch (e2) {} }   // stale row counts (rows deleted by hand) → re-check once and retry
  _fast = false;   // the API refused (e.g. its per-minute quota) → write the normal way, one row at a time
  list.forEach(p => { const sh = sheet_(p.n); ensureRows_(sh, p.row); sh.getRange(p.row, 1, 1, p.vals.length).setValues([p.vals]); });
}
const isTrue_ = v => v === true || v === 'TRUE' || v === 'true';
const ms_ = v => v instanceof Date ? v.getTime() : (v === '' || v == null ? null : new Date(v).getTime());
const dStr_ = v => v instanceof Date ? Utilities.formatDate(v, TZ, 'yyyy-MM-dd') : String(v || '');

// Returns the tab. A tab added by an upgrade is created if missing; any other missing tab is a real problem, so we stop.
function sheet_(n) {
  const ss = ss_(); let sh = ss.getSheetByName(n);
  if (!sh && NEW_TABS.indexOf(n) > -1) {
    try { sh = ss.insertSheet(n); } catch (e) { sh = ss.getSheetByName(n); }   // someone else may have just made it
    if (sh && sh.getLastRow() === 0) { sh.getRange(1, 1, 1, T[n].length).setValues([T[n]]); sh.setFrozenRows(1); formatSheet_(sh, n); }
  }
  if (!sh) throw new Error('Tab "' + n + '" is missing from the database Sheet. Someone may have deleted or renamed it. ' +
    'Restore it from File → Version history, or ask the Administrator to run "1. Set up this sheet". Nothing was saved.');
  return sh;
}
function read_(n) {
  if (_cache[n]) return _cache[n];
  if (fast_()) {
    let raw = null; try { raw = loadAll_()[n]; } catch (e) { _fast = false; }   // e.g. a tab is missing → the normal path below repairs it
    if (raw) {
      const hdr = raw[0] || [];
      if (T[n].every(k => hdr.indexOf(k) > -1)) {
        const dates = DATE_COLS[n] || [], rows = [];
        for (let i = 1; i < raw.length; i++) { const r = raw[i]; if (r[0] === '' || r[0] == null) continue; const o = {_row: i + 1};
          hdr.forEach((k, j) => { let v = r[j]; if (v == null) v = ''; if (typeof v === 'number' && dates.indexOf(k) > -1) v = fromSerial_(v); o[k] = unsafe_(v); }); rows.push(o); }
        _last[n] = raw.length;   // header + data rows, as the API sees them
        return (_cache[n] = rows);
      }
      _fast = false;   // older header layout → let the normal path add the new columns
    }
  }
  const sh = sheet_(n);
  let v = sh.getDataRange().getValues();
  if (T[n].some(k => v[0].indexOf(k) < 0)) {   // older database: add the new header names automatically (new columns sit at the end)
    sh.getRange(1, 1, 1, T[n].length).setValues([T[n]]);
    v = sh.getDataRange().getValues();
  }
  const h = v.shift(), rows = [];
  v.forEach((r, i) => { if (r[0] === '' || r[0] == null) return; const o = {_row: i + 2}; h.forEach((k, j) => o[k] = unsafe_(r[j])); rows.push(o); });
  return (_cache[n] = rows);
}
// Formula-injection guard: text starting with = + - @ is stored as literal text.
const safe_ = v => (typeof v === 'string' && /^[=+\-@]/.test(v)) ? "'" + v : v;
const unsafe_ = v => (typeof v === 'string' && /^'[=+\-@]/.test(v)) ? v.slice(1) : v;
const vals_ = (n, o) => T[n].map(k => o[k] == null ? '' : safe_(o[k]));
// A Google Sheet has a fixed number of rows (1000 at first). Grow it before writing past the end.
function ensureRows_(sh, lastNeeded) {
  const m = sh.getMaxRows();
  if (lastNeeded > m) sh.insertRowsAfter(m, Math.max(lastNeeded - m, 200));
}
function append_(n, o) {
  if (fast_()) { read_(n); const row = lastRow_(n) + 1; _last[n] = row; o._row = row; _pend.push({n, row, vals: vals_(n, o)}); _cache[n].push(o); return o; }
  const sh = sheet_(n), row = sh.getLastRow() + 1;
  ensureRows_(sh, row);
  sh.getRange(row, 1, 1, T[n].length).setValues([vals_(n, o)]);
  o._row = row; if (_cache[n]) _cache[n].push(o); return o;   // only extend an already-loaded tab; a fresh read would include the row itself
}
// Many rows in one write — much faster than append_ in a loop on a real Sheet.
function appendMany_(n, objs) {
  if (!objs.length) return;
  flush_(); forget_(n);
  const sh = sheet_(n), row = sh.getLastRow() + 1;
  ensureRows_(sh, row + objs.length - 1);
  sh.getRange(row, 1, objs.length, T[n].length).setValues(objs.map(o => vals_(n, o)));
  _cache[n] = null;
}
function update_(n, o, patch) {
  Object.assign(o, patch);
  if (fast_()) { _pend.push({n, row: o._row, vals: vals_(n, o)}); return; }
  sheet_(n).getRange(o._row, 1, 1, T[n].length).setValues([vals_(n, o)]);
}
const forget_ = n => { _cache[n] = null; delete _last[n]; if (_raw) delete _raw[n]; };   // the tab changed shape — read it again next time
function remove_(n, o) { flush_(); sheet_(n).deleteRow(o._row); forget_(n); }
function replaceAll_(n, objs) {
  flush_(); forget_(n);
  const sh = sheet_(n), last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, T[n].length).clearContent();
  if (objs.length) { ensureRows_(sh, objs.length + 1); sh.getRange(2, 1, objs.length, T[n].length).setValues(objs.map(o => vals_(n, o))); }
  _cache[n] = null;
}
function nextId_(n, col, prefix, pad) {
  const p = prefix + '-';
  if (fast_()) read_(n);   // the whole tab is already in memory in fast mode — scan it (pending rows included)
  if (!_cache[n]) {   // fast path: ids are appended in order, so the last row holds the highest one — one small read instead of the whole tab
    const sh = sheet_(n), lr = sh.getLastRow(), c = T[n].indexOf(col) + 1;
    if (lr < 2) return p + String(1).padStart(pad || 4, '0');
    const s = String(sh.getRange(lr, c).getValue());
    if (s.indexOf(p) === 0 && /^\d+$/.test(s.slice(p.length))) return p + String(parseInt(s.slice(p.length), 10) + 1).padStart(pad || 4, '0');
  }
  let m = 0;   // slow path: tab was sorted or edited by hand — scan everything
  read_(n).forEach(r => { const s = String(r[col]); if (s.indexOf(p) === 0) { const x = parseInt(s.slice(p.length), 10); if (x > m) m = x; } });
  return p + String(m + 1).padStart(pad || 4, '0');
}
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  try { lock.waitLock(20000); }
  catch (e) { throw new Error('The system is busy saving someone else\'s work. Wait a few seconds and try again. Nothing was saved.'); }
  try { const out = fn(); flush_(); return out; } finally { _pend = []; lock.releaseLock(); }   // all writes land together at the end; if the action threw, nothing is written
}

/* ================= boot snapshot (speed) =================
   Reading 16 tabs on every sign-in is what made logging in slow. After every save the app already has the fresh
   figures in hand, so it keeps a compressed copy in the script cache for a few minutes. A sign-in that finds the copy
   skips the tab reads entirely. Any save, Refresh, set-up or reset replaces or clears the copy, so it never lags
   behind the app's own writes. Only the shared part is cached; who-am-I, my approvals and the Administrator's
   health check are handled separately for the person signing in. */
const SNAP_KEY = 'boot:' + SCHEMA, SNAP_SECS = 600, SNAP_PART = 90000, HEALTH_KEY = 'health:' + SCHEMA, HEALTH_SECS = 600;
function snapPut_(core) {
  try {
    const z = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(JSON.stringify(core))).getBytes());
    const n = Math.ceil(z.length / SNAP_PART), o = {};
    for (let i = 0; i < n; i++) o[SNAP_KEY + ':' + i] = z.slice(i * SNAP_PART, (i + 1) * SNAP_PART);
    o[SNAP_KEY] = String(n) + ':' + Date.now();
    CacheService.getScriptCache().putAll(o, SNAP_SECS);
  } catch (e) {}   // the cache is a convenience; never fail a save because of it
}
function snapGet_() {
  try {
    const c = CacheService.getScriptCache(), head = c.get(SNAP_KEY); if (!head) return null;
    const n = +head.split(':')[0], keys = []; for (let i = 0; i < n; i++) keys.push(SNAP_KEY + ':' + i);
    const got = c.getAll(keys); let z = '';
    for (let i = 0; i < n; i++) { if (!got[keys[i]]) return null; z += got[keys[i]]; }
    return JSON.parse(Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(z), 'application/x-gzip')).getDataAsString());
  } catch (e) { return null; }
}
function snapClear_() {
  try { const c = CacheService.getScriptCache(), keys = [SNAP_KEY, HEALTH_KEY, GRID_KEY]; for (let i = 0; i < 40; i++) keys.push(SNAP_KEY + ':' + i); c.removeAll(keys); } catch (e) {}
}

/* ================= v4.4 item photos =================
   One photo per item, kept in its own tab "ItemPhotos" so the photos are NOT read on every sign-in (that would make
   logging in slow). The browser shrinks the picture first (about 800 px, WebP/JPEG) and sends it as base64 text,
   which fits in one Sheet cell (a cell holds at most 50,000 characters). Sign-in only reads the first two columns
   (which items have a photo, and when it changed); the picture itself is fetched when someone opens that item. */
const PHOTO_TAB = 'ItemPhotos', PHOTO_COLS = ['item_id', 'updated_at', 'user_id', 'mime', 'bytes', 'data'], PHOTO_MAX = 48000;
const PHOTO_MIME = ['image/webp', 'image/jpeg', 'image/png'];
function tabGet_(name, cols, create) {   // a photo tab; made (with headers) the first time it is needed
  const ss = ss_(); let sh = ss.getSheetByName(name);
  if (!sh && create) {
    try { sh = ss.insertSheet(name); } catch (e) { sh = ss.getSheetByName(name); }
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#0F3D2B').setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
    try { sh.getRange('A:A').setNumberFormat('@'); sh.getRange(1, cols.length, sh.getMaxRows(), 1).setNumberFormat('@'); sh.setColumnWidth(cols.length, 260); } catch (e) {}
  }
  return sh;
}
const photoSheet_ = create => tabGet_(PHOTO_TAB, PHOTO_COLS, create);
function photoRow_(sh, itemId) {   // row number of an item's photo, or 0
  const last = sh.getLastRow(); if (last < 2) return 0;
  const ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === itemId) return i + 2;
  return 0;
}
function photoIndex_(sh0) {   // {item_id: time of last change} — only the two small columns are read
  try {
    const sh = sh0 === undefined ? photoSheet_(false) : sh0; if (!sh) return {};
    const last = sh.getLastRow(); if (last < 2) return {};
    const o = {}; sh.getRange(2, 1, last - 1, 2).getValues().forEach(r => { if (r[0]) o[String(r[0])] = r[1] instanceof Date ? r[1].getTime() : (+r[1] || 1); });
    return o;
  } catch (e) { return {}; }
}
function api_photo(token, itemId) {
  begin_(); auth_(token);
  const sh = photoSheet_(false); if (!sh) return null;
  const r = photoRow_(sh, String(itemId || '')); if (!r) return null;
  const v = sh.getRange(r, 1, 1, PHOTO_COLS.length).getValues()[0];
  return {id: String(v[0]), ts: v[1] instanceof Date ? v[1].getTime() : +v[1] || 0, mime: String(v[3] || 'image/jpeg'), data: String(v[5] || '')};
}

/* v4.4: profile photos. Same idea as item photos, smaller (a square of about 320 px), in their own tab "UserPhotos".
   Everyone may set or remove their own photo; an Administrator (user.manage) may do it for anyone. */
const AV_TAB = 'UserPhotos', AV_COLS = ['user_id', 'updated_at', 'mime', 'bytes', 'data'], AV_MAX = 24000;
const avSheet_ = create => tabGet_(AV_TAB, AV_COLS, create);
const avIndex_ = () => photoIndex_(avSheet_(false));
function api_avatars(token) {   // every profile photo at once (they are small): {user_id: {ts, mime, data}}
  begin_(); auth_(token);
  const sh = avSheet_(false), o = {}; if (!sh) return o;
  const last = sh.getLastRow(); if (last < 2) return o;
  sh.getRange(2, 1, last - 1, AV_COLS.length).getValues().forEach(r => { if (r[0] && r[4]) o[String(r[0])] = {ts: r[1] instanceof Date ? r[1].getTime() : +r[1] || 0, mime: String(r[2] || 'image/jpeg'), data: String(r[4])}; });
  return o;
}

/* ================= v4.5: checks on ledger entries, and users tied to sites =================
   EntryChecks is a small side tab (like the photo tabs, outside the main layout, made the first time it is needed). Each row is
   one event on a ledger entry: "verified" (the owner checked it), "unverified" (check taken back) or "edited" (an Administrator
   corrected a wrong entry; the detail says what changed, from what to what, and why). Nothing is ever deleted from it. */
const MARK_TAB = 'EntryChecks', MARK_COLS = ['txn_id', 'kind', 'user_id', 'ts', 'detail'];
const markSheet_ = create => tabGet_(MARK_TAB, MARK_COLS, create);
function marksAdd_(rows) {   // rows: [[txn_id, kind, user_id, Date, detail]]
  if (!rows.length) return; const sh = markSheet_(true), at = Math.max(sh.getLastRow(), 1) + 1;
  sh.getRange(at, 1, rows.length, MARK_COLS.length).setValues(rows.map(r => [String(r[0]), r[1], r[2], r[3], String(r[4] || '').slice(0, 2000)]));
}
function marksIndex_(nm) {   // {txn_id: {v: {by, ts} | null, e: {by, ts, d, n} | null}} — the latest state of each entry
  const o = {};
  try {
    const sh = markSheet_(false); if (!sh) return o; const last = sh.getLastRow(); if (last < 2) return o;
    sh.getRange(2, 1, last - 1, MARK_COLS.length).getValues().forEach(r => { const id = String(r[0] || ''); if (!id) return;
      const k = String(r[1]), ts = r[3] instanceof Date ? r[3].getTime() : (+r[3] || 0), by = (nm && nm[r[2]]) || String(r[2] || ''), m = o[id] = o[id] || {v: null, e: null};
      if (k === 'verified') m.v = {by, ts};
      else if (k === 'unverified') m.v = null;
      else if (k === 'edited') { m.e = {by, ts, d: String(r[4] || ''), n: ((m.e && m.e.n) || 0) + 1}; m.v = null; }   // an edit needs a fresh check
    });
  } catch (e) {}
  return o;
}
// Which sites a user may record for. Kept in Script Properties as {user_id: [location_id, …]}; no entry = every location.
function sites_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('USER_SITES') || '{}') || {}; } catch (e) { return {}; } }
const mySites_ = u => u.role === 'Administrator' ? [] : (sites_()[u.user_id] || []);   // the Administrator is never limited

/* ================= setup ================= */
function formatSheet_(sh, n) {
  const rows = Math.max(sh.getMaxRows() - 1, 1), cols = T[n], dates = DATE_COLS[n] || [], nums = NUM_COLS[n] || [];
  const a1 = c => sh.getRange(2, cols.indexOf(c) + 1, rows, 1).getA1Notation();
  const text = cols.filter(c => dates.indexOf(c) < 0 && nums.indexOf(c) < 0).map(a1);
  const dOnly = dates.filter(c => DATE_ONLY.indexOf(c) > -1).map(a1), dTime = dates.filter(c => DATE_ONLY.indexOf(c) < 0).map(a1);
  if (text.length) sh.getRangeList(text).setNumberFormat('@');
  if (dOnly.length) sh.getRangeList(dOnly).setNumberFormat('yyyy-mm-dd');
  if (dTime.length) sh.getRangeList(dTime).setNumberFormat('yyyy-mm-dd hh:mm');
}
function setupDatabase() {
  const props = PropertiesService.getScriptProperties();
  let ss = null; const id = props.getProperty('SS_ID');
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) { ss = SpreadsheetApp.create('RR Encabo WMS Database'); props.setProperty('SS_ID', ss.getId()); }
  ss.setSpreadsheetTimeZone(TZ);
  _ss = ss; begin_();
  const upgraded = migrateV37_(ss);   // older layout → v3.7 (backup first); does nothing on a fresh or already-tidy Sheet
  Object.keys(T).forEach(n => {
    const sh = ss.getSheetByName(n) || ss.insertSheet(n);
    sh.getRange(1, 1, 1, T[n].length).setValues([T[n]]).setFontWeight('bold').setBackground('#0F3D2B').setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
    formatSheet_(sh, n);
  });
  photoSheet_(true); avSheet_(true); markSheet_(true);   // v4.4: item photos and profile photos tabs · v4.5: entry checks
  const def = ss.getSheetByName('Sheet1'); if (def && ss.getSheets().length > 1) ss.deleteSheet(def);
  _ss = ss; begin_();
  if (!read_('Users').length) seedUsers_();
  if (!read_('Items').length) { seedDemo_(); seedPriceDemo_(); }
  ensureEquipmentType_();     // safe to run again and again; only acts once
  ensurePriceBaseline_();     // safe to run again; gives every item a starting price on record
  ensureUnitDecimals_();      // safe to run again; marks measured units as allowing decimals
  ensureCodePrefixes_();      // v3.8: every item type gets its code letters (FRM, MAT…) for automatic item codes
  writeGlossary_(ss);         // Glossary.gs — rebuilt every time so it always matches the tabs
  protectTabs_(ss);           // warning pop-up if someone edits a data tab by hand
  begin_();
  PropertiesService.getScriptProperties().setProperty('SCHEMA', SCHEMA); snapClear_();
  if (upgraded) Logger.log('Upgraded to the v3.7 layout. Backup: ' + upgraded.backup + ' · ' + JSON.stringify(upgraded.counts));
  Logger.log('Database ready: ' + ss.getUrl() + '  | default PIN for all demo users: 1234');
  return ss;
}
// Item types are Tools · Equipment · Materials · Formworks.
// Older sheets had one "Tools & Equipment" type. This moves Heavy Equipment and Survey Equipment into a new
// "Equipment" type. Items are NOT touched (they follow their category automatically).
function ensureEquipmentType_() {
  const cats = read_('Categories');
  if (!cats.some(c => c.category_id === 'tools') || cats.some(c => c.category_id === 'equipment')) return;
  const order = ['tools', 'equipment', 'materials', 'formworks'];
  const list = cats.map(c => ({category_id: c.category_id, label: (c.category_id === 'tools' && c.label === 'Tools & Equipment') ? 'Tools' : c.label, code_prefix: c.code_prefix || ''}));
  list.push({category_id: 'equipment', label: 'Equipment', code_prefix: ''});
  list.sort((a, b) => { const x = order.indexOf(a.category_id), y = order.indexOf(b.category_id); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y); });
  read_('Subcategories').forEach(s => { if (s.category_id === 'tools' && ['Heavy Equipment', 'Survey Equipment'].indexOf(s.name) > -1) update_('Subcategories', s, {category_id: 'equipment'}); });
  replaceAll_('Categories', list);
}
// Demo data + the Tools/Equipment split. Use this instead of calling seedDemo_() directly.
function reseed_() { const ph = photoSheet_(false); if (ph && ph.getLastRow() > 1) ph.deleteRows(2, ph.getLastRow() - 1);   // demo items get fresh records, so old photos go
  seedDemo_(); ensureEquipmentType_(); ensureCodePrefixes_(); replaceAll_('PriceHistory', []); replaceAll_('Approvals', []); seedPriceDemo_(); ensurePriceBaseline_(); ensureUnitDecimals_(); begin_(); }

/* ================= v3.8 automatic item codes ================= */
// Each item type has code letters (Formworks → FRM). A new item gets the next free number: FRM-023 → FRM-024.
const CODE_PREFIX_DEFAULT = {tools: 'TLE', equipment: 'EQP', materials: 'MAT', formworks: 'FRM'};
const CODE_RE = /^([A-Z]{2,5})-(\d{1,6})$/;
// {category_id: letters}. Blank letters are worked out from the codes already used by that type's items.
function prefixes_() {
  const cats = read_('Categories'), out = {}, used = {};
  cats.forEach(c => { const x = String(c.code_prefix || '').trim().toUpperCase(); if (/^[A-Z]{2,5}$/.test(x) && !used[x]) { out[c.category_id] = x; used[x] = 1; } });
  const blank = cats.filter(c => !out[c.category_id]); if (!blank.length) return out;
  const subCat = {}; read_('Subcategories').forEach(sb => subCat[sb.subcategory_id] = sb.category_id);
  const cnt = {}; read_('Items').forEach(i => { const m = String(i.code).toUpperCase().match(CODE_RE), c = subCat[i.subcategory_id]; if (m && c) { cnt[c] = cnt[c] || {}; cnt[c][m[1]] = (cnt[c][m[1]] || 0) + 1; } });
  const top = c => { const o = cnt[c] || {}; return Object.keys(o).sort((a, b) => o[b] - o[a]).map(k => [k, o[k]]); };
  const best = c => (top(c)[0] || ['', 0])[1];
  blank.slice().sort((a, b) => best(b.category_id) - best(a.category_id)).forEach(c => {
    let x = (top(c.category_id).find(t => !used[t[0]]) || [])[0];
    if (!x) x = CODE_PREFIX_DEFAULT[c.category_id];
    if (!x || used[x]) { const base = (String(c.label).toUpperCase().replace(/[^A-Z]/g, '') + 'XXX').slice(0, 3); x = base; let k = 0; while (used[x]) x = base.slice(0, 2) + String.fromCharCode(65 + (k++ % 26)); }
    out[c.category_id] = x; used[x] = 1;
  });
  return out;
}
function ensureCodePrefixes_() { const pf = prefixes_(); read_('Categories').forEach(c => { if (String(c.code_prefix || '') !== pf[c.category_id]) update_('Categories', c, {code_prefix: pf[c.category_id]}); }); }
// Highest number already used for each set of letters (all item types share one counter per letters).
function codeCounters_() { const n = {}, w = {};
  read_('Items').forEach(i => { const m = String(i.code).toUpperCase().match(CODE_RE); if (m) { const k = +m[2]; if (!(n[m[1]] >= k)) n[m[1]] = k; w[m[1]] = Math.max(w[m[1]] || 3, m[2].length); } });
  return {n, w}; }
function nextCode_(catId, ctr, pf) { const x = (pf || prefixes_())[catId]; if (!x) throw new Error('Choose an item type.');
  ctr = ctr || codeCounters_(); ctr.n[x] = (ctr.n[x] || 0) + 1; return x + '-' + String(ctr.n[x]).padStart(ctr.w[x] || 3, '0'); }
function catOfSub_(subId) { const sb = read_('Subcategories').find(x => x.subcategory_id === subId); return sb ? sb.category_id : ''; }

function ensureUnitDecimals_() {
  read_('Units').forEach(x => { if (x.decimals === '' || x.decimals == null) update_('Units', x, {decimals: DECIMAL_UNITS.indexOf(x.uom) > -1}); });
}

/* ================= v3.7 tidy database (normalisation) ================= */
const RET_REASON = {return: 'Returned in good condition', damage: 'Returned damaged — written off', loss: 'Lost / not returned — written off'};
function setBorrowerType_(bid, type) {
  const b = read_('Borrowers').find(x => x.borrower_id === bid);
  if (b && type && b.type !== type) update_('Borrowers', b, {type});
}
// Which tabs still have the old (pre-v3.7) column layout?
function schemaIssues_(ss) {
  const hdr = n => { const sh = ss.getSheetByName(n); if (!sh || sh.getLastRow() < 1) return null; return sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(String); };
  const has = (h, k) => h && h.indexOf(k) > -1, out = [];
  const L = hdr('Loans'), P = hdr('PriceHistory'), A = hdr('Approvals'), X = hdr('Transactions'), B = hdr('Borrowers');
  if (has(L, 'qty_good') || has(L, 'borrower_type') || has(L, 'return_condition')) out.push('Loans');
  if (has(P, 'item_code') || has(P, 'pct_change') || has(P, 'supplier')) out.push('PriceHistory');
  if (has(A, 'value')) out.push('Approvals');
  if (X && has(X, 'txn_id') && !has(X, 'note')) out.push('Transactions');
  if (B && has(B, 'borrower_id') && !has(B, 'type')) out.push('Borrowers');
  return out;
}
// Stops the app from writing into an old-layout Sheet (values would land in the wrong columns).
function schemaGuard_() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('SCHEMA') === SCHEMA) return;
  const iss = schemaIssues_(ss_());
  if (iss.length) throw new Error('The database needs the v3.7 tidy-up before the app can be used (' + iss.join(', ') + '). The Administrator opens the Sheet and runs RR Encabo WMS → 1. Set up this sheet. A full backup is made first.');
  props.setProperty('SCHEMA', SCHEMA);
}
function rawTab_(ss, n) {
  const sh = ss.getSheetByName(n); if (!sh || sh.getLastRow() < 1) return [];
  const v = sh.getDataRange().getValues(), h = v.shift().map(String);
  return v.filter(r => r[0] !== '' && r[0] != null).map(r => { const o = {}; h.forEach((k, j) => { if (k) o[k] = unsafe_(r[j]); }); return o; });
}
function writeTab_(ss, n, objs) {
  const sh = ss.getSheetByName(n) || ss.insertSheet(n);
  const lr = Math.max(1, sh.getLastRow()), lc = Math.max(T[n].length, sh.getLastColumn());
  sh.getRange(1, 1, lr, lc).clearContent();
  sh.getRange(1, 1, 1, T[n].length).setValues([T[n]]);
  if (objs.length) { ensureRows_(sh, objs.length + 1); sh.getRange(2, 1, objs.length, T[n].length).setValues(objs.map(o => vals_(n, o))); }
}
// One-time upgrade of a pre-v3.7 Sheet. Nothing is thrown away: every old value is moved to its new home.
function migrateV37_(ss) {
  const iss = schemaIssues_(ss); if (!iss.length) return null;
  const backup = backup_(null, 'before v3.7 tidy-up');
  const loans = rawTab_(ss, 'Loans'), brws = rawTab_(ss, 'Borrowers'), txns = rawTab_(ss, 'Transactions'), prices = rawTab_(ss, 'PriceHistory'),
        aprs = rawTab_(ss, 'Approvals'), sups = rawTab_(ss, 'Suppliers'), oldRet = rawTab_(ss, 'LoanReturns');
  // 1. borrower type: taken from the borrower's latest loan
  const lastType = {};
  loans.slice().sort((a, b) => ms_(a.issued_at) - ms_(b.issued_at)).forEach(l => { if (l.borrower_type) lastType[l.borrower_id] = l.borrower_type; });
  const B = brws.map(b => ({borrower_id: b.borrower_id, name: b.name, type: b.type || lastType[b.borrower_id] || 'employee'}));
  // 2. loan returns: one row per return, rebuilt from the ledger, topped up from the old running totals
  const byId = {}; loans.forEach(l => byId[l.loan_id] = l);
  let rn = 0; oldRet.forEach(r => { const k = parseInt(String(r.return_id).slice(4), 10); if (k > rn) rn = k; });
  const nid = () => 'RET-' + String(++rn).padStart(5, '0'), RET = oldRet.slice(), got = {};
  const tail = {return: /returned in good condition/i, damage: /returned damaged — written off/i, loss: /lost \/ not returned — written off/i};
  const noteOf = (t) => { const r = String(t.reason || ''), m = r.match(tail[t.type]); if (!m) return ''; const rest = r.slice(m.index + m[0].length); return rest.replace(/^\s*—\s*/, '').trim(); };
  const qtyOf = (t) => t.type === 'return' ? Math.abs(+t.qty_delta || 0) : (parseFloat(String(t.reason || '')) || 0);
  const ev = txns.filter(t => tail[t.type] && byId[t.reference]).sort((a, b) => String(a.txn_id).localeCompare(String(b.txn_id)));
  let cur = null;
  const ORD = {return: 0, damage: 1, loss: 2};
  ev.forEach(t => {
    const q = qtyOf(t), n = noteOf(t);
    // one Return click wrote its rows together, in the order good → damaged → lost, with the same person and note
    if (!cur || cur.loan_id !== t.reference || Math.abs(ms_(t.ts) - ms_(cur.ts)) > 1500 || cur.user_id !== t.user_id || ORD[t.type] <= cur._ord || (cur._n != null && cur._n !== n)) {
      cur = {return_id: nid(), loan_id: t.reference, ts: t.ts, qty_good: 0, qty_damaged: 0, qty_lost: 0, location_id: byId[t.reference].location_id, user_id: t.user_id, note: '', _ord: -1, _n: null}; RET.push(cur); }
    cur._ord = ORD[t.type]; cur._n = n;
    if (t.type === 'return') { cur.qty_good = r2(cur.qty_good + q); cur.location_id = t.location_id; }
    else if (t.type === 'damage') cur.qty_damaged = r2(cur.qty_damaged + q); else cur.qty_lost = r2(cur.qty_lost + q);
    if (n && !cur.note) cur.note = n;
    const g = got[t.reference] = got[t.reference] || {good: 0, dmg: 0, lost: 0};
    if (t.type === 'return') g.good += q; else if (t.type === 'damage') g.dmg += q; else g.lost += q;
    t.reference = cur.return_id; t.reason = RET_REASON[t.type]; t.note = n;
  });
  loans.forEach(l => {
    let g = +l.qty_good || 0, d = +l.qty_damaged || 0, x = +l.qty_lost || 0;
    if (l.returned_at && g + d + x === 0) { if (l.return_condition === 'Damaged') d = +l.qty; else if (l.return_condition === 'Lost') x = +l.qty; else g = +l.qty; }
    const h = got[l.loan_id] || {good: 0, dmg: 0, lost: 0}, dg = r2(g - h.good), dd = r2(d - h.dmg), dl = r2(x - h.lost);
    if (dg > 0 || dd > 0 || dl > 0) RET.push({return_id: nid(), loan_id: l.loan_id, ts: l.returned_at || l.issued_at, qty_good: Math.max(0, dg), qty_damaged: Math.max(0, dd), qty_lost: Math.max(0, dl),
      location_id: l.location_id, user_id: l.returned_by || l.issued_by, note: 'Carried over from the old loan totals (v3.7 tidy-up)'});
  });
  RET.forEach(r => { delete r._ord; delete r._n; });
  const Lnew = loans.map(l => ({loan_id: l.loan_id, item_id: l.item_id, location_id: l.location_id, qty: l.qty, borrower_id: l.borrower_id, project_id: l.project_id,
    issued_at: l.issued_at, due_at: l.due_at, returned_at: l.returned_at, issued_by: l.issued_by, remarks: l.remarks}));
  // 3. ledger: the reason and the typed note in their own columns
  const known = ADJ_REASONS.concat(['Issued to project site', 'Issued to personnel']);
  txns.forEach(t => { if (t.note != null && t.note !== '' ) return; if (tail[t.type] && String(t.reference).indexOf('RET-') === 0) return;
    const r = String(t.reason || ''); let base = r, note = '';
    const m = r.match(/^(Reversal of TXN-\d+) — ([\s\S]*)$/);
    if (m) { base = m[1]; note = m[2]; }
    else for (const k of known) if (r.indexOf(k + ' — ') === 0) { base = k; note = r.slice(k.length + 3); break; }
    if (/ · approved/.test(note)) note = note.replace(/ · approved — /, ' · approved: ').replace(/^ · /, '');
    t.reason = base; t.note = note; });
  // 4. price log: supplier code instead of a copied name; item code and % are worked out
  const supByName = {}; sups.forEach(x => supByName[String(x.name).trim().toLowerCase()] = x.supplier_id);
  let sn = 0; sups.forEach(x => { const k = parseInt(String(x.supplier_id).slice(4), 10); if (k > sn) sn = k; });
  const P = prices.map(r => { let sid = r.supplier_id || '';
    const nmv = String(r.supplier || '').trim();
    if (!sid && nmv) { sid = supByName[nmv.toLowerCase()]; if (!sid) { sid = 'SUP-' + String(++sn).padStart(3, '0'); sups.push({supplier_id: sid, name: nmv}); supByName[nmv.toLowerCase()] = sid; } }
    return {change_id: r.change_id, ts: r.ts, item_id: r.item_id, old_cost: r.old_cost, new_cost: r.new_cost, reason: r.reason, user_id: r.user_id, effective_date: r.effective_date, supplier_id: sid}; });
  // 5. approvals: unit price instead of a worked-out value
  const A = aprs.map(a => { const o = Object.assign({}, a); if (o.unit_cost == null || o.unit_cost === '') o.unit_cost = +a.qty ? Math.round(+a.value / +a.qty * 10000) / 10000 : 0; delete o.value; return o; });
  writeTab_(ss, 'Borrowers', B); writeTab_(ss, 'Loans', Lnew); writeTab_(ss, 'LoanReturns', RET); writeTab_(ss, 'Transactions', txns);
  writeTab_(ss, 'PriceHistory', P); writeTab_(ss, 'Approvals', A); writeTab_(ss, 'Suppliers', sups);
  _cache = {}; begin_();
  const counts = {borrowers: B.length, loans: Lnew.length, returns: RET.length, ledger: txns.length, prices: P.length, approvals: A.length};
  append_('AuditLog', {audit_id: nextId_('AuditLog', 'audit_id', 'AUD', 5), ts: new Date(), user_id: 'SYSTEM', action: 'DB_UPGRADED', target: 'Database',
    detail: 'v3.7 tidy-up (' + iss.join(', ') + ') · backup: ' + backup + ' · ' + JSON.stringify(counts)});
  return {backup, counts, tabs: iss};
}

/* ================= price history ================= */
function priceRow_(u, it, oldCost, newCost, reason, when, eff) {
  const ts = when || new Date();
  return append_('PriceHistory', {change_id: nextId_('PriceHistory', 'change_id', 'PRC', 5), ts, item_id: it.item_id,
    old_cost: oldCost === '' || oldCost == null ? '' : +oldCost, new_cost: +newCost, reason, user_id: u ? u.user_id : 'SYSTEM',
    effective_date: eff ? new Date(eff + 'T00:00:00+08:00') : ts, supplier_id: it.supplier_id || ''});
}
// Same rules for every price change: who, why, how big, and from when. Returns the reason text and effective date.
function priceCheck_(u, it, oldCost, cost, p) {
  if (!can_(u, 'item.price')) throw new Error('Only an Administrator or Warehouse Manager can change a price. Everything else can be saved if you put the price back to ' + oldCost + '.');
  if (!String(p.priceReason || '').trim()) throw new Error('Choose a reason for the price change.');
  if (p.priceReason === 'Other' && !String(p.priceNote || '').trim()) throw new Error('Type the reason for the price change.');
  const pct = oldCost > 0 ? Math.abs((cost - oldCost) / oldCost * 100) : 0;
  if (pct > PRICE_JUMP_PCT && !p.bigOk) throw new Error('The price changes by ' + Math.round(pct) + '%. Confirm the new price in the app before saving.');
  let eff = String(p.priceEffective || '').trim() || today_();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(eff)) throw new Error('Effective date must look like 2026-11-04.');
  if (eff > today_()) throw new Error('The effective date cannot be in the future. Change the price on the day it starts.');
  const prev = read_('PriceHistory').filter(r => r.item_id === it.item_id).map(r => dStr_(r.effective_date)).sort().pop();
  if (prev && eff < prev) throw new Error('The effective date cannot be earlier than the last price change for this item (' + prev + ').');
  return {reason: String(p.priceReason).trim() + (p.priceNote ? ' — ' + String(p.priceNote).trim() : ''), eff};
}
// Every item gets one "starting price" row, so later changes always have something to compare with.
function ensurePriceBaseline_() {
  const has = {}; read_('PriceHistory').forEach(r => has[r.item_id] = 1);
  const todo = read_('Items').filter(it => !has[it.item_id]); if (!todo.length) return 0;
  const first = parseInt(nextId_('PriceHistory', 'change_id', 'PRC', 5).slice(4), 10), now = new Date();
  appendMany_('PriceHistory', todo.map((it, k) => ({change_id: 'PRC-' + String(first + k).padStart(5, '0'), ts: now, item_id: it.item_id,
    old_cost: '', new_cost: +it.unit_cost || 0, reason: 'Starting price (price tracking began)', user_id: 'SYSTEM', effective_date: now, supplier_id: it.supplier_id || ''})));
  return todo.length;
}
// Demo only: a few believable past price changes so the log is not empty on a fresh demo.
function seedPriceDemo_() {
  const items = read_('Items'), pick = ['TLE-001', 'MAT-001', 'FRM-011', 'TLE-021'], now = Date.now(), day = 864e5;
  const why = ['Supplier price increase', 'New quotation / canvass', 'Supplier price increase', 'Supplier price decrease'];
  pick.forEach((code, k) => { const it = items.find(i => i.code === code); if (!it) return;
    const cur = +it.unit_cost, was = Math.round(cur / (k === 3 ? 0.92 : 1.08));
    priceRow_(null, it, '', was, 'Starting price (price tracking began)', new Date(now - 60 * day));
    priceRow_(null, it, was, cur, why[k], new Date(now - (20 - k * 4) * day)); });
}

const hash_ = (salt, pin) => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + pin)
  .map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
function setPin_(u, pin, isDefault) {
  if (!/^\d{4,8}$/.test(String(pin))) throw new Error('PIN must be 4 to 8 digits.');
  const salt = 'S' + Utilities.getUuid().slice(0, 8);   // leading letter: the Sheet can never mistake a salt for a number
  update_('Users', u, {salt, pin_hash: hash_(salt, String(pin)), pin_is_default: !!isDefault});
}
function seedUsers_() {
  SEED_USERS.forEach(x => {
    const u = append_('Users', {user_id: x[0], name: x[1], role: x[2], active: true, pin_is_default: true, last_login: '', salt: '', pin_hash: ''});
    setPin_(u, '1234', true);
  });
}

/* ================= auth ================= */
const can_ = (u, p) => { const l = PERMS[u.role] || []; return l.indexOf('*') > -1 || l.indexOf(p) > -1; };
function api_users() {   // pre-login: names only
  begin_();
  return read_('Users').filter(u => isTrue_(u.active)).map(u => ({user_id: u.user_id, name: u.name, role: u.role}));
}
function api_login(userId, pin) {
  const cache = CacheService.getScriptCache(), fk = 'f:' + userId, fails = +(cache.get(fk) || 0);
  if (fails >= MAX_FAILS) throw new Error('Too many failed attempts. Try again in 10 minutes.');
  return withLock_(() => { begin_();   // everything inside the lock, so the tabs are read once per sign-in
    const u = read_('Users').find(x => x.user_id === userId && isTrue_(x.active));
    if (!u || hash_(u.salt, String(pin)) !== u.pin_hash) {
      cache.put(fk, String(fails + 1), LOCK_SECS);
      if (u) { audit_(u, 'LOGIN_FAILED', u.name, 'Wrong PIN (attempt ' + (fails + 1) + ')'); flush_(); }   // keep the audit line even though we stop here
      throw new Error('Invalid user or PIN.');
    }
    cache.remove(fk);
    const token = Utilities.getUuid();
    cache.put('s:' + token, u.user_id, SESSION_SECS);
    update_('Users', u, {last_login: new Date()}); audit_(u, 'LOGIN', u.name, 'Signed in');
    return {token, boot: boot_(u, true)}; });   // true = a recent snapshot is good enough for signing in
}
function auth_(token) {
  const uid = CacheService.getScriptCache().get('s:' + token);
  const u = uid && read_('Users').find(x => x.user_id === uid);
  if (!u || !isTrue_(u.active)) throw new Error('SESSION_EXPIRED');
  return u;
}
function api_logout(token) { CacheService.getScriptCache().remove('s:' + token); return true; }
function api_boot(token) { begin_(); schemaGuard_(); return boot_(auth_(token)); }   // Refresh always reads the tabs afresh
function api_changePin(token, oldPin, newPin) {
  return withLock_(() => { begin_(); schemaGuard_(); const u = auth_(token);
    if (hash_(u.salt, String(oldPin)) !== u.pin_hash) throw new Error('Current PIN is incorrect.');
    if (String(newPin) === String(oldPin)) throw new Error('New PIN must differ from the current PIN.');
    if (/^(\d)\1+$/.test(String(newPin)) || ['1234','4321','0123','12345','123456'].indexOf(String(newPin)) > -1) throw new Error('PIN is too easy to guess.');
    setPin_(u, newPin, false); audit_(u, 'PIN_CHANGED', u.name, 'PIN updated');
    return {data: boot_(u), msg: 'PIN changed.'}; });
}
function api_do(token, action, p) {
  p = p || {};
  // v4.5 double-entry guard: every submission carries a one-time key. If the same key arrives again (double tap, a retry on a weak
  // signal), it is refused instead of being recorded twice. The key is kept 30 minutes.
  const nk = p._nonce ? 'nonce:' + String(p._nonce).slice(0, 60) : '', cache = CacheService.getScriptCache(); let mine = false;
  delete p._nonce;
  try {
    return withLock_(() => { begin_(); schemaGuard_(); const u = auth_(token);   // one read of the tabs per request, inside the lock
      if (nk && cache.get(nk)) throw new Error('Already saved: this entry was recorded a moment ago (double tap or slow signal), so it was not recorded twice. Pull down or refresh to see it.');
      const out = run_(u, action, p);
      if (/^(system|user|data|item|import|writeoff)\./.test(action)) { try { cache.remove(HEALTH_KEY); } catch (e) {} }   // these change the health picture; plain stock moves don't
      if (nk) { cache.put(nk, '1', 1800); mine = true; }
      return {data: boot_(u), msg: out.msg || '', warnings: out.warnings || [], extra: out.extra || {}}; });
  } catch (e) { if (mine) { try { cache.remove(nk); } catch (x) {} } throw e; }   // the write failed, so the same submission may be tried again
}

/* ================= ledger helpers ================= */
function audit_(u, action, target, detail) {
  append_('AuditLog', {audit_id: nextId_('AuditLog', 'audit_id', 'AUD', 5), ts: new Date(), user_id: u.user_id, action, target, detail});
}
function ledger_(u, o) {
  return append_('Transactions', {txn_id: nextId_('Transactions', 'txn_id', 'TXN', 5), ts: new Date(), type: o.type, item_id: o.item, location_id: o.loc,
    qty_delta: o.delta, project_id: o.project || '', party: o.party || '', user_id: u.user_id, reference: o.ref || '', reason: o.reason || '', note: o.note || '',
    unit_cost: o.cost != null && o.cost !== '' ? +o.cost : (+((read_('Items').find(i => i.item_id === o.item) || {}).unit_cost) || 0),   // price at this moment, kept forever
    reverses: o.reverses || ''});
}
function onHand_(itemId) { return read_('StockBalances').filter(x => x.item_id === itemId).reduce((n, x) => n + (+x.qty || 0), 0); }   // units at all locations
function move_(itemId, locId, delta) {
  const r = read_('StockBalances').find(x => x.item_id === itemId && x.location_id === locId);
  const cur = r ? +r.qty : 0, nx = r2(cur + delta);
  if (nx < 0) throw new Error('Insufficient stock: only ' + cur + ' on hand at ' + locId + '.');
  if (r) update_('StockBalances', r, {qty: nx}); else append_('StockBalances', {item_id: itemId, location_id: locId, qty: nx});
  return nx;
}
const total_ = id => r2(read_('StockBalances').filter(b => b.item_id === id).reduce((a, b) => a + (+b.qty), 0));
// Does this unit allow decimals? A blank setting falls back to the built-in list.
function unitDec_(uom) {
  const u = read_('Units').find(x => x.uom === uom);
  if (u && u.decimals !== '' && u.decimals != null) return isTrue_(u.decimals);
  return DECIMAL_UNITS.indexOf(uom) > -1;
}
// A quantity checked against its unit: decimals (max 2) for measured units, whole numbers for counted ones.
function qty_(v, label, uom, positive) {
  const n = Number(v);
  if (v === '' || v == null || !isFinite(n) || n < 0) throw new Error(label + ' must be a number of 0 or more.');
  if (positive && n <= 0) throw new Error(label + ' must be more than 0.');
  if (unitDec_(uom)) { if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) throw new Error(label + ': use at most 2 decimals (' + uom + ').'); return r2(n); }
  if (Math.floor(n) !== n) throw new Error(label + ' must be a whole number for ' + uom + '. Only measured units such as m³, m, kg, L and tons allow decimals.');
  return n;
}
const locOpen_ = l => String(l.status || 'active') !== 'closed';
const normName_ = s => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
function writeOffLimit_() { const v = PropertiesService.getScriptProperties().getProperty('WRITE_OFF_LIMIT'); return v === null || v === '' ? WRITE_OFF_DEFAULT : +v; }
// Reset to demo data is only safe while the database still holds demo data.
function liveLock_() {
  if (PropertiesService.getScriptProperties().getProperty('LIVE_MODE') === '1') return {locked: true, why: 'The Administrator marked this database as live.'};
  const demo = {}; (typeof SEED_ITEMS !== 'undefined' ? SEED_ITEMS : []).forEach(x => demo[x[0]] = 1);
  const real = read_('Items').filter(i => !demo[i.code]);
  if (real.length) return {locked: true, why: real.length + ' item(s) that are not demo data exist (for example ' + real.slice(0, 3).map(i => i.code).join(', ') + ').'};
  return {locked: false, why: ''};
}
// Full copy of the database Sheet in the owner's Drive.
function backup_(u, label) {
  flush_();   // the copy must include what this request has saved so far
  const stamp = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HHmm'), copy = ss_().copy('RR Encabo WMS Backup ' + stamp + (label ? ' (' + label + ')' : ''));
  const props = PropertiesService.getScriptProperties();
  props.setProperty('LAST_BACKUP', String(Date.now())); props.setProperty('LAST_BACKUP_NAME', copy.getName());
  if (u) audit_(u, 'BACKUP', copy.getName(), 'Full copy of the database saved to the owner\'s Google Drive' + (label ? ' · ' + label : ''));
  return copy.getName();
}
const supplierName_ = it => { const s0 = read_('Suppliers').find(x => x.supplier_id === it.supplier_id); return s0 ? s0.name : ''; };
const today_ = () => Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
const ref_ = p => p + '-' + Math.floor(10000 + Math.random() * 89999);
function lookupOrCreate_(table, idCol, prefix, pad, name, label) {
  name = String(name || '').trim(); if (!name) throw new Error(label + ' is required.');
  const f = read_(table).find(x => String(x.name).toLowerCase() === name.toLowerCase());
  return f ? f[idCol] : append_(table, {[idCol]: nextId_(table, idCol, prefix, pad), name})[idCol];
}
const sv_ = v => v instanceof Date ? String(v.getTime()) : String(v == null ? '' : v);
// How much of a loan has come back so far (good / damaged / lost). Loans closed before v3.1 have no split,
// so the whole quantity is counted under the condition that was recorded.
// v3.7: what came back on a loan = the sum of its LoanReturns rows (one row per return).
function retTotals_() {
  const rows = read_('LoanReturns');
  if (_cache.__ret && _cache.__ret.n === rows.length && _cache.__ret.src === rows) return _cache.__ret.map;
  const map = {};
  rows.forEach(r => { const t = map[r.loan_id] = map[r.loan_id] || {good: 0, dmg: 0, lost: 0, last: null};
    t.good += +r.qty_good || 0; t.dmg += +r.qty_damaged || 0; t.lost += +r.qty_lost || 0; if (!t.last || ms_(r.ts) >= ms_(t.last.ts)) t.last = r; });
  _cache.__ret = {n: rows.length, src: rows, map}; return map;
}
function loanDone_(l) {
  const t = retTotals_()[l.loan_id] || {good: 0, dmg: 0, lost: 0, last: null};
  return {good: r2(t.good), dmg: r2(t.dmg), lost: r2(t.lost), sum: r2(t.good + t.dmg + t.lost), last: t.last};
}

/* ================= actions ================= */
function run_(u, a, p) {
  const W = [];
  const need = perm => { if (!can_(u, perm)) throw new Error(u.role + ' is not permitted to do this (' + perm + ').'); };
  const num = (v, l, min) => { const n = Number(v); if (v === '' || v == null || !isFinite(n) || n < (min || 0)) throw new Error(l + ' must be a number ≥ ' + (min || 0) + '.'); return n; };
  const int = (v, l, min) => { const n = num(v, l, min); if (Math.floor(n) !== n) throw new Error(l + ' must be a whole number.'); return n; };
  const blank0 = v => (v === '' || v == null) ? 0 : v;
  const item = id => { const x = read_('Items').find(i => i.item_id === id); if (!x) throw new Error('Item not found.'); return x; };
  const loc = id => { const x = read_('Locations').find(l => l.location_id === id); if (!x) throw new Error('Location not found.'); return x; };
  const MY = mySites_(u);   // v4.5: users tied to sites can only record movements at their own site(s)
  const openLoc = (id, anyUser) => { const x = loc(id); if (!locOpen_(x)) throw new Error(x.location_id + ' · ' + x.name + ' is closed. Reopen it first, or choose another location.');
    if (!anyUser && MY.length && MY.indexOf(x.location_id) < 0) throw new Error('You are assigned to ' + MY.join(', ') + '. You can only record movements there, not at ' + x.location_id + ' · ' + x.name + '. Ask the Administrator if this is wrong.');
    return x; };
  const touch = it => update_('Items', it, {updated_at: new Date()});
  const lowWarn = it => { const t = total_(it.item_id); if (t <= +it.min_level) W.push(it.code + ' is now at ' + t + ' ' + it.uom + ' — at or below its minimum (' + it.min_level + ').'); else if (t <= +it.reorder_level) W.push(it.code + ' is now at ' + t + ' ' + it.uom + ' — below reorder level (' + it.reorder_level + ').'); };

  switch (a) {
  case 'item.save': {
    need(p.id ? 'item.edit' : 'item.create');
    const name = String(p.name || '').trim();
    if (!name) throw new Error('Item name is required.');
    // v3.8: a new item gets its code automatically (next number for its type). Editing keeps the typed code.
    const code = !p.id && !String(p.code || '').trim() ? nextCode_(catOfSub_(p.subId)) : String(p.code || '').trim();
    if (!code) throw new Error('Item code is required.');
    if (read_('Items').some(x => x.code === code && x.item_id !== p.id)) throw new Error('Item code ' + code + ' already exists.');
    if (!read_('Subcategories').some(x => x.subcategory_id === p.subId)) throw new Error('Choose a category.');
    if (!read_('Disciplines').some(x => x.discipline_id === p.discId)) throw new Error('Choose a discipline.');
    if (!read_('Units').some(x => x.uom === p.uom)) throw new Error('Choose a unit of measure.');
    if (p.purchase && !/^\d{4}-\d{2}-\d{2}$/.test(p.purchase)) throw new Error('Purchase date must look like 2026-10-27.');
    const min = qty_(p.min, 'Minimum level', p.uom), re = qty_(p.reorder, 'Reorder level', p.uom), cost = num(p.cost, 'Unit cost');
    if (re < min) throw new Error('Reorder level must be ≥ minimum level.');
    const rec = {code, name, description: p.desc || '', subcategory_id: p.subId, discipline_id: p.discId,
      supplier_id: lookupOrCreate_('Suppliers', 'supplier_id', 'SUP', 3, p.supplierName, 'Supplier'), uom: p.uom,
      min_level: min, reorder_level: re, unit_cost: cost, purchase_date: p.purchase ? new Date(p.purchase + 'T00:00:00+08:00') : '', remarks: p.remarks || ''};
    if (p.id) {
      const it = item(p.id), oldCost = +it.unit_cost || 0, priceChanged = cost !== oldCost;
      let reason = '', eff = '';
      if (priceChanged) { const pc = priceCheck_(u, it, oldCost, cost, p); reason = pc.reason; eff = pc.eff; }
      if (p.uom !== it.uom && !unitDec_(p.uom) && read_('StockBalances').some(b => b.item_id === it.item_id && Math.floor(+b.qty) !== +b.qty))
        throw new Error('This item holds part-units (decimals), so its unit cannot change to ' + p.uom + ', which only allows whole numbers.');
      const same = k => k === 'purchase_date' ? dStr_(rec[k]) === dStr_(it[k]) : sv_(rec[k]) === sv_(it[k]);
      const ch = Object.keys(rec).filter(k => !same(k));
      update_('Items', it, Object.assign(rec, {updated_at: new Date()}));
      if (priceChanged) priceRow_(u, it, oldCost, cost, reason, null, eff);
      audit_(u, priceChanged ? 'PRICE_CHANGED' : 'ITEM_EDITED', code + ' · ' + name,
        (ch.length ? 'Changed: ' + ch.join(', ') : 'No field changes') + (priceChanged ? ' · price ' + oldCost + ' → ' + cost + ' (' + reason + ') effective ' + eff : ''));
      return {msg: name + ' updated (' + ch.length + ' field(s))' + (priceChanged ? ' · price change logged' : '') + '.', warnings: W};
    }
    if (p.initQty !== '' && p.initQty != null && +p.initQty > 0) { qty_(p.initQty, 'Opening quantity', p.uom); openLoc(p.initLoc); }
    const id = nextId_('Items', 'item_id', 'IT', 4);
    const nw = append_('Items', Object.assign(rec, {item_id: id, status: 'active', created_at: new Date(), updated_at: new Date()}));
    priceRow_(u, nw, '', cost, 'Initial price when the item was added', null);
    const q = p.initQty === '' || p.initQty == null ? 0 : qty_(p.initQty, 'Opening quantity', p.uom);
    if (q > 0) { const l = openLoc(p.initLoc); move_(id, l.location_id, q);
      ledger_(u, {type: 'in', item: id, loc: l.location_id, delta: q, project: l.project_id, party: 'Opening stock', ref: ref_('OPN'), reason: 'Opening stock on item creation'}); }
    audit_(u, 'ITEM_CREATED', code + ' · ' + name, 'New line item · opening ' + q + ' ' + p.uom);
    return {msg: code + ' · ' + name + ' added to the register.', warnings: W, extra: {itemId: id, code}};
  }
  case 'item.archive': {
    need('item.archive'); const it = item(p.id), arch = !!p.archive;
    if (arch) {
      if (read_('Loans').some(l => l.item_id === it.item_id && !l.returned_at)) throw new Error('Cannot archive: this item still has unreturned issuances.');
      const t = total_(it.item_id); if (t > 0) W.push('Archived item still holds ' + t + ' ' + it.uom + '. It is hidden from alerts but still counts in valuation reports.');
    }
    update_('Items', it, {status: arch ? 'archived' : 'active', updated_at: new Date()});
    audit_(u, arch ? 'ITEM_ARCHIVED' : 'ITEM_RESTORED', it.code + ' · ' + it.name, arch ? 'Removed from active register' : 'Returned to active register');
    return {msg: it.name + (arch ? ' archived.' : ' restored.'), warnings: W};
  }
  case 'item.delete': {
    need('item.delete'); const it = item(p.id);
    if (read_('Transactions').some(t => t.item_id === it.item_id) || read_('Loans').some(l => l.item_id === it.item_id))
      throw new Error('Cannot delete: this item has ledger/issuance history. Archive it instead.');
    read_('StockBalances').filter(b => b.item_id === it.item_id).forEach(b => { if (+b.qty > 0) throw new Error('Cannot delete: item still holds stock.'); });
    read_('StockBalances').filter(b => b.item_id === it.item_id).sort((x, y) => y._row - x._row).forEach(b => remove_('StockBalances', b));
    remove_('Items', it);
    { const ph = photoSheet_(false), pr = ph ? photoRow_(ph, it.item_id) : 0; if (pr) ph.deleteRow(pr); }
    audit_(u, 'ITEM_DELETED', it.code + ' · ' + it.name, 'Record removed (no history existed)');
    return {msg: it.name + ' deleted.'};
  }
  case 'stock.adjust': {
    const it = item(p.itemId), l = openLoc(p.locId), out = p.dir === 'out';
    if (!can_(u, 'stock.adjust')) {   // Project Engineer: materials used at a project site only
      if (!can_(u, 'stock.useSite')) need('stock.adjust');
      if (!out || l.type !== 'site' || p.reason !== SITE_USE_REASON) throw new Error('Project Engineers can only record materials used (deduct, reason "' + SITE_USE_REASON + '") at project site locations.');
    }
    if (it.status !== 'active') throw new Error('Item is archived. Restore it first.');
    if (ADJ_REASONS.indexOf(p.reason) < 0) throw new Error('Choose a reason.');
    if (out && IN_ONLY_REASONS.indexOf(p.reason) > -1) throw new Error('"' + p.reason + '" adds stock. Choose Add stock, or pick a deduction reason.');
    if (!out && OUT_ONLY_REASONS.indexOf(p.reason) > -1) throw new Error('"' + p.reason + '" takes stock out. Choose Deduct stock, or pick another reason.');
    const q = qty_(p.qty, 'Quantity', it.uom, true), d = out ? -q : q;
    const recv = String(p.receivedBy || '').trim().slice(0, 120);
    let project = l.project_id || '';
    if (out && p.reason === SITE_USE_REASON) {
      if (!p.projectId) throw new Error('Choose the project these materials were used for.');
      if (!read_('Projects').some(x => x.project_id === p.projectId)) throw new Error('Unknown project.');
      project = p.projectId;
    }
    // Big write-offs wait for a second person
    const value = r2(q * (+it.unit_cost || 0)), limit = writeOffLimit_();
    if (out && WRITE_OFF_REASONS.indexOf(p.reason) > -1 && value > limit) {
      const have = +((read_('StockBalances').find(b => b.item_id === it.item_id && b.location_id === l.location_id) || {}).qty || 0);
      if (q > have) throw new Error('Insufficient stock: only ' + have + ' on hand at ' + l.location_id + '.');
      const aid = nextId_('Approvals', 'approval_id', 'APR', 4);
      append_('Approvals', {approval_id: aid, ts: new Date(), user_id: u.user_id, item_id: it.item_id, location_id: l.location_id, qty: q, reason: p.reason,
        note: p.note || '', unit_cost: +it.unit_cost || 0, status: 'pending', decided_by: '', decided_at: '', decision_note: '', txn_id: '', project_id: project});
      audit_(u, 'WRITEOFF_REQUESTED', it.code + ' · ' + it.name, '−' + q + ' ' + it.uom + ' at ' + l.location_id + ' · ' + p.reason + ' · value ' + value + ' > limit ' + limit + ' · ' + aid);
      return {msg: 'Sent for approval (' + aid + '): this write-off is worth ' + value.toLocaleString() + ' pesos, above the ' + limit.toLocaleString() + ' limit. Stock does not change until a Warehouse Manager or Administrator approves it.', warnings: W, extra: {approvalId: aid}};
    }
    // Delivery at a new price: same price rules as editing the item. The item's unit cost is the WEIGHTED AVERAGE of
    // what the units on hand actually cost (e.g. 10 pcs that cost ₱10 + 10 pcs that cost ₱12 → 20 pcs worth ₱22, ₱1.10 each),
    // so the inventory value never jumps just because the latest delivery was dearer. The delivery price itself is kept in
    // the ledger line and the price log.
    let cost = null;
    if (!out && p.reason === 'Purchase / Delivery' && p.newCost !== '' && p.newCost != null) {
      const nc = num(p.newCost, 'Unit price'), oc = +it.unit_cost || 0;
      if (nc !== oc) { const pc = priceCheck_(u, it, oc, nc, p);
        const held = onHand_(it.item_id), avg = held > 0 ? Math.round((held * oc + q * nc) / (held + q) * 10000) / 10000 : nc;
        update_('Items', it, {unit_cost: avg}); priceRow_(u, it, oc, nc, pc.reason + ' (delivery of ' + q + ' ' + it.uom + ' @ ' + nc + '; average cost now ' + avg + ')', null, pc.eff);
        audit_(u, 'PRICE_CHANGED', it.code + ' · ' + it.name, 'bought ' + q + ' ' + it.uom + ' @ ' + nc + ' (was ' + oc + ') on delivery (' + pc.reason + ') effective ' + pc.eff + ' · average cost ' + oc + ' → ' + avg); cost = nc; }
    }
    move_(it.item_id, l.location_id, d);
    ledger_(u, {type: d > 0 ? 'in' : 'out', item: it.item_id, loc: l.location_id, delta: d, project,
      party: d > 0 ? 'Supplier / count' : (p.reason === SITE_USE_REASON ? (recv || 'Used on site') : 'Adjustment'), ref: ref_('ADJ'), reason: p.reason, note: p.note || '', cost});
    touch(it); lowWarn(it);
    audit_(u, 'STOCK_ADJUSTED', it.code + ' · ' + it.name, (d > 0 ? '+' : '−') + q + ' ' + it.uom + ' at ' + l.location_id + ' · ' + p.reason + (project ? ' · ' + project : '') + (out && recv ? ' · received by ' + recv : ''));
    return {msg: it.name + ': ' + (d > 0 ? '+' : '−') + q + ' ' + it.uom + ' at ' + l.name + (cost != null ? ' · new price logged' : '') + '.', warnings: W};
  }
  case 'writeoff.decide': {
    need('approve.writeoff'); const A = read_('Approvals').find(x => x.approval_id === p.approvalId);
    if (!A) throw new Error('Approval request not found.'); if (A.status !== 'pending') throw new Error('This request was already ' + A.status + '.');
    if (A.user_id === u.user_id) throw new Error('You cannot approve or reject your own request. Another Warehouse Manager or Administrator must decide.');
    const it = item(A.item_id), note = String(p.note || '').trim();
    if (p.decision === 'reject') {
      if (!note) throw new Error('Give a reason for rejecting.');
      update_('Approvals', A, {status: 'rejected', decided_by: u.user_id, decided_at: new Date(), decision_note: note});
      audit_(u, 'WRITEOFF_REJECTED', it.code + ' · ' + it.name, A.approval_id + ' · ' + note);
      return {msg: 'Write-off ' + A.approval_id + ' rejected. Stock is unchanged.'};
    }
    if (p.decision !== 'approve') throw new Error('Choose approve or reject.');
    const l = openLoc(A.location_id, true);
    move_(it.item_id, l.location_id, -(+A.qty));
    const t = ledger_(u, {type: 'out', item: it.item_id, loc: l.location_id, delta: -(+A.qty), project: A.project_id || l.project_id, party: 'Write-off (approved)', ref: A.approval_id,
      reason: A.reason, note: [A.note, 'approved' + (note ? ': ' + note : '')].filter(Boolean).join(' · ')});
    update_('Approvals', A, {status: 'approved', decided_by: u.user_id, decided_at: new Date(), decision_note: note, txn_id: t.txn_id});
    touch(it); lowWarn(it);
    audit_(u, 'WRITEOFF_APPROVED', it.code + ' · ' + it.name, A.approval_id + ' · −' + A.qty + ' ' + it.uom + ' at ' + l.location_id + ' · ' + t.txn_id);
    return {msg: 'Write-off approved: −' + A.qty + ' ' + it.uom + ' of ' + it.name + ' at ' + l.name + '.', warnings: W};
  }
  case 'writeoff.cancel': {
    const A = read_('Approvals').find(x => x.approval_id === p.approvalId);
    if (!A) throw new Error('Approval request not found.'); if (A.status !== 'pending') throw new Error('This request was already ' + A.status + '.');
    if (A.user_id !== u.user_id && !can_(u, 'approve.writeoff')) throw new Error('Only the person who asked, or an approver, can cancel this request.');
    update_('Approvals', A, {status: 'cancelled', decided_by: u.user_id, decided_at: new Date(), decision_note: String(p.note || '')});
    audit_(u, 'WRITEOFF_CANCELLED', A.approval_id, 'Request withdrawn');
    return {msg: 'Request ' + A.approval_id + ' cancelled.'};
  }
  case 'txn.reverse': {
    need('txn.reverse'); const all = read_('Transactions'), t0 = all.find(x => x.txn_id === p.txnId), why = String(p.reason || '').trim();
    if (!t0) throw new Error('Ledger entry not found.');
    if (!why) throw new Error('Give the reason for reversing this entry.');
    if (t0.reverses) throw new Error('This entry is itself a reversal. To correct it, record a new adjustment instead.');
    if (all.some(x => x.reverses === t0.txn_id)) throw new Error(t0.txn_id + ' has already been reversed.');
    if (['borrow', 'return', 'damage', 'loss'].indexOf(t0.type) > -1) throw new Error('Issuance entries are tied to a loan. Use Return items, Extend due date or Change borrower instead.');
    const legs = t0.type === 'transfer' ? all.filter(x => x.type === 'transfer' && x.reference === t0.reference && !x.reverses) : [t0];
    if (legs.some(x => all.some(y => y.reverses === x.txn_id))) throw new Error('Part of this transfer has already been reversed.');
    legs.forEach(x => openLoc(x.location_id, true));
    // stock check first, so nothing is half-done
    const sim = {}; legs.forEach(x => { const k = x.item_id + '|' + x.location_id; const b = read_('StockBalances').find(z => z.item_id === x.item_id && z.location_id === x.location_id);
      sim[k] = r2((k in sim ? sim[k] : (b ? +b.qty : 0)) - (+x.qty_delta)); if (sim[k] < 0) throw new Error('Cannot reverse: ' + x.location_id + ' does not have enough stock left to undo this entry.'); });
    const ids = legs.map(x => { move_(x.item_id, x.location_id, -(+x.qty_delta));
      return ledger_(u, {type: x.type, item: x.item_id, loc: x.location_id, delta: -(+x.qty_delta), project: x.project_id, party: x.party, ref: x.txn_id,
        reason: 'Reversal of ' + x.txn_id, note: why, cost: x.unit_cost, reverses: x.txn_id}).txn_id; });
    const it = item(t0.item_id); touch(it);
    audit_(u, 'TXN_REVERSED', it.code + ' · ' + it.name, legs.map(x => x.txn_id).join(', ') + ' reversed by ' + ids.join(', ') + ' · ' + why);
    return {msg: 'Reversed ' + legs.map(x => x.txn_id).join(' + ') + '. New entr' + (ids.length > 1 ? 'ies ' : 'y ') + ids.join(', ') + ' cancel' + (ids.length > 1 ? '' : 's') + ' it; the original stays in the ledger.', warnings: W};
  }
  case 'txn.edit': {   // v4.5: the Administrator corrects a wrong entry in place. Stock is fixed to match, and the change is kept on record.
    need('txn.edit'); const all = read_('Transactions'), t0 = all.find(x => x.txn_id === p.txnId), why = String(p.why || '').trim();
    if (!t0) throw new Error('Ledger entry not found.');
    if (!why) throw new Error('Say why this entry is being corrected.');
    if (t0.reverses || all.some(x => x.reverses === t0.txn_id)) throw new Error('This entry is part of a reversal, so it cannot be edited. Record a new entry instead.');
    if (['in', 'out', 'transfer'].indexOf(t0.type) < 0) throw new Error('Only stock-in, stock-out and transfer entries can be edited. Issuance entries belong to a loan: use Return items, Extend due date or Change borrower.');
    const isT = t0.type === 'transfer', legs = isT ? all.filter(x => x.type === 'transfer' && x.reference === t0.reference && !x.reverses) : [t0];
    const it0 = item(t0.item_id), it1 = item(p.itemId || t0.item_id);
    if (it1.item_id !== it0.item_id && it1.status !== 'active') throw new Error(it1.code + ' is archived. Restore it first.');
    const q = qty_(p.qty, 'Quantity', it1.uom, true), l1 = isT ? null : openLoc(p.locId || t0.location_id, true);
    const out = !isT && +t0.qty_delta < 0, rsn = isT ? t0.reason : String(p.reason || t0.reason || '');
    if (!isT && rsn !== t0.reason) {
      if (ADJ_REASONS.indexOf(rsn) < 0) throw new Error('Choose a reason from the list.');
      if (out && IN_ONLY_REASONS.indexOf(rsn) > -1) throw new Error('"' + rsn + '" only fits stock coming in.');
      if (!out && OUT_ONLY_REASONS.indexOf(rsn) > -1) throw new Error('"' + rsn + '" only fits stock going out.');
    }
    const proj = isT ? t0.project_id : String(p.projectId != null ? p.projectId : t0.project_id || '');
    if (proj && !read_('Projects').some(x => x.project_id === proj)) throw new Error('Unknown project.');
    const plan = legs.map(x => ({x, item: it1.item_id, loc: isT ? x.location_id : l1.location_id, delta: (+x.qty_delta < 0 ? -1 : 1) * q}));
    const net = {}; plan.forEach(o => { const a = o.x.item_id + '|' + o.x.location_id, b = o.item + '|' + o.loc; net[a] = r2((net[a] || 0) - (+o.x.qty_delta)); net[b] = r2((net[b] || 0) + o.delta); });
    Object.keys(net).forEach(k => { const s = k.split('|'), b = read_('StockBalances').find(z => z.item_id === s[0] && z.location_id === s[1]);
      if (r2((b ? +b.qty : 0) + net[k]) < 0) throw new Error('Cannot save: ' + s[1] + ' would have less than zero of ' + item(s[0]).code + ' (only ' + (b ? +b.qty : 0) + ' left there).'); });
    // what changed, in words
    const ch = [], was = Math.abs(+t0.qty_delta);
    if (it1.item_id !== it0.item_id) ch.push('item ' + it0.code + ' → ' + it1.code);
    if (q !== was) ch.push('qty ' + was + ' → ' + q + ' ' + it1.uom);
    if (!isT && l1.location_id !== t0.location_id) ch.push('place ' + t0.location_id + ' → ' + l1.location_id);
    if (!isT && proj !== String(t0.project_id || '')) ch.push('project ' + (t0.project_id || '—') + ' → ' + (proj || '—'));
    if (!isT && rsn !== t0.reason) ch.push('reason "' + t0.reason + '" → "' + rsn + '"');
    const party = p.party != null && !isT ? String(p.party).trim() : t0.party, note = p.note != null ? String(p.note).trim() : t0.note;
    if (party !== t0.party) ch.push('party "' + (t0.party || '—') + '" → "' + (party || '—') + '"');
    if (note !== t0.note) ch.push('remarks "' + (t0.note || '—') + '" → "' + (note || '—') + '"');
    if (!ch.length) throw new Error('Nothing was changed.');
    Object.keys(net).forEach(k => { if (net[k]) { const s = k.split('|'); move_(s[0], s[1], net[k]); } });
    plan.forEach(o => update_('Transactions', o.x, Object.assign({item_id: o.item, location_id: o.loc, qty_delta: o.delta, note},
      isT ? {} : {project_id: proj, reason: rsn, party}, it1.item_id !== it0.item_id ? {unit_cost: +it1.unit_cost || 0} : {})));
    touch(it0); if (it1.item_id !== it0.item_id) touch(it1);
    if (/Purchase/.test(t0.reason) && (q !== was || it1.item_id !== it0.item_id)) W.push('This was a delivery. The item’s average unit cost was not recalculated; check the price in the item record if needed.');
    const detail = ch.join('; ') + ' · why: ' + why;
    marksAdd_(legs.map(x => [x.txn_id, 'edited', u.user_id, new Date(), detail]));
    audit_(u, 'TXN_EDITED', it1.code + ' · ' + it1.name, legs.map(x => x.txn_id).join(', ') + ' · ' + detail);
    return {msg: legs.map(x => x.txn_id).join(' + ') + ' corrected: ' + ch.join('; ') + '. The old values are kept in the entry history.', warnings: W};
  }
  case 'txn.verify': {   // v4.5: the owner ticks entries as checked (or takes the tick back)
    need('txn.verify'); const have = {}; read_('Transactions').forEach(t => have[t.txn_id] = 1);
    const ids = [].concat(p.ids || []).map(String).filter(i => have[i]).slice(0, 1000), undo = !!p.undo;
    if (!ids.length) throw new Error('Nothing to ' + (undo ? 'un-verify' : 'verify') + '.');
    const now = new Date(); marksAdd_(ids.map(id => [id, undo ? 'unverified' : 'verified', u.user_id, now, '']));
    audit_(u, undo ? 'TXN_UNVERIFIED' : 'TXN_VERIFIED', ids.length + ' ledger entr' + (ids.length > 1 ? 'ies' : 'y'), ids.slice(0, 30).join(', ') + (ids.length > 30 ? ' …' : ''));
    return {msg: (undo ? 'Check removed from ' : 'Verified ') + ids.length + ' entr' + (ids.length > 1 ? 'ies' : 'y') + '.'};
  }
  case 'user.sites': {   // v4.5: tie a user to one or more sites (empty = every location)
    need('user.manage'); const x = read_('Users').find(z => z.user_id === p.userId); if (!x) throw new Error('User not found.');
    const L = read_('Locations'), ids = [].concat(p.locIds || []).map(String).filter((v, i, a) => v && a.indexOf(v) === i);
    ids.forEach(id => { if (!L.some(l => l.location_id === id)) throw new Error('Unknown location ' + id + '.'); });
    const m = sites_(); if (ids.length) m[x.user_id] = ids; else delete m[x.user_id];
    PropertiesService.getScriptProperties().setProperty('USER_SITES', JSON.stringify(m));
    if (ids.length && x.role === 'Administrator') W.push('Administrators are never limited to a site, so this only takes effect if the role changes.');
    audit_(u, 'USER_SITES', x.name, ids.length ? 'Can record at: ' + ids.join(', ') : 'Can record at every location');
    return {msg: x.name + (ids.length ? ' now records only at ' + ids.join(', ') + '.' : ' can now record at every location.'), warnings: W};
  }
  case 'stock.transfer': {
    need('item.transfer'); const it = item(p.itemId), a1 = openLoc(p.from), b1 = openLoc(p.to, true);   // a site may send stock anywhere
    if (it.status !== 'active') throw new Error('Item is archived. Restore it first.');
    if (a1.location_id === b1.location_id) throw new Error('Source and destination are the same location.');
    const q = qty_(p.qty, 'Quantity', it.uom, true), r = ref_('TRF');
    const left = move_(it.item_id, a1.location_id, -q); move_(it.item_id, b1.location_id, q);
    ledger_(u, {type: 'transfer', item: it.item_id, loc: a1.location_id, delta: -q, project: a1.project_id, party: '→ ' + b1.location_id, ref: r, reason: 'Transfer to ' + b1.name, note: p.note || ''});
    ledger_(u, {type: 'transfer', item: it.item_id, loc: b1.location_id, delta: q, project: b1.project_id, party: '← ' + a1.location_id, ref: r, reason: 'Transfer from ' + a1.name, note: p.note || ''});
    if (left === 0) W.push(a1.name + ' now has none of ' + it.code + ' left.');
    touch(it); audit_(u, 'TRANSFER', it.code + ' · ' + it.name, q + ' ' + it.uom + ' ' + a1.location_id + ' → ' + b1.location_id + ' · ' + r);
    return {msg: q + ' ' + it.uom + ' moved to ' + b1.name + '.', warnings: W, extra: {ref: r}};
  }
  case 'loan.issue': {
    need('loan.issue'); p.borrower = String(p.borrower || '').trim(); const it = item(p.itemId), l = openLoc(p.locId);
    if (it.status !== 'active') throw new Error('Item is archived.');
    const q = qty_(p.qty, 'Quantity', it.uom, true);
    if (['site', 'employee'].indexOf(p.btype) < 0) throw new Error('Choose who the item is issued to.');
    if (p.projectId && !read_('Projects').some(x => x.project_id === p.projectId)) throw new Error('Unknown project.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.due || '')) throw new Error('Due date is required.');
    const today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
    if (p.due < today) throw new Error('Due date cannot be in the past.');
    if (new Date(p.due) - new Date(today) > 365 * 864e5) throw new Error('Due date is more than a year away.');
    const bid = lookupOrCreate_('Borrowers', 'borrower_id', 'BRW', 4, p.borrower, 'Borrower');
    setBorrowerType_(bid, p.btype);
    move_(it.item_id, l.location_id, -q);
    const id = nextId_('Loans', 'loan_id', 'LN', 4), proj = p.projectId || l.project_id || '';
    append_('Loans', {loan_id: id, item_id: it.item_id, location_id: l.location_id, qty: q, borrower_id: bid, project_id: proj,
      issued_at: new Date(), due_at: new Date(p.due + 'T17:00:00+08:00'), returned_at: '', issued_by: u.user_id, remarks: p.note || ''});
    ledger_(u, {type: 'borrow', item: it.item_id, loc: l.location_id, delta: -q, project: proj, party: p.borrower, ref: id, reason: 'Issued to ' + (p.btype === 'site' ? 'project site' : 'personnel'), note: p.note || ''});
    touch(it); lowWarn(it);
    audit_(u, 'ISSUED', it.code + ' · ' + it.name, q + ' ' + it.uom + ' → ' + p.borrower + ' · due ' + p.due + ' · ' + id);
    return {msg: it.name + ' ×' + q + ' issued to ' + p.borrower + '.', warnings: W, extra: {loanId: id}};
  }
  case 'loan.return': {   // v3.1: partial returns. good = back in stock · damaged / lost = written off
    need('loan.return'); const L = read_('Loans').find(x => x.loan_id === p.loanId);
    if (!L) throw new Error('Issuance record not found.'); if (L.returned_at) throw new Error('This issuance is already fully closed.');
    const it = item(L.item_id), bw = read_('Borrowers').find(b => b.borrower_id === L.borrower_id), who = bw ? bw.name : L.borrower_id;
    const q = +L.qty, done = loanDone_(L), left = r2(q - done.sum);
    const g = qty_(blank0(p.good), 'Good quantity', it.uom), d = qty_(blank0(p.damaged), 'Damaged quantity', it.uom), x = qty_(blank0(p.lost), 'Lost quantity', it.uom), n = r2(g + d + x);
    if (n <= 0) throw new Error('Enter how many units are coming back (good, damaged or lost).');
    if (n > left) throw new Error('Only ' + left + ' ' + it.uom + ' are still outstanding on this issuance.');
    const rl = openLoc(p.locId || L.location_id, true), note = String(p.note || '').trim();
    const closed = r2(done.sum + n) >= q, rid = nextId_('LoanReturns', 'return_id', 'RET', 5);
    append_('LoanReturns', {return_id: rid, loan_id: L.loan_id, ts: new Date(), qty_good: g, qty_damaged: d, qty_lost: x, location_id: rl.location_id, user_id: u.user_id, note});
    if (closed) update_('Loans', L, {returned_at: new Date()});
    if (g) { move_(it.item_id, rl.location_id, g);
      ledger_(u, {type: 'return', item: it.item_id, loc: rl.location_id, delta: g, project: L.project_id, party: who, ref: rid, reason: RET_REASON.return, note}); }
    if (d) ledger_(u, {type: 'damage', item: it.item_id, loc: L.location_id, delta: 0, project: L.project_id, party: who, ref: rid, reason: RET_REASON.damage, note});
    if (x) ledger_(u, {type: 'loss', item: it.item_id, loc: L.location_id, delta: 0, project: L.project_id, party: who, ref: rid, reason: RET_REASON.loss, note});
    if (d + x) W.push((d + x) + ' ' + it.uom + ' of ' + it.code + ' written off (' + [d ? d + ' damaged' : '', x ? x + ' lost' : ''].filter(Boolean).join(', ') + '). Stock was not restored for those.');
    touch(it);
    audit_(u, closed ? 'RETURNED' : 'PARTIAL_RETURN', it.code + ' · ' + it.name, who + ' · ' + g + ' good, ' + d + ' damaged, ' + x + ' lost · ' + (closed ? 'closed' : (left - n) + ' still out') + ' · ' + L.loan_id);
    return {msg: it.name + ': ' + n + ' of ' + left + ' ' + it.uom + ' processed' + (closed ? ' — issuance closed.' : ' — ' + r2(left - n) + ' still out.'), warnings: W};
  }
  case 'loan.extend': {
    need('loan.issue'); const L = read_('Loans').find(x => x.loan_id === p.loanId);
    if (!L) throw new Error('Issuance record not found.'); if (L.returned_at) throw new Error('This issuance is already closed.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.due || '')) throw new Error('Choose the new due date.');
    if (p.due < today_()) throw new Error('The new due date cannot be in the past.');
    if (new Date(p.due) - new Date(today_()) > 365 * 864e5) throw new Error('The new due date is more than a year away.');
    const old = dStr_(L.due_at), it = item(L.item_id);
    if (p.due === old) throw new Error('That is already the due date.');
    update_('Loans', L, {due_at: new Date(p.due + 'T17:00:00+08:00')});
    audit_(u, 'LOAN_EXTENDED', it.code + ' · ' + it.name, L.loan_id + ' · due ' + old + ' → ' + p.due + (p.reason ? ' · ' + p.reason : ''));
    return {msg: L.loan_id + ' is now due on ' + p.due + '.'};
  }
  case 'loan.reassign': {
    need('loan.issue'); const L = read_('Loans').find(x => x.loan_id === p.loanId), name = String(p.borrower || '').trim(), why = String(p.reason || '').trim();
    if (!L) throw new Error('Issuance record not found.'); if (L.returned_at) throw new Error('This issuance is already closed.');
    if (!name) throw new Error('Enter the new borrower.'); if (['site', 'employee'].indexOf(p.btype) < 0) throw new Error('Choose who the item is now with.');
    if (!why) throw new Error('Give the reason for the change of borrower.');
    if (p.projectId && !read_('Projects').some(x => x.project_id === p.projectId)) throw new Error('Unknown project.');
    const bw = read_('Borrowers').find(b => b.borrower_id === L.borrower_id), oldName = bw ? bw.name : L.borrower_id, it = item(L.item_id);
    const bid = lookupOrCreate_('Borrowers', 'borrower_id', 'BRW', 4, name, 'Borrower');
    const oldType = (read_('Borrowers').find(b => b.borrower_id === bid) || {}).type;
    if (bid === L.borrower_id && p.btype === oldType) throw new Error('That is already the borrower.');
    setBorrowerType_(bid, p.btype);
    update_('Loans', L, {borrower_id: bid, project_id: p.projectId || L.project_id});
    audit_(u, 'LOAN_REASSIGNED', it.code + ' · ' + it.name, L.loan_id + ' · ' + oldName + ' → ' + name + ' · ' + why);
    return {msg: L.loan_id + ' is now with ' + name + '.'};
  }
  case 'ref.add': {
    need('ref.manage'); const n = String(p.name || '').trim(); if (!n) throw new Error('Name is required.');
    if (p.table === 'supplier') lookupOrCreate_('Suppliers', 'supplier_id', 'SUP', 3, n, 'Supplier');
    else if (p.table === 'discipline') lookupOrCreate_('Disciplines', 'discipline_id', 'DSC', 2, n, 'Discipline');
    else if (p.table === 'project') lookupOrCreate_('Projects', 'project_id', 'PRJ', 2, n, 'Project');
    else if (p.table === 'location') {
      const pre = {warehouse: 'WH', yard: 'CT', site: 'SITE'}[p.type]; if (!pre) throw new Error('Choose a location type.');
      if (p.type === 'site' && !read_('Projects').some(x => x.project_id === p.projectId)) throw new Error('A site location must belong to a project.');
      const twin = read_('Locations').find(x => normName_(x.name) === normName_(n));
      if (twin && !p.allowDup) throw new Error('A location named "' + twin.name + '" already exists (' + twin.location_id + '). Add it anyway?');
      append_('Locations', {location_id: nextId_('Locations', 'location_id', pre, 2), name: n, type: p.type, project_id: p.type === 'site' ? p.projectId : '', status: 'active', closed_at: ''});
    } else throw new Error('Unknown reference table.');
    audit_(u, 'REF_ADDED', p.table + ' · ' + n, 'Reference record added');
    return {msg: n + ' added.'};
  }
  case 'cat.prefix': {
    need('ref.manage'); const c = read_('Categories').find(x => x.category_id === p.catId); if (!c) throw new Error('Item type not found.');
    const x = String(p.prefix || '').trim().toUpperCase();
    if (!/^[A-Z]{2,5}$/.test(x)) throw new Error('Use 2 to 5 capital letters, for example FRM.');
    const pf = prefixes_(), twin = Object.keys(pf).find(k => k !== c.category_id && pf[k] === x);
    if (twin) throw new Error(x + ' is already used by ' + (read_('Categories').find(y => y.category_id === twin) || {}).label + '.');
    const old = pf[c.category_id]; if (old === x) throw new Error('Those are already its letters.');
    update_('Categories', c, {code_prefix: x});
    audit_(u, 'CODE_LETTERS_CHANGED', c.label, (old || '—') + ' → ' + x + ' · existing item codes unchanged');
    return {msg: 'New ' + c.label + ' items will be numbered ' + nextCode_(c.category_id) + ', ' + x + '-… Existing codes stay as they are.'};
  }
  case 'loc.rename': {
    need('ref.manage'); const l = loc(p.locId), n = String(p.name || '').trim();
    if (!n) throw new Error('Name is required.'); if (n === l.name) throw new Error('That is already its name.');
    const twin = read_('Locations').find(x => x.location_id !== l.location_id && normName_(x.name) === normName_(n));
    if (twin && !p.allowDup) throw new Error('A location named "' + twin.name + '" already exists (' + twin.location_id + '). Use the name anyway?');
    const old = l.name; update_('Locations', l, {name: n});
    audit_(u, 'LOCATION_RENAMED', l.location_id, old + ' → ' + n);
    return {msg: l.location_id + ' renamed to ' + n + '.'};
  }
  case 'loc.close': {
    need('ref.manage'); const l = loc(p.locId);
    if (!locOpen_(l)) throw new Error(l.location_id + ' is already closed.');
    const held = read_('StockBalances').filter(b => b.location_id === l.location_id && +b.qty > 0).map(b => { const i = read_('Items').find(x => x.item_id === b.item_id) || {code: b.item_id, uom: ''}; return i.code + ' ' + b.qty + ' ' + i.uom; });
    const lent = read_('Loans').filter(x => x.location_id === l.location_id && !x.returned_at).map(x => x.loan_id);
    const wait = read_('Approvals').filter(x => x.location_id === l.location_id && x.status === 'pending').map(x => x.approval_id);
    if (held.length || lent.length || wait.length) throw new Error('Cannot close ' + l.location_id + ' yet. ' + (held.length ? 'Stock still here: ' + held.join(', ') + '. Transfer it out first. ' : '') +
      (lent.length ? 'Borrowed items issued from here are still out: ' + lent.join(', ') + '. ' : '') + (wait.length ? 'Write-offs waiting for approval: ' + wait.join(', ') + '.' : ''));
    update_('Locations', l, {status: 'closed', closed_at: new Date()});
    audit_(u, 'LOCATION_CLOSED', l.location_id + ' · ' + l.name, 'Closed; kept in history and reports' + (p.reason ? ' · ' + p.reason : ''));
    return {msg: l.name + ' is closed. It no longer appears in forms, and stays in the ledger and reports.'};
  }
  case 'loc.reopen': {
    need('ref.manage'); const l = loc(p.locId);
    if (locOpen_(l)) throw new Error(l.location_id + ' is already open.');
    update_('Locations', l, {status: 'active', closed_at: ''});
    audit_(u, 'LOCATION_REOPENED', l.location_id + ' · ' + l.name, 'Reopened');
    return {msg: l.name + ' is open again.'};
  }
  case 'unit.decimals': {
    need('ref.manage'); const un = read_('Units').find(x => x.uom === p.uom); if (!un) throw new Error('Unit not found.');
    const on = !!p.on;
    if (!on) { const bad = read_('Items').filter(i => i.uom === un.uom && [i.min_level, i.reorder_level].concat(read_('StockBalances').filter(b => b.item_id === i.item_id).map(b => b.qty)).some(v => Math.floor(+v) !== +v));
      if (bad.length) throw new Error('Cannot switch ' + un.uom + ' to whole numbers: ' + bad.slice(0, 5).map(i => i.code).join(', ') + ' hold part-units.'); }
    update_('Units', un, {decimals: on});
    audit_(u, 'UNIT_CHANGED', un.uom, on ? 'Decimals allowed' : 'Whole numbers only');
    return {msg: un.uom + (on ? ' now allows decimals.' : ' now uses whole numbers only.')};
  }
  case 'rules.set': {
    need('system.health'); const v = num(p.writeOffLimit, 'Write-off approval limit');
    const old = writeOffLimit_(); PropertiesService.getScriptProperties().setProperty('WRITE_OFF_LIMIT', String(v));
    audit_(u, 'RULE_CHANGED', 'Write-off approval limit', old + ' → ' + v + ' pesos');
    return {msg: 'Write-offs above ' + v.toLocaleString() + ' pesos now need approval.'};
  }
  case 'system.golive': {
    need('system.health'); PropertiesService.getScriptProperties().setProperty('LIVE_MODE', '1');
    audit_(u, 'GO_LIVE', 'Database', 'Marked as live: Reset to demo data is locked');
    return {msg: 'Marked as live. Reset to demo data is now locked.'};
  }
  case 'import.preview': case 'import.commit': {
    need('item.create'); const rep0 = importCheck_(p.rows);
    if (a === 'import.preview') return {msg: '', extra: {report: rep0}};
    if (rep0.bad) throw new Error('Nothing was imported: ' + rep0.bad + ' row(s) still have errors. Fix them and preview again.');
    if (!rep0.rows.length) throw new Error('The file has no item rows.');
    const done = importCommit_(u, rep0.rows);
    return {msg: done.items + ' item(s) imported' + (done.moves ? ', with opening stock for ' + done.moves : '') + '.', extra: {imported: done.items}};
  }
  case 'user.save': {
    need('user.manage'); const name = String(p.name || '').trim();
    if (!name) throw new Error('Name is required.'); if (ROLES.indexOf(p.role) < 0) throw new Error('Choose a role.');
    const active = p.active !== false, admins = read_('Users').filter(x => x.role === 'Administrator' && isTrue_(x.active) && x.user_id !== p.user_id).length;
    if (p.user_id) {
      const t = read_('Users').find(x => x.user_id === p.user_id); if (!t) throw new Error('User not found.');
      if ((t.role === 'Administrator' && isTrue_(t.active)) && (p.role !== 'Administrator' || !active) && admins < 1) throw new Error('At least one active Administrator is required.');
      update_('Users', t, {name, role: p.role, active});
      if (p.pin) setPin_(t, p.pin, true);
      audit_(u, 'USER_EDITED', t.user_id + ' · ' + name, p.role + (active ? '' : ' · deactivated') + (p.pin ? ' · PIN reset' : ''));
      return {msg: name + ' updated.'};
    }
    if (!p.pin) throw new Error('Set an initial PIN for the new user.');
    const nu = append_('Users', {user_id: nextId_('Users', 'user_id', 'U', 2), name, role: p.role, active, pin_is_default: true, last_login: '', salt: '', pin_hash: ''});
    setPin_(nu, p.pin, true); audit_(u, 'USER_CREATED', nu.user_id + ' · ' + name, p.role);
    return {msg: name + ' created. They must change the PIN at first login.'};
  }
  case 'system.backup': {
    need('system.health'); const name = backup_(u, '');
    return {msg: 'Backup saved to the Sheet owner\'s Google Drive as "' + name + '". Keep it private: it contains PIN codes in scrambled form.'};
  }
  case 'data.blank': {
    need('data.seed');
    if (PropertiesService.getScriptProperties().getProperty('LIVE_MODE') === '1') throw new Error('This database is marked as live, so emptying it from the app is locked. Real records are never wiped.');
    if (String(p.confirm || '') !== 'EMPTY') throw new Error('Type EMPTY to confirm.');
    const name = backup_(null, 'before empty start');
    ['Items', 'StockBalances', 'Transactions', 'Loans', 'LoanReturns', 'PriceHistory', 'Approvals', 'Borrowers'].forEach(n => replaceAll_(n, []));
    const lists = p.lists === 'clear';
    if (lists) { replaceAll_('Suppliers', []); replaceAll_('Projects', []);
      replaceAll_('Locations', [{location_id: 'WH-01', name: 'Main Warehouse', type: 'warehouse', project_id: '', status: 'active', closed_at: ''}]); }
    audit_(u, 'BACKUP', name, 'Full copy of the database saved to the owner\'s Google Drive · before empty start');
    audit_(u, 'DATA_EMPTIED', 'Inventory', 'Items, stock, ledger, issuances, prices and approvals cleared' + (lists ? '; suppliers, projects and locations cleared (WH-01 Main Warehouse kept)' : '; lists kept') + ' · users kept · backup: ' + name);
    return {msg: 'Inventory is empty and ready for setup. A backup was made first: "' + name + '".'};
  }
  case 'photo.set': {   // v4.4: add or replace an item's photo (already shrunk by the browser)
    need('item.edit'); const it = item(p.id), mime = String(p.mime || ''), data = String(p.data || '').replace(/^data:[^,]*,/, '');
    if (PHOTO_MIME.indexOf(mime) < 0) throw new Error('Photo must be a JPEG, WebP or PNG picture.');
    if (!data || !/^[A-Za-z0-9+/]+=*$/.test(data)) throw new Error('The photo could not be read. Try another picture.');
    if (data.length > PHOTO_MAX) throw new Error('The photo is still too large after shrinking (' + Math.round(data.length / 1000) + 'k characters; the Sheet holds ' + PHOTO_MAX / 1000 + 'k). Try a simpler picture.');
    flush_();   // keep earlier changes of this request in order
    const sh = photoSheet_(true), r = photoRow_(sh, it.item_id) || Math.max(sh.getLastRow(), 1) + 1, had = r <= sh.getLastRow();
    sh.getRange(r, 1, 1, PHOTO_COLS.length).setValues([[it.item_id, new Date(), u.user_id, mime, Math.round(data.length * 3 / 4), data]]);
    touch(it); audit_(u, had ? 'PHOTO_REPLACED' : 'PHOTO_ADDED', it.code + ' · ' + it.name, 'Item photo ' + (had ? 'replaced' : 'added') + ' (' + Math.round(data.length * 3 / 4 / 1024) + ' KB)');
    return {msg: 'Photo ' + (had ? 'replaced' : 'added') + ' for ' + it.name + '.'};
  }
  case 'avatar.set': {   // v4.4: profile photo (yours, or anyone's for an Administrator)
    const tid = String(p.userId || u.user_id); if (tid !== u.user_id) need('user.manage');
    const who = read_('Users').find(x => x.user_id === tid); if (!who) throw new Error('User not found.');
    const mime = String(p.mime || ''), data = String(p.data || '').replace(/^data:[^,]*,/, '');
    if (PHOTO_MIME.indexOf(mime) < 0) throw new Error('Photo must be a JPEG, WebP or PNG picture.');
    if (!data || !/^[A-Za-z0-9+/]+=*$/.test(data)) throw new Error('The photo could not be read. Try another picture.');
    if (data.length > AV_MAX) throw new Error('The profile photo is too large (' + Math.round(data.length / 1000) + 'k characters; the limit is ' + AV_MAX / 1000 + 'k).');
    flush_();
    const sh = avSheet_(true), r = photoRow_(sh, tid) || Math.max(sh.getLastRow(), 1) + 1, had = r <= sh.getLastRow();
    sh.getRange(r, 1, 1, AV_COLS.length).setValues([[tid, new Date(), mime, Math.round(data.length * 3 / 4), data]]);
    audit_(u, had ? 'PROFILE_PHOTO_REPLACED' : 'PROFILE_PHOTO_ADDED', who.name, tid === u.user_id ? 'Own profile photo' : 'Profile photo set by ' + u.name);
    return {msg: tid === u.user_id ? 'Your profile photo is saved.' : 'Profile photo saved for ' + who.name + '.'};
  }
  case 'avatar.del': {
    const tid = String(p.userId || u.user_id); if (tid !== u.user_id) need('user.manage');
    const who = read_('Users').find(x => x.user_id === tid); if (!who) throw new Error('User not found.');
    const sh = avSheet_(false), r = sh ? photoRow_(sh, tid) : 0; if (!r) throw new Error('There is no profile photo to remove.');
    sh.deleteRow(r); audit_(u, 'PROFILE_PHOTO_REMOVED', who.name, tid === u.user_id ? 'Own profile photo' : 'Removed by ' + u.name);
    return {msg: tid === u.user_id ? 'Your profile photo is removed.' : 'Profile photo removed for ' + who.name + '.'};
  }
  case 'photo.del': {
    need('item.edit'); const it = item(p.id), sh = photoSheet_(false), r = sh ? photoRow_(sh, it.item_id) : 0;
    if (!r) throw new Error('This item has no photo.');
    sh.deleteRow(r); touch(it); audit_(u, 'PHOTO_REMOVED', it.code + ' · ' + it.name, 'Item photo removed');
    return {msg: 'Photo removed from ' + it.name + '.'};
  }
  case 'data.reset': {
    need('data.seed'); const lk = liveLock_();
    if (lk.locked) throw new Error('Reset to demo data is locked: ' + lk.why + ' Real data must never be wiped from the app.');
    const name = backup_(null, 'before reset');
    reseed_(); audit_(u, 'BACKUP', name, 'Full copy of the database saved to the owner\'s Google Drive · before reset'); audit_(u, 'DATA_RESET', 'Demo dataset', 'All inventory data replaced with the demo dataset · backup: ' + name);
    return {msg: 'Demo dataset restored. A backup was made first: "' + name + '".'};
  }
  }
  throw new Error('Unknown action: ' + a);
}

/* ================= Excel import (items + opening stock) ================= */
// Rows arrive from the browser as plain objects keyed: code, name, type, category, discipline, uom, supplier, cost, min, reorder, qty, location, purchase, desc, remarks.
function importCheck_(rows) {
  rows = Array.isArray(rows) ? rows : [];
  if (rows.length > IMPORT_MAX_ROWS) throw new Error('The file has ' + rows.length + ' rows. Import at most ' + IMPORT_MAX_ROWS + ' at a time.');
  const lc = v => String(v == null ? '' : v).trim().toLowerCase(), txt = v => String(v == null ? '' : v).trim();
  const cats = read_('Categories'), subs = read_('Subcategories'), disc = read_('Disciplines'), units = read_('Units'), sups = read_('Suppliers');
  const locs = read_('Locations'), have = {}; read_('Items').forEach(i => have[lc(i.code)] = i.code);
  const seen = {}, out = [], pf = prefixes_(), ctr = codeCounters_();
  // codes typed in the file count too, so an automatic code never repeats one of them
  rows.forEach(r => { const m = txt(r.code).toUpperCase().match(CODE_RE); if (m) { if (!(ctr.n[m[1]] >= +m[2])) ctr.n[m[1]] = +m[2]; ctr.w[m[1]] = Math.max(ctr.w[m[1]] || 3, m[2].length); } });
  rows.forEach((r, k) => {
    const e = [], w = [], o = {line: k + 2, code: txt(r.code), name: txt(r.name)};
    const blank = ['code','name','type','category','discipline','uom','supplier','cost','min','reorder','qty','location','purchase','desc','remarks'].every(f => txt(r[f]) === '');
    if (blank) return;
    if (!o.code) o.auto = true; else if (have[lc(o.code)]) e.push('Code ' + o.code + ' already exists. Import only adds new items.'); else if (seen[lc(o.code)]) e.push('Code ' + o.code + ' appears twice in the file (row ' + seen[lc(o.code)] + ').');
    if (o.code) seen[lc(o.code)] = o.line;
    if (!o.name) e.push('Item name is empty.');
    const cat = cats.find(c => lc(c.label) === lc(r.type) || lc(c.category_id) === lc(r.type));
    if (!cat) e.push(txt(r.type) ? 'Item type "' + txt(r.type) + '" is not one of: ' + cats.map(c => c.label).join(', ') + '.' : 'Item type is empty.');
    const sub = cat && subs.find(sb => sb.category_id === cat.category_id && lc(sb.name) === lc(r.category));
    if (cat && !sub) e.push(txt(r.category) ? 'Category "' + txt(r.category) + '" is not under ' + cat.label + '.' : 'Category is empty.');
    const dsc = disc.find(d => lc(d.name) === lc(r.discipline));
    if (!dsc) e.push(txt(r.discipline) ? 'Discipline "' + txt(r.discipline) + '" is not in the list.' : 'Discipline is empty.');
    const un = units.find(x => x.uom === txt(r.uom)) || units.find(x => lc(x.uom) === lc(r.uom));
    if (!un) e.push(txt(r.uom) ? 'Unit "' + txt(r.uom) + '" is not in the list.' : 'Unit is empty.');
    const sup = txt(r.supplier); if (!sup) e.push('Supplier is empty.'); else if (!sups.some(x => lc(x.name) === lc(sup))) w.push('New supplier "' + sup + '" will be added.');
    const numOk = (v, label, opt) => { if (txt(v) === '') { if (opt) return 0; e.push(label + ' is empty.'); return null; }
      const n = Number(String(v).replace(/,/g, '')); if (!isFinite(n) || n < 0) { e.push(label + ' must be a number of 0 or more.'); return null; } return n; };
    const qOk = (v, label) => { if (txt(v) === '') return 0; if (!un) return null; try { return qty_(String(v).replace(/,/g, ''), label, un.uom); } catch (x) { e.push(x.message); return null; } };
    o.cost = numOk(r.cost, 'Unit cost'); o.min = qOk(r.min, 'Minimum level'); o.reorder = qOk(r.reorder, 'Reorder level'); o.qty = qOk(r.qty, 'Opening quantity');
    if (o.min != null && o.reorder != null && o.reorder < o.min) e.push('Reorder level must be at least the minimum level.');
    if (o.cost === 0) w.push('Unit cost is 0, so this item adds no value.');
    let lo = null;
    if (o.qty > 0) { lo = locs.find(l => lc(l.location_id) === lc(r.location) || lc(l.name) === lc(r.location));
      if (!lo) e.push(txt(r.location) ? 'Opening location "' + txt(r.location) + '" not found. Use a code such as WH-01.' : 'Opening quantity needs an opening location.');
      else if (!locOpen_(lo)) e.push('Opening location ' + lo.location_id + ' is closed.'); }
    const pd = txt(r.purchase); if (pd && !/^\d{4}-\d{2}-\d{2}$/.test(pd)) e.push('Purchase date must look like 2026-11-04.');
    // v3.8: a blank code is filled with the next number for the item type (shown in the preview, fixed when imported)
    if (o.auto && cat) o.code = nextCode_(cat.category_id, ctr, pf);
    Object.assign(o, {catLabel: cat ? cat.label : '', subId: sub ? sub.subcategory_id : '', subName: sub ? sub.name : '', discId: dsc ? dsc.discipline_id : '', uom: un ? un.uom : txt(r.uom),
      supplier: sup, locId: lo ? lo.location_id : '', locProject: lo ? lo.project_id : '', purchase: pd, desc: txt(r.desc), remarks: txt(r.remarks), errors: e, warnings: w});
    out.push(o);
  });
  const bad = out.filter(x => x.errors.length).length;
  return {rows: out, total: out.length, bad, ok: out.length - bad, newSuppliers: [...new Set(out.filter(x => x.warnings.some(m => /New supplier/.test(m))).map(x => x.supplier))]};
}
function importCommit_(u, rows) {
  const supId = {}; rows.forEach(r => { if (!supId[r.supplier.toLowerCase()]) supId[r.supplier.toLowerCase()] = lookupOrCreate_('Suppliers', 'supplier_id', 'SUP', 3, r.supplier, 'Supplier'); });
  const seq = (n, col, pre, pad) => parseInt(nextId_(n, col, pre, pad).slice(pre.length + 1), 10);
  let iN = seq('Items', 'item_id', 'IT', 4), pN = seq('PriceHistory', 'change_id', 'PRC', 5), tN = seq('Transactions', 'txn_id', 'TXN', 5);
  const now = new Date(), items = [], prices = [], bals = [], txns = [], ref = ref_('IMP');
  rows.forEach(r => {
    const id = 'IT-' + String(iN++).padStart(4, '0');
    items.push({item_id: id, code: r.code, name: r.name, description: r.desc, subcategory_id: r.subId, discipline_id: r.discId, supplier_id: supId[r.supplier.toLowerCase()], uom: r.uom,
      min_level: r.min || 0, reorder_level: r.reorder || 0, unit_cost: r.cost, purchase_date: r.purchase ? new Date(r.purchase + 'T00:00:00+08:00') : '', status: 'active', remarks: r.remarks, created_at: now, updated_at: now});
    prices.push({change_id: 'PRC-' + String(pN++).padStart(5, '0'), ts: now, item_id: id, old_cost: '', new_cost: r.cost, reason: 'Initial price (Excel import)', user_id: u.user_id, effective_date: now, supplier_id: supId[r.supplier.toLowerCase()]});
    if (r.qty > 0) { bals.push({item_id: id, location_id: r.locId, qty: r.qty});
      txns.push({txn_id: 'TXN-' + String(tN++).padStart(5, '0'), ts: now, type: 'in', item_id: id, location_id: r.locId, qty_delta: r.qty, project_id: r.locProject || '', party: 'Opening stock',
        user_id: u.user_id, reference: ref, reason: 'Opening stock (Excel import)', note: '', unit_cost: r.cost, reverses: ''}); }
  });
  appendMany_('Items', items); appendMany_('PriceHistory', prices); appendMany_('StockBalances', bals); appendMany_('Transactions', txns);
  audit_(u, 'ITEMS_IMPORTED', items.length + ' item(s)', 'Excel import · ' + ref + ' · opening stock on ' + txns.length + ' item(s)');
  return {items: items.length, moves: txns.length};
}

/* ================= integrity ================= */
function integrity_() {
  const out = [], add = (level, msg, ref) => { if (out.length < 60) out.push({level, msg, ref: ref || ''}); };
  const items = read_('Items'), ids = {}, codes = {}, locs = {};
  items.forEach(i => { ids[i.item_id] = i; if (codes[i.code]) add('error', 'Duplicate item code ' + i.code, i.item_id); codes[i.code] = 1; });
  read_('Locations').forEach(l => locs[l.location_id] = l);
  const sums = {};
  read_('Transactions').forEach(t => {
    if (!ids[t.item_id]) add('error', 'Ledger row ' + t.txn_id + ' points to a missing item', t.txn_id);
    if (!locs[t.location_id]) add('error', 'Ledger row ' + t.txn_id + ' points to a missing location', t.txn_id);
    const k = t.item_id + '|' + t.location_id; sums[k] = r2((sums[k] || 0) + (+t.qty_delta || 0));
  });
  const seen = {};
  read_('StockBalances').forEach(b => {
    const k = b.item_id + '|' + b.location_id; seen[k] = 1;
    if (!ids[b.item_id]) add('error', 'Balance row for missing item ' + b.item_id, k);
    if (+b.qty < 0) add('error', 'Negative balance: ' + (ids[b.item_id] ? ids[b.item_id].code : b.item_id) + ' at ' + b.location_id, k);
    if ((sums[k] || 0) !== +b.qty) add('error', (ids[b.item_id] ? ids[b.item_id].code : b.item_id) + ' at ' + b.location_id + ': balance ' + b.qty + ' ≠ ledger total ' + (sums[k] || 0), k);
  });
  Object.keys(sums).forEach(k => { if (!seen[k] && sums[k] !== 0) add('error', 'Ledger has ' + sums[k] + ' units at ' + k.replace('|', ' / ') + ' but no balance row', k); });
  read_('Loans').forEach(l => {
    if (!ids[l.item_id]) add('error', 'Loan ' + l.loan_id + ' points to a missing item', l.loan_id);
    const dn = loanDone_(l);
    if (dn.sum > +l.qty) add('error', 'Loan ' + l.loan_id + ': returned quantity (' + dn.sum + ') is more than issued (' + l.qty + ')', l.loan_id);
    if (l.returned_at && dn.sum !== +l.qty) add('warn', 'Loan ' + l.loan_id + ' is closed but the returned quantities do not add up to ' + l.qty, l.loan_id);
  });
  const loanIds = {}; read_('Loans').forEach(l => loanIds[l.loan_id] = 1);
  read_('LoanReturns').forEach(r => { if (!loanIds[r.loan_id]) add('error', 'Return ' + r.return_id + ' points to a missing loan ' + r.loan_id, r.return_id);
    if ([r.qty_good, r.qty_damaged, r.qty_lost].some(v => +v < 0)) add('error', 'Return ' + r.return_id + ' has a negative quantity', r.return_id); });
  const supIds = {}; read_('Suppliers').forEach(x => supIds[x.supplier_id] = 1);
  read_('PriceHistory').forEach(r => { if (r.supplier_id && !supIds[r.supplier_id]) add('warn', 'Price change ' + r.change_id + ' points to a missing supplier ' + r.supplier_id, r.change_id); });
  const lastPrice = {};
  read_('PriceHistory').forEach(r => { const t = ms_(r.ts) || 0; const m = /average cost now ([\d.]+)/.exec(String(r.reason || ''));
    if (!lastPrice[r.item_id] || t >= lastPrice[r.item_id].t) lastPrice[r.item_id] = {t, v: m ? +m[1] : +r.new_cost}; });   // a delivery logs the buying price; the Items tab holds the average
  read_('Locations').forEach(l => { if (!locOpen_(l)) { const h = read_('StockBalances').filter(b => b.location_id === l.location_id && +b.qty > 0); if (h.length) add('error', l.location_id + ' is closed but still holds stock (' + h.length + ' item(s)).', l.location_id); } });
  items.forEach(i => { const lp = lastPrice[i.item_id];
    if (lp && lp.v !== +i.unit_cost) add('warn', i.code + ': price in the Items tab (' + i.unit_cost + ') differs from the last logged price (' + lp.v + '). Was it typed straight into the Sheet?', i.item_id); });
  items.forEach(i => { if (+i.reorder_level < +i.min_level) add('warn', i.code + ': reorder level is below minimum level', i.item_id);
    if (i.status === 'archived' && total_(i.item_id) > 0) add('warn', i.code + ' is archived but still holds ' + total_(i.item_id) + ' ' + i.uom, i.item_id); });
  return out;
}

/* ================= bootstrap (denormalized view for the UI) ================= */
function boot_(u, allowSnap) {
  const t0 = Date.now(), nm = {}; read_('Users').forEach(x => nm[x.user_id] = x.name);
  let core = allowSnap ? snapGet_() : null; const fromSnap = !!core;
  if (!core) { core = bootCore_(nm); snapPut_(core); }
  const canApprove = can_(u, 'approve.writeoff');
  const approvals = read_('Approvals').filter(x => canApprove || x.user_id === u.user_id).slice(-200).map(x => ({id: x.approval_id, ts: ms_(x.ts), by: nm[x.user_id] || x.user_id, mine: x.user_id === u.user_id,
    itemId: x.item_id, loc: x.location_id, qty: +x.qty, reason: x.reason, note: x.note, value: r2((+x.qty || 0) * (+x.unit_cost || 0)), status: x.status, decidedBy: nm[x.decided_by] || x.decided_by || '', decided: ms_(x.decided_at), decisionNote: x.decision_note, txnId: x.txn_id}));
  const perms = PERMS[u.role] || [], canAudit = can_(u, 'audit.view');
  let health = null;
  if (can_(u, 'system.health')) { try { health = JSON.parse(CacheService.getScriptCache().get(HEALTH_KEY)); } catch (e) { health = null; }
    if (!health) { health = health_(); try { CacheService.getScriptCache().put(HEALTH_KEY, JSON.stringify(health), HEALTH_SECS); } catch (e) {} } }
  return {
    now: Date.now(),
    me: {id: u.user_id, name: u.name, role: u.role, perms, pinDefault: isTrue_(u.pin_is_default), photo: (core.avatars || {})[u.user_id] || 0, sites: mySites_(u)},
    avatars: core.avatars || {},
    ref: core.ref, items: core.items, txns: core.txns, loans: core.loans, prices: core.prices,
    rules: Object.assign({}, core.rules, {resetLock: can_(u, 'data.seed') ? core.rules.resetLock : null}),
    approvals,
    audit: canAudit ? read_('AuditLog').slice(-AUDIT_KEEP).map(a => ({id: a.audit_id, ts: ms_(a.ts), by: nm[a.user_id] || a.user_id, action: a.action, target: a.target, detail: a.detail})) : null,   // always fresh: sign-ins are audited too
    integrity: canAudit ? core.integrity : null,
    users: can_(u, 'user.manage') ? (() => { const st = sites_(); return core.users.map(x => Object.assign({}, x, {sites: st[x.id] || []})); })() : null,
    health,
    serverMs: Date.now() - t0, fromSnap
  };
}
function bootCore_(nm) {   // everything that is the same for every user; this is what the snapshot stores
  const subs = {}, disc = {}, sup = {}, brw = {}, bal = {}, out = {};
  read_('Subcategories').forEach(s => subs[s.subcategory_id] = s);
  read_('Disciplines').forEach(d => disc[d.discipline_id] = d.name);
  read_('Suppliers').forEach(s => sup[s.supplier_id] = s.name);
  const btype = {}; read_('Borrowers').forEach(b => { brw[b.borrower_id] = b.name; btype[b.borrower_id] = b.type || ''; });
  read_('StockBalances').forEach(b => { (bal[b.item_id] = bal[b.item_id] || {})[b.location_id] = +b.qty; });
  const loans = read_('Loans').map(l => { const dn = loanDone_(l), open = l.returned_at ? 0 : Math.max(0, r2(+l.qty - dn.sum));
    out[l.item_id] = r2((out[l.item_id] || 0) + open);
    const cond = !l.returned_at ? null : dn.dmg > 0 && dn.lost > 0 ? 'Mixed' : dn.lost > 0 ? 'Lost' : dn.dmg > 0 ? (dn.good > 0 ? 'Mixed' : 'Damaged') : 'Good';
    return {id: l.loan_id, itemId: l.item_id, loc: l.location_id, qty: +l.qty, good: dn.good, dmg: dn.dmg, lost: dn.lost, open, borrower: brw[l.borrower_id] || l.borrower_id, btype: btype[l.borrower_id] || '',
      project: l.project_id || null, issued: ms_(l.issued_at), due: ms_(l.due_at), ret: ms_(l.returned_at), cond, by: nm[l.issued_by] || l.issued_by,
      retBy: l.returned_at && dn.last ? (nm[dn.last.user_id] || dn.last.user_id) : '', remarks: l.remarks}; });
  const pidx = photoIndex_();
  const items = read_('Items').map(i => { const s = subs[i.subcategory_id] || {}, bl = bal[i.item_id] || {}, tot = r2(Object.keys(bl).reduce((a, k) => a + bl[k], 0)), o = out[i.item_id] || 0;
    return {id: i.item_id, code: i.code, name: i.name, desc: i.description, subId: i.subcategory_id, cat: s.category_id, sub: s.name, discId: i.discipline_id, disc: disc[i.discipline_id],
      supplier: sup[i.supplier_id] || '—', uom: i.uom, min: +i.min_level, reorder: +i.reorder_level, cost: +i.unit_cost, purchase: dStr_(i.purchase_date),
      status: i.status, remarks: i.remarks, created: ms_(i.created_at), updated: ms_(i.updated_at), byLoc: bl, total: tot, out: o, owned: r2(tot + o), photo: pidx[i.item_id] || 0}; });
  const rets = {}; read_('LoanReturns').forEach(r => rets[r.return_id] = r);
  const uomOf = {}; read_('Items').forEach(i => uomOf[i.item_id] = i.uom);
  const mk = marksIndex_(nm);   // v4.5: verified / edited marks
  const txns = read_('Transactions').map(t => { const rt = rets[t.reference];
    const wq = rt ? (t.type === 'damage' ? +rt.qty_damaged : t.type === 'loss' ? +rt.qty_lost : t.type === 'return' ? +rt.qty_good : null) : null;
    return {id: t.txn_id, ts: ms_(t.ts), type: t.type, itemId: t.item_id, loc: t.location_id, delta: +t.qty_delta, project: t.project_id || null,
      party: t.party, by: nm[t.user_id] || t.user_id, ref: rt ? rt.loan_id : t.reference, retId: rt ? rt.return_id : '', wq,
      reason: (wq != null && t.type !== 'return' ? wq + ' ' + (uomOf[t.item_id] || '') + ' · ' : '') + (t.reason || '') + (t.note ? ' — ' + t.note : ''), note: t.note || '',
      cost: t.unit_cost === '' || t.unit_cost == null ? null : +t.unit_cost, reverses: t.reverses || '', rsn: t.reason || '', ver: (mk[t.txn_id] || {}).v || null, ed: (mk[t.txn_id] || {}).e || null}; });
  const prices = read_('PriceHistory').map(r => { const o = r.old_cost === '' || r.old_cost == null ? null : +r.old_cost;
    return {id: r.change_id, ts: ms_(r.ts), itemId: r.item_id, old: o, nw: +r.new_cost, pct: o ? Math.round((+r.new_cost - o) / o * 10000) / 100 : null,
      reason: r.reason, by: r.user_id === 'SYSTEM' ? 'System' : (nm[r.user_id] || r.user_id), eff: dStr_(r.effective_date), supplier: sup[r.supplier_id] || '',
      avg: (m => m ? +m[1] : null)(/average cost now ([\d.]+)/.exec(String(r.reason || ''))),           // a delivery: new_cost is the buying price, avg the resulting unit cost
      reasonShort: String(r.reason || '').replace(/\s*\(delivery of [^)]*\)\s*$/, '')}; });
  return {
    ref: {
      categories: (() => { const pf = prefixes_(), ctr = codeCounters_(); return read_('Categories').map(c => ({id: c.category_id, label: c.label, prefix: pf[c.category_id], next: nextCode_(c.category_id, ctr, pf)})); })(),
      subcategories: read_('Subcategories').map(s => ({id: s.subcategory_id, cat: s.category_id, name: s.name})),
      disciplines: read_('Disciplines').map(d => ({id: d.discipline_id, name: d.name})),
      suppliers: read_('Suppliers').map(s => ({id: s.supplier_id, name: s.name})),
      uoms: read_('Units').map(x => x.uom), units: read_('Units').map(x => ({uom: x.uom, dec: unitDec_(x.uom)})), reasons: ADJ_REASONS, roles: ROLES, priceReasons: PRICE_REASONS, priceJump: PRICE_JUMP_PCT,
      projects: read_('Projects').map(p => ({id: p.project_id, name: p.name})),
      locations: read_('Locations').map(l => ({id: l.location_id, name: l.name, type: l.type, project: l.project_id || null, closed: !locOpen_(l), closedAt: ms_(l.closed_at)})),
      borrowers: Object.keys(brw).map(k => brw[k])
    },
    items, txns, loans, prices,
    rules: {writeOffLimit: writeOffLimit_(), writeOffReasons: WRITE_OFF_REASONS, siteUseReason: SITE_USE_REASON, importMax: IMPORT_MAX_ROWS, live: PropertiesService.getScriptProperties().getProperty('LIVE_MODE') === '1', resetLock: liveLock_()},   // shown only to users who may reset (see boot_)
    integrity: integrity_(),
    users: read_('Users').map(x => ({id: x.user_id, name: x.name, role: x.role, active: isTrue_(x.active), pinDefault: isTrue_(x.pin_is_default), lastLogin: ms_(x.last_login)})),
    avatars: avIndex_()   // v4.4: {user_id: time the profile photo changed}
  };
}

/* ================= system health (Administrator) ================= */
// Staff never open the Sheet, so problems there are invisible to them. This gathers the warning signs in one place.
function sheetFacts_() {   // {name: {cells, protected}} for every tab — one API call in fast mode, else one SpreadsheetApp call per tab
  const f = {};
  if (fast_()) { try {
    const meta = Sheets.Spreadsheets.get(ssId_(), {fields: 'sheets(properties(title,gridProperties(rowCount,columnCount)),protectedRanges(range))'});
    (meta.sheets || []).forEach(x => { const gp = x.properties.gridProperties || {}; f[x.properties.title] = {cells: (gp.rowCount || 0) * (gp.columnCount || 0), protected: (x.protectedRanges || []).some(r => r.range && r.range.startRowIndex == null && r.range.startColumnIndex == null)}; });
    return f; } catch (e) {} }
  const ss = ss_(); ss.getSheets().forEach(sh => { f[sh.getName()] = {cells: sh.getMaxRows() * sh.getMaxColumns(), protected: !!sh.getProtections(SpreadsheetApp.ProtectionType.SHEET).length}; });
  return f;
}
function health_() {
  const props = PropertiesService.getScriptProperties(), out = [], facts = sheetFacts_();
  const add = (level, title, detail, fix) => out.push({level, title, detail, fix: fix || ''});
  let cells = 0; Object.keys(facts).forEach(n => { cells += facts[n].cells; });
  const pctCells = cells / 10000000 * 100, ledger = read_('Transactions').length, auditN = read_('AuditLog').length;
  if (pctCells > 80) add('crit', 'The Sheet is almost full', Math.round(pctCells) + '% of Google\'s 10 million cell limit is used.', 'Back up now, then archive old ledger years into a separate file.');
  else if (pctCells > 50) add('warn', 'The Sheet is getting large', Math.round(pctCells) + '% of Google\'s 10 million cell limit is used.', 'Plan to archive old years before it reaches 80%.');
  if (ledger > 20000) add('warn', 'The ledger is long', ledger.toLocaleString() + ' movements are loaded on every screen refresh, which makes the app slower.', 'Archive movements older than two years.');
  const last = +(props.getProperty('LAST_BACKUP') || 0), days = last ? Math.floor((Date.now() - last) / 864e5) : null;
  if (!last) add('warn', 'No backup has been made yet', 'If the Sheet is damaged or deleted, there is no copy to go back to.', 'Press "Back up now".');
  else if (days > 7) add('warn', 'Last backup is ' + days + ' days old', 'Anything entered since then would be lost if the Sheet were damaged.', 'Press "Back up now". Weekly is a good habit.');
  const users = read_('Users').filter(x => isTrue_(x.active)), admins = users.filter(x => x.role === 'Administrator');
  if (admins.length < 2) add('warn', 'Only one Administrator', 'If that person forgets their PIN or leaves, nobody can reset PINs or add users from the app.', 'Make a second trusted person an Administrator.');
  const dflt = users.filter(x => isTrue_(x.pin_is_default));
  if (dflt.length) add('warn', dflt.length + ' user(s) still on the default PIN', dflt.map(x => x.name).join(', '), 'Ask them to sign in and change it, or reset their PIN.');
  const zero = read_('Items').filter(i => i.status === 'active' && !(+i.unit_cost > 0));
  if (zero.length) add('warn', zero.length + ' active item(s) have no price', 'Inventory value and loss estimates are understated. ' + zero.slice(0, 6).map(i => i.code).join(', ') + (zero.length > 6 ? '…' : ''), 'Edit each item and enter its unit cost (a reason is asked).');
  const hasP = {}; read_('PriceHistory').forEach(r => hasP[r.item_id] = 1);
  const noP = read_('Items').filter(i => !hasP[i.item_id]).length;
  if (noP) add('info', noP + ' item(s) have no starting price on record', 'Their first price change will have nothing to compare with.', 'Run "1. Set up this sheet" once from the RR Encabo WMS menu.');
  const unprot = Object.keys(T).filter(n => facts[n] && !facts[n].protected);
  if (unprot.length) add('info', 'Data tabs can be edited by hand without a warning', unprot.length + ' tab(s) have no edit warning: ' + unprot.slice(0, 5).join(', ') + (unprot.length > 5 ? '…' : ''), 'Run "1. Set up this sheet" once to add the warning.');
  const pend = read_('Approvals').filter(x => x.status === 'pending'), old = pend.filter(x => Date.now() - ms_(x.ts) > 3 * 864e5);
  if (old.length) add('warn', old.length + ' write-off request(s) waiting more than 3 days', 'Stock stays on the books until someone decides.', 'A Warehouse Manager or Administrator should approve or reject them.');
  const lk = liveLock_();
  if (!lk.locked) add('info', 'Reset to demo data is still possible', 'This database still looks like demo data.', 'When you start entering real data, press "Mark as live" in Admin → Data.');
  const integ = integrity_(), errs = integ.filter(x => x.level === 'error').length;
  if (errs) add('crit', errs + ' data error(s) found', 'Stock balances and the ledger disagree, or records point to something missing. Usually caused by editing the Sheet by hand.', 'Open the Integrity tab for the list.');
  return {checks: out, stats: {cellsPct: Math.round(pctCells * 10) / 10, ledger, audit: auditN, items: read_('Items').length, users: users.length, admins: admins.length,
    lastBackup: last || null, lastBackupName: props.getProperty('LAST_BACKUP_NAME') || '', tabs: Object.keys(facts).length}};
}

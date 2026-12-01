/** RR ENCABO WMS v3.8 — Glossary.gs
 *  Writes a "Glossary" tab into the database Sheet that explains every tab and every column.
 *  Staff never open the Sheet (they only use the app), so this tab is for whoever looks after the Sheet:
 *  the owner, an auditor, or the next person who maintains the app.
 *
 *  It is rebuilt every time "1. Set up this sheet" runs, so it always matches the real tabs.
 *  Also adds an "edit warning" to every data tab: anyone who types into one by hand gets a pop-up first.
 *  (Warning only. It does not block the app, which writes through the script.)
 */
const GLOSSARY_TAB = 'Glossary';
const PROTECT_NOTE = 'RR Encabo WMS data — please make changes through the app, not by typing here.';

// Safe-to-edit labels used in the last column
const G_NO = 'No — use the app';
const G_NEVER_PIN = 'NEVER — breaks sign-in';
const G_NEVER_STOCK = 'NEVER — breaks stock totals';
const G_NEVER_ID = 'NEVER — other tabs point to this';

// What each tab is for (one line each)
const GLOSSARY_TABS = {
  Users:         'People who can sign in to the app, their role, and their (scrambled) PIN.',
  Categories:    'The four item types: Tools, Equipment, Construction Materials, Formworks & Scaffolding.',
  Subcategories: 'Categories inside each item type, e.g. Power Tools under Tools, Cement under Materials.',
  Disciplines:   'Trade or work discipline an item is used for, e.g. Structural, Electrical.',
  Suppliers:     'Who an item is bought from. New names are added automatically when typed in the item form.',
  Units:         'Units of measure an item can be counted in (pcs, bags, m³ …), and whether each one allows decimals.',
  Projects:      'Construction projects that items can be issued or charged to.',
  Locations:     'Every place stock can sit: warehouses (WH), container yards (CT) and project sites (SITE). Closed locations stay here for history.',
  Borrowers:     'Crews and employees who have borrowed items. Added automatically when an item is issued.',
  Items:         'The master list of every line item: what it is, its category, unit, price and stock limits.',
  StockBalances: 'How many of each item are at each location RIGHT NOW. Always equals the sum of the Transactions tab.',
  Transactions:  'The ledger: one row for every stock movement, ever. Nothing is deleted from here.',
  Loans:         'Issuance records: who borrowed what, how many, and when it is due. What came back is in LoanReturns.',
  LoanReturns:   'One row for every return of borrowed items: how many came back good, damaged or lost, where, and who received them.',
  AuditLog:      'Who did what and when: sign-ins, edits, price changes, backups. For accountability.',
  PriceHistory:  'The price change log: every time an item\'s price changes, the old and new price, why, who, from when, and the supplier.',
  Approvals:     'Big write-offs (lost, damaged, scrap) above the peso limit wait here until a Warehouse Manager or Administrator approves or rejects them.'
};

// Every column: [what it means, example, filled in by, safe to edit by hand?]
const GLOSSARY_COLS = {
  Users: {
    user_id:        ['Unique code for the person.', 'U-01', 'App, when a user is created', G_NEVER_ID],
    name:           ['Name shown on the sign-in list and in every record they make.', 'R. Villanueva', 'Administrator, in Admin → Users', G_NO],
    role:           ['What the person is allowed to do. One of: Administrator, Warehouse Manager, Inventory Clerk, Project Engineer, Equipment Custodian, Viewer.', 'Inventory Clerk', 'Administrator', G_NO],
    pin_hash:       ['The PIN in scrambled form. The real PIN cannot be read back from it.', '9f2c…e81a', 'App only', G_NEVER_PIN],
    salt:           ['Random letters mixed into the PIN before scrambling, so two people with the same PIN look different.', 'S3fa91c2e', 'App only', G_NEVER_PIN],
    active:         ['TRUE = can sign in. FALSE = disabled (record kept for history).', 'TRUE', 'Administrator', G_NO],
    pin_is_default: ['TRUE = still using the starting PIN and must change it at next sign-in.', 'FALSE', 'App only', G_NO],
    last_login:     ['Date and time of the last successful sign-in.', '2026-10-27 08:14', 'App only', G_NO]
  },
  Categories: {
    category_id: ['Short code for the item type.', 'tools', 'Set up by the app', G_NEVER_ID],
    label:       ['Name of the item type as shown in the app.', 'Tools', 'Set up by the app', G_NO],
    code_prefix: ['Letters that start every new item code of this type. The app adds the next number (FRM-023 → FRM-024). Change it in Admin → Reference data.', 'FRM', 'App only', G_NO]
  },
  Subcategories: {
    subcategory_id: ['Unique code for the category.', 'SUB-03', 'Set up by the app', G_NEVER_ID],
    category_id:    ['Which item type this category belongs to (see Categories).', 'tools', 'Set up by the app', G_NO],
    name:           ['Category name shown in the app.', 'Power Tools', 'Set up by the app', G_NO]
  },
  Disciplines: {
    discipline_id: ['Unique code for the discipline.', 'DSC-02', 'App, Admin → Reference data', G_NEVER_ID],
    name:          ['Discipline name.', 'Structural', 'App, Admin → Reference data', G_NO]
  },
  Suppliers: {
    supplier_id: ['Unique code for the supplier.', 'SUP-004', 'App', G_NEVER_ID],
    name:        ['Supplier name.', 'Fujicon Trading', 'App, item form or Admin → Reference data', G_NO]
  },
  Units: {
    uom:      ['A unit of measure (UOM) items can be counted in.', 'bags', 'Set up by the app', G_NO],
    decimals: ['TRUE = quantities may have decimals (2.5 m³). FALSE = whole numbers only (bags, pcs).', 'TRUE', 'App, Admin → Reference data', G_NO]
  },
  Projects: {
    project_id: ['Unique code for the project.', 'PRJ-01', 'App, Admin → Reference data', G_NEVER_ID],
    name:       ['Project name.', 'Skyline Residences — BGC Tower 2', 'App, Admin → Reference data', G_NO]
  },
  Locations: {
    location_id: ['Unique code. WH = warehouse, CT = container yard, SITE = project site.', 'WH-01', 'App, Admin → Reference data', G_NEVER_ID],
    name:        ['Location name and town.', 'Main Depot · Quezon City', 'App', G_NO],
    type:        ['warehouse, yard or site.', 'warehouse', 'App', G_NO],
    project_id:  ['For a site: the project it belongs to. Blank for warehouses and yards.', 'PRJ-01', 'App', G_NO],
    status:      ['active or closed. A closed location is hidden from the forms but kept in history and reports. Blank = active.', 'active', 'App, Admin → Locations', G_NO],
    closed_at:   ['When the location was closed. Blank while it is open.', '2026-11-04 09:15', 'App only', G_NO]
  },
  Borrowers: {
    borrower_id: ['Unique code for the borrower.', 'BRW-0003', 'App, when an item is issued', G_NEVER_ID],
    name:        ['Crew or employee name as typed in the Issue form.', 'R. Dela Cruz · Foreman', 'App', G_NO],
    type:        ['site = a project site or crew. employee = a named person.', 'employee', 'App, Issue form', G_NO]
  },
  Items: {
    item_id:        ['Unique code the app uses internally. Never changes, even if the item code does.', 'IT-0012', 'App', G_NEVER_ID],
    code:           ['Item code printed on labels and shown everywhere in the app.', 'TLE-001', 'Staff, item form', G_NO],
    name:           ['Item name.', 'Rotary Hammer Drill 26mm', 'Staff, item form', G_NO],
    description:    ['Particulars / specifications: brand, model, size, grade.', 'Makita HR2470 · SDS-Plus, 800W, depth gauge', 'Staff, item form', G_NO],
    subcategory_id: ['The item\'s category (see Subcategories). Its item type follows from this.', 'SUB-01', 'Staff, item form', G_NO],
    discipline_id:  ['The item\'s discipline (see Disciplines).', 'DSC-02', 'Staff, item form', G_NO],
    supplier_id:    ['The item\'s supplier (see Suppliers).', 'SUP-004', 'Staff, item form', G_NO],
    uom:            ['Unit of measure the quantity is counted in.', 'pcs', 'Staff, item form', G_NO],
    min_level:      ['Minimum level: at or below this, the item shows as Critical and the dashboard warns.', '5', 'Staff, item form', G_NO],
    reorder_level:  ['Reorder level: at or below this, the item shows as Low Stock. Must be ≥ minimum level.', '10', 'Staff, item form', G_NO],
    unit_cost:      ['Current price for ONE unit, in pesos. Changing it is logged in PriceHistory and needs a reason.', '8950', 'Admin or Warehouse Manager, item form', G_NO + ' (a hand edit skips the price log)'],
    purchase_date:  ['Date the item was bought.', '2024-08-14', 'Staff, item form', G_NO],
    status:         ['active = in use. archived = retired but kept for history.', 'active', 'App', G_NO],
    remarks:        ['Free notes about the item.', 'Includes 3 drill bits', 'Staff, item form', G_NO],
    created_at:     ['When the item was first added.', '2026-01-08 09:30', 'App only', G_NO],
    updated_at:     ['When the item record or its stock last changed.', '2026-10-27 14:02', 'App only', G_NO]
  },
  StockBalances: {
    item_id:     ['Which item (see Items).', 'IT-0012', 'App only', G_NEVER_STOCK],
    location_id: ['Which location (see Locations).', 'WH-01', 'App only', G_NEVER_STOCK],
    qty:         ['How many are at that location right now. This is the "Available" number in the app.', '14', 'App only', G_NEVER_STOCK]
  },
  Transactions: {
    txn_id:      ['Unique code for the movement.', 'TXN-00431', 'App only', G_NEVER_ID],
    ts:          ['Date and time of the movement.', '2026-10-27 10:41', 'App only', G_NEVER_STOCK],
    type:        ['Kind of movement: in, out, borrow, return, transfer, damage, loss. (Older data may also show opening or adjust.)', 'borrow', 'App only', G_NEVER_STOCK],
    item_id:     ['Which item moved.', 'IT-0012', 'App only', G_NEVER_STOCK],
    location_id: ['Where it moved in or out.', 'WH-01', 'App only', G_NEVER_STOCK],
    qty_delta:   ['Quantity change: + means added to that location, − means taken out. 0 for damage/loss write-offs (already out on loan).', '-3', 'App only', G_NEVER_STOCK],
    project_id:  ['Project the movement is charged to, if any.', 'PRJ-02', 'App only', G_NO],
    party:       ['The other side: supplier, crew, employee, the person who received materials for a project, or the other location in a transfer.', 'R. Dela Cruz · Foreman', 'App only', G_NO],
    user_id:     ['Who recorded it (see Users).', 'U-03', 'App only', G_NO],
    reference:   ['Document number: delivery receipt, loan number, transfer slip, or the return number (RET-…) for returns.', 'LN-1007', 'App only', G_NO],
    reason:      ['Why it moved: the reason picked from the list.', 'Purchase / Delivery', 'App only', G_NO],
    note:        ['Extra detail typed by the person, kept apart from the reason.', 'DR 55120', 'Staff, remarks box', G_NO],
    unit_cost:   ['Price of ONE unit at the moment of the movement, kept forever. Blank on movements made before v3.2; reports then use the current price.', '8950', 'App only', G_NEVER_STOCK],
    reverses:    ['If this row cancels a wrong entry: the txn_id it reverses. The original row is never edited.', 'TXN-00431', 'App only', G_NEVER_STOCK]
  },
  Loans: {
    loan_id:          ['Unique loan / issuance number.', 'LN-1007', 'App only', G_NEVER_ID],
    item_id:          ['Which item was issued.', 'IT-0012', 'App only', G_NO],
    location_id:      ['Location it was issued from.', 'WH-01', 'App only', G_NO],
    qty:              ['How many were issued.', '6', 'App only', G_NEVER_STOCK],
    borrower_id:      ['Who has it (see Borrowers).', 'BRW-0003', 'App only', G_NO],
    project_id:       ['Project the issuance is for, if any.', 'PRJ-01', 'App only', G_NO],
    issued_at:        ['When it was issued.', '2026-10-20 08:05', 'App only', G_NO],
    due_at:           ['When it should be back. After this, the loan shows as Overdue.', '2026-10-27 17:00', 'App only', G_NO],
    returned_at:      ['When the LAST of it came back. Blank while anything is still out.', '2026-10-26 15:40', 'App only', G_NO],
    issued_by:        ['Who issued it (see Users).', 'U-04', 'App only', G_NO],
    remarks:          ['Notes, e.g. serial number or condition when issued.', 'S/N 88213', 'Staff, Issue form', G_NO]
  },
  LoanReturns: {
    return_id:   ['Unique code for one return.', 'RET-00012', 'App only', G_NEVER_ID],
    loan_id:     ['Which issuance it belongs to (see Loans).', 'LN-1007', 'App only', G_NO],
    ts:          ['When the items came back.', '2026-10-26 15:40', 'App only', G_NO],
    qty_good:    ['How many came back in good condition (put back in stock).', '4', 'App only', G_NEVER_STOCK],
    qty_damaged: ['How many came back damaged (written off, not back in stock).', '1', 'App only', G_NEVER_STOCK],
    qty_lost:    ['How many were reported lost (written off).', '1', 'App only', G_NEVER_STOCK],
    location_id: ['Where the good units were put back.', 'WH-01', 'App only', G_NO],
    user_id:     ['Who received the return (see Users).', 'U-05', 'App only', G_NO],
    note:        ['Extra detail typed in the Return form.', 'Handle cracked', 'Staff, Return form', G_NO]
  },
  AuditLog: {
    audit_id: ['Unique code for the log entry.', 'AUD-00212', 'App only', G_NO],
    ts:       ['When it happened.', '2026-10-27 14:02', 'App only', G_NO],
    user_id:  ['Who did it (see Users).', 'U-01', 'App only', G_NO],
    action:   ['What kind of action, e.g. LOGIN, ITEM_EDITED, PRICE_CHANGED, RETURNED, BACKUP.', 'PRICE_CHANGED', 'App only', G_NO],
    target:   ['What it was done to.', 'TLE-001 · Rotary Hammer Drill', 'App only', G_NO],
    detail:   ['Extra detail in words.', 'price 8287 → 8950 (Supplier price increase)', 'App only', G_NO]
  },
  PriceHistory: {
    change_id:      ['Unique code for the price change.', 'PRC-00057', 'App only', G_NEVER_ID],
    ts:             ['When the price was changed.', '2026-10-27 14:02', 'App only', G_NO],
    item_id:        ['Which item (see Items).', 'IT-0012', 'App only', G_NO],
    old_cost:       ['Price per unit BEFORE the change. Blank for the starting price.', '8287', 'App only', G_NO],
    new_cost:       ['Price per unit AFTER the change. The latest row for an item must equal Items → unit_cost.', '8950', 'App only', G_NO],
    reason:         ['Why the price changed, chosen from a list (plus a note when "Other").', 'Supplier price increase', 'Admin or Warehouse Manager', G_NO],
    user_id:        ['Who changed it (see Users). SYSTEM = recorded automatically when price tracking began.', 'U-02', 'App only', G_NO],
    effective_date: ['The date the new price applies from. Today unless an earlier date was chosen; never in the future.', '2026-10-27', 'App only', G_NO],
    supplier_id:    ['The item\'s supplier at the time of the change (see Suppliers).', 'SUP-004', 'App only', G_NO]
  },
  Approvals: {
    approval_id:   ['Unique code for the write-off request.', 'APR-0003', 'App only', G_NEVER_ID],
    ts:            ['When the request was made.', '2026-11-04 10:20', 'App only', G_NO],
    user_id:       ['Who asked (see Users). They cannot approve their own request.', 'U-04', 'App only', G_NO],
    item_id:       ['Which item (see Items).', 'IT-0012', 'App only', G_NO],
    location_id:   ['Where the stock would be deducted.', 'WH-01', 'App only', G_NO],
    qty:           ['How many units would be written off.', '3', 'App only', G_NO],
    reason:        ['Reported Lost, Damaged in Handling or Scrap / Waste.', 'Reported Lost', 'Staff, stock form', G_NO],
    note:          ['Extra detail from the person asking.', 'Missing after inventory count', 'Staff, stock form', G_NO],
    unit_cost:     ['Price of ONE unit when the request was made. Value = qty × unit_cost.', '12500', 'App only', G_NO],
    status:        ['pending, approved, rejected or cancelled. Stock only changes when approved.', 'pending', 'App only', G_NO],
    decided_by:    ['Who approved, rejected or cancelled it (see Users).', 'U-02', 'App only', G_NO],
    decided_at:    ['When it was decided.', '2026-11-04 15:02', 'App only', G_NO],
    decision_note: ['Why it was approved or rejected.', 'Confirmed with site engineer', 'Approver', G_NO],
    txn_id:        ['The ledger row made when it was approved.', 'TXN-00588', 'App only', G_NO],
    project_id:    ['Project the write-off is charged to, if any.', 'PRJ-02', 'App only', G_NO]
  }
};

// Plain-word definitions of what staff see in the app
const GLOSSARY_TERMS = [
  ['Available', 'How many are on the shelf right now, across all locations. Same as the StockBalances total.', 'Inventory, item panel'],
  ['Borrowed', 'How many are out with a crew or employee and not yet returned.', 'Inventory, item panel, Issuance'],
  ['Owned', 'Available + Borrowed: everything the company still has, wherever it is.', 'Item panel'],
  ['In Stock / Low Stock / Critical / Out of Stock', 'Available above reorder level / at or below reorder level / at or below minimum level / zero.', 'Inventory, Dashboard'],
  ['Item type', 'Tools, Equipment, Construction Materials, or Formworks & Scaffolding.', 'Inventory tabs'],
  ['Category', 'A group inside an item type, e.g. Power Tools.', 'Inventory filter'],
  ['Particulars', 'Brand, model, size and other specifications of an item.', 'Item form, item panel'],
  ['Ledger', 'The full history of stock movements (Transactions tab). Balances are always worked out from it.', 'Ledger screen'],
  ['Issuance / loan', 'Items given out to a crew or employee who must bring them back.', 'Issuance screen'],
  ['Partial return', 'Bringing back part of a loan. The rest stays "still out" until returned.', 'Return form'],
  ['Write-off', 'Damaged or lost items: counted as returned on the loan, but NOT put back in stock.', 'Return form, Damaged & Lost report'],
  ['Unit cost', 'Price of ONE unit, in pesos.', 'Item form, Inventory'],
  ['Value', 'Available × unit cost.', 'Inventory, Dashboard'],
  ['Price change log', 'The PriceHistory tab. Every price change, old → new, with a reason.', 'Item panel → Price history, Reports → Price Changes'],
  ['Price at the time', 'The unit cost saved on each movement, so a report for last month stays the same after today\'s price changes.', 'Damaged & Lost, Stock Movement reports'],
  ['Integrity check', 'A test that the balances match the ledger and nothing points to a missing record.', 'Admin → Integrity, menu "2. Check data integrity"'],
  ['Decimal units', 'Measured units (m, m², m³, kg, L, tons) accept up to 2 decimals. Counted units (pcs, bags, sets…) stay whole.', 'Every quantity box'],
  ['Closed location', 'A location that is no longer used. Hidden from the forms, kept in the ledger and reports. It can be reopened.', 'Admin → Locations'],
  ['Reversal', 'An opposite entry that cancels a wrong one. Both stay in the ledger, linked to each other.', 'Ledger → Reverse'],
  ['Loan return', 'One row in LoanReturns. A loan can be returned in several parts; each part is its own row.', 'Issuance → Return items'],
  ['Write-off approval', 'A deduction for lost, damaged or scrap stock worth more than the limit waits for a second person before stock changes.', 'Approvals'],
  ['Effective date', 'The day a new price starts to apply.', 'Price change, Price Changes report'],
  ['Mark as live', 'Tells the app you are using real data. After that, Reset to demo data is locked for good.', 'Admin → Data'],
  ['System health', 'Warning signs only the Administrator sees: no backup, Sheet too large, only one admin, items without a price.', 'Admin → System health']
];

function writeGlossary_(ss) {
  let sh = ss.getSheetByName(GLOSSARY_TAB);
  if (!sh) sh = ss.insertSheet(GLOSSARY_TAB, 0);   // first tab, so it is the first thing anyone opening the Sheet sees
  sh.clear();
  const W = 6, rows = [], style = [];   // style: [rowIndex, kind]
  const line = (cells, kind) => { const r = cells.slice(0, W); while (r.length < W) r.push(''); rows.push(r); if (kind) style.push([rows.length, kind]); };
  line(['RR ENCABO WMS — GLOSSARY OF THE DATABASE SHEET'], 'title');
  line(['Staff never open this Sheet: they only use the app. This page explains every tab and column for whoever looks after the data. It is rebuilt each time "1. Set up this sheet" runs.'], 'note');
  line(['Golden rule: do not type into the data tabs. Make every change through the app, so the ledger, the price log and the audit trail stay complete. A hand edit is only caught later by the integrity check.'], 'warn');
  line(['Last rebuilt: ' + Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm') + ' (Philippine time)'], 'note');
  line([]);
  line(['PART 1 · WORDS STAFF SEE IN THE APP'], 'section');
  line(['Term', 'What it means', 'Where they see it'], 'head');
  GLOSSARY_TERMS.forEach(t => line(t));
  line([]);
  line(['PART 2 · EVERY TAB AND COLUMN'], 'section');
  Object.keys(T).forEach(tab => {
    line([tab, GLOSSARY_TABS[tab] || ''], 'tab');
    line(['Column', 'What it means', 'Example', 'Filled in by', 'Safe to edit by hand?'], 'head');
    T[tab].forEach(col => { const g = (GLOSSARY_COLS[tab] || {})[col] || ['(not described yet)', '', '', G_NO]; line([col, g[0], g[1], g[2], g[3]]); });
    line([]);
  });
  ensureRows_(sh, rows.length + 1);
  // Text format first, so examples like "001" or "-3" stay exactly as written
  sh.getRange(1, 1, rows.length, W).setNumberFormat('@').setValues(rows).setWrap(true).setVerticalAlignment('top');
  [[1, 220], [2, 430], [3, 200], [4, 200], [5, 200], [6, 40]].forEach(x => sh.setColumnWidth(x[0], x[1]));
  style.forEach(([r, kind]) => {
    const g = sh.getRange(r, 1, 1, W);
    if (kind === 'title') g.setFontWeight('bold').setFontSize(14).setFontColor('#1C2128');
    else if (kind === 'note') g.setFontColor('#5B636C');
    else if (kind === 'warn') g.setFontWeight('bold').setBackground('#F7ECD2').setFontColor('#6F4E0B');
    else if (kind === 'section') g.setFontWeight('bold').setFontSize(12).setBackground('#0F3D2B').setFontColor('#FFFFFF');
    else if (kind === 'tab') g.setFontWeight('bold').setBackground('#E1F0E7').setFontColor('#1C2128');
    else if (kind === 'head') g.setFontWeight('bold').setBackground('#EFEDE2').setFontColor('#454C55');
  });
  sh.setTabColor('#1E7B55');
  return rows.length;
}

// Warning-only protection: a person typing into a data tab sees a pop-up and must confirm. The app is not affected.
function protectTabs_(ss) {
  let added = 0;
  Object.keys(T).concat([GLOSSARY_TAB]).forEach(n => {
    const sh = ss.getSheetByName(n); if (!sh) return;
    if (sh.getProtections(SpreadsheetApp.ProtectionType.SHEET).length) return;   // already protected, leave as is
    sh.protect().setDescription(PROTECT_NOTE).setWarningOnly(true); added++;
  });
  return added;
}

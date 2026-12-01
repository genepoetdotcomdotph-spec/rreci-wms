/** RR ENCABO WMS v3.8 — Seed.gs (demo data unchanged; item types carry code letters) : demo dataset. Every balance is reconciled to the ledger. */
const SEED_USERS = [['U-01','R. Villanueva','Administrator'],['U-02','M. Santos','Warehouse Manager'],['U-03','J. Aquino','Inventory Clerk'],['U-04','K. Reyes','Project Engineer'],['U-05','D. Manalo','Equipment Custodian'],['U-06','L. Torres','Viewer']];
const SEED_CATS = {
  tools: {label: 'Tools & Equipment', prefix: 'TLE', subs: ['Power Tools','Hand Tools','Heavy Equipment','Survey Equipment','Safety Equipment']},
  materials: {label: 'Construction Materials', prefix: 'MAT', subs: ['Cement','Aggregates','Steel','Pipes','Electrical Supplies','Plumbing Supplies','Finishing Materials']},
  formworks: {label: 'Formworks & Scaffolding', prefix: 'FRM', subs: ['Steel Formworks','Phenolic Boards','Scaffolding Components','Shoring Materials']}
};
const SEED_DISC = ['Architectural','Structural','Mechanical','Electrical','Plumbing','Fire Protection','Sanitary','Communications / ICT','Safety','General Requirements','Other Construction Disciplines'];
const SEED_UOMS = ['pcs','sets','units','bags','m','m²','m³','kg','tons','L','boxes','rolls','sheets','pairs'];
const SEED_PROJECTS = [['PRJ-01','Skyline Residences — BGC Tower 2'],['PRJ-02','Rivergate Mall Expansion'],['PRJ-03','Coastal Bridge Rehabilitation'],['PRJ-04','Northgate Logistics Hub']];
const SEED_LOCS = [['WH-01','Main Depot · Quezon City','warehouse',''],['WH-02','North Depot · Bulacan','warehouse',''],['CT-01','Container Yard · Quezon City','yard',''],
  ['SITE-01','Skyline Residences · Taguig','site','PRJ-01'],['SITE-02','Rivergate Mall · Pasig','site','PRJ-02'],['SITE-03','Coastal Bridge · Cavite','site','PRJ-03'],['SITE-04','Northgate Hub · Bulacan','site','PRJ-04']];
const SEED_ITEMS = [
['TLE-001','Rotary Hammer Drill 26mm','Makita HR2470 · SDS-Plus, 800W, depth gauge','tools','Power Tools','pcs','WH-01',7,2,4,8950,'Fujicon Trading','2024-08-14','Structural','Includes 3 drill bits and side handle. Anchor drilling and light demolition.'],
['TLE-002','Angle Grinder 4½" 850W','Bosch GWS 900 · 115mm guard','tools','Power Tools','pcs','WH-01',11,4,6,3650,'Fujicon Trading','2024-06-02','Structural','Cutting rebar, mesh and formwork hardware. Spare brushes in stock.'],
['TLE-003','Circular Saw 7¼" 1400W','Makita 5806B · carbide rip blade 185mm','tools','Power Tools','pcs','WH-01',5,2,3,12400,'Fujicon Trading','2023-11-19','Architectural','Formwork ply and finishing carpentry.'],
['TLE-004','Cordless Impact Driver 18V','Makita XDT14Z · 2 batteries + charger per kit','tools','Power Tools','sets','WH-02',9,3,5,9750,'Fujicon Trading','2024-09-05','General Requirements','Batteries tested quarterly; flag weak cells to custodian.'],
['TLE-011','Claw Hammer 16oz','Fiberglass handle, forged steel head','tools','Hand Tools','pcs','WH-01',38,12,24,480,'Willow Tools & Hardware','2024-01-22','General Requirements','General carpentry and formwork striking.'],
['TLE-012','Adjustable Wrench 12"','Chrome-vanadium, 0–33mm jaw','tools','Hand Tools','pcs','WH-01',22,8,15,620,'Willow Tools & Hardware','2024-02-14','Mechanical','Mechanical and plumbing roughing-in.'],
['TLE-013','Tape Measure 8m','Nylon-coated blade, magnetic hook','tools','Hand Tools','pcs','WH-02',54,20,30,310,'Willow Tools & Hardware','2024-03-30','General Requirements','High-loss item — issue logged per borrower.'],
['TLE-021','Mini Excavator 5.5T','Kubota KX057-3 · rubber tracks, quick coupler','tools','Heavy Equipment','units','CT-01',3,1,1,1925000,'Kubota Philippines','2022-04-10','General Requirements','Owned fleet. 500-hr service interval — log book in cab.'],
['TLE-022','Mobile Crane 25T','XCMG QY25K5 · boom 33.5m, outriggers','tools','Heavy Equipment','units','CT-01',1,1,1,8400000,'XCMG Philippines','2021-09-28','Structural','Annual LTO/DOLE inspection certificate on file.'],
['TLE-023','Concrete Mixer 10-bag','Diesel, 1.0m³ drum, skip hoist','tools','Heavy Equipment','units','WH-02',6,2,3,186000,'CAML Equipment Corp.','2023-02-17','General Requirements','Drum liners replaced Aug 2024.'],
['TLE-024','Plate Compactor 5HP','Forward/reverse plate, 90kN force','tools','Heavy Equipment','units','WH-02',4,1,2,98500,'CAML Equipment Corp.','2023-05-08','General Requirements','Base course and backfill compaction.'],
['TLE-031','Total Station','Sokkia CX-105 · 2" accuracy, tripod & prism','tools','Survey Equipment','units','WH-01',2,1,1,486000,'Topcon Solutions PH','2022-08-19','General Requirements','Calibration valid to Nov 2025. Stored in hard case.'],
['TLE-032','Auto Level w/ Tripod','Sokkia B40 · 32× magnification','tools','Survey Equipment','units','WH-01',5,2,3,38700,'Topcon Solutions PH','2023-07-11','General Requirements','Check bubble before each setup.'],
['TLE-033','Laser Distance Meter 100m','Bosch GLM 100-25C · Bluetooth','tools','Survey Equipment','pcs','WH-02',6,2,3,7800,'Fujicon Trading','2024-04-25','General Requirements','As-built measurement and QA checks.'],
['TLE-041','Safety Helmet (White)','ABS shell, ratchet suspension','tools','Safety Equipment','pcs','WH-01',214,60,120,185,'SteelPro Safety','2024-10-01','Safety','Mandatory PPE — issue per site induction.'],
['TLE-042','Full Body Harness Double-Lanyard','3M DBI-Sala · shock-absorbing, 2 lanyards','tools','Safety Equipment','pcs','WH-01',18,20,35,2450,'3M Safety PH','2024-07-15','Safety','Serial-tagged; inspect webbing every 6 months. Below minimum — expedite restock.'],
['TLE-043','Safety Goggles Anti-Fog','Polycarbonate lens, indirect vents','tools','Safety Equipment','pcs','WH-01',132,40,80,240,'SteelPro Safety','2024-09-12','Safety','Grinding and drilling works.'],
['TLE-044','Steel-Toe Boots','S1P rated, puncture-resistant midsole','tools','Safety Equipment','pairs','WH-02',46,15,30,1850,'SteelPro Safety','2024-08-08','Safety','Sizes 39–45 on hand.'],
['TLE-045','Welding Face Shield','Hand-held, gold-mirror lens','tools','Safety Equipment','pcs','WH-01',0,6,12,920,'SteelPro Safety','2024-05-19','Safety','OUT OF STOCK — reorder raised.'],
['TLE-051','Theodolite (Legacy)','Sokkia DT5 · legacy optical unit','tools','Survey Equipment','units','WH-02',1,0,0,58000,'Topcon Solutions PH','2019-05-10','Other Construction Disciplines','Obsolete — retained for spare parts. ARCHIVED.','archived'],
['MAT-001','Portland Cement Type I 40kg','ASTM C150 Type I · bulk bags on pallets','materials','Cement','bags','WH-01',465,120,240,262,'Holcim Philippines','2025-01-08','Structural','Structural concrete and mortar. FIFO rotation.'],
['MAT-002','Pozzolan Cement Type IP 40kg','ASTM C595 Type IP','materials','Cement','bags','WH-01',108,120,240,255,'Eagle Cement','2025-01-08','Structural','CRITICAL — below minimum. Replenish order pending PO-0871.'],
['MAT-011','Washed Sand','Passing 4.75mm · delivered by barge','materials','Aggregates','m³','CT-01',68,25,50,1150,'Terra Aggregates','2025-02-02','Structural','Stockpile covered during rain.'],
['MAT-012','Gravel 3/4"','Well-graded coarse aggregate','materials','Aggregates','m³','CT-01',41,20,40,1320,'Terra Aggregates','2025-02-02','Structural','Concrete coarse aggregate.'],
['MAT-013','Crushed Stone 1½"','Rip-rap and lean concrete grade','materials','Aggregates','m³','CT-01',12,15,30,1050,'Terra Aggregates','2024-12-18','Structural','CRITICAL — below minimum.'],
['MAT-021','Rebar Ø10mm × 12m Grade 60','Deformed billet steel, ASTM A615','materials','Steel','pcs','WH-01',1240,300,600,405,'SteelAsia Manufacturing','2025-01-21','Structural','Slab and wall reinforcement.'],
['MAT-022','Rebar Ø12mm × 12m Grade 60','Deformed billet steel, ASTM A615','materials','Steel','pcs','WH-01',860,300,600,583,'SteelAsia Manufacturing','2025-01-21','Structural','Column and beam reinforcement.'],
['MAT-023','Rebar Ø16mm × 12m Grade 60','Deformed billet steel, ASTM A615','materials','Steel','pcs','WH-01',415,200,400,1046,'SteelAsia Manufacturing','2025-01-21','Structural','Girder and column longitudinal bars.'],
['MAT-024','Rebar Ø20mm × 12m Grade 60','Deformed billet steel, ASTM A615','materials','Steel','pcs','WH-01',190,150,300,1632,'SteelAsia Manufacturing','2025-01-21','Structural','LOW — order scheduled this week.'],
['MAT-025','Black Iron Sheet Gauge 16','4×8 sheet, cold-rolled','materials','Steel','sheets','WH-01',64,20,40,2980,'SteelAsia Manufacturing','2024-11-05','Architectural','Ducts, flashings and misc metal works.'],
['MAT-031','PPR Pipe ½" SDR11 · 4m','PN20 hot/cold water line','materials','Plumbing Supplies','pcs','WH-02',320,100,200,96,'Neltex','2024-12-09','Plumbing','Domestic water distribution.'],
['MAT-032','PVC Pipe 4" DWV · 3m','Solvent-weld drainage pipe','materials','Plumbing Supplies','pcs','WH-02',84,50,100,342,'Neltex','2024-12-09','Sanitary','LOW — below reorder level.'],
['MAT-033','GI Pipe 1" Sch 40 · 6m','Galvanized iron, threaded ends','materials','Plumbing Supplies','pcs','WH-01',58,20,40,720,'Pipeworks Trading','2024-10-27','Mechanical','Mechanical chilled/condenser lines.'],
['MAT-041','THHN Wire 2.0mm² · 150m roll','600V PVC insulated, flame-retardant','materials','Electrical Supplies','rolls','WH-02',47,20,40,1480,'Philflex','2025-01-14','Electrical','Branch circuit wiring.'],
['MAT-042','PVC Conduit ¾" · 3m','Orange heavy-wall electrical conduit','materials','Electrical Supplies','pcs','WH-02',296,80,160,88,'Meiji Electric','2024-12-20','Electrical','Feeder and branch raceway.'],
['MAT-043','Circuit Breaker 1P 20A','10kA IC, DIN-rail mount','materials','Electrical Supplies','pcs','WH-02',76,30,60,310,'Meiji Electric','2024-12-20','Electrical','Panelboards and distribution boards.'],
['MAT-044','Fire-Resistant Cable FR-1 2×2.0 · 100m','2-hr fire rating, LSZH','materials','Electrical Supplies','rolls','WH-01',18,10,20,3650,'Philflex','2024-09-16','Fire Protection','LOW — below reorder level. Fire alarm and pump circuits.'],
['MAT-051','Cat6 UTP Cable · 305m box','23AWG solid bare copper, LSZH','materials','Electrical Supplies','boxes','WH-01',34,12,24,4850,'Datacom Systems','2024-11-28','Communications / ICT','Backbone and horizontal cabling.'],
['MAT-061','Ceramic Floor Tile 60×60 · 1.44m²/box','Polished porcelain, rectified edge','materials','Finishing Materials','boxes','WH-01',210,80,160,528,'Mariwasa','2025-02-11','Architectural','Lobby and corridor finishes — Tower 2.'],
['MAT-062','Latex Interior Paint · 4L','Boysen Virtuoso, low-VOC, silk sheen','materials','Finishing Materials','L','WH-01',96,40,80,465,'Boysen Paints','2025-02-11','Architectural','Paint store locked; requisition through clerk.'],
['MAT-063','Gypsum Board 9mm 4×8','Type X boards, tapered edge','materials','Finishing Materials','sheets','WH-01',122,50,100,318,'Knauf PH','2025-01-30','Architectural','Interior partitions and ceilings. Keep dry.'],
['MAT-064','Fire Sprinkler Pendant K5.6','UL-listed, 68°C bulb, brass','materials','Plumbing Supplies','pcs','WH-01',0,40,80,342,'APi Fire Supply','2024-08-21','Fire Protection','OUT OF STOCK — expedite for Tower 2 ceiling works.'],
['FRM-001','Steel Form Panel 300×1500','Modular steel panel, 3.2mm skin plate','formworks','Steel Formworks','pcs','WH-01',346,100,200,1150,'RMD Kwikform PH','2022-06-30','Structural','Wall and column gang forms. Degrease before storage.'],
['FRM-002','Steel Form Panel 300×900','Modular steel panel, 3.2mm skin plate','formworks','Steel Formworks','pcs','WH-01',208,80,160,720,'RMD Kwikform PH','2022-06-30','Structural','Beam side and sill forms.'],
['FRM-003','Column Clamp Yoke','Adjustable 300–600mm corner clamp','formworks','Steel Formworks','pcs','WH-01',74,40,80,460,'RMD Kwikform PH','2022-06-30','Structural','LOW — below reorder level.'],
['FRM-004','Pin & Wedge Set','Panel connection pin + flat wedge','formworks','Steel Formworks','sets','WH-01',612,200,400,48,'Formtech Philippines','2023-03-14','Structural','High-wear item — inspect wedges for bending.'],
['FRM-011','Phenolic Plywood 18mm 4×8','F/B grade, 11-ply, 20 uses rated','formworks','Phenolic Boards','sheets','WH-01',77,40,80,1020,'Formtech Philippines','2024-12-05','Structural','LOW — below reorder level. Slab and wall sheathing.'],
['FRM-012','Phenolic Board 12mm 4×8','F/B grade, 9-ply','formworks','Phenolic Boards','sheets','WH-01',55,30,60,760,'Formtech Philippines','2024-12-05','Structural','LOW — beams and column forms.'],
['FRM-021','Scaffold Tube 48.3mm × 6m','Q235 galvanized, coupler-compatible','formworks','Scaffolding Components','pcs','CT-01',418,120,240,640,'RMD Kwikform PH','2023-01-24','Structural','Straighten bent tubes before restocking.'],
['FRM-022','Scaffold Double Coupler','Drop-forged, T-bolt 48.3mm','formworks','Scaffolding Components','pcs','CT-01',848,300,600,95,'RMD Kwikform PH','2023-01-24','Structural','Keep threads oiled.'],
['FRM-023','Scaffold Jack Base','Adjustable 600mm screw jack','formworks','Scaffolding Components','pcs','CT-01',264,100,200,215,'RMD Kwikform PH','2023-01-24','Structural','Base leveling on slabs and ground.'],
['FRM-031','Adjustable Shoring Prop 2–3.5m','Steel prop, 30–34kN safe load','formworks','Shoring Materials','pcs','WH-02',172,60,120,390,'Formtech Philippines','2023-04-19','Structural','Slab formwork support. Check pin wear.'],
['FRM-032','Shoring U-Head','U-head jack 4-way fork','formworks','Shoring Materials','pcs','WH-02',96,50,100,175,'Formtech Philippines','2023-04-19','Structural','LOW — below reorder level.'],
['FRM-041','Timber Form Boards 2×6','Old-stock lumber, mixed lengths','formworks','Shoring Materials','pcs','WH-02',0,0,0,180,'Local Lumber Supply','2022-02-08','General Requirements','Depleted — replaced by phenolic systems. ARCHIVED.','archived']
];
const SEED_LOANS = [
 ['LN-1001','TLE-021',1,'J. Ramos · Equipment Operator','site','PRJ-01',12,-5,null,null,'U-05'],
 ['LN-1002','TLE-031',1,'Engr. P. Ocampo · Site Engineer','site','PRJ-03',20,-8,null,null,'U-05'],
 ['LN-1003','TLE-002',3,'R. Dela Cruz · Foreman','site','PRJ-02',9,-2,null,null,'U-03'],
 ['LN-1004','TLE-001',2,'A. Bautista · Lead Carpenter','employee','PRJ-02',6,4,null,null,'U-03'],
 ['LN-1005','TLE-032',2,'Engr. K. Reyes · Project Engineer','employee','PRJ-04',3,9,null,null,'U-02'],
 ['LN-1006','TLE-042',6,'Scaffold Crew B','site','PRJ-01',5,1,null,null,'U-05'],
 ['LN-1007','FRM-031',40,'Formwork Crew A','site','PRJ-01',8,12,null,null,'U-03'],
 ['LN-1008','TLE-013',6,'M. Garcia · QA Inspector','employee','',2,3,null,null,'U-03'],
 ['LN-1009','TLE-004',4,'C. Domingo · MEP Crew','site','PRJ-03',4,6,null,null,'U-05'],
 ['LN-1010','TLE-023',1,'Concrete Works Crew','site','PRJ-04',10,15,null,null,'U-02'],
 ['LN-0997','TLE-024',1,'R. Dela Cruz · Foreman','site','PRJ-02',34,20,22,'Good','U-03'],
 ['LN-0998','TLE-033',2,'M. Garcia · QA Inspector','employee','',28,14,15,'Damaged','U-03'],
 ['LN-0999','TLE-011',4,'A. Bautista · Lead Carpenter','employee','PRJ-02',16,6,7,'Good','U-03'],
 ['LN-1000','TLE-031',1,'Engr. K. Reyes · Project Engineer','employee','PRJ-04',40,25,26,'Good','U-02']
];
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function seedDemo_() {
  const R = mulberry32(90210), pick = a => a[Math.floor(R() * a.length)], ri = (a, b) => a + Math.floor(R() * (b - a + 1));
  const days = n => new Date(Date.now() - n * 864e5), pad = (n, w) => String(n).padStart(w, '0');
  // ---- reference tables
  const cats = [], subs = [], subId = {}; let sc = 0;
  Object.keys(SEED_CATS).forEach(k => { cats.push({category_id: k, label: SEED_CATS[k].label, code_prefix: SEED_CATS[k].prefix || ''});
    SEED_CATS[k].subs.forEach(s => { const id = 'SUB-' + pad(++sc, 2); subId[k + '|' + s] = id; subs.push({subcategory_id: id, category_id: k, name: s}); }); });
  const supNames = [...new Set(SEED_ITEMS.map(r => r[11]))].sort(), supId = {};
  supNames.forEach((n, i) => supId[n] = 'SUP-' + pad(i + 1, 3));
  const dscId = {}; SEED_DISC.forEach((n, i) => dscId[n] = 'DSC-' + pad(i + 1, 2));
  replaceAll_('Categories', cats); replaceAll_('Subcategories', subs);
  replaceAll_('Disciplines', SEED_DISC.map(n => ({discipline_id: dscId[n], name: n})));
  replaceAll_('Suppliers', supNames.map(n => ({supplier_id: supId[n], name: n})));
  replaceAll_('Units', SEED_UOMS.map(u => ({uom: u})));
  replaceAll_('Projects', SEED_PROJECTS.map(p => ({project_id: p[0], name: p[1]})));
  replaceAll_('Locations', SEED_LOCS.map(l => ({location_id: l[0], name: l[1], type: l[2], project_id: l[3]})));
  const siteProj = {}; SEED_LOCS.forEach(l => siteProj[l[0]] = l[3]);
  // ---- items + opening balances
  const items = SEED_ITEMS.map((r, i) => ({item_id: 'IT-' + pad(i + 1, 4), code: r[0], name: r[1], description: r[2], subcategory_id: subId[r[3] + '|' + r[4]],
    discipline_id: dscId[r[13]], supplier_id: supId[r[11]], uom: r[5], min_level: r[8], reorder_level: r[9], unit_cost: r[10], purchase_date: new Date(r[12]),
    status: r[15] || 'active', remarks: r[14], created_at: days(60 + i), updated_at: days(1 + i % 25)}));
  const byCode = {}, row = {}; items.forEach(it => byCode[it.code] = it); SEED_ITEMS.forEach(r => row[r[0]] = r);
  const bal = {}; const bk = (it, l) => it.item_id + '|' + l;
  SEED_ITEMS.forEach(r => { bal[bk(byCode[r[0]], r[6])] = r[7]; });
  const L = [];
  const push = (ts, type, code, loc, delta, project, party, by, ref, reason) => L.push({ts, type, item_id: byCode[code].item_id, location_id: loc, qty_delta: delta, project_id: project || '', party, user_id: by, reference: ref, reason, note: ''});
  // ---- split some stock out to sites (real ledger transfers)
  const sites = ['SITE-01', 'SITE-02', 'SITE-03', 'SITE-04']; let sp = 0;
  SEED_ITEMS.filter(r => r[3] !== 'tools' && r[7] >= 200 && !r[15]).slice(0, 6).forEach(r => {
    const it = byCode[r[0]], q = Math.floor(r[7] * 0.25), s = sites[sp++ % 4], ref = 'TRF-' + pad(7000 + sp, 5);
    bal[bk(it, r[6])] -= q; bal[bk(it, s)] = (bal[bk(it, s)] || 0) + q;
    push(days(20), 'transfer', r[0], r[6], -q, '', '→ ' + s, 'U-02', ref, 'Site mobilization');
    push(days(20), 'transfer', r[0], s, q, siteProj[s], '← ' + r[6], 'U-02', ref, 'Site mobilization');
  });
  // ---- loans
  const brwId = {}, brws = [], rets = [];
  const loans = SEED_LOANS.map(o => { const it = byCode[o[1]], home = row[o[1]][6];
    if (!brwId[o[3]]) { brwId[o[3]] = 'BRW-' + pad(brws.length + 1, 4); brws.push({borrower_id: brwId[o[3]], name: o[3], type: o[4]}); }
    const issued = new Date(days(o[6]).getTime() + 10 * 36e5), ret = o[8] == null ? '' : new Date(days(o[8]).getTime() + 14 * 36e5);
    push(issued, 'borrow', o[1], home, -o[2], o[5], o[3], o[10], o[0], 'Issued to ' + (o[4] === 'site' ? 'project site' : 'personnel'));
    if (ret) { const rid = 'RET-' + pad(rets.length + 1, 5), k = o[9] === 'Damaged' ? 'damage' : o[9] === 'Lost' ? 'loss' : 'return';
      rets.push({return_id: rid, loan_id: o[0], ts: ret, qty_good: k === 'return' ? o[2] : 0, qty_damaged: k === 'damage' ? o[2] : 0, qty_lost: k === 'loss' ? o[2] : 0, location_id: home, user_id: o[10], note: ''});
      push(ret, k, o[1], home, k === 'return' ? o[2] : 0, o[5], o[3], o[10], rid, RET_REASON[k]); }
    return {loan_id: o[0], item_id: it.item_id, location_id: home, qty: o[2], borrower_id: brwId[o[3]], project_id: o[5], issued_at: issued,
      due_at: new Date(Date.now() + o[7] * 864e5 - 6 * 36e5), returned_at: ret, issued_by: o[10], remarks: ''}; });
  // ---- random daily activity
  const mats = SEED_ITEMS.filter(r => r[3] === 'materials' && !r[15]), cem = SEED_ITEMS.filter(r => r[4] === 'Cement');
  const consum = SEED_ITEMS.filter(r => ['Cement', 'Aggregates', 'Steel', 'Finishing Materials'].indexOf(r[4]) > -1);
  const prj = ['PRJ-01', 'PRJ-01', 'PRJ-02', 'PRJ-03', 'PRJ-04'], ppl = ['U-03', 'U-02'];
  const outWhy = ['Daily works consumption', 'Slab pour — concrete works', 'Rebar cutting and bending', 'Blockworks and mortar', 'Finishing works', 'Backfill and base course'];
  const qFor = (u, hi) => u === 'bags' ? ri(15, hi ? 90 : 60) : u === 'm³' ? ri(3, hi ? 14 : 9) : u === 'pcs' ? ri(30, hi ? 180 : 110) : u === 'sheets' ? ri(8, hi ? 45 : 28) : u === 'rolls' ? ri(1, 6) : u === 'boxes' ? ri(2, 12) : u === 'L' ? ri(6, 28) : ri(4, 40);
  for (let d = 44; d >= 1; d--) for (let k = 0, n = ri(1, 4); k < n; k++) {
    const ts = new Date(days(d).getTime() + ri(7, 17) * 36e5 + ri(0, 59) * 6e4), r = R(), by = pick(ppl);
    if (r < 0.40) { const x = R() < 0.25 ? pick(cem) : pick(consum), p = pick(prj);
      push(ts, 'out', x[0], x[6], -qFor(x[5], R() < 0.3), p, 'Site consumption', by, 'REQ-' + ri(100, 999), pick(outWhy) + ' — ' + p); }
    else if (r < 0.62) { const x = pick(mats);
      push(ts, 'in', x[0], x[6], qFor(x[5], true), '', x[11], by, 'PO-' + ri(400, 900), 'Delivery received and inspected'); }
    else if (r < 0.70) { const x = pick(mats), up = R() < 0.5, q = ri(2, 12);
      push(ts, up ? 'in' : 'out', x[0], x[6], up ? q : -q, '', 'Count variance', by, 'ADJ-' + ri(100, 999), 'Inventory count correction'); }
    else if (r < 0.74) { const x = pick(mats);
      push(ts, 'damage', x[0], x[6], -ri(1, 4), '', 'Write-off', by, 'DMP-' + ri(50, 200), 'Damaged in handling — broken during unload'); }
    else if (r < 0.77) { const x = pick(consum);
      push(ts, 'loss', x[0], x[6], -ri(1, 3), '', 'Write-off', by, 'LST-' + ri(10, 90), 'Reported missing after site audit'); }
  }
  // ---- reconcile: opening/adjust rows so every balance equals its ledger total
  const sums = {}; L.forEach(t => { const k = t.item_id + '|' + t.location_id; sums[k] = (sums[k] || 0) + t.qty_delta; });
  const keys = {}; Object.keys(bal).forEach(k => keys[k] = 1); Object.keys(sums).forEach(k => keys[k] = 1);
  const idToCode = {}; items.forEach(it => idToCode[it.item_id] = it.code);
  Object.keys(keys).forEach(k => { const [iid, lid] = k.split('|'), r = (bal[k] || 0) - (sums[k] || 0);
    if (r > 0) push(days(46), 'opening', idToCode[iid], lid, r, siteProj[lid], 'Opening balance', 'U-01', 'OPN-' + iid, 'Opening balance');
    else if (r < 0) push(days(46), 'adjust', idToCode[iid], lid, r, siteProj[lid], 'Seed reconciliation', 'U-01', 'ADJ-' + iid, 'Inventory count correction'); });
  L.sort((a, b) => a.ts - b.ts); L.forEach((t, i) => t.txn_id = 'TXN-' + pad(i + 1, 5));
  const balRows = Object.keys(bal).map(k => { const [iid, lid] = k.split('|'); return {item_id: iid, location_id: lid, qty: bal[k]}; });
  // ---- audit
  const au = [['STOCK_ADJUSTED', 'MAT-001 · Portland Cement', '+240 bags — delivery PO-0658', 'U-03'], ['ITEM_EDITED', 'TLE-042 · Full Body Harness', 'Changed: reorder_level', 'U-02'],
    ['ISSUED', 'TLE-031 · Total Station', 'Issued to Engr. P. Ocampo — PRJ-03', 'U-05'], ['RETURNED', 'TLE-033 · Laser Distance Meter', 'Returned damaged — written off', 'U-03'],
    ['ITEM_CREATED', 'MAT-064 · Fire Sprinkler Pendant', 'New line item for Tower 2 fit-out', 'U-03'], ['TRANSFER', 'FRM-031 · Shoring Props', 'Relocated WH-02 → SITE-01', 'U-02'],
    ['ITEM_ARCHIVED', 'TLE-051 · Theodolite (Legacy)', 'Marked obsolete', 'U-02'], ['SYSTEM', 'WMS Database', 'Demo dataset initialised', 'U-01']];
  replaceAll_('Items', items); replaceAll_('StockBalances', balRows); replaceAll_('Transactions', L);
  replaceAll_('Borrowers', brws); replaceAll_('Loans', loans); replaceAll_('LoanReturns', rets);
  replaceAll_('AuditLog', au.map((a, i) => ({audit_id: 'AUD-' + pad(i + 1, 5), ts: new Date(days(44 - i * 5).getTime() + 11 * 36e5), user_id: a[3], action: a[0], target: a[1], detail: a[2]})));
  begin_();
  return {items: items.length, txns: L.length, loans: loans.length};
}
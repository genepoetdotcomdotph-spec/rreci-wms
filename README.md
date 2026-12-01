# RR Encabo WMS

Warehouse Management System for **RR Encabo Constructors Inc.**

**Open the app:** https://genepoetdotcomdotph-spec.github.io/rreci-wms/

Version 4.5 · December 2026

## How it is put together
| Part | Where it lives | What it does |
|---|---|---|
| `index.html` | This repository (GitHub Pages) | The app people use: sign-in, dashboard, inventory, transfers, issuance, reports, printing |
| `Code.gs` + the other `.gs` files | Google Apps Script | The back end: checks PINs and roles, reads and writes the Sheet, keeps the audit trail |
| Google Sheet | Your Google Drive (private) | The database: items, stock per place, ledger, loans, prices, users, item photos |

The page sends each request to the Apps Script `/exec` link (`API_URL` near the top of the script in `index.html`). Apps Script answers in JSON. The Sheet is never exposed: every request still needs a signed-in user with the right role.

## What the app does
- Items, stock per warehouse / yard / project site, minimum and reorder levels
- Add / deduct stock, transfer between places, issue equipment and process returns (good, damaged, lost)
- Weighted-average unit cost; inventory value by category and location
- Write-off approvals above a set peso limit, reversals, full audit trail
- A4 PDF slips and reports (issuance slip, transfer slip, count sheet, register, ledger and 10 reports)
- Modern view (menus and dashboard) or Simple view (one "needs attention" list)
- Locations map (approximate pins near each place's town) with warehouses/yards and project sites listed separately
- Inventory **Current / Breakdown** switch: Breakdown shows an item bought at different prices as indented batches
- One photo per item, shrunk in the browser and saved as base64 text in the `ItemPhotos` tab (read only when the item is opened)
- Profile photos: everyone can add their own (Administrators can change anyone's), saved as base64 in the `UserPhotos` tab
- Ledger: filter by person
- Every Print button downloads a PDF instead (A4, portrait or landscape, 0.5 inch margins, logo header and "Page n / N" on every page)
- Full-screen button next to the Modern / Simple switch
- Roles: Administrator, Warehouse Manager, Inventory Clerk, Project Engineer, Equipment Custodian, Viewer

## Files in this repository
| File | Purpose |
|---|---|
| `index.html` | The app page served by GitHub Pages |
| `Code.gs` | Apps Script back end, including the `doPost` API used by `index.html` |
| `Seed.gs` | Demo data (demo PIN `1234` for every user; change it) |
| `Glossary.gs` | Help glossary written into the Sheet |
| `UseThisSheet.gs` | Sheet menu: set up, integrity check, reset demo data |
| `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `favicon-32.png` | Company logo as the app icon (iPhone home screen, Android, browser tab) |
| `manifest.webmanifest` | Lets phones install the page like an app (name, icon, colours) |

The `.gs` files are kept here as a copy. They only run inside Google Apps Script.

## Setting it up from scratch
1. Create a Google Sheet → **Extensions → Apps Script**.
2. Create `Code.gs`, `Seed.gs`, `Glossary.gs`, `UseThisSheet.gs` and an HTML file named **`Index`**, and paste the contents (paste `index.html` into `Index`; the same page works in both places).
3. **Services ＋ → Google Sheets API → Add** (makes saves much faster).
4. Reload the Sheet → menu **RR Encabo WMS → 1. Set up this sheet**.
5. **Deploy → New deployment → Web app** · Execute as: *Me* · Who has access: *Anyone* → Deploy. Copy the `/exec` link.
6. Put that link in `API_URL` inside `index.html` in this repository.
7. **Settings → Pages →** branch `main`, folder `/ (root)` → Save.
8. Check: `<your /exec link>?ping=1` answers `{"ok":true,...}`; then sign in at the GitHub Pages link with PIN `1234` and change it.

**Upgrading from 4.4 to 4.5:** paste the new `Code.gs`, then **Deploy → Manage deployments → edit → New version**. New in 4.5: every save waits 5 seconds with an **Undo** button; a warning when the same entry was made in the last 15 minutes, and a repeated send is never recorded twice; the Administrator can **Edit** a wrong ledger entry (stock follows, old values kept) and **Verify** entries; users can be tied to their **Sites** (Admin → Users → Sites); new report **Activity by Site**. The `EntryChecks` tab is created by itself the first time an entry is verified or edited. Until the new version is deployed, the page hides Edit, Verify and Sites.

**Upgrading from 4.3 to 4.4:** paste the new `Code.gs`, then **Deploy → Manage deployments → edit → New version**. The `ItemPhotos` and `UserPhotos` tabs are created by themselves the first time someone adds a photo (or run menu **1. Set up this sheet** to create it now). Until the new version is deployed, the page simply hides the photo buttons.

When you change `Code.gs`, deploy a **new version of the same deployment** (Deploy → Manage deployments → edit → New version) so the `/exec` link stays the same.

## Safety
- PINs are stored as salted hashes; sign-in sessions expire.
- Only eight functions can be called through `/exec`; everything else is refused.
- One save at a time (script lock); a failed check writes nothing.
- "Back up now" copies the whole Sheet to Google Drive.
- Keep the Google Sheet private. The code in this repository is public; the data is not.

© RR Encabo Constructors Inc.

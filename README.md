# RR Encabo WMS

Warehouse Management System for **RR Encabo Constructors Inc.**

**Open the app:** https://genepoetdotcomdotph-spec.github.io/rreci-wms/

Version 4.3 · December 2026

## How it is put together
| Part | Where it lives | What it does |
|---|---|---|
| `index.html` | This repository (GitHub Pages) | The app people use: sign-in, dashboard, inventory, transfers, issuance, reports, printing |
| `Code.gs` + the other `.gs` files | Google Apps Script | The back end: checks PINs and roles, reads and writes the Sheet, keeps the audit trail |
| Google Sheet | Your Google Drive (private) | The database: items, stock per place, ledger, loans, prices, users |

The page sends each request to the Apps Script `/exec` link (`API_URL` near the top of the script in `index.html`). Apps Script answers in JSON. The Sheet is never exposed: every request still needs a signed-in user with the right role.

## What the app does
- Items, stock per warehouse / yard / project site, minimum and reorder levels
- Add / deduct stock, transfer between places, issue equipment and process returns (good, damaged, lost)
- Weighted-average unit cost; inventory value by category and location
- Write-off approvals above a set peso limit, reversals, full audit trail
- A4 slips and reports (issuance slip, transfer slip, count sheet, register, ledger and 9 reports)
- Modern view (menus and dashboard) or Simple view (one "needs attention" list)
- Roles: Administrator, Warehouse Manager, Inventory Clerk, Project Engineer, Equipment Custodian, Viewer

## Files in this repository
| File | Purpose |
|---|---|
| `index.html` | The app page served by GitHub Pages |
| `Code.gs` | Apps Script back end, including the `doPost` API used by `index.html` |
| `Seed.gs` | Demo data (demo PIN `1234` for every user; change it) |
| `Glossary.gs` | Help glossary written into the Sheet |
| `UseThisSheet.gs` | Sheet menu: set up, integrity check, reset demo data |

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

When you change `Code.gs`, deploy a **new version of the same deployment** (Deploy → Manage deployments → edit → New version) so the `/exec` link stays the same.

## Safety
- PINs are stored as salted hashes; sign-in sessions expire.
- Only six functions can be called through `/exec`; everything else is refused.
- One save at a time (script lock); a failed check writes nothing.
- "Back up now" copies the whole Sheet to Google Drive.
- Keep the Google Sheet private. The code in this repository is public; the data is not.

© RR Encabo Constructors Inc.

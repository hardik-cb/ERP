# ERP — architecture and rules

Read this together with `CLAUDE.md` (working rules) and `docs/CHANGELOG.md` (what changed, when).

## What this is
A billing / ledger app for a jewellery shop (silver, sold by weight). Two codebases kept in sync by hand:

| Folder | What | Stack | Data |
|---|---|---|---|
| `erp/` | Web app (dev/testing, and the same screens as the tablet) | Vite + React | `erp/data/erp.db`, served by a tiny API inside the Vite dev server (`erp/server/`) using `node:sqlite` |
| `erp-mobile/` | Android tablet app | Expo SDK 57 / React Native 0.86 | `expo-sqlite` on the device (database name `erp.db`) |

The web app exists so features can be tested in a browser against a real SQLite file; the tablet app is what the shopkeeper uses. **Every feature must exist in both.**

## Units (never store floats for money/weight)
- Money: integer **paise** (`toPaise`/`fromPaise`). Weight: integer **milligrams** (`toMg`/`fromMg`). Time: epoch **milliseconds**.
- `pct` / `tunch` are REAL (percent). Rates are entered per **kg** (divide grams by 1000).

## Data model (SQLite)
- `party(id, name, description, cash, metal, created_at, deleted)` — `cash`/`metal` are cached **current balances**. Positive = the party owes the shop ("Naam"); negative = the shop owes the party ("Jama"). Unique name among live parties (`deleted = 0`, partial index). Deleting a party is a soft delete (`deleted = 1`).
- `item(id, name, description, pct, rate, rate_mode)` — `rate` in paise; `rate_mode` is `weight` (per kg) or `piece`. Picking an item in a sale prefills `%` and labour.
- `note(id, text, created_at, updated_at, deleted)`: Memory notes (deleted = hidden; `updated_at` = last edit, NULL if never edited — shown as the note's time).
- **Inventory:** `stock_adjust(id, item_name, amount mg signed, reason, note, ts, created_at, deleted)` and `meta(key, value)` (`stock_start` = when stock counting began). An item's stock (net grams) is **computed**, never stored: Σ net weight of purchase lines − Σ net weight of sale lines (live bills created after `stock_start`, items matched by lower-cased trimmed name) + Σ live adjustments (`getStock`, `getItemStock`, `getStockMap` in `db.js`). Bill edits/deletes therefore need no stock bookkeeping. Only the purchase form shows stock (line under each item); the sale form does not.
- **UI shell (2026-11-29 redesign; Stock tab 2026-11-30; 2026-12-09 Home):** main screens (Home, Ledger, Parties/Items, Stock; Memory opens from the Home header) sit above a bottom tab bar; the New buttons (sale, purchase, payments, note, party, item) are on Home (`HomeActions`), there is no (+) sheet any more — M `components/TabBar.js` wrapped around those screens by `withTabs()` in `App.js`; W `components/Shell.jsx` (left menu on wide screens). Colours come only from the theme tokens (M `src/theme.js`, W CSS variables in `App.css`); Naam/Jama colours via `sideColor()` / the `naam`/`jama` tokens. Highlight cards/tiles/pills use the `hero` token — brass gold with dark `heroInk` text since 2026-11-30 (`heroAccent` for icons on it). Keep both apps' palettes identical.
- **Per-customer %:** the sale form prefills an item's % from the last bill of that party containing the item (`getPartyItemRates`, read from `bill_item`), falling back to `item.pct`. **Per-customer labour** works the same way (`getPartyItemLabour(partyId, kind)`, API `/api/party/:id/labour`): the labour rates (per piece / per kg) of the party's last line of the item that had labour, else the item's default; piece counts are not copied (a count already typed on the line is kept). Applied when an item is added and when the party is picked.
- `bill(bill_no, party_id, bill_ts, kind sale|purchase, remark, prev_cash, prev_metal, total_labour, total_weight, settlement_type none|pase|metal, settlement_rate, settlement_amount, received, balance, bhav_katna, bhav_katna_wt, metal_balance, status final|deleted, created_at)`; `bill_item` lines; `bill_metal_row` (metal given: wt, tunch, net_wt). Bill numbers are `MAX(bill_no)+1`, one sequence for sales and purchases (deleted numbers are not reused). Deleting a bill is `status = 'deleted'`.
- **Purchase** (`bill.kind = 'purchase'`): same form, columns and calculations as a sale (columns hold the typed values; `received` = cash **paid** to the party), but its **ledger rows carry the opposite sign** (`billSign`, `billEffects().ledger`), so it adds to what the shop owes the party (Jama). Prints say PURCHASE with voucher `P…`. The per-party last % is kept separately for sales and purchases (`getPartyItemRates(partyId, kind)`).
- `ledger(tno AUTOINCREMENT, epoch, party_id, bill_no NULL, type cash|metal, kind, amount signed, balance_after (snapshot when written — lists/statements compute balances from the live entries instead, see `getTransactions`), voided, chain, detail, txn_no)` — one row per cash/metal movement. Every live bill has at least one row: a save/edit that changes nothing writes a zero cash row (`writeLedger`; older bills fixed by `listUnlistedBills` at start-up), because the lists are read from the ledger. The party balances are updated in the same DB transaction as every ledger write.
  - `kind`: `bill`, `received`, `edit_reversal`, `edit_bill`, `edit_received`, `delete_reversal` (sales); `opening`; `txn_in`, `txn_out`, `txn_edit_reversal`, `txn_delete_reversal` (Transaction In/Out).
  - `voided`: 0 live, 1 replaced by an edit, 2 deleted. `chain`: links every version of one Transaction In/Out (used for its edit log). A Transaction In/Out's rows share `epoch` = the transaction's **date picked on the form** (edits keep it unless changed; `writeTxnRows` keeps (party, epoch, kind) unique), and its edit log is built from the rows in written order (`getTransactionLog`). `txn_no`: the Transaction In/Out's **number** (since 2026-12-10 **one shared sequence with bill numbers**: a new sale, purchase or transaction takes `max(MAX(bill.bill_no), MAX(ledger.txn_no)) + 1` — `NEXT_NO_SQL` in `db.js`; numbers given before stay as they were, an edit keeps it, a delete leaves a gap; shown as `Transaction In #5`, voucher `T0000005` on prints). Older rows are numbered at start-up by `numberTransactions` (chain order = order first saved). `detail`: JSON of what was typed on a Transaction In/Out (`cash`, metal `rows`, `katnaWt`, `rate`) — the rows' `amount` is only the net change.
- Migrations are additive: `PRAGMA table_info` + `ALTER TABLE … ADD COLUMN` in `init()` of `db.js`. Never make a destructive migration — the tablet holds the shopkeeper's real data.

## Calculation rules (`src/calc.js`, identical in both apps)
- Packaging weight per item = `round(Σ qnt × wtG)`; net weight = `max(qty − packaging, 0)`; billed ("Silver") weight = `net × pct / 100`.
- **Retail sale** (`bill.retail = 1`, items `retail: true`): net weight keeps a fraction of .1–.5 g and rounds .6–.9 g up (`retailRound`); shown with decimals (`netShown`). Ordinary bills show whole grams.
- Labour is a list per item (`item.labour = [{mode, rate, qty, ratePerKg}]`, read with `labourRows`, which also accepts the old single object). Weight labour = `ratePerKg / 1000 × net weight` (net, not billed weight); piece labour = `rate × pieces`; the item's labour is the sum. Stored in `bill_item.labour_json` (old columns hold the first row).
- Each item's labour and billed weight are **rounded per item**; totals are the sum of the rounded values (so printed columns add up).
- Metal given row: net = `round(wt × tunch / 100)`.
- **Pase** (shown as **Rupee** in the UI and prints since 2026-12-03; stored as `pase`): `base = rate × weight / 1000`, total = base + labour.
- **Bhav (rate)**: typed per settlement in `RateField`; the live value (Silver 99.99 ask, Rs/kg) comes from `liveRates.js` (WebSocket with REST fallback) and is only copied in when the user presses *Use live*.
- **Metal**: `delta = metal fine − bill weight`. Bhav katna (optional) prices only the grams the user types (`katnaWt`, capped at |delta|; `undefined` = whole difference, how old bills were saved) at `rate/1000`; the unpriced remainder stays as a **metal balance** (grams). Total cash = priced value + labour.
- A bill's effect on the party: cash `+settlement amount − received` (no settlement: the labour total); metal: all bill weight if no settlement, the metal balance for a Metal settlement, nothing for Pase. A **purchase** is the same with every sign flipped (`billSign(kind) = −1`).

## Edit / delete / history
- Editing or deleting a sale writes **reversal rows** and keeps the originals (audit trail); the bill keeps its number and party.
- Transaction In/Out (cash and/or metal paid in or out without a sale): *In* deducts from what the party owes, *Out* adds. Metal can be metal rows (weight × tunch → fine) and/or **Bhav katna** grams settled at a typed bhav: the grams reduce the metal owed and their value moves to the cash side (added to cash owed unless entered as Cash in the same transaction; mirrored for *Out*) — see `transactionEffect` in `calc.js`. Edit/delete use reversal rows + `voided` + `chain`.
- **Lists show only the current version** of each entry: deleted items, edit/reversal rows and superseded versions are hidden (`getTransactions`). A sale's current version = the rows with the newest epoch among its bill/received/edit_bill/edit_received/edit_reversal rows (an edit of a fully-paid sale writes no reversal row, so the reversal alone is not enough). Each opened sale / transaction shows an **edit log** at the bottom (`getBillLog`, `getTransactionLog`) — never in a printout.
- Opening balance edits (Alter Party) shift the party balance and the running `balance_after` values; they are not logged.

## Screens and navigation
Both apps use a single `screen` state in `App` (no router): `'list'`, `'new'`, `'newPurchase'`, `{ newFor: party, kind?: 'purchase' }`, `{ billNo, edit?, back? }`, `{ estimate: billNo, back? }`, `'transactions'`, `{ txn: 'in'|'out', party, txnId? }`, `{ newFor: party }`, `{ statement: true }`, `'stock'`, `{ stockItem: name }`, `{ owed: 'collect'|'pay' }`, `{ balance: partyId, back }`, `{ partyDetail: id, back? }`, `{ stockAdjust: true, name?, back }`, `'alterParty'`, `'addParty'`, `{ partyDetail: id }`, `'alterItem'`, `'addItem'`, `{ itemDetail: item }`. Mobile also maps Android back (`BackHandler`) up one level. `back` on a screen object says where ← returns.

Sale list → bottom pills: **Add Sale**, a round **+** (pop-out: Alter Party / Alter Items), **Transaction**. Transactions screen: totals, party search, from/to dates, print (statement), per-party pills (Transaction In / Out / Add Sale). Cards open the sale or the transaction (view → Edit / Delete).

## Printing
- **Estimate** ("Rough Estimate", A4 portrait): per bill — numbered items with `Box :qnt x wt,` packing line, labour (`/kg` or `/pc`), katna row, Payment lines (metal given / Pase / cash received), Prev Bal and Final Balance (Naam/Jama). Shop name comes from `SHOP_NAME` in `src/data.js`.
- **Statement**: for the Transactions filter (party + date range): every sale as its full estimate and every Transaction In/Out / opening balance as a voucher, oldest first. Voucher lines come from `txnLines` (`src/txn.js`): cash, **one line per metal row** (`Metal received 50g x 92% = 46g fine`), bhav katna. The statement page has Download, Share (mobile) and **Print** (receipt printer).
- **Balance slip** (party's current cash + silver): W `Balance.jsx`, M `src/balance.js` + `components/Balance.js`, receipt `buildBalanceReceipt`. Duplicated like the estimate.
- Web: React components (`EstimateSheet.jsx`, `Statement.jsx`) + browser print → "Save as PDF" (file name `<party>-<date>`). Mobile: HTML strings (`src/estimate.js`, `src/statement.js`) shown in a WebView with SAVE (system print dialog) and SHARE (`expo-print` → `expo-sharing`). **The two layouts are duplicated — change both.**

## Receipt printer
- 80 mm ESC/POS thermal printer on raw TCP port 9100. Its IP is **discovered** (last working address, else a /24 scan for a device answering DLE EOT 1) and cached — `RECEIPT_PRINTER` in `src/data.js` is only the first-time guess. Mobile: `modules/receipt-printer` + `src/printer.js`; web: `server/printer.js` (cache `data/printer.json`). Receipt text comes from `src/receipt.js` (shared, 48 columns, ASCII only). Web sends through the dev server (`POST /api/print`); mobile through the native module `erp-mobile/modules/receipt-printer`. Keep the receipt in step with the estimate layout when either changes. `buildReceipt(bill)` prints one estimate; `buildStatementReceipt({items, balances, party, from, to})` prints the Transactions statement (each sale as its estimate, each Transaction In/Out / opening balance as a voucher with Prev Bal, cash, one line per metal row `wt x tunch = fine`, bhav katna and Final Balance). Both share `writeHeader` / `writeEstimateBody`. `buildTxnReceipt(t)` (from `getTransaction`) prints one Transaction In/Out. Header of every receipt: `OM_HEADER` picture → `LOGO` picture (DD Jewellers, half width; printed notes `buildNotesReceipt` use it shrunk to 30%, `notesLogo()`) → title. `printReceipt` / `printStatement` / `printTransaction` in `src/printer.js` (both apps) find the printer and send the bytes. The A4 layouts use the same header order with `src/logo.js` (`DD_LOGO` PNG data URI, identical in both apps).

## Code that is duplicated on purpose (keep in sync)
- `erp-mobile/src/db.js` is the **source of truth**. `erp/server/db.js` is generated from it:
  ```bash
  sed -e "s#expo-sqlite#./sqlite-node.js#; s#'./id'#'../src/id'#; s#'./calc'#'../src/calc'#" erp-mobile/src/db.js > erp/server/db.js
  ```
  (`erp/server/sqlite-node.js` adapts `node:sqlite` to the expo-sqlite API.) Restart the Vite dev server after changing DB code.
- `src/calc.js`, `src/txn.js`, `src/data.js`, `src/id.js`, `src/receipt.js`, `src/liveRates.js`, `src/logo.js`, `src/noteMath.js` (Memory note Multiply tooltip), `src/fuzzy.js` (fuzzy name search: `fuzzyFilter(list, query)`, used by every party / item search) are identical in both apps.
- Components exist twice (`.jsx` web / `.js` React Native) with the same props.

## Run / build / test
- Web: `cd erp && npm run dev` → http://localhost:5173 (API in `server/api.js`, DB in `erp/data/erp.db`, git-ignored — **real data**).
- Tablet APK (local, no Expo account): `cd erp-mobile/android && JAVA_HOME=/opt/homebrew/opt/openjdk@17 ANDROID_HOME=$HOME/Library/Android/sdk ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a`, then copy `app/build/outputs/apk/release/app-release.apk` to `erp-mobile/erp-mobile.apk` (git-ignored). Install with `adb install -r erp-mobile/erp-mobile.apk`.
- Compile check without a device: `cd erp-mobile && npx expo export --platform android --output-dir <tmp>`.
- **Keep the user's data on updates:** the APK is signed with `erp-mobile/android/app/debug.keystore`. An update only installs over the old app (keeping its SQLite data) if the **same key** signs it. `android/` is generated (git-ignored): do **not** run `expo prebuild --clean` or delete `debug.keystore`; **back the keystore up outside git**. Keep `applicationId com.hardikverma.erpmobile`. Migrations must stay additive.
- Testing used throwaway rows named `ZZ …` in the web DB, deleted afterwards with `sqlite3`; never touch the user's real parties/bills. Web UI was driven in the browser pane; mobile is compile-checked, and verified on the tablet by the user.

## Android specifics
- The APK runs **edge-to-edge**: the window is not resized when the keyboard opens. Every mobile popup must use `PopupFrame` and every form screen must wrap its ScrollView in `KeyboardScreen` (both pad by the keyboard height), or inputs near the bottom get covered.
- Icons on mobile come from `src/components/Icon.js` (react-native-svg). Do not use emoji or arrow characters as icons — Android draws emoji as colour pictures.
- **Live bhav in the background** (`erp-mobile/modules/bhav-live/`, local Expo module, Kotlin): foreground service + home-screen widget + boot receiver. It re-implements the feed rules of `src/liveRates.js` natively (it must run without JS) — change both together. Add a widget/notification change there, not in `android/` (generated, git-ignored).

## Cloud backup, restore, app update (2026-12-02)
- Private Backblaze B2 bucket (`B2_BUCKET`), accessed with the **B2 native API** from the shared `src/b2.js` (identical in both apps; plain `fetch`, pure-JS SHA-1). The S3 endpoint is not used by the apps (it would need SigV4 signing in React Native).
- Layout: `backup/tablet/erp-YYYY-MM-DD.db` (tablet), `backup/web/erp-YYYY-MM-DD.db` (web dev server), `app/*.apk` (tablet builds). One backup file per day, newest **7 days** kept (`BACKUP_KEEP_DAYS`, `pruneBackups` also deletes replaced versions).
- M `src/backup.js` + `components/Settings.js` + native module `modules/app-updater` (installer intent, FileProvider, install permission). W `server/backup.js` + `components/Settings.jsx`. Settings opens from the gear on the Sales home and the *Settings* chip in Memory; screen `'settings'` / `{ settings: true, back }`.
- Restore replaces the whole database after checking the file (integrity_check + required tables) and saving the current data locally first (`pre-restore-<ms>.db`, newest 3; M `Documents/`, W `data/`); then `rerunMigrations()` (from `db.js`) brings an older backup up to the current schema.
- Keys: root `.env` (`B2_*`, read by the web server and `erp/scripts/upload-apk.mjs`); `erp-mobile/.env` (`EXPO_PUBLIC_B2_*`, baked into the APK at build). Only the bucket-limited key goes into the apps — never `B2_MASTER_*`.
- Release flow: build APK → copy to `erp-mobile/erp-mobile.apk` → `cd erp && node scripts/upload-apk.mjs` → tablet: Settings → Check for updates → tap the version → Android installer (same signing key keeps the data).

- Mobile popups: use `Alert` from `src/alert.js` (drawn by `components/AlertHost.js`, styled like the web `ConfirmHost`), never `Alert` from `react-native`.

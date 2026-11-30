# Changelog

Newest entries at the bottom of each month's block; dates are `YYYY-MM-DD` (IST, from the session transcript).
**Rule:** every change gets an entry here — date, feature, what changed (see `CLAUDE.md`). `W` = web (`erp/`), `M` = mobile (`erp-mobile/`).

---

## 2026-07-26 — Web billing form (first version)
Feature: React (Vite) sale-entry screen built from the shopkeeper's wireframes, to be moved to React Native later.
- Top bar with invoice no., date, time. Party search with previous dues chips (Rs / gm).
- Item rows: quantity, packaging weight, net weight, %; `+ Search item to add…`; item list replaced by the real items (Chaurasi, Bichya jahalar, PK lacche, kade fansi, Jodpuri, chain, singa puri).
- Packaging popup (rows of qnt × wt) deducted from quantity; Labour popup (per piece `Rs10 x 10pc`, or per kg applied to **net** weight, not the billed weight).
- Pase / Metal settlement popups (extra/less metal, bhav quoted **per kg**), shown as an expandable applied chip with ✕; signed **Total** instead of take/give; Received, Total / Received / Balance box.
- Rounding: net weight floored; Rs and weight rounded in totals; round-off rows removed. Layout made edge-to-edge (no page border), header aligned.
Fixes this day: new item reusing the previous row's values (autofill → `autoComplete="off"`), last saved row copied to first / delete of first row (duplicate ids → `createId` with `crypto.randomUUID`), wrong totals, dropdown bleed-through.

## 2026-07-27 — React Native (Expo) app on the Android tablet
Feature: same UI ported to `erp-mobile/` (Expo, sibling folder) and installed on the connected Android tablet via Expo Go; run/install commands given.

## 2026-10-03 — Local storage, ledger, sale list, edit/delete, estimate PDF
Feature: **SQLite storage** (`expo-sqlite` on device; `node:sqlite` + API in the Vite server for web, file `erp/data/erp.db`).
- Tables `party`, `item`, `bill`, `bill_item`, `bill_metal_row`, `ledger` (every cash/metal movement as its own signed row with `tno`, epoch, bill no, kind, balance after). Cash due and cash received are separate ledger rows; metal is only booked when no settlement closed it. Save button on the form. (W+M `db.js`, `calc.js`; W `server/`)
- Party and item lists read from the DB, with create-on-the-fly; no hard-coded names.
- **Sale list** home screen (cards, UNPAID/PARTIAL/PAID badges, search, Add Sale pill); tap a card → read-only bill with **Edit** (reversal-based audit trail, same bill no.).
- ⋮ menu on cards: Edit / **Delete** (soft delete; ledger reversed).
- **Bhav katna** option in the Metal settlement (off = unpriced metal stays as a metal balance; on = priced at the rate). Metal balance shown as "Metal balance" / "Metal we owe".
- **Operations** pill + Add Party (name, description, cash, metal → opening ledger rows) and Add Items (name, description, %, labour rate per kg / per piece) forms; picking an item prefills % and labour. (Later replaced by Alter Party / Alter Items, 2026-11-03.)
- `Rs` prefix on Balance.
- **Print button → "Rough Estimate"** PDF modelled on the shopkeeper's paper bill (photo IMG_0778): A/C of, voucher no., date, Description / Gr. Wt. / L. Wt. / Net Wt. / T+W / Pc / Labour / Silver / Amount, totals, Prev Bal / Final Balance (Naam/Jama). Web: preview page with a Save button (browser Save as PDF). Mobile: PDF through `expo-print` + share sheet via `expo-sharing`.
- Estimate heading changed to the shop name; **`Box :3x25.55,`** packing line under each item name; Pc column / `500/pc` for piece labour.
- Debug APK builds: `erp-mobile.apk` via local Gradle. Explained that updating with the same signing key keeps the SQLite data.

## 2026-10-24
- Adding an item no longer pre-fills quantity with `0` (empty field). (W+M `App`)
- Shared PDF file name is now `<party name>-<bill date>` (mobile: file renamed with `expo-file-system`; web: page title). 

## 2026-10-25 — Estimate redesign, payment lines, partial bhav katna
- Estimate: numbered items, light row borders, much smaller A/C-of/Remark box, **portrait** A4 (was landscape). (W `Estimate`, M `estimate.js`)
- Stamp column removed. **Payment box** lists what the customer gave: metal rows (`Metal given 400g x 92%` → fine), Pase, bhav katna, cash received. (`calc.js paymentLines`)
- Per-item rounding: each item's Silver/Amount rounded, totals = sum of rounded values; the sale form totals follow the same rule (`grandTotals`).
- Packaging weight is **rounded to a whole number per item** before it is deducted.
- **Bhav katna takes a typed weight** ("Katna wt (g)"): only that many grams are priced at the rate, the remainder stays a metal balance. New column `bill.bhav_katna_wt`; `metalSettlement({…, katnaWt})`; `billEffects` books the remaining metal to the party. Old bills keep pricing the whole difference. (W+M `MetalPopup`, `calc.js`, `db.js`)
- Bhav katna is shown as its own **row of the estimate table** and its cash is added into the Amount total (negative if extra metal was given).
- Mobile: tapping print opens an **in-app preview** (WebView) with **SAVE** (system print dialog → Save as PDF) and **SHARE**.

## 2026-10-31
- Metal given rows round **to the nearest gram** (`round(wt × tunch / 100)`), was floor (e.g. 83 g × 40.40 % = 34 g). Stored `bill_metal_row.net_wt` uses the same function. (`calc.js`, `db.js`)

## 2026-11-03 — Transactions, statements, Alter Party / Items, edit log
**Transactions screen** (new bottom pill on the Sale list)
- Lists every ledger movement (latest first) with date/time, party, what it was, cash/metal amounts and balance after; party search with dropdown, **From/To** date pickers; cards open the sale or the transaction. No +/- signs on amounts (colour shows direction). Totals boxes on top: *Current cash/metal* of the selected party, or *Total* of all parties, in Naam/Jama.
- With a party selected: pills **Transaction In**, **Transaction Out**, **Add Sale** (opens a new sale with that party chosen).
- **Transaction In/Out** = cash and/or metal paid in (deducts from what the party owes) or out (adds). Form: party (read-only), cash, metal, Save. Opening a saved one → read-only with **Edit** and **Delete** (warning first). Edit/delete use reversal rows; `ledger.voided`, `ledger.chain` added. (`addTransaction`, `updateTransaction`, `deleteTransaction`, `getTransaction`)
- Sale view gets **Delete** next to Edit (warning). Web delete confirmations now use an in-app dialog (`ConfirmHost`) because the browser confirm box could be blocked.
- Print button on the top bar of a saved sale (opens the estimate preview). Removed the ↗ / ⋮ icons from the sale top bar and the "Pdf" button from the Sale list header.

**Statements (PDF)**
- Print button next to From/To → **statement** of the filtered party/date range. First a concise table, then (same day) **detailed**: every sale as its full estimate, every Transaction In/Out / opening balance as a voucher with Prev Bal / amount / Final Balance, oldest first. File name `<party>-<from>-to-<to>`. (W `Statement.jsx`, `EstimateSheet.jsx`; M `statement.js`, `Statement.js`; `getStatement`). Date range now survives opening a bill/transaction.

**Alter Party / Alter Items** (replaces Operations)
- Search bar + full list + bottom **Add Party / Add Items** pill; tap a party → view with **Edit** (name, description, opening cash/metal — changes the current balance by the same amount) and **Delete** (refused while the party has live sales/transactions; soft delete). Same for items (edit %, rate, per kg/piece; delete keeps old bills). Party delete = `party.deleted`; unique name only among live parties. 
- Sale list: the Operations pill became a round **+** that pops out *Alter Party* and *Alter Items* (Operations page removed).

**No edit/reversal clutter + edit log**
- Transactions list and statements show only the **current version** of each sale/transaction (deleted, edit and reversal rows hidden); sales are dated by bill date; a sale's cash+metal sit on one card.
- Opening a sale or a Transaction In/Out shows an **Edit log** at the bottom (created / each edit with previous and new amounts) — on screen only, never printed. (`getBillLog`, `getTransactionLog`, `EditLog`)

## 2026-11-03 — Transaction In/Out: metal popup with weight × tunch and Bhav katna
Feature: a Transaction In/Out can settle metal the way a sale does — metal rows and/or Bhav katna — instead of a plain grams box. Cash field unchanged.
- **Metal popup** (W `TxnMetalPopup.jsx`, M `TxnMetalPopup.js`): rows of weight × tunch (nt wt = fine, rounded), and a **Bhav katna** toggle with *Katna wt (g)* and the bhav (Rs per kg, `LIVE_METAL_RATE` default). Shows metal fine, metal settled, and the cash value of the katna grams. The form shows a one-line summary under a **Metal** button.
- **Rules** (`calc.js transactionEffect`, identical in both apps): *In* — fine metal and katna grams are deducted from the metal the party owes; the katna grams' value (`rate/1000 × grams`) is **added to the cash owed unless the same transaction also enters it as Cash** (e.g. 100 g owed, customer pays for 20 g: metal −20 g, cash +value; entering the value as Cash cancels it). *Out* is the mirror image (metal added, value deducted from cash owed). Katna needs a rate.
- DB: new column `ledger.detail` (JSON `{cash, rows, metal, katnaWt, rate}`) on a transaction's rows so it can be viewed/edited; the ledger rows still carry the net cash and metal change. `addTransaction` / `updateTransaction` take `{cash, rows, katnaWt, rate}` (plain `metal` grams still accepted); `getTransaction` returns `detail` (rebuilt from the rows for older transactions); `getStatement` and `getTransactionLog` include it. Migration is additive.
- Statement voucher now lists the lines (Cash received/given, Metal received/given (fine), Bhav katna … = cash value + metal grams) between Prev Bal and Final Balance; the edit log describes a transaction as typed ("Rs 4,560 cash · 46g fine · bhav katna 20g @ Rs 2,28,000/kg"). (`txn.js describeDetail`, `txnLines`)

## 2026-11-03 — Transaction In/Out form shows the party's cash and metal
- The form now shows the party's **current cash and metal** (Naam/Jama) in two boxes under the party name, and, while entering or editing, an **After:** line with what they become once this transaction is saved (edit: the saved version's effect is taken back first). Uses `getPartyDues` and `transactionEffect`. (W `TransactionForm.jsx` + `App.css`, M `TransactionForm.js`)

## 2026-11-19 — Transactions list: one tile per sale
- A sale that was billed and had cash received on it showed as two tiles (Sale #N and "Received on sale #N"). It is now **one tile**: Cash (billed), **Received**, Metal, with the balances after the sale. `getTransactions` groups every live ledger row of a sale by `bill_no` (kind `bill`) and returns a new `received` field (positive rupees); Transaction In/Out and opening entries are unchanged. (W+M `db.js`; W `Transactions.jsx`, M `Transactions.js`)

## 2026-11-19 — Multiple labour charges per item; bottom pills fit phone screens
- **Labour is a list** like packaging: the Labour popup has rows (Rs + per **kg**/**pc** toggle + pieces + amount) and a **+** to add more; rows without a rate are dropped on save. `item.labour` is now an array `[{id, mode, rate, qty, ratePerKg}]`; `calc.js` adds `labourRows(item)` (also accepts the old single object / null), `labourRowCharge`, `labourRowText`; `labourCharge` sums the rows (per-kg rows on net weight). Item button shows all charges joined with " + ". Item prefill creates a one-row list. (W+M `LabourPopup`, `ItemRow`, `App`)
- DB: new column `bill_item.labour_json` (JSON of the rows); the old single-labour columns keep the first row. `getBill` reads `labour_json`, or the old columns for bills saved before (additive migration).
- Estimate: Labour column lists every charge ("10/pc, 1,000/kg"); Pc column is the sum of the per-piece quantities. (W `EstimateSheet.jsx`, M `estimate.js`)
- Phone-width layout: the bottom pills (Sale list and Transactions: Transaction In / Out / Add Sale) share the width and wrap long labels instead of running off both edges (W `App.css` media query ≤ 600 px; M `Transactions.js` pills `flex: 1`). Transactions date fields shrink so the print button stays on their row.

## 2026-11-20 — Payment In / Payment Out in the + menu
- The round **+** on the Sale list now pops out **Payment In** and **Payment Out** above Alter Party / Alter Items. They open the Transaction In/Out form without a party: the party is picked there with the usual party search (with `+ Add`), then cash / metal (popup) as before. Current cash/metal and the after-preview appear once a party is picked; saving without a party shows "Select a party first." Saved entries are ordinary Transaction In/Out (`txn_in` / `txn_out`) and show up in the Transactions list. Back/Save return to the Sale list. (W `SaleList.jsx`, `TransactionForm.jsx`, `App.jsx`; M `SaleList.js`, `TransactionForm.js`, `App.js`)

## 2026-11-20 — Android: keyboard never covers inputs; SVG icons instead of emoji
- **Keyboard (M only):** the app runs edge-to-edge (`edgeToEdgeEnabled=true`), where Android does not resize the screen for the keyboard, so popups and the bottom of forms were hidden behind it. New `PopupFrame` (Modal + `KeyboardAvoidingView` padding + scrollable card, used by the Packaging, Labour, Pase, Metal and transaction-metal popups) and `KeyboardScreen` (wraps the ScrollView of Add Party, Add Items, Party / Item detail and Transaction In/Out forms); the sale form's `KeyboardAvoidingView` now pads on Android too (it was iOS-only).
- **Icons (M only):** emoji / arrow glyphs (🖨 📦 🔍 ↗ ⋮ ← × ⌄) replaced by line icons drawn with **react-native-svg** (new dependency, native → needs a rebuilt APK) in `Icon.js`, same shapes as the web app's SVG icons.
- Note: `erp-mobile/node_modules` had disappeared between sessions; restored with `npm ci` from the lockfile.

## 2026-11-20 — Live bhav feed (test page)
- New shared client `src/liveRates.js` (identical W/M): `subscribeLiveRates(onChange, { wsUrl, restUrl })` connects to the WebSocket stream `wss://scapedws-production.up.railway.app/ws/stream` (the `ws://` address is refused) and handles its messages `initialStore` (full snapshot: liveRates, workerPublishCoin, contact/reference details, lastUpdate), `workerPublish` (rates: products + refProduct, ~1/s) and `workerPublishCoin` (coins). **Fallback:** REST `GET /api/latest` polled every 5 s while the stream is not connected, errors, closes or is silent for 20 s, and for the first 5 s if no stream data has arrived; the stream is retried every 15 s and polling stops as soon as it delivers again.
- The provider sends no CORS headers, so the web app's REST fallback goes through the dev server: `GET /api/live-latest` in `erp/server/api.js` (server-side fetch). The tablet calls the REST URL directly.
- **Live Bhav (test)** page from the + menu (W `LiveBhav.jsx`, M `LiveBhav.js`): status (Live · WebSocket / REST fallback / Connecting / Offline), feed and received time, update count, last error, a *Test REST fallback* switch (points the stream at a refused address), tables of Rates (buy/sell/bid/ask/high/low/diff/time), Reference market (gold, silver, next, XAUUSD, XAGUSD, INR spot…) and Coins, and the raw JSON of everything returned. Not yet wired into the Pase/Metal bhav (still `LIVE_METAL_RATE`).
- Mobile page compiles; the APK was not rebuilt this time.

## 2026-11-20 — Live bhav in the popups; Bhav button; Indian commas
- The hard-coded `LIVE_METAL_RATE` (228000, `src/data.js`) is removed. The LIVE value in the Pase, Metal (bhav katna) and Transaction metal popups is now the live **Silver 99.99 ask** (Rs/kg) from the feed (`silverAsk` in `liveRates.js`), through one shared connection (`watchLiveRates`, closed 30 s after the last user; `useLiveBhav` hook per app — the web passes `/api/live-latest` as REST fallback).
- New `RateField` (W `RateField.jsx`, M `RateField.js`): live bhav line (green dot = WebSocket, amber = REST fallback / delayed, "connecting…" when none yet), the bhav field the user types in, and a **Use live** button right of it that copies the live bhav into the field. New settlements start with an **empty** bhav field (was 228000); saved bills keep their rate.
- Bhav numbers show **Indian commas** (`groupIN` / `ungroup` in `calc.js`): in the field while typing (stored without commas) and in the "Rs … x … = Rs …" lines and the transaction metal summary. Web fields are `type="text" inputMode="decimal"`.
- The Live Bhav page moved from the + menu to a **Bhav** button left of the search icon in the Sale list header (hidden while searching); its title is now "Live Bhav".

## 2026-11-20 — Android: always-live bhav in a notification and a home-screen widget
Feature (M only — Android; the web has no equivalent): the Silver 99.99 ask stays live even when the app is closed.
- New local Expo module `erp-mobile/modules/bhav-live/` (auto-linked from `./modules`, its AndroidManifest merges into the app — no `expo prebuild` needed, `android/` and the keystore untouched):
  - `BhavService` — foreground service (`specialUse` type) with OkHttp: WebSocket `wss://…/ws/stream` (reads `workerPublish` / `initialStore`), REST `/api/latest` polled every 5 s while the stream is down or silent 20 s, reconnect every 15 s (same rules as `src/liveRates.js`). Permanent low-priority notification "Silver 99.99 · ₹ 1,55,742 — Live · time" with a **Stop** action; redraws on value/source change or every 30 s.
  - `BhavWidgetProvider` — home-screen widget "SILVER 99.99 · BHAV / ₹ 1,55,742 / ● Live · time" (3×1, resizable), redrawn by the service; shows the last value when stopped. Tap: opens the app, or restarts the live bhav when stopped.
  - `BhavBootReceiver` — restarts it after reboot / app update if it was on. `BhavState` (SharedPreferences): enabled flag (default on), last value/source/time, Indian number format.
  - `BhavLiveModule` — JS bridge `start` / `stop` / `isEnabled`; `index.js` exposes `startBhavLive` (asks the Android 13+ notification permission), `stopBhavLive`, `isBhavLiveEnabled`, `resumeBhavLive`. No-op on web / Expo Go.
- `App.js` calls `resumeBhavLive()` on start; the Live Bhav page has a switch "Live bhav in background (notification + home-screen widget)".
- Permissions added: FOREGROUND_SERVICE, FOREGROUND_SERVICE_SPECIAL_USE, POST_NOTIFICATIONS, RECEIVE_BOOT_COMPLETED. Uses some battery/data while running (user's choice: always live).
- Build note: Gradle calls `node` for autolinking; while Homebrew's `node` is broken, build with `PATH=/opt/homebrew/opt/node@22/bin:$PATH`.

## 2026-11-20 — Android: live bhav on the lock screen (Live Updates)
- The live bhav notification is now shown in full on the **lock screen** on every Android version: new channel `bhav_live_v2` (IMPORTANCE_DEFAULT but silent — no sound/vibration, lock-screen visibility public; the old low-importance `bhav_live` channel is deleted, because Android hides "silent" notifications on the lock screen), `VISIBILITY_PUBLIC`.
- **Android 16+ Live Updates**: the notification requests promotion (`setFlag(FLAG_PROMOTED_ONGOING)` and the `android.requestPromotedOngoing` extra for 16 QPR+) and sets `setShortCriticalText("1,55,742")`, so it can be pinned on the lock screen / always-on display with the bhav as a status-bar chip. Permission `POST_PROMOTED_NOTIFICATIONS` added. The user can turn Live Updates off per app in system settings; older Android shows the normal lock-screen notification. (M `modules/bhav-live/…/BhavService.kt`, `AndroidManifest.xml`)

## 2026-11-20 — Live bhav notification: small table with Silver 99.99 and Gold 99.50 (ask + buy)
- The background notification is now a small custom UI (`DecoratedCustomViewStyle`): collapsed = two rows *Silver 99.99 · ₹ ask · ₹ buy* and *Gold 99.50 · ₹ ask · ₹ buy*; expanded = header LIVE BHAV / ASK / BUY, both rows larger, and the status line (Live · time / REST fallback · time). Text uses the system notification styles, so it follows light/dark. (M `modules/bhav-live`: `res/layout/bhav_notification.xml`, `bhav_notification_big.xml`, `BhavService.kt`)
- The service now parses `Rates(silverAsk, silverBuy, goldAsk, goldBuy)` from the feed (`parseRates`) and stores all four in `BhavState`; the widget still shows only the Silver 99.99 ask.
- Trade-off: Android 16 promotes only standard notifications to Live Updates, so the custom layout replaces the status-bar chip promotion (removed, with `POST_PROMOTED_NOTIFICATIONS`). The notification is still shown in full on the lock screen.

## 2026-11-20 — Live bhav as a Samsung Now Bar / lock-screen pill (Android 16 Live Update)
- On Android 16+ (Samsung One UI 8 Now Bar / lock-screen pill, Pixel status-bar chip), when the user allows Live Updates for the app (`canPostPromotedNotifications()`), the live-bhav notification is a **standard promotable** one: pill/chip text = Silver 99.99 ask (`setShortCriticalText`), title "Silver ₹ … · Gold ₹ …", expanded `BigTextStyle` with both metals' Ask and Buy and the status, promotion requested via `FLAG_PROMOTED_ONGOING` + `android.requestPromotedOngoing`; `POST_PROMOTED_NOTIFICATIONS` added back. Older Android (or Live Updates turned off) keeps the small custom table. (M `BhavService.kt` `canUseLiveUpdate` / `liveUpdate`)
- Samsung One UI 7's Now Bar only shows Samsung-allowlisted apps, so there the normal lock-screen notification is shown.

## 2026-11-20 — Tested on the phone (Samsung SM-A276B, Android 17 / One UI 9.0); fixes
- Verified on the device: background service runs, notification posts with `PROMOTED_ONGOING` and live Silver/Gold ask+buy, restarts by itself after an app update (Samsung delivers MY_PACKAGE_REPLACED ~45 s late), widget shows the live Silver 99.99 ask.
- **Samsung Now Bar / lock-screen pill: not available to this app.** One UI 9 shows only allowlisted apps there (per-app keys like `key_now_bar_<package>` exist only for Samsung partners); the app's notification settings have no "Live notifications" switch and every promotion request is rejected (`POST_PROMOTED_NOTIFICATIONS` appop). The notification still shows on the lock screen. A device test flag `secure enable_notification_nowbar_test` exists (not changed by the agent).
- Fix: starting the service from the widget ("tap to start") or boot now marks it as on again, so the widget no longer says "Stopped" while it runs. Notification rows shortened so each metal fits one line ("Silver  Ask 1,56,199 · Buy 1,49,962").
- New JS/native helpers `liveUpdateAllowed()` and `openLiveUpdateSettings()`; the Live Bhav page shows whether the lock-screen pill is allowed with a "Turn on" button (opens the system page).

## 2026-11-20 — App name "DD Jewellers" and logo icon
- Android app name is now **DD Jewellers** (`app.json` `expo.name`; `android/…/strings.xml` `app_name` already matched). Slug and application id are unchanged (`erp-mobile`, `com.hardikverma.erpmobile`), so updates still install over the old app and keep its data.
- App icon is the DD Jewellers logo (gold on black): adaptive icon with a black background and the logo at ~52 % of the layer (inside the safe zone, so launcher masks do not crop it), legacy square icon at ~76 %, `assets/icon.png` at 80 %. The monochrome (themed-icon) layer was removed. Native mipmaps in `android/` were regenerated by hand (sips + cwebp) because `expo prebuild` is not run; the Expo source assets in `assets/` were updated to match.

## 2026-11-27 — Direct printing to the 80 mm receipt printer; Download button; phone preview fits
- The shop printer at **192.168.1.14:9100** answered ESC/POS status queries: an 80 mm thermal receipt printer with auto-cutter (model id 0x20, type 0x03), ASCII only. A test bill was printed and approved by the user.
- New shared `src/receipt.js` (identical W/M): `estimateModel(bill)` (same figures as the estimate: per-item rounding, katna row, payment lines, Prev Bal / Final Balance) and `buildReceipt(bill)` → ESC/POS bytes, **48 columns** (Font A): shop name double size, ROUGH ESTIMATE, A/C / voucher / date, one header row (Gr.Wt L.Wt Net T+W Pc Silver Amount), per item: name (bold), "Box: … Lab: …", numeric row; katna row, bold totals, PAYMENT lines, Metal/Cash balance table (Naam/Jama), footer, feed and cut. "₹" prints as "Rs", other non-ASCII (e.g. Hindi names, the Om heading) as "?" / omitted. `toBase64` helper. Printer address in `src/data.js` `RECEIPT_PRINTER`.
- **Web:** estimate view toolbar = **Download** (browser Save as PDF; was SAVE) + **Print** (direct). The browser cannot open TCP, so `POST /api/print {host, port, data(base64)}` in `server/api.js` forwards the bytes with `node:net` (6 s timeout, errors shown under the toolbar). macOS asks once to allow the dev server's Node to access the local network. Statement SAVE → Download.
- **Mobile:** new local Expo module `modules/receipt-printer` (Kotlin `ReceiptPrinterModule.send(host, port, base64)`, raw socket on a background thread, 5 s timeouts); `src/printer.js`. Estimate view toolbar: Download (icon, was SAVE), Share (icon), **Print** (primary). Statement SAVE → DOWNLOAD.
- **Phone preview fix:** the estimate preview (WebView) no longer cuts off columns on phone widths — preview-only CSS (smaller cells, headers that wrap at word boundaries, wrapping labour column); checked at 375 and 360 px. Print/PDF layout unchanged.

## 2026-11-27 — Receipt: "ॐ भैरवाय नम" heading as an image; dotted column dividers
- The printer has no Devanagari, so the heading (`SHOP_NAME`) is now printed as a picture: pre-rendered once (Kohinoor Devanagari, bold, underlined) to a 576×73-dot 1-bit raster, embedded as base64 in `src/receipt.js` (`OM_HEADER`) and sent with ESC/POS `GS v 0` above DD JEWELLERS. Re-render it if the heading text ever changes.
- Items are separated by a "-----" line. Column dividers were tried (dotted ":", then "|") and removed again at the user's request: the numeric row stays right-aligned, space-separated (widths 8/7/7/5/4/8/9 = 48). An image version of the whole phone bill was also test-printed and discarded by the user. (W+M `src/receipt.js`)

## 2026-11-27 — Receipt printer is found automatically (address can change)
- The printer's IP can change (DHCP), so it is discovered instead of fixed: **last address that worked** (cached; `RECEIPT_PRINTER` in `data.js` is only the first-time guess) → if it does not answer, **scan the local /24 network** on port 9100 → remember what was found. A device counts as the printer only if it answers the ESC/POS status query (DLE EOT 1), so other devices on port 9100 are ignored.
- **When the app opens** it looks for the printer in the background (`warmUpPrinter`), so Print is instant later. **On Print:** prints right away if the printer is known; otherwise shows **"Finding printer…"** until it is found (retries for up to a minute, then an error); if the known address stops answering mid-print it forgets it, scans again and retries.
- **Android:** `modules/receipt-printer` gained `probe(host, port, timeout)`, `scan(port, timeout)` (48 parallel probes over x.y.z.1–254 of the device's Wi-Fi address; needs ACCESS_NETWORK_STATE) and `getCached` / `setCached` (SharedPreferences); `src/printer.js` drives it; the estimate view shows a banner "Finding printer on this Wi-Fi…" / "Printing…". App start calls `warmUpPrinter()`.
- **Web:** `server/printer.js` does the same on the dev server (cache in `data/printer.json`, git-ignored); `GET /api/printer` finds it, `POST /api/print {data}` finds it itself and retries once after a failure. Button shows "Finding printer…" / "Printing…". Restart the dev server after this change.
- Verified: scan found 192.168.1.14 in 81 ms; a stale cached address fell back to the scan in 1.5 s and the cache was corrected; the phone contacted the printer on app start.

## 2026-11-27 — Remark on the sale; receipt shows time, remark, bold footer; Pase shown as a multiplication
- **Remark** field on the sale page (below Received; phone + web), saved with the bill — new column `bill.remark TEXT NOT NULL DEFAULT ''` (additive migration), `saveBill` / `updateBill` take `remark`, `getBill` returns it. Shown after "Remark :" on the estimate view / PDF and printed on the receipt under the voucher line (wrapped to 48 columns; omitted when empty).
- **Receipt:** A/C line now shows the bill **time** on the right ("Time: 10:36 PM"); footer "PLEASE MAKE THE PAYMENT WITHIN 15 Days" is **bold**.
- **Pase payment lines** (`calc.js paymentLines`, so receipt, estimate and PDF): `Pase  Rs 2,28,000 x 0.158 kg   = Rs. 36,024` on one line (bhav × weight in kg and its value), then `Pase total  Rs. 36,402` (Pase + labour) when there is labour. Agreed with the user over three test prints.

## 2026-11-27 — Remark on Transaction In / Out (and Payment In / Out)
- The Transaction In/Out form (also used by Payment In/Out) has a **Remark** field (phone + web), saved in the transaction's `ledger.detail` JSON as `remark` (no migration; edits keep/replace it). Shown on the opened transaction, in *italics* under the entry on the **Transactions list** (sales show their bill remark there too — `getTransactions` returns `remark`), and as "Remark :" on the transaction voucher of the **statement PDF**. (M+W `db.js checkTxn/getTransactions`, `TransactionForm`, `Transactions`, `Statement`/`statement.js`)

## 2026-11-27 — Statement printed on the receipt printer; metal details on Transaction In / Out
- **Print the whole range:** the Statement page (Transactions → print icon, for the current party / date filter) has a **Print** button (W: next to Download; M: Download and Share became icon buttons, then Print) that prints the statement on the 80 mm receipt printer, with "Finding printer…" / "Printing…" like the bill view. New `buildStatementReceipt` in `src/receipt.js`: Om heading, DD JEWELLERS, TRANSACTION STATEMENT, party / period / printed time / entry count, then every sale as its full estimate (`SALE #n`) and every Transaction In/Out / opening balance as a voucher, then the current balance and the footer. `buildReceipt` was split into `writeHeader` / `writeEstimateBody` / `writeFooter` (single-bill receipt unchanged). `printStatement` added next to `printReceipt` in `src/printer.js` (W+M).
- **Metal details:** Transaction In/Out vouchers (statement PDF and receipt) list **each metal row** — `Metal received 50g x 92% = 46g fine` — instead of a single "Metal received (fine)" total; old transactions typed as plain grams still show the single line. Bhav katna line unchanged. (`txnLines` in `src/txn.js`, shared W+M)
- Verified: web statement page shows the rows; a throwaway party's statement was printed on the real printer from the web (party removed afterwards); mobile compile-checked and APK built.

## 2026-11-27 — Print on Transaction In / Out; DD Jewellers logo on bills and receipts
- **Print a transaction:** an opened Transaction In/Out has a **PRINT** button (next to Edit / Delete), and after saving a new one (or an edit) the app asks "Print a receipt on the shop's printer?" (Done / Print). The receipt (`buildTxnReceipt` in `src/receipt.js`) shows A/C + time, voucher `T<tno>` + date, remark, Prev Bal, cash, one line per metal row (`wt x tunch = fine`), bhav katna and Final Balance. `printTransaction` in `src/printer.js` (W+M). Web `askConfirm` takes `confirmLabel`, `cancelLabel` and `tone: 'primary'` for non-destructive questions.
- `getTransaction` now also returns `kind`, `partyName` and `cashBefore/After`, `metalBefore/After` (shared `balanceAt` helper, also used by `getStatement`); `addTransaction` / `updateTransaction` return `{ id }` (the new tno) and the web API passes it on (`POST /api/transactions`, `PUT /api/transactions/:id`). (M `db.js` → regenerated W `server/db.js`, W `server/api.js`)
- **Logo:** header of every receipt (bill, transaction, statement) is now **ॐ भैरवाय नम (smaller, regular weight, thin underline) → DD Jewellers logo (half the paper width, centred) → title**, with no gaps; the large "DD JEWELLERS" text line was removed (the logo says it). Both are 1-bit rasters in `receipt.js` (`OM_HEADER` re-rendered at 30 px regular, new `LOGO` from the shop's `dd.png`). Agreed with the user over six test prints.
- The A4 estimate / statement (web view + PDF, phone preview + PDF) has the same order: small regular Om line, the logo (`src/logo.js`, a PNG data URI, identical in both apps), then the title.
- Verified: web — PRINT button and after-save print prompt on a throwaway party (removed), transaction receipt text checked, A4 estimate header checked; final receipt bytes identical to the approved test print. Mobile compile-checked, APK built and installed.

## 2026-11-27 — Date on Transaction In / Out (and Payment In / Out)
- The Transaction In/Out form has a **Date** field under the party (W: date input; M: date picker), today by default, no future dates. It is saved as the transaction's date (`ledger.epoch` of its rows, no migration) and used by the list, date filter, statement, PDF and receipt. (A Time field was added the same day — see below.) The opened transaction shows its date.
- `addTransaction` / `updateTransaction` take `ts` (`checkTxn` rejects invalid or future values). **Editing keeps the transaction's date** (before, an edit re-dated it to the moment of the edit). `writeTxnRows` moves the epoch on by 1 ms if the party already has a transaction row of that kind at that exact time, because a transaction's rows are found by (party, epoch, kind).
- `getTransactionLog` now groups rows by the order they were written (first version, then each edit's reversal rows followed by the new version) instead of by epoch, since a new version is no longer dated at the edit time. Existing data gives the same log.
- Caveat: "balance after" values come from the order entries were made, so for a back-dated entry the balances on the tile / voucher are those at the time it was entered.
- Verified on the web with a throwaway party (removed): back-dated create, edits keeping and changing the date, future date rejected, edit log, list order, form field. Mobile compile-checked, APK built and installed.

## 2026-11-27 — Time on Transaction In / Out
- Next to the Date there is now a **Time** field (W: `<input type=time>`; M: time picker, shown as 12-hour), so the transaction's date **and** time are picked; both default to the moment the form opened, and an opened transaction shows its saved date and time. Saved as `ts` = the picked date + time (no future). `txnTimestamp` was removed from `src/txn.js` (the form now gives the exact time). (W+M `TransactionForm`; W CSS `.txn-form-when`)

## 2026-11-27 — Memory (notes)
- New **Memory** pill in the sale list's **+** menu (below Alter Items) opens a notes page: a text box with an **ADD** button, the notes newest first (date · time and text, multi-line kept), a **Delete** button at the bottom of each note (warning first: web `ConfirmHost`, mobile `Alert`), and a **Print** button at the top that prints all notes on the receipt printer ("Finding printer…" / "Printing…"). (W `components/Memory.jsx`, M `components/Memory.js`, wired in `App` + `SaleList`)
- New table `note(id TEXT PK, text, created_at, deleted)` created with `CREATE TABLE IF NOT EXISTS` (additive, no data touched). Deleting a note sets `deleted = 1` (hidden, not erased). `listNotes`, `addNote`, `deleteNote` in `db.js`; web API `GET/POST /api/notes`, `DELETE /api/notes/:id`.
- Receipt: `buildNotesReceipt(notes)` in `src/receipt.js` (Om + logo header, title MEMORY, note count, each note numbered with its date/time and wrapped text); `printNotes` in `src/printer.js` (W+M).
- Caveat: like remarks, Hindi in a note prints as "?" on the receipt printer (no Devanagari font); the screen shows it fine.
- Verified on the web: + menu entry, add (and empty note refused), list, delete with warning, receipt text; throwaway "ZZ" notes removed afterwards. Mobile compile-checked, APK built and installed.

## 2026-11-27 — Customer's last % prefilled on the sale form
- When an item is added to a sale, its **%** is now the % **last billed to that customer for that item** (latest bill by date, deleted bills ignored); only if the customer was never billed that item does the item's own default % apply. Changing the % on a bill makes that the customer's new rate for next time. Labour rates still come from the item.
- Picking (or changing) the party also updates the % of items already on the form to that party's last rates. Opening a saved bill for editing loads the party's rates for items added during the edit.
- Stored in the bills themselves (`bill_item.pct`, current version of each bill) — no new table: `getPartyItemRates(partyId)` in `db.js` returns `{ 'item name (lower case)': % }`; web API `GET /api/party/:id/rates`. (M `db.js` → W `server/db.js`, W `server/api.js`, `src/api.js`; W `App.jsx`, M `App.js` `handleSelectParty` / `loadBill` / `addItem`)
- Verified on the web: throwaway party billed AY-70 at 75 % (default 80 %), next sale prefilled 75 %; test bill and party removed. Mobile compile-checked, APK built and installed.

## 2026-11-29 — "Ink & brass" redesign of every screen (phone + web)
Approved from the design canvas mockups (https://claude.ai/artifact/5LSoUmhCsUuK97ojzWEZGM). Look and layout only: **no database, calculation or receipt changes**, no migrations; the APK installs over the old app and keeps its data.
- **Palette** (light + dark, same values in both apps): silver-grey ground, ink-black primary buttons (brass in dark mode), brass `#9A7420/#D9B45A` from the DD logo as accent, **Naam = amber**, **Jama = teal** everywhere. M `src/theme.js` keeps the old token names (accent = primary button, chipBg = field) and adds `naam/jama(+Soft)`, `brass*`, `hero*`, `live`, `scrim`, `fonts`, `sideColor()`; W `App.css` CSS variables (old names alias the new values). Headings and big amounts in **Space Grotesk** (M `@expo-google-fonts/space-grotesk` + `expo-font`, loaded in `App.js`; W Google Fonts `@import`, plus Inter and Hind for Devanagari).
- **Navigation:** the floating pills are replaced by a **bottom tab bar** Sales · Ledger · (+) · Parties · More (W: a left menu at ≥900 px). The **(+) sheet** offers New sale, Payment In, Payment Out, Note in Memory, Add party, Add item. M `components/TabBar.js` (`TabBar`, `NewSheet`), `react-native-safe-area-context` added for the gesture-bar inset; W `components/Shell.jsx`, `Icons.jsx`.
- **Sales home:** DD mark + ॐ भैरवाय नम header with search, live silver bhav card (gold beside it; opens Live bhav), **To collect (Naam) / To pay (Jama)** totals from the parties, sale cards grouped by day with Unpaid / Partly paid / Paid pill, balance line, print / share / ⋮ edit-delete. Metal-only amounts show grams instead of "Rs 0".
- **Sale form:** cards for party (previous-dues pill), items, a **Gross / Less / Net / Silver totals row** (asked for by the user) with labour total and the settlement section, and remark. Header shows Sale #, date and time chips (W: sticky Save & print / Save footer).
- **Ledger** (Transactions): big title + Statement button, party filter, From/To, totals in Naam/Jama colours, rows with an icon per kind (sale / in / out / opening), remark, balance; party picked → In / Out / New sale buttons (W also All / Sales / In-Out chips).
- **Parties tab:** Parties / Items switch, search, rows with initials and only the outstanding cash/metal (each with its own Naam/Jama). **Party detail:** balances, quick Sale / In / Out / Statement (return to the party), last rates billed, 5 recent entries, opening balance, Edit (old form), Delete (same checks).
- **More tab** = Memory with chips to Items and Live bhav; **Live bhav** gets a big silver-sell card (buy, gold) above the full feed; **Bill view / Statement**: actions moved to a bottom footer (Download, Share, Print receipt / Print whole range; W printer-status line). Shared page header is a back chevron + Space Grotesk title.
- Verified: M installed on the phone over the existing app (data intact) and checked by screenshots — home, + sheet, Ledger, Parties, Party detail, New sale; W every screen at 375 px (light/dark) and 1360 px, a throwaway sale saved and removed. Not re-tested: a real receipt print, Add party / Add item / item detail (theme only).

## 2026-11-30 — Purchase (the mirror of a sale)
Feature: the shop can now record a **purchase** — buying items (silver by weight, labour, Pase / Metal settlement, bhav katna) from a party. It uses the same form and the same calculations as a sale; only the **effect on the party is opposite**: what a sale would add to what the party owes (Naam) a purchase adds to what the shop owes the party (Jama). Cash typed on a purchase is **Paid** (to the party), not Received.
- **DB:** new column `bill.kind TEXT NOT NULL DEFAULT 'sale'` (`'sale' | 'purchase'`; additive migration in `init()`, old bills are sales). Purchase bill columns store the typed values exactly like a sale (`settlement_amount`, `received` = cash paid, `balance`, `metal_balance`); only the **ledger rows carry the opposite sign** (`billEffects(...).ledger`, `writeLedger`). Edit/delete reversals work unchanged (they sum the ledger rows). Sales and purchases share one bill-number sequence. `saveBill({..., kind})`; `updateBill` keeps the bill's kind; `getBill` / `getBills` return `kind`; `getTransactions` entries carry `billKind` and `received` is now always positive (cash received on a sale / paid on a purchase); `getBillLog` entries carry `billKind`; `getPartyItemRates(partyId, kind)` keeps **separate last-% per party for sales and purchases** (web `GET /api/party/:id/rates?kind=`). (M `db.js` → W `server/db.js`, W `server/api.js`, `src/api.js`)
- **calc.js / txn.js (shared):** `isPurchase`, `billSign`, `billTitle`, `paidWord`; `paymentLines({..., kind})` prints "Metal paid … / Cash paid" on a purchase; `kindLabel` says "Purchase #N" / "Paid on purchase #N".
- **Screens (W+M):** (+) sheet → **New purchase**; Party detail quick button **Purchase**; Ledger with a party picked → **Purchase** / **Add purchase**. Form title "Purchase #N" / "New purchase", **Paid** field, "Balance (we owe)", "Metal we owe / Metal they owe". Sales home lists both ("Sales & purchases"), purchase cards say "Purchase #N", balance in Jama colour, no due date. Ledger rows say "paid Rs …". Edit log says "paid". Web Ledger filter chip "Sales" renamed "Bills"; web Party detail quick grid now 5 columns. New icon `bag` (M `Icon.js`) / `IconBag` (W `Icons.jsx`).
- **Prints (W `EstimateSheet.jsx`, M `estimate.js`, shared `receipt.js`, statements):** heading **PURCHASE** instead of ROUGH ESTIMATE, voucher no. **P0000001** (sales stay S…), final balance computed with the opposite sign, no "please make the payment" footer on a purchase; statements label each bill SALE / PURCHASE and count "bills".
- **Fix (W+M `SettlementSection`, sales too):** with no Pase/Metal settlement the summary's *Total* showed 0 although the labour is booked; it now shows the labour total (what is saved), so Balance is right.
- Verified: DB logic with a node script on a throwaway DB (sale +, purchase −, purchase with metal rows, edit with cash paid, delete restores 0/0, statement and edit log); web in the browser — New purchase from the (+) sheet, saved and printed (Final Balance 900 g / Rs 300 **Jama**), list, ledger, view + edit log, then a sale for the same party netting to Rs 200 Naam / 0 g. Test data (`ZZ …`) removed. Mobile compile-checked with `npx expo export --platform android`; release APK built and installed on the tablet with `adb install -r` (same signing key as the installed app, data kept); purchase flow not yet tried on the tablet.
- Build note: this checkout had no `erp-mobile/android/` (git-ignored); it was regenerated with `expo prebuild --platform android` (not `--clean`). Its `debug.keystore` is the standard React Native debug key (SHA-256 `fac61745…3b9c`), the same key as the installed app; backed up to `~/erp-keystore-backup/debug.keystore`.

## 2026-11-30 — (+) sheet: New sale | New purchase side by side
- The big **New sale** button at the top of the (+) sheet is split into two equal dark buttons, **New sale** ("Party owes you") and **New purchase** ("You owe the party"); the separate "New purchase" row in the list below is removed. (M `components/TabBar.js` `NewSheet`; W `components/Shell.jsx`, `App.css` `.new-sale-btn` now a column tile in `.new-pay-grid`)
- Verified: web at 375 px (sheet layout, New purchase opens the purchase form); mobile compile-checked, APK rebuilt.

## 2026-11-03 — Repository, docs and rules
- Code pushed to https://github.com/hardik-cb/ERP (monorepo rooted at `playground/`, containing `erp/` and `erp-mobile/`). Added `CLAUDE.md` (working rules incl. the changelog/audit-log rule), `docs/ARCHITECTURE.md`, this changelog and `docs/AUDIT_LOG.md` (conversation log; customer names redacted because the repo is public).

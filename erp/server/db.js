import * as SQLite from './sqlite-node.js'
import { createId } from '../src/id'
import { billSign, itemTotals, labourRows, metalRowNetWeight, transactionEffect } from '../src/calc'

// Storage units: money in paise, weight in milligrams, time in epoch ms.
// Integers only, so balances never drift with floating point.
const toPaise = (rs) => Math.round((Number(rs) || 0) * 100)
const toMg = (g) => Math.round((Number(g) || 0) * 1000)
export const fromPaise = (p) => (Number(p) || 0) / 100
export const fromMg = (mg) => (Number(mg) || 0) / 1000

let dbPromise

export function getDb() {
  if (!dbPromise) dbPromise = init()
  return dbPromise
}

async function init() {
  const db = await SQLite.openDatabaseAsync('erp.db')
  await setupSchema(db)
  return db
}

// Creates missing tables and runs the additive migrations. Also run after a
// restore, so an older backup gets today's columns.
export async function rerunMigrations() {
  await setupSchema(await getDb())
}

async function setupSchema(db) {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS party (
      id         TEXT PRIMARY KEY,
      name       TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      cash       INTEGER NOT NULL DEFAULT 0,
      metal      INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS item (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      pct         REAL NOT NULL DEFAULT 100,
      rate        INTEGER,
      rate_mode   TEXT NOT NULL DEFAULT 'weight'
    );

    CREATE TABLE IF NOT EXISTS bill (
      id                INTEGER PRIMARY KEY AUTOINCREMENT,
      bill_no           INTEGER NOT NULL UNIQUE,
      party_id          TEXT NOT NULL REFERENCES party(id),
      bill_ts           INTEGER NOT NULL,
      prev_cash         INTEGER NOT NULL,
      prev_metal        INTEGER NOT NULL,
      total_labour      INTEGER NOT NULL,
      total_weight      INTEGER NOT NULL,
      settlement_type   TEXT NOT NULL CHECK (settlement_type IN ('none','pase','metal')),
      settlement_rate   INTEGER,
      settlement_amount INTEGER NOT NULL,
      received          INTEGER NOT NULL,
      balance           INTEGER NOT NULL,
      bhav_katna        INTEGER NOT NULL DEFAULT 1,
      metal_balance     INTEGER NOT NULL DEFAULT 0,
      status            TEXT NOT NULL DEFAULT 'final',
      created_at        INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bill_item (
      id                 INTEGER PRIMARY KEY AUTOINCREMENT,
      bill_id            INTEGER NOT NULL REFERENCES bill(id),
      line_no            INTEGER NOT NULL,
      item_name          TEXT NOT NULL,
      qty                INTEGER NOT NULL,
      pct                REAL NOT NULL,
      pack_wt            INTEGER NOT NULL,
      net_wt             INTEGER NOT NULL,
      final_net_wt       INTEGER NOT NULL,
      labour_mode        TEXT,
      labour_rate        INTEGER,
      labour_qty         REAL,
      labour_rate_per_kg INTEGER,
      labour_amount      INTEGER NOT NULL,
      packaging_json     TEXT
    );

    CREATE TABLE IF NOT EXISTS bill_metal_row (
      id      INTEGER PRIMARY KEY AUTOINCREMENT,
      bill_id INTEGER NOT NULL REFERENCES bill(id),
      wt      INTEGER NOT NULL,
      tunch   REAL NOT NULL,
      net_wt  INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ledger (
      tno           INTEGER PRIMARY KEY AUTOINCREMENT,
      epoch         INTEGER NOT NULL,
      party_id      TEXT NOT NULL REFERENCES party(id),
      bill_no       INTEGER,
      type          TEXT NOT NULL CHECK (type IN ('cash','metal')),
      kind          TEXT NOT NULL,
      amount        INTEGER NOT NULL,
      balance_after INTEGER NOT NULL
    );

    -- Inventory: manual stock changes (opening stock, recount, damaged...). amount is
    -- signed net weight in mg (+ in, - out). Deleting only hides a row (deleted = 1).
    CREATE TABLE IF NOT EXISTS stock_adjust (
      id         TEXT PRIMARY KEY,
      item_name  TEXT NOT NULL,
      amount     INTEGER NOT NULL,
      reason     TEXT NOT NULL,
      note       TEXT NOT NULL DEFAULT '',
      ts         INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      deleted    INTEGER NOT NULL DEFAULT 0
    );

    -- Small app settings (key/value), e.g. when stock counting started.
    CREATE TABLE IF NOT EXISTS meta (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    -- Memory: the shop's free-text notes. Deleting only hides a note (deleted = 1).
    CREATE TABLE IF NOT EXISTS note (
      id         TEXT PRIMARY KEY,
      text       TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      deleted    INTEGER NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_ledger_party ON ledger(party_id, tno);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_party_name ON party(name COLLATE NOCASE);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_item_name ON item(name COLLATE NOCASE);
  `)

  // Databases created before bhav katna existed lack these two columns. Older
  // metal settlements were always priced (bhav_katna = 1); an unsettled bill
  // still owes all of its metal.
  const cols = await db.getAllAsync('PRAGMA table_info(bill)')
  if (!cols.some((c) => c.name === 'metal_balance')) {
    await db.execAsync(`
      ALTER TABLE bill ADD COLUMN bhav_katna INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE bill ADD COLUMN metal_balance INTEGER NOT NULL DEFAULT 0;
      UPDATE bill SET metal_balance = total_weight WHERE settlement_type = 'none';
    `)
  }

  // Bhav katna can now apply to just part of the metal difference. NULL means
  // the whole difference (every bill saved before this column existed).
  if (!cols.some((c) => c.name === 'bhav_katna_wt')) {
    await db.execAsync('ALTER TABLE bill ADD COLUMN bhav_katna_wt INTEGER;')
  }

  // Parties can be deleted (hidden, not erased, since bills and the ledger refer
  // to them). The name must stay unique only among live parties.
  const partyColsNow = await db.getAllAsync('PRAGMA table_info(party)')
  if (!partyColsNow.some((c) => c.name === 'deleted')) {
    await db.execAsync(`
      ALTER TABLE party ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0;
      DROP INDEX IF EXISTS idx_party_name;
      CREATE UNIQUE INDEX idx_party_name ON party(name COLLATE NOCASE) WHERE deleted = 0;
    `)
  }

  // Transactions can be edited or deleted; the original ledger rows are kept
  // but flagged, and a reversal row cancels them out.
  const ledgerCols = await db.getAllAsync('PRAGMA table_info(ledger)')
  if (!ledgerCols.some((c) => c.name === 'voided')) {
    await db.execAsync('ALTER TABLE ledger ADD COLUMN voided INTEGER NOT NULL DEFAULT 0;')
  }
  // voided: 0 live, 1 replaced by an edit, 2 deleted. Rows voided by a delete
  // before the two were told apart (a delete reversal later, with no edit
  // reversal in between) become 2.
  await db.execAsync(`
    UPDATE ledger SET voided = 2
     WHERE voided = 1
       AND EXISTS (SELECT 1 FROM ledger d
                    WHERE d.party_id = ledger.party_id AND d.type = ledger.type
                      AND d.kind = 'txn_delete_reversal' AND d.amount = -ledger.amount AND d.tno > ledger.tno
                      AND NOT EXISTS (SELECT 1 FROM ledger e
                                       WHERE e.party_id = ledger.party_id AND e.type = ledger.type
                                         AND e.kind = 'txn_edit_reversal' AND e.amount = -ledger.amount
                                         AND e.tno > ledger.tno AND e.tno < d.tno));
  `)

  // Links every version of a Transaction In/Out (original, reversal, edited
  // copy) so its edit log can be read back. NULL on older rows: such a row is
  // its own chain, identified by the first row of its group.
  if (!ledgerCols.some((c) => c.name === 'chain')) {
    await db.execAsync('ALTER TABLE ledger ADD COLUMN chain INTEGER;')
  }

  // What was typed on a Transaction In/Out (cash, metal rows, bhav katna), as JSON
  // on its ledger rows, so it can be viewed and edited. NULL on older rows.
  if (!ledgerCols.some((c) => c.name === 'detail')) {
    await db.execAsync('ALTER TABLE ledger ADD COLUMN detail TEXT;')
  }

  // Transaction number (like a sale's bill number), from the same sequence as
  // bill numbers (NEXT_NO_SQL), kept by every version of the transaction (an edit
  // keeps it; a delete leaves a gap). Older transactions are numbered once, in
  // the order they were first saved, after the last bill / transaction number.
  if (!ledgerCols.some((c) => c.name === 'txn_no')) {
    await db.execAsync('ALTER TABLE ledger ADD COLUMN txn_no INTEGER;')
  }
  await numberTransactions(db)
  await listUnlistedBills(db)

  // Several labour charges per sale line, as JSON. The single-labour columns
  // stay filled with the first charge; NULL here means "read those columns".
  const billItemCols = await db.getAllAsync('PRAGMA table_info(bill_item)')
  if (!billItemCols.some((c) => c.name === 'labour_json')) {
    await db.execAsync('ALTER TABLE bill_item ADD COLUMN labour_json TEXT;')
  }

  // Free-text remark per bill (shown on the estimate and the printed receipt).
  const billColsNow = await db.getAllAsync('PRAGMA table_info(bill)')
  if (!billColsNow.some((c) => c.name === 'remark')) {
    await db.execAsync("ALTER TABLE bill ADD COLUMN remark TEXT NOT NULL DEFAULT '';")
  }
  // A bill is a sale (every older bill) or a purchase. A purchase's bill columns
  // hold what was typed, like a sale; only its ledger rows carry the opposite sign.
  if (!billColsNow.some((c) => c.name === 'kind')) {
    await db.execAsync("ALTER TABLE bill ADD COLUMN kind TEXT NOT NULL DEFAULT 'sale';")
  }
  // Retail sale (1): its items' weights keep 2 decimals, not rounded to grams
  // (calc.js; until 2026-12-19 .6-.9 g went up a gram). Every older bill is 0.
  if (!billColsNow.some((c) => c.name === 'retail')) {
    await db.execAsync('ALTER TABLE bill ADD COLUMN retail INTEGER NOT NULL DEFAULT 0;')
  }

  // Notes can be edited; updated_at is when it last changed (NULL = never edited).
  const noteCols = await db.getAllAsync('PRAGMA table_info(note)')
  if (!noteCols.some((c) => c.name === 'updated_at')) {
    await db.execAsync('ALTER TABLE note ADD COLUMN updated_at INTEGER;')
  }

  // Stock is counted only for bills saved from the moment inventory arrived, so
  // older sales (with no purchases behind them) do not make every item negative.
  await db.runAsync("INSERT OR IGNORE INTO meta (key, value) VALUES ('stock_start', ?)", String(Date.now()))

  // Party/item descriptions and item defaults arrived later than the tables.
  const partyCols = await db.getAllAsync('PRAGMA table_info(party)')
  if (!partyCols.some((c) => c.name === 'description')) {
    await db.execAsync("ALTER TABLE party ADD COLUMN description TEXT NOT NULL DEFAULT ''")
  }
  const itemCols = await db.getAllAsync('PRAGMA table_info(item)')
  if (!itemCols.some((c) => c.name === 'pct')) {
    await db.execAsync(`
      ALTER TABLE item ADD COLUMN description TEXT NOT NULL DEFAULT '';
      ALTER TABLE item ADD COLUMN pct REAL NOT NULL DEFAULT 100;
      ALTER TABLE item ADD COLUMN rate INTEGER;
      ALTER TABLE item ADD COLUMN rate_mode TEXT NOT NULL DEFAULT 'weight';
    `)
  }
}

export async function getParties() {
  const db = await getDb()
  return db.getAllAsync('SELECT id, name FROM party WHERE deleted = 0 ORDER BY name COLLATE NOCASE')
}

// Creates the party, or returns the existing one if the name is already taken
// (case-insensitive). New parties start with a zero balance.
export async function createParty(name) {
  const db = await getDb()
  const clean = String(name || '').trim()
  if (!clean) throw new Error('Name is required')
  const existing = await db.getFirstAsync('SELECT id, name FROM party WHERE name = ? COLLATE NOCASE AND deleted = 0', clean)
  if (existing) return existing
  const id = createId('party')
  await db.runAsync('INSERT INTO party (id, name, cash, metal, created_at) VALUES (?, ?, 0, 0, ?)', id, clean, Date.now())
  return { id, name: clean }
}

// Full "Add Party" form. Unlike createParty, a taken name is an error. Opening
// cash/metal balances go on the ledger so the books reconcile from the start.
export async function addParty({ name, description, cash, metal }) {
  const db = await getDb()
  const clean = String(name || '').trim()
  if (!clean) throw new Error('Name is required')
  let party
  await db.withTransactionAsync(async () => {
    const dup = await db.getFirstAsync('SELECT id FROM party WHERE name = ? COLLATE NOCASE AND deleted = 0', clean)
    if (dup) throw new Error('A party with this name already exists')
    const id = createId('party')
    const now = Date.now()
    const c = toPaise(cash)
    const m = toMg(metal)
    await db.runAsync(
      'INSERT INTO party (id, name, description, cash, metal, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      id,
      clean,
      String(description || '').trim(),
      c,
      m,
      now
    )
    for (const [type, amount] of [['cash', c], ['metal', m]]) {
      if (amount === 0) continue
      await db.runAsync(
        "INSERT INTO ledger (epoch, party_id, bill_no, type, kind, amount, balance_after) VALUES (?, ?, NULL, ?, 'opening', ?, ?)",
        now,
        id,
        type,
        amount,
        amount
      )
    }
    party = { id, name: clean }
  })
  return party
}

// Full "Add Item" form. pct and rate prefill a sale line when the item is picked.
export async function addItem({ name, description, pct, rate, rateMode }) {
  const db = await getDb()
  const clean = String(name || '').trim()
  if (!clean) throw new Error('Name is required')
  const dup = await db.getFirstAsync('SELECT id FROM item WHERE name = ? COLLATE NOCASE', clean)
  if (dup) throw new Error('An item with this name already exists')
  const id = createId('item')
  const hasRate = rate !== '' && rate != null
  await db.runAsync(
    'INSERT INTO item (id, name, description, pct, rate, rate_mode) VALUES (?, ?, ?, ?, ?, ?)',
    id,
    clean,
    String(description || '').trim(),
    pct === '' || pct == null ? 100 : Number(pct),
    hasRate ? toPaise(rate) : null,
    rateMode === 'piece' ? 'piece' : 'weight'
  )
  return { id, name: clean }
}

// ---- Alter Party / Alter Items ----------------------------------------------

// Every live party with its current balances (for the Alter Party list).
export async function listParties() {
  const db = await getDb()
  const rows = await db.getAllAsync(
    'SELECT id, name, description, cash, metal FROM party WHERE deleted = 0 ORDER BY name COLLATE NOCASE'
  )
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    cash: fromPaise(r.cash),
    metal: fromMg(r.metal),
  }))
}

// One party for viewing/editing: its opening balances, current balances and
// how many live sales / transactions it has (a party with any can't be deleted).
export async function getParty(id) {
  const db = await getDb()
  const p = await db.getFirstAsync('SELECT * FROM party WHERE id = ? AND deleted = 0', id)
  if (!p) throw new Error('Party not found')
  const opening = await db.getAllAsync(
    "SELECT type, SUM(amount) AS amount FROM ledger WHERE party_id = ? AND kind = 'opening' AND bill_no IS NULL GROUP BY type",
    id
  )
  const open = (type) => opening.find((o) => o.type === type)?.amount || 0
  const bills = await db.getFirstAsync("SELECT COUNT(*) AS n FROM bill WHERE party_id = ? AND status != 'deleted'", id)
  const txns = await db.getFirstAsync(
    "SELECT COUNT(*) AS n FROM (SELECT DISTINCT epoch, kind FROM ledger WHERE party_id = ? AND kind IN ('txn_in', 'txn_out') AND voided = 0)",
    id
  )
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    cash: fromPaise(p.cash),
    metal: fromMg(p.metal),
    openingCash: fromPaise(open('cash')),
    openingMetal: fromMg(open('metal')),
    bills: bills.n,
    txns: txns.n,
  }
}

// Edits name, description and the opening cash/metal. A changed opening balance
// moves the party's current balance by the same amount; the opening ledger row
// (and the running balances after it) are adjusted to match.
export async function updateParty(id, { name, description, openingCash, openingMetal }) {
  const db = await getDb()
  const clean = String(name || '').trim()
  if (!clean) throw new Error('Name is required')
  await db.withTransactionAsync(async () => {
    const p = await db.getFirstAsync('SELECT cash, metal FROM party WHERE id = ? AND deleted = 0', id)
    if (!p) throw new Error('Party not found')
    const dup = await db.getFirstAsync(
      'SELECT id FROM party WHERE name = ? COLLATE NOCASE AND deleted = 0 AND id != ?',
      clean,
      id
    )
    if (dup) throw new Error('A party with this name already exists')

    const balances = { cash: p.cash, metal: p.metal }
    const wanted = { cash: toPaise(openingCash), metal: toMg(openingMetal) }
    for (const type of ['cash', 'metal']) {
      const row = await db.getFirstAsync(
        "SELECT tno, amount FROM ledger WHERE party_id = ? AND type = ? AND kind = 'opening' AND bill_no IS NULL",
        id,
        type
      )
      const old = row ? row.amount : 0
      const delta = wanted[type] - old
      if (delta === 0) continue
      balances[type] += delta
      if (row && wanted[type] === 0) {
        await db.runAsync('DELETE FROM ledger WHERE tno = ?', row.tno)
        await db.runAsync(
          'UPDATE ledger SET balance_after = balance_after + ? WHERE party_id = ? AND type = ? AND tno > ?',
          delta,
          id,
          type,
          row.tno
        )
      } else if (row) {
        await db.runAsync('UPDATE ledger SET amount = ? WHERE tno = ?', wanted[type], row.tno)
        await db.runAsync(
          'UPDATE ledger SET balance_after = balance_after + ? WHERE party_id = ? AND type = ? AND tno >= ?',
          delta,
          id,
          type,
          row.tno
        )
      } else {
        await db.runAsync(
          "INSERT INTO ledger (epoch, party_id, bill_no, type, kind, amount, balance_after) VALUES (?, ?, NULL, ?, 'opening', ?, ?)",
          Date.now(),
          id,
          type,
          delta,
          balances[type]
        )
      }
    }
    await db.runAsync(
      'UPDATE party SET name = ?, description = ?, cash = ?, metal = ? WHERE id = ?',
      clean,
      String(description || '').trim(),
      balances.cash,
      balances.metal,
      id
    )
  })
}

// Hides the party. Refused while it still has live sales or transactions: those
// have to be deleted first, so no bill is left pointing at a missing party.
export async function deleteParty(id) {
  const info = await getParty(id)
  if (info.bills || info.txns) {
    const parts = []
    if (info.bills) parts.push(`${info.bills} bill${info.bills > 1 ? 's' : ''} (sales/purchases)`)
    if (info.txns) parts.push(`${info.txns} transaction${info.txns > 1 ? 's' : ''}`)
    throw new Error(`This party still has ${parts.join(' and ')}. Delete ${parts.length > 1 ? 'those' : 'it'} first.`)
  }
  const db = await getDb()
  await db.runAsync('UPDATE party SET deleted = 1 WHERE id = ?', id)
}

export async function updateItem(id, { name, description, pct, rate, rateMode }) {
  const db = await getDb()
  const clean = String(name || '').trim()
  if (!clean) throw new Error('Name is required')
  const dup = await db.getFirstAsync('SELECT id FROM item WHERE name = ? COLLATE NOCASE AND id != ?', clean, id)
  if (dup) throw new Error('An item with this name already exists')
  const hasRate = rate !== '' && rate != null
  const res = await db.runAsync(
    'UPDATE item SET name = ?, description = ?, pct = ?, rate = ?, rate_mode = ? WHERE id = ?',
    clean,
    String(description || '').trim(),
    pct === '' || pct == null ? 100 : Number(pct),
    hasRate ? toPaise(rate) : null,
    rateMode === 'piece' ? 'piece' : 'weight',
    id
  )
  if (!res.changes) throw new Error('Item not found')
}

// Sales keep the item name they were billed with, so deleting an item never
// changes an existing bill.
export async function deleteItem(id) {
  const db = await getDb()
  await db.runAsync('DELETE FROM item WHERE id = ?', id)
}

export async function createItem(name) {
  const db = await getDb()
  const clean = String(name || '').trim()
  if (!clean) throw new Error('Name is required')
  const existing = await db.getFirstAsync('SELECT id, name FROM item WHERE name = ? COLLATE NOCASE', clean)
  if (existing) return existing
  const id = createId('item')
  await db.runAsync('INSERT INTO item (id, name) VALUES (?, ?)', id, clean)
  return { id, name: clean }
}

// Items carry defaults (percentage and labour rate) that prefill a sale line.
export async function getItems() {
  const db = await getDb()
  const rows = await db.getAllAsync(
    'SELECT id, name, description, pct, rate, rate_mode FROM item ORDER BY name COLLATE NOCASE'
  )
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    pct: r.pct,
    rate: r.rate == null ? null : fromPaise(r.rate),
    rateMode: r.rate_mode,
  }))
}

// Newest first. Amounts are returned in rupees, not paise.
export async function getBills() {
  const db = await getDb()
  const rows = await db.getAllAsync(
    `SELECT b.bill_no, b.bill_ts, b.kind, b.settlement_amount, b.received, b.balance, b.metal_balance, b.total_weight, p.name AS party_name
       FROM bill b JOIN party p ON p.id = b.party_id
      WHERE b.status != 'deleted'
      ORDER BY b.bill_ts DESC, b.bill_no DESC`
  )
  return rows.map((r) => ({
    billNo: r.bill_no,
    billTs: r.bill_ts,
    // 'sale' or 'purchase'. Amounts below are as typed (a purchase's balance is
    // what the shop still owes the party).
    kind: r.kind || 'sale',
    partyName: r.party_name,
    amount: fromPaise(r.settlement_amount),
    received: fromPaise(r.received),
    balance: fromPaise(r.balance),
    // Metal still owed (grams, signed: negative = we owe the customer).
    metalDue: fromMg(r.metal_balance),
    // Fine: the bill's billed silver (Silver total, grams) — the Sales search matches it.
    fine: fromMg(r.total_weight),
  }))
}

export async function getNextBillNo() {
  const db = await getDb()
  const row = await db.getFirstAsync(NEXT_NO_SQL)
  return row.n
}

export async function getPartyDues(partyId) {
  const db = await getDb()
  const row = await db.getFirstAsync('SELECT cash, metal FROM party WHERE id = ?', partyId)
  return { rs: fromPaise(row?.cash), metal: fromMg(row?.metal) }
}

// The % last billed to this party for each item (latest bill first, deleted
// bills ignored), keyed by lower-case item name: { 'chain': 92, ... }. The sale
// form prefills these instead of the item's default %, so a customer keeps the
// rate they were last given until a different one is billed. Sales and
// purchases keep separate rates (kind 'sale' | 'purchase').
export async function getPartyItemRates(partyId, kind = 'sale') {
  const db = await getDb()
  const rows = await db.getAllAsync(
    `SELECT bi.item_name, bi.pct FROM bill_item bi JOIN bill b ON b.id = bi.bill_id
      WHERE b.party_id = ? AND b.status != 'deleted' AND b.kind = ?
      ORDER BY b.bill_ts DESC, b.bill_no DESC, bi.line_no DESC`,
    partyId,
    kind
  )
  const rates = {}
  for (const r of rows) {
    const key = r.item_name.trim().toLowerCase()
    if (!(key in rates)) rates[key] = r.pct
  }
  return rates
}

// { 'item name (lower case)': [labour rows] } last billed to this party, per
// item, for sales or purchases (like getPartyItemRates for the %). Only the
// rates are kept (mode, rate per piece / per kg); the piece count is typed anew.
// A line billed with no labour is skipped, so the one before it (or the item's
// default) is used.
export async function getPartyItemLabour(partyId, kind = 'sale') {
  const db = await getDb()
  const rows = await db.getAllAsync(
    `SELECT bi.item_name, bi.labour_json, bi.labour_mode, bi.labour_rate, bi.labour_rate_per_kg FROM bill_item bi JOIN bill b ON b.id = bi.bill_id
      WHERE b.party_id = ? AND b.status != 'deleted' AND b.kind = ?
      ORDER BY b.bill_ts DESC, b.bill_no DESC, bi.line_no DESC`,
    partyId,
    kind
  )
  const out = {}
  for (const r of rows) {
    const key = r.item_name.trim().toLowerCase()
    if (key in out) continue
    const list = r.labour_json
      ? JSON.parse(r.labour_json)
      : r.labour_mode === 'piece'
        ? [{ mode: 'piece', rate: fromPaise(r.labour_rate) }]
        : r.labour_mode === 'weight'
          ? [{ mode: 'weight', ratePerKg: fromPaise(r.labour_rate_per_kg) }]
          : []
    const rates = list
      .filter((l) => (l.mode === 'piece' ? Number(l.rate) > 0 : Number(l.ratePerKg) > 0))
      .map((l) => (l.mode === 'piece' ? { mode: 'piece', rate: l.rate, qty: '', ratePerKg: '' } : { mode: 'weight', rate: '', qty: '', ratePerKg: l.ratePerKg }))
    if (rates.length) out[key] = rates
  }
  return out
}

// Cash and/or metal moving without a sale. 'in': the party pays or hands over,
// so what they owe falls. 'out': the shop pays or hands over, so what they owe
// rises. Metal can be given as rows (weight x tunch) and/or priced with bhav
// katna (see calc.js transactionEffect). One ledger row per non-zero net
// amount, with no bill number; what was typed is kept as JSON in `detail`.
function checkTxn({ direction, cash, rows, metal, katnaWt, rate, remark, ts }) {
  if (direction !== 'in' && direction !== 'out') throw new Error('Invalid transaction type')
  // ts: the transaction's date (picked on the form); not in the future.
  if (ts != null && !(Number.isFinite(Number(ts)) && Number(ts) > 0 && Number(ts) <= Date.now() + 60000)) {
    throw new Error('Pick a valid date (not in the future)')
  }
  if ([cash, katnaWt, rate].some((v) => Number(v) < 0) || (rows || []).some((r) => Number(r.wt) < 0 || Number(r.tunch) < 0)) {
    throw new Error('Amounts cannot be negative')
  }
  const fx = transactionEffect({ direction, cash, rows, metal, katnaWt, rate })
  if (fx.cashPaid === 0 && fx.fine === 0 && fx.katna === 0) throw new Error('Enter a cash or metal amount')
  if (fx.katna > 0 && !(Number(rate) > 0)) throw new Error('Enter the bhav (rate) for the bhav katna weight')
  const detail = {
    cash: fx.cashPaid,
    rows: (rows || []).filter((r) => Number(r.wt)).map((r) => ({ wt: Number(r.wt), tunch: Number(r.tunch) || 0 })),
    metal: rows && rows.length ? 0 : Math.max(Number(metal) || 0, 0),
    katnaWt: fx.katna,
    rate: fx.katna ? Number(rate) : 0,
    remark: String(remark || '').trim(),
  }
  return { cashP: toPaise(fx.cashDelta), metalMg: toMg(fx.metalDelta), detail: JSON.stringify(detail), ts: ts == null ? null : Number(ts) }
}

// One shared number sequence (asked 2026-12-10): each new sale, purchase or
// Transaction In/Out takes the next number after the highest bill or
// transaction number so far (Sale #24, Transaction In #25, Purchase #26).
// Numbers given before that stay as they were.
const NEXT_NO_SQL = 'SELECT MAX((SELECT COALESCE(MAX(bill_no), 0) FROM bill), (SELECT COALESCE(MAX(txn_no), 0) FROM ledger)) + 1 AS n'

// Gives every Transaction In/Out row without a number its transaction's number:
// the one its other versions already carry, else the next free one. Rows of one
// transaction share a chain (or, on older rows, the first row of their group).
async function numberTransactions(db) {
  const loose = await db.getAllAsync(
    "SELECT tno, party_id, epoch, kind, chain FROM ledger WHERE bill_no IS NULL AND kind IN ('txn_in', 'txn_out') AND txn_no IS NULL ORDER BY tno"
  )
  if (!loose.length) return
  await db.withTransactionAsync(async () => {
    let next = (await db.getFirstAsync(NEXT_NO_SQL)).n
    const firstOfGroup = new Map()
    const noOfChain = new Map()
    for (const r of loose) {
      const group = `${r.party_id}|${r.epoch}|${r.kind}`
      if (!firstOfGroup.has(group)) firstOfGroup.set(group, r.tno)
      const chain = r.chain ?? firstOfGroup.get(group)
      if (!noOfChain.has(chain)) {
        const have = await db.getFirstAsync('SELECT txn_no FROM ledger WHERE chain = ? AND txn_no IS NOT NULL LIMIT 1', chain)
        noOfChain.set(chain, have ? have.txn_no : next++)
      }
      await db.runAsync('UPDATE ledger SET txn_no = ? WHERE tno = ?', noOfChain.get(chain), r.tno)
    }
  })
}

// chain: the id linking this transaction's versions; null for a brand new one,
// in which case the first row written becomes the chain id. cashP / metalMg are
// the signed changes to what the party owes.
async function writeTxnRows(db, partyId, direction, cashP, metalMg, now, chain = null, detail = null, txnNo = null) {
  const kind = direction === 'in' ? 'txn_in' : 'txn_out'
  // A new transaction takes the next number; an edited one keeps its own.
  if (txnNo == null) txnNo = (await db.getFirstAsync(NEXT_NO_SQL)).n
  const party = await db.getFirstAsync('SELECT cash, metal FROM party WHERE id = ?', partyId)
  if (!party) throw new Error('Party not found')
  // A transaction's rows are found by (party, epoch, kind), so the epoch must not
  // be shared with another transaction of the party (e.g. an older version of
  // this one when an edit keeps its date): move it on by a millisecond.
  while (await db.getFirstAsync('SELECT 1 FROM ledger WHERE party_id = ? AND epoch = ? AND kind = ? AND bill_no IS NULL', partyId, now, kind)) now++
  let newCash = party.cash
  let newMetal = party.metal
  const written = []
  const add = async (type, amount, balanceAfter) => {
    const r = await db.runAsync(
      'INSERT INTO ledger (epoch, party_id, bill_no, type, kind, amount, balance_after, chain, detail, txn_no) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)',
      now,
      partyId,
      type,
      kind,
      amount,
      balanceAfter,
      chain,
      detail,
      txnNo
    )
    written.push(r.lastInsertRowId)
  }
  if (cashP) {
    newCash += cashP
    await add('cash', cashP, newCash)
  }
  if (metalMg) {
    newMetal += metalMg
    await add('metal', metalMg, newMetal)
  }
  if (written.length === 0) throw new Error('Nothing to record')
  if (chain == null) {
    await db.runAsync(`UPDATE ledger SET chain = ? WHERE tno IN (${written.map(() => '?').join(',')})`, written[0], ...written)
  }
  await db.runAsync('UPDATE party SET cash = ?, metal = ? WHERE id = ?', newCash, newMetal, partyId)
  return written[0]
}

// fields: { partyId, direction, cash, rows: [{wt, tunch}], katnaWt, rate }
// (`metal`, plain grams, is still accepted when there are no rows).
export async function addTransaction({ partyId, ...fields }) {
  const { cashP, metalMg, detail, ts } = checkTxn(fields)
  const db = await getDb()
  let id
  await db.withTransactionAsync(async () => {
    id = await writeTxnRows(db, partyId, fields.direction, cashP, metalMg, ts ?? Date.now(), null, detail)
  })
  return { id }
}

// The ledger rows of one Transaction In/Out (cash and metal are written together).
async function txnRows(db, tno) {
  const row = await db.getFirstAsync(
    "SELECT * FROM ledger WHERE tno = ? AND bill_no IS NULL AND kind IN ('txn_in', 'txn_out')",
    tno
  )
  if (!row) throw new Error('Transaction not found')
  return db.getAllAsync(
    'SELECT * FROM ledger WHERE party_id = ? AND epoch = ? AND kind = ? AND bill_no IS NULL ORDER BY tno',
    row.party_id,
    row.epoch,
    row.kind
  )
}

// A Transaction In/Out as typed (`detail`); older ones, saved before detail was
// kept, are rebuilt from their ledger rows.
function detailOf(rows) {
  const stored = rows.find((r) => r.detail)?.detail
  if (stored) return JSON.parse(stored)
  const cashRow = rows.find((r) => r.type === 'cash')
  const metalRow = rows.find((r) => r.type === 'metal')
  const g = metalRow ? Math.abs(fromMg(metalRow.amount)) : 0
  return {
    cash: cashRow ? Math.abs(fromPaise(cashRow.amount)) : 0,
    rows: g ? [{ wt: g, tunch: 100 }] : [],
    metal: 0,
    katnaWt: 0,
    rate: 0,
  }
}

export async function getTransaction(tno) {
  const db = await getDb()
  const rows = await txnRows(db, tno)
  const cashRow = rows.find((r) => r.type === 'cash')
  const metalRow = rows.find((r) => r.type === 'metal')
  const party = await db.getFirstAsync('SELECT id, name FROM party WHERE id = ?', rows[0].party_id)
  const first = rows[0].tno
  const last = rows[rows.length - 1].tno
  // The party's balances just before and after it (for the printed voucher):
  // from the live entries in date order (see getTransactions); the stored
  // values only for a transaction that is no longer live.
  const live = (await getTransactions({ partyId: party.id })).find(
    (e) => e.kind === rows[0].kind && e.ts === rows[0].epoch
  )
  const bal = live?.balance
  return {
    id: tno,
    txnNo: rows[0].txn_no,
    kind: rows[0].kind,
    direction: rows[0].kind === 'txn_in' ? 'in' : 'out',
    party,
    partyName: party.name,
    cashBefore: bal ? bal.cash - bal.netCash : fromPaise(await balanceAt(db, party.id, 'cash', first, false)),
    cashAfter: bal ? bal.cash : fromPaise(await balanceAt(db, party.id, 'cash', last, true)),
    metalBefore: bal ? bal.metal - bal.netMetal : fromMg(await balanceAt(db, party.id, 'metal', first, false)),
    metalAfter: bal ? bal.metal : fromMg(await balanceAt(db, party.id, 'metal', last, true)),
    // Date of the party's previous entry (shown next to Prev Bal), null if none.
    prevTs: live?.prevTs ?? null,
    ts: rows[0].epoch,
    voided: rows.some((r) => r.voided !== 0),
    cash: cashRow ? Math.abs(fromPaise(cashRow.amount)) : 0,
    metal: metalRow ? Math.abs(fromMg(metalRow.amount)) : 0,
    detail: detailOf(rows),
  }
}

// Cancels the transaction's rows with reversal rows and restores the party's
// balances. The original rows stay as history, flagged as voided.
async function voidTxnRows(db, rows, reversalKind, now, chain) {
  if (rows.some((r) => r.voided !== 0)) throw new Error('This transaction was already edited or deleted')
  const partyId = rows[0].party_id
  const party = await db.getFirstAsync('SELECT cash, metal FROM party WHERE id = ?', partyId)
  let cash = party.cash
  let metal = party.metal
  for (const r of rows) {
    if (r.type === 'cash') cash -= r.amount
    else metal -= r.amount
    await db.runAsync(
      'INSERT INTO ledger (epoch, party_id, bill_no, type, kind, amount, balance_after, chain) VALUES (?, ?, NULL, ?, ?, ?, ?, ?)',
      now,
      partyId,
      r.type,
      reversalKind,
      -r.amount,
      r.type === 'cash' ? cash : metal,
      chain
    )
    await db.runAsync(
      'UPDATE ledger SET voided = ?, chain = ? WHERE tno = ?',
      reversalKind === 'txn_delete_reversal' ? 2 : 1,
      chain,
      r.tno
    )
  }
  await db.runAsync('UPDATE party SET cash = ?, metal = ? WHERE id = ?', cash, metal, partyId)
}

export async function updateTransaction(tno, fields) {
  const db = await getDb()
  let id
  await db.withTransactionAsync(async () => {
    const rows = await txnRows(db, tno)
    const direction = rows[0].kind === 'txn_in' ? 'in' : 'out'
    const { cashP, metalMg, detail, ts } = checkTxn({ ...fields, direction })
    const chain = rows[0].chain ?? rows[0].tno
    const now = Date.now()
    await voidTxnRows(db, rows, 'txn_edit_reversal', now, chain)
    // The new version keeps the transaction's date unless another was picked.
    id = await writeTxnRows(db, rows[0].party_id, direction, cashP, metalMg, ts ?? rows[0].epoch, chain, detail, rows[0].txn_no)
  })
  return { id }
}

export async function deleteTransaction(tno) {
  const db = await getDb()
  await db.withTransactionAsync(async () => {
    const rows = await txnRows(db, tno)
    await voidTxnRows(db, rows, 'txn_delete_reversal', Date.now(), rows[0].chain ?? rows[0].tno)
  })
}

// Everything to print on a detailed statement, oldest first: each live sale
// (by bill date, with its full bill) and each live Transaction In/Out and
// opening balance, with the party's cash and metal balances just before and
// after it. Optionally for one party and a from/to range (epoch ms).
// The party's cash or metal balance after ledger row `tno` (inclusive) or just before it.
async function balanceAt(db, partyId, type, tno, inclusive) {
  const r = await db.getFirstAsync(
    `SELECT balance_after FROM ledger WHERE party_id = ? AND type = ? AND tno ${inclusive ? '<=' : '<'} ? ORDER BY tno DESC LIMIT 1`,
    partyId,
    type,
    tno
  )
  return r ? r.balance_after : 0
}

export async function getStatement({ partyId, from, to } = {}) {
  const db = await getDb()
  const items = []

  const where = ["status != 'deleted'"]
  const args = []
  if (partyId) {
    where.push('party_id = ?')
    args.push(partyId)
  }
  if (from != null) {
    where.push('bill_ts >= ?')
    args.push(from)
  }
  if (to != null) {
    where.push('bill_ts <= ?')
    args.push(to)
  }
  const bills = await db.getAllAsync(`SELECT bill_no, bill_ts FROM bill WHERE ${where.join(' AND ')}`, ...args)
  for (const b of bills) items.push({ kind: 'sale', ts: b.bill_ts, bill: await getBill(b.bill_no) })

  for (const e of await getTransactions({ partyId, from, to })) {
    if (e.voided || !['txn_in', 'txn_out', 'opening'].includes(e.kind)) continue
    const rows = await db.getAllAsync(
      'SELECT * FROM ledger WHERE party_id = ? AND epoch = ? AND kind = ? AND bill_no IS NULL ORDER BY tno',
      e.partyId,
      e.ts,
      e.kind
    )
    // Balances before / after: the live entries summed in date order (getTransactions),
    // not the values stored when the rows were written (stale after a later edit or delete).
    const bal = e.balance
    items.push({
      kind: e.kind,
      txnNo: e.txnNo,
      ts: e.ts,
      partyName: e.partyName,
      cash: e.cash,
      metal: e.metal,
      detail: e.kind === 'opening' ? null : detailOf(rows),
      prevTs: e.prevTs,
      cashBefore: bal.cash - bal.netCash,
      cashAfter: bal.cash,
      metalBefore: bal.metal - bal.netMetal,
      metalAfter: bal.metal,
    })
  }
  return items.sort((a, b) => a.ts - b.ts)
}

// What is owed right now: one party's cash and metal, or every party's added up.
// Positive = the party owes the shop, negative = the shop owes the party.
export async function getBalances({ partyId } = {}) {
  const db = await getDb()
  const row = partyId
    ? await db.getFirstAsync('SELECT cash, metal FROM party WHERE id = ?', partyId)
    : await db.getFirstAsync('SELECT COALESCE(SUM(cash), 0) AS cash, COALESCE(SUM(metal), 0) AS metal FROM party WHERE deleted = 0')
  return { cash: fromPaise(row?.cash), metal: fromMg(row?.metal) }
}

// Every ledger movement, latest first, optionally for one party, a name
// search and a from/to range (epoch ms). Rows written together (cash and metal
// of the same event) are merged into one entry.
export async function getTransactions({ partyId, query, from, to } = {}) {
  const db = await getDb()
  // Only the current version of each entry is listed: deleted sales and
  // transactions, edit/reversal rows and superseded versions are left out (an
  // entry's edit log shows them). A sale is dated by its bill date.
  const BILL_KINDS = "('bill', 'received', 'edit_bill', 'edit_received')"
  const where = [
    'l.voided = 0',
    "l.kind NOT IN ('edit_reversal', 'txn_edit_reversal', 'txn_delete_reversal', 'delete_reversal')",
    "(b.status IS NULL OR b.status != 'deleted')",
    'p.deleted = 0',
    // A sale's current version is the rows of its latest save or edit. (An edit of a
    // fully paid sale writes no reversal row, since the old cash nets to zero, so the
    // reversal alone cannot tell which rows are superseded.)
    `NOT (l.kind IN ${BILL_KINDS} AND l.epoch < (SELECT MAX(r.epoch) FROM ledger r WHERE r.bill_no = l.bill_no AND r.kind IN ('bill', 'received', 'edit_bill', 'edit_received', 'edit_reversal')))`,
  ]
  // Every live entry of the party (or of all parties) is read, so the balance
  // after each one can be summed from the start; the name search and the date
  // range are applied afterwards.
  const args = []
  if (partyId) {
    where.push('l.party_id = ?')
    args.push(partyId)
  }
  const rows = await db.getAllAsync(
    `SELECT l.tno, l.epoch, COALESCE(b.bill_ts, l.epoch) AS when_ts, l.party_id, p.name AS party_name,
            l.bill_no, l.txn_no, l.type, l.kind, l.amount, l.balance_after, l.detail, b.remark AS bill_remark, b.kind AS bill_kind, b.retail AS bill_retail
       FROM ledger l JOIN party p ON p.id = l.party_id
       LEFT JOIN bill b ON b.bill_no = l.bill_no
      WHERE ${where.join(' AND ')}
      ORDER BY l.tno DESC`,
    ...args
  )

  // An entry is the cash and metal rows written together. A sale is one entry:
  // its billed cash, the cash received on it (`received`, positive) and its metal.
  const entries = new Map()
  for (const r of rows) {
    const sale = r.bill_no != null
    const kind = sale ? 'bill' : r.kind
    const key = sale ? `sale|${r.bill_no}` : `${r.epoch}|${r.party_id}|${kind}`
    let entry = entries.get(key)
    if (!entry) {
      entry = { id: r.tno, ts: r.when_ts, partyId: r.party_id, partyName: r.party_name, kind, billNo: r.bill_no, txnNo: sale ? null : r.txn_no, billKind: sale ? r.bill_kind || 'sale' : null, billRetail: sale && r.bill_retail === 1, billDeleted: false, voided: false, cash: null, received: null, metal: null, cashAfter: null, metalAfter: null, remark: '', netCash: 0, netMetal: 0, hasCash: false, hasMetal: false }
      entries.set(key, entry)
    }
    // Remark: a sale's own remark, or the one typed on a Transaction In/Out.
    if (!entry.remark) {
      if (sale) entry.remark = r.bill_remark || ''
      else if (r.detail) {
        try {
          entry.remark = JSON.parse(r.detail).remark || ''
        } catch {}
      }
    }
    const isReceived = r.kind === 'received' || r.kind === 'edit_received'
    if (r.type === 'cash') {
      // Cash received on a sale / paid on a purchase, as a positive amount.
      if (isReceived) entry.received = (entry.received || 0) + fromPaise(Math.abs(r.amount))
      else entry.cash = (entry.cash || 0) + fromPaise(r.amount)
      entry.netCash += r.amount
      entry.hasCash = true
    } else {
      entry.metal = (entry.metal || 0) + fromMg(r.amount)
      entry.netMetal += r.amount
      entry.hasMetal = true
    }
  }

  // Balance after each entry: the party's live entries added up in date order.
  // (Not the balance stored when the rows were written: an edit or delete made
  // later, e.g. deleting a Payment In after editing the sale, would leave that
  // stale.) This always ends at the party's current balance.
  // A party's opening balance counts first, whatever date its bills carry.
  const order = (e) => (e.kind === 'opening' ? -Infinity : e.ts)
  const all = [...entries.values()].sort((a, b) => order(a) - order(b) || a.ts - b.ts || a.id - b.id)
  const run = new Map()
  const lastTs = new Map() // party -> date of its previous entry (Prev Bal date)
  for (const e of all) {
    e.prevTs = lastTs.get(e.partyId) ?? null
    lastTs.set(e.partyId, e.ts)
    const t = run.get(e.partyId) || { cash: 0, metal: 0 }
    t.cash += e.netCash
    t.metal += e.netMetal
    run.set(e.partyId, t)
    if (e.hasCash) e.cashAfter = fromPaise(t.cash)
    if (e.hasMetal) e.metalAfter = fromMg(t.metal)
    // The party's balances after this entry and its own net change (statements).
    e.balance = { cash: fromPaise(t.cash), metal: fromMg(t.metal), netCash: fromPaise(e.netCash), netMetal: fromMg(e.netMetal) }
    delete e.netCash
    delete e.netMetal
    delete e.hasCash
    delete e.hasMetal
  }

  const q = String(query || '').trim().toLowerCase()
  return all
    .filter((e) => (!q || e.partyName.toLowerCase().includes(q)) && (from == null || e.ts >= from) && (to == null || e.ts <= to))
    .sort((a, b) => b.ts - a.ts || b.id - a.id)
}

// ---- Edit logs (shown at the bottom of an opened sale / transaction, never printed) ----

// What happened to a sale: when it was created and each later edit.
export async function getBillLog(billNo) {
  const db = await getDb()
  const bill = await db.getFirstAsync('SELECT created_at, kind FROM bill WHERE bill_no = ?', billNo)
  if (!bill) throw new Error('Bill not found')
  const rows = await db.getAllAsync('SELECT * FROM ledger WHERE bill_no = ? ORDER BY tno', billNo)
  const byEpoch = new Map()
  for (const r of rows) {
    if (!byEpoch.has(r.epoch)) byEpoch.set(r.epoch, [])
    byEpoch.get(r.epoch).push(r)
  }
  const sum = (list, kinds, type) =>
    list.filter((r) => kinds.includes(r.kind) && r.type === type).reduce((t, r) => t + r.amount, 0)
  // received: cash received on a sale / paid on a purchase, always positive.
  const billKind = bill.kind || 'sale'
  const log = [{ ts: bill.created_at, kind: 'created', billKind, cash: 0, received: 0, metal: 0 }]
  // Each save or edit writes its rows with one epoch. The first group is the
  // sale as created; every later group with bill rows or a reversal is an edit,
  // compared with the version before it. (An edit of a fully paid sale has no
  // reversal row: the old cash nets to zero.) A delete's reversal is skipped.
  let previous = null
  for (const [ts, list] of byEpoch) {
    const isVersion = list.some((r) => ['bill', 'received', 'edit_bill', 'edit_received', 'edit_reversal'].includes(r.kind))
    if (!isVersion) continue
    const version = {
      cash: fromPaise(sum(list, ['bill', 'edit_bill'], 'cash')),
      received: fromPaise(Math.abs(sum(list, ['received', 'edit_received'], 'cash'))),
      metal: fromMg(sum(list, ['bill', 'edit_bill'], 'metal')),
    }
    if (!previous) Object.assign(log[0], version)
    else log.push({ ts, kind: 'edited', billKind, previous, ...version })
    previous = version
  }
  return log.sort((a, b) => a.ts - b.ts)
}

// What happened to a Transaction In/Out: created, then each edit.
export async function getTransactionLog(tno) {
  const db = await getDb()
  const rows = await txnRows(db, tno)
  const chain = rows[0].chain ?? rows[0].tno
  const all = await db.getAllAsync(
    'SELECT * FROM ledger WHERE chain = ? OR (chain IS NULL AND tno IN (' + rows.map(() => '?').join(',') + ')) ORDER BY tno',
    chain,
    ...rows.map((r) => r.tno)
  )
  // Rows in the order written: the first version's rows ("created"), then for
  // each edit its reversal rows (dated when the edit was made) directly followed
  // by the new version's rows (dated with the transaction's own date, which may
  // differ, so they are grouped by order, not by date).
  const live = ['txn_in', 'txn_out']
  const amount = (list, type) => Math.abs(list.filter((r) => r.type === type).reduce((t, r) => t + r.amount, 0))
  const takeGroup = (i, test) => {
    const list = []
    while (i + list.length < all.length) {
      const r = all[i + list.length]
      if (!test(r) || (list.length && r.epoch !== list[0].epoch)) break
      list.push(r)
    }
    return list
  }
  const log = []
  for (let i = 0; i < all.length; ) {
    const r = all[i]
    if (r.kind === 'txn_edit_reversal' || r.kind === 'txn_delete_reversal') {
      const rev = takeGroup(i, (x) => x.kind === r.kind)
      i += rev.length
      if (r.kind === 'txn_delete_reversal') continue // a deleted transaction cannot be opened
      const next = takeGroup(i, (x) => live.includes(x.kind))
      i += next.length
      log.push({
        ts: r.epoch,
        kind: 'edited',
        previous: { cash: fromPaise(amount(rev, 'cash')), metal: fromMg(amount(rev, 'metal')) },
        cash: fromPaise(amount(next, 'cash')),
        metal: fromMg(amount(next, 'metal')),
        detail: detailOf(next),
      })
    } else if (live.includes(r.kind)) {
      const list = takeGroup(i, (x) => live.includes(x.kind))
      i += list.length
      log.push({ ts: r.epoch, kind: 'created', previous: null, cash: fromPaise(amount(list, 'cash')), metal: fromMg(amount(list, 'metal')), detail: detailOf(list) })
    } else i++
  }
  return log
}

// Inserts the bill's lines and, for a metal settlement, its metal rows.
async function writeBillBody(db, billId, items, settlement) {
  for (let i = 0; i < items.length; i++) {
    const it = items[i]
    const t = itemTotals(it)
    const labours = labourRows(it)
    const l = labours[0]
    await db.runAsync(
      `INSERT INTO bill_item (bill_id, line_no, item_name, qty, pct, pack_wt, net_wt, final_net_wt,
         labour_mode, labour_rate, labour_qty, labour_rate_per_kg, labour_amount, packaging_json, labour_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      billId,
      i + 1,
      it.name,
      toMg(it.qty),
      Number(it.pct) || 0,
      toMg(t.packWt),
      toMg(t.netWt),
      toMg(t.finalNetWt),
      l ? l.mode : null,
      l && l.mode === 'piece' ? toPaise(l.rate) : null,
      l && l.mode === 'piece' ? Number(l.qty) || 0 : null,
      l && l.mode === 'weight' ? toPaise(l.ratePerKg) : null,
      toPaise(t.labour),
      JSON.stringify((it.packaging || []).map(({ wtG, qnt }) => ({ wtG, qnt }))),
      JSON.stringify(labours.map(({ mode, rate, qty, ratePerKg }) => ({ mode, rate, qty, ratePerKg })))
    )
  }

  if (settlement && settlement.mode === 'metal') {
    for (const r of settlement.rows || []) {
      const wt = Number(r.wt) || 0
      const tunch = Number(r.tunch) || 0
      await db.runAsync(
        'INSERT INTO bill_metal_row (bill_id, wt, tunch, net_wt) VALUES (?, ?, ?, ?)',
        billId,
        toMg(wt),
        tunch,
        toMg(metalRowNetWeight(r))
      )
    }
  }
}

// What a bill does to the books, from its form values.
const isPricedSettlement = (settlement) => !(settlement && settlement.mode === 'metal' && settlement.bhavKatna === false)

// Typed bhav katna weight in mg, or null when the whole difference is priced.
const katnaWtMg = (settlement) =>
  settlement && settlement.mode === 'metal' && settlement.bhavKatna && settlement.katnaWt != null
    ? toMg(settlement.katnaWt)
    : null

// cashDue / metalDue / receivedP / balance are as typed (what the bill columns
// store); `ledger` is the change to the party's balances: the same for a sale,
// the opposite for a purchase (the shop owes the party for what it bought, and
// cash paid to the party raises what they owe back).
function billEffects({ totals, settlement, received, kind }) {
  const cashDue = settlement ? toPaise(settlement.amount) : toPaise(totals.rs)
  // Metal still owed (signed): everything if no settlement; the unpriced
  // difference for a Metal settlement without bhav katna; otherwise none.
  const metalDue = !settlement ? toMg(totals.wt) : settlement.mode === 'metal' ? toMg(settlement.metalBalance) : 0
  const receivedP = toPaise(received)
  const sign = billSign(kind)
  // `|| 0` keeps -0 out of the ledger.
  const ledger = { cashDue: sign * cashDue || 0, receivedP: sign * receivedP || 0, metalDue: sign * metalDue || 0 }
  return { cashDue, metalDue, receivedP, balance: cashDue - receivedP, ledger }
}

// Ledger rows for a bill. Cash: a debit row for what the bill comes to and a
// separate credit row for what was received; only the remainder moves the
// party's cash balance. Metal: one row for whatever metal is still owed - all
// of it with no settlement, the unpriced remainder of a Metal settlement, and
// nothing after Pase.
// For a purchase the amounts carry the opposite sign (fx.ledger).
// Updates the party row and returns nothing.
async function writeLedger(db, partyId, billNo, effects, now, kinds = { bill: 'bill', received: 'received' }) {
  const fx = effects.ledger
  const party = await db.getFirstAsync('SELECT cash, metal FROM party WHERE id = ?', partyId)
  let cash = party.cash
  let metal = party.metal
  const add = (type, kind, amount, balanceAfter) =>
    db.runAsync(
      'INSERT INTO ledger (epoch, party_id, bill_no, type, kind, amount, balance_after) VALUES (?, ?, ?, ?, ?, ?, ?)',
      now,
      partyId,
      billNo,
      type,
      kind,
      amount,
      balanceAfter
    )

  if (fx.cashDue !== 0) {
    cash += fx.cashDue
    await add('cash', kinds.bill, fx.cashDue, cash)
  }
  if (fx.receivedP !== 0) {
    cash -= fx.receivedP
    await add('cash', kinds.received, -fx.receivedP, cash)
  }
  if (fx.metalDue !== 0) {
    metal += fx.metalDue
    await add('metal', kinds.bill, fx.metalDue, metal)
  }
  // A bill that changes nothing (e.g. its metal fully settled and nothing to
  // pay) still gets a zero cash row: the lists are read from the ledger, so
  // without one the sale would be saved but never listed.
  if (fx.cashDue === 0 && fx.receivedP === 0 && fx.metalDue === 0) await add('cash', kinds.bill, 0, cash)
  await db.runAsync('UPDATE party SET cash = ?, metal = ? WHERE id = ?', cash, metal, partyId)
}

// Bills saved (or last edited) with no ledger rows, before writeLedger wrote a
// zero row for them, get that row now so they are listed again (2026-12-15).
// A bill's live rows are those at the latest epoch of its bill / received /
// edit rows (see getTransactions), so the row is dated with that epoch.
async function listUnlistedBills(db) {
  const missing = await db.getAllAsync(
    `SELECT b.bill_no, b.party_id, b.created_at,
            (SELECT MAX(r.epoch) FROM ledger r WHERE r.bill_no = b.bill_no AND r.kind IN ('bill', 'received', 'edit_bill', 'edit_received', 'edit_reversal')) AS last_epoch,
            (SELECT COUNT(*) FROM ledger r WHERE r.bill_no = b.bill_no AND r.kind = 'edit_reversal') AS edits
       FROM bill b
      WHERE b.status != 'deleted'
        AND NOT EXISTS (
          SELECT 1 FROM ledger l
           WHERE l.bill_no = b.bill_no AND l.kind IN ('bill', 'received', 'edit_bill', 'edit_received')
             AND l.epoch >= (SELECT MAX(r.epoch) FROM ledger r WHERE r.bill_no = b.bill_no AND r.kind IN ('bill', 'received', 'edit_bill', 'edit_received', 'edit_reversal')))`
  )
  for (const b of missing) {
    const party = await db.getFirstAsync('SELECT cash FROM party WHERE id = ?', b.party_id)
    await db.runAsync(
      'INSERT INTO ledger (epoch, party_id, bill_no, type, kind, amount, balance_after) VALUES (?, ?, ?, ?, ?, 0, ?)',
      b.last_epoch ?? b.created_at,
      b.party_id,
      b.bill_no,
      'cash',
      b.edits ? 'edit_bill' : 'bill',
      party?.cash ?? 0
    )
  }
}

// kind: 'sale' (default) or 'purchase'. Sales, purchases and Transaction In/Out share one number sequence (NEXT_NO_SQL).
export async function saveBill({ partyId, billTs, items, totals, settlement, received, remark, kind = 'sale', retail = false }) {
  if (kind !== 'sale' && kind !== 'purchase') throw new Error('Unknown bill kind')
  const db = await getDb()
  let billNo

  await db.withTransactionAsync(async () => {
    const party = await db.getFirstAsync('SELECT cash, metal FROM party WHERE id = ?', partyId)
    if (!party) throw new Error('Party not found')

    const next = await db.getFirstAsync(NEXT_NO_SQL)
    billNo = next.n
    const now = Date.now()
    const fx = billEffects({ totals, settlement, received, kind })

    const bill = await db.runAsync(
      `INSERT INTO bill (bill_no, party_id, bill_ts, prev_cash, prev_metal, total_labour, total_weight,
         settlement_type, settlement_rate, settlement_amount, received, balance, bhav_katna, metal_balance,
         bhav_katna_wt, remark, kind, retail, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'final', ?)`,
      billNo,
      partyId,
      billTs,
      party.cash,
      party.metal,
      toPaise(totals.rs),
      toMg(totals.wt),
      settlement ? settlement.mode : 'none',
      settlement ? toPaise(settlement.rate) : null,
      fx.cashDue,
      fx.receivedP,
      fx.balance,
      isPricedSettlement(settlement) ? 1 : 0,
      fx.metalDue,
      katnaWtMg(settlement),
      String(remark || '').trim(),
      kind,
      kind === 'sale' && retail ? 1 : 0,
      now
    )

    await writeBillBody(db, bill.lastInsertRowId, items, settlement)
    await writeLedger(db, partyId, billNo, fx, now)
  })

  return billNo
}

// Full bill in the shape the sale form works with (rupees and grams).
export async function getBill(billNo) {
  const db = await getDb()
  const b = await db.getFirstAsync(
    `SELECT b.*, p.name AS party_name FROM bill b JOIN party p ON p.id = b.party_id WHERE b.bill_no = ?`,
    billNo
  )
  if (!b || b.status === 'deleted') throw new Error('Bill not found')

  const rows = await db.getAllAsync('SELECT * FROM bill_item WHERE bill_id = ? ORDER BY line_no', b.id)
  const retail = b.retail === 1
  const items = rows.map((r) => ({
    id: createId('item'),
    // Retail sale: the item's weights keep 2 decimals (calc.js).
    ...(retail ? { retail: true } : {}),
    name: r.item_name,
    qty: fromMg(r.qty),
    pct: r.pct,
    packaging: JSON.parse(r.packaging_json || '[]').map((p) => ({ id: createId('pkgrow'), ...p })),
    labour: r.labour_json
      ? JSON.parse(r.labour_json).map((l) => ({ id: createId('labour'), ...l }))
      : r.labour_mode === 'piece'
        ? [{ id: createId('labour'), mode: 'piece', rate: fromPaise(r.labour_rate), qty: r.labour_qty, ratePerKg: '' }]
        : r.labour_mode === 'weight'
          ? [{ id: createId('labour'), mode: 'weight', rate: '', qty: '', ratePerKg: fromPaise(r.labour_rate_per_kg) }]
          : [],
  }))

  let settlement = null
  if (b.settlement_type === 'pase') {
    settlement = { mode: 'pase', rate: fromPaise(b.settlement_rate), amount: fromPaise(b.settlement_amount) }
  } else if (b.settlement_type === 'metal') {
    const metalRows = await db.getAllAsync('SELECT * FROM bill_metal_row WHERE bill_id = ? ORDER BY id', b.id)
    settlement = {
      mode: 'metal',
      rate: fromPaise(b.settlement_rate),
      amount: fromPaise(b.settlement_amount),
      bhavKatna: b.bhav_katna === 1,
      katnaWt: b.bhav_katna_wt == null ? undefined : fromMg(b.bhav_katna_wt),
      metalBalance: fromMg(b.metal_balance),
      rows: metalRows.map((m) => ({ id: createId('metalrow'), wt: fromMg(m.wt), tunch: m.tunch })),
    }
  }

  return {
    billNo: b.bill_no,
    kind: b.kind || 'sale',
    retail,
    partyId: b.party_id,
    partyName: b.party_name,
    billTs: b.bill_ts,
    prevDues: { rs: fromPaise(b.prev_cash), metal: fromMg(b.prev_metal) },
    // Date of the party's entry just before this bill (shown next to Prev Bal), null if none.
    prevTs: ((await getTransactions({ partyId: b.party_id })).find((e) => e.billNo === b.bill_no) || {}).prevTs ?? null,
    received: fromPaise(b.received),
    remark: b.remark || '',
    settlement,
    items,
  }
}

// Cancels a bill's net effect on each ledger with a reversal row, keeping the
// original rows as history, and restores the party's balances.
async function reverseLedger(db, billNo, partyId, now, kind) {
  for (const type of ['cash', 'metal']) {
    const sum = await db.getFirstAsync(
      'SELECT COALESCE(SUM(amount), 0) AS s FROM ledger WHERE bill_no = ? AND type = ?',
      billNo,
      type
    )
    if (sum.s === 0) continue
    const party = await db.getFirstAsync('SELECT cash, metal FROM party WHERE id = ?', partyId)
    const after = (type === 'cash' ? party.cash : party.metal) - sum.s
    await db.runAsync(
      'INSERT INTO ledger (epoch, party_id, bill_no, type, kind, amount, balance_after) VALUES (?, ?, ?, ?, ?, ?, ?)',
      now,
      partyId,
      billNo,
      type,
      kind,
      -sum.s,
      after
    )
    await db.runAsync(`UPDATE party SET ${type} = ? WHERE id = ?`, after, partyId)
  }
}

// Edits a bill in place (same bill number, same party). History is kept:
// the old bill's ledger rows stay, a reversal row cancels their net effect
// on each ledger, and the new figures are written as fresh rows.
export async function updateBill(billNo, { billTs, items, totals, settlement, received, remark }) {
  const db = await getDb()

  await db.withTransactionAsync(async () => {
    const b = await db.getFirstAsync('SELECT id, party_id, status, kind FROM bill WHERE bill_no = ?', billNo)
    if (!b || b.status === 'deleted') throw new Error('Bill not found')
    const now = Date.now()

    await reverseLedger(db, billNo, b.party_id, now, 'edit_reversal')

    // A bill stays a sale or a purchase when edited.
    const fx = billEffects({ totals, settlement, received, kind: b.kind })
    await db.runAsync(
      `UPDATE bill SET bill_ts = ?, total_labour = ?, total_weight = ?, settlement_type = ?, settlement_rate = ?,
         settlement_amount = ?, received = ?, balance = ?, bhav_katna = ?, metal_balance = ?,
         bhav_katna_wt = ?, remark = ? WHERE id = ?`,
      billTs,
      toPaise(totals.rs),
      toMg(totals.wt),
      settlement ? settlement.mode : 'none',
      settlement ? toPaise(settlement.rate) : null,
      fx.cashDue,
      fx.receivedP,
      fx.balance,
      isPricedSettlement(settlement) ? 1 : 0,
      fx.metalDue,
      katnaWtMg(settlement),
      String(remark || '').trim(),
      b.id
    )
    await db.runAsync('DELETE FROM bill_item WHERE bill_id = ?', b.id)
    await db.runAsync('DELETE FROM bill_metal_row WHERE bill_id = ?', b.id)
    await writeBillBody(db, b.id, items, settlement)
    await writeLedger(db, b.party_id, billNo, fx, now, { bill: 'edit_bill', received: 'edit_received' })
  })
}

// Deletes a bill. The bill and its ledger rows stay as history (status
// 'deleted'); a reversal row cancels the effect on the party's balances.
// The bill number is not reused.
export async function deleteBill(billNo) {
  const db = await getDb()
  await db.withTransactionAsync(async () => {
    const b = await db.getFirstAsync('SELECT id, party_id, status FROM bill WHERE bill_no = ?', billNo)
    if (!b || b.status === 'deleted') throw new Error('Bill not found')
    await reverseLedger(db, billNo, b.party_id, Date.now(), 'delete_reversal')
    await db.runAsync("UPDATE bill SET status = 'deleted' WHERE id = ?", b.id)
  })
}

// ---- Memory (notes) ----------------------------------------------------------

// Live notes, last updated first. updatedAt = last edit, or creation if never edited.
export async function listNotes() {
  const db = await getDb()
  const rows = await db.getAllAsync(
    'SELECT id, text, created_at, COALESCE(updated_at, created_at) AS updated FROM note WHERE deleted = 0 ORDER BY updated DESC, rowid DESC'
  )
  return rows.map((r) => ({ id: r.id, text: r.text, createdAt: r.created_at, updatedAt: r.updated }))
}

// Changes a note's text; its "last updated" time becomes now.
export async function updateNote(id, text) {
  const clean = String(text ?? '').trim()
  if (!clean) throw new Error('Write something first')
  const db = await getDb()
  const r = await db.runAsync('UPDATE note SET text = ?, updated_at = ? WHERE id = ? AND deleted = 0', clean, Date.now(), id)
  if (!r.changes) throw new Error('Note not found')
}

export async function addNote(text) {
  const clean = String(text ?? '').trim()
  if (!clean) throw new Error('Write something first')
  const db = await getDb()
  const now = Date.now()
  const note = { id: createId('note'), text: clean, createdAt: now, updatedAt: now }
  await db.runAsync('INSERT INTO note (id, text, created_at) VALUES (?, ?, ?)', note.id, note.text, note.createdAt)
  return note
}

// Hidden, not erased (like every other delete).
export async function deleteNote(id) {
  const db = await getDb()
  const r = await db.runAsync('UPDATE note SET deleted = 1 WHERE id = ? AND deleted = 0', id)
  if (!r.changes) throw new Error('Note not found')
}

// ---- Inventory (stock) -------------------------------------------------------
//
// Stock of an item = net weight of its purchase lines - net weight of its sale
// lines + manual adjustments. Only live bills (not deleted) saved after
// `meta.stock_start` count, so editing a bill simply changes its lines and
// deleting it puts the stock back. Items are matched by name (case and spaces
// ignored), the way bills store them. All weights returned in grams.

const stockKey = (name) => String(name ?? '').trim().toLowerCase()

async function stockStart(db) {
  const r = await db.getFirstAsync("SELECT value FROM meta WHERE key = 'stock_start'")
  return Number(r?.value) || 0
}

// Every stock movement, oldest first: one per (bill, item) and one per adjustment.
async function stockMoves(db, { excludeBillNo } = {}) {
  const start = await stockStart(db)
  const bills = await db.getAllAsync(
    `SELECT b.bill_no, b.bill_ts, b.kind, p.name AS party_name, bi.item_name, SUM(bi.net_wt) AS mg
       FROM bill_item bi JOIN bill b ON b.id = bi.bill_id JOIN party p ON p.id = b.party_id
      WHERE b.status != 'deleted' AND b.created_at >= ? AND b.bill_no != ?
      GROUP BY b.id, LOWER(TRIM(bi.item_name))`,
    start,
    excludeBillNo ?? -1
  )
  const adj = await db.getAllAsync('SELECT * FROM stock_adjust WHERE deleted = 0')
  const moves = [
    ...bills.map((r) => ({
      key: stockKey(r.item_name),
      name: r.item_name,
      ts: r.bill_ts,
      kind: r.kind === 'purchase' ? 'purchase' : 'sale',
      billNo: r.bill_no,
      partyName: r.party_name,
      grams: fromMg(r.kind === 'purchase' ? r.mg : -r.mg),
    })),
    ...adj.map((r) => ({
      key: stockKey(r.item_name),
      name: r.item_name,
      ts: r.ts,
      kind: 'adjust',
      id: r.id,
      reason: r.reason,
      note: r.note,
      grams: fromMg(r.amount),
    })),
  ]
  return moves.sort((a, b) => a.ts - b.ts || (a.billNo ?? 0) - (b.billNo ?? 0))
}

// Stock list: every item (item master + any name moved), its stock and totals,
// plus shop totals. monthIn / monthOut: this calendar month.
export async function getStock() {
  const db = await getDb()
  const moves = await stockMoves(db)
  const items = new Map()
  for (const it of await db.getAllAsync('SELECT name FROM item ORDER BY name COLLATE NOCASE')) {
    items.set(stockKey(it.name), { name: it.name, stock: 0, inG: 0, outG: 0, adjG: 0, last: null })
  }
  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
  let monthIn = 0
  let monthOut = 0
  for (const m of moves) {
    if (!items.has(m.key)) items.set(m.key, { name: m.name, stock: 0, inG: 0, outG: 0, adjG: 0, last: null })
    const it = items.get(m.key)
    it.stock += m.grams
    if (m.kind === 'purchase') it.inG += m.grams
    else if (m.kind === 'sale') it.outG -= m.grams
    else it.adjG += m.grams
    if (!it.last || m.ts >= it.last.ts) it.last = { ts: m.ts, kind: m.kind, reason: m.reason || null }
    if (m.ts >= monthStart) {
      if (m.grams > 0) monthIn += m.grams
      else monthOut -= m.grams
    }
  }
  const list = [...items.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
  const total = list.reduce((s, it) => s + Math.max(it.stock, 0), 0)
  return { items: list, total, monthIn, monthOut, short: list.filter((it) => it.stock < 0).length }
}

// One item's stock and its movements, latest first, each with the stock after it.
export async function getItemStock(name) {
  const db = await getDb()
  const key = stockKey(name)
  const moves = (await stockMoves(db)).filter((m) => m.key === key)
  let stock = 0
  const t = { inG: 0, outG: 0, adjG: 0 }
  for (const m of moves) {
    stock += m.grams
    m.after = stock
    if (m.kind === 'purchase') t.inG += m.grams
    else if (m.kind === 'sale') t.outG -= m.grams
    else t.adjG += m.grams
  }
  return { name, stock, ...t, moves: moves.reverse() }
}

// Current stock per item (lower-case name -> grams), leaving one bill out (the
// purchase being edited, so its form shows "before -> after" correctly).
export async function getStockMap({ excludeBillNo } = {}) {
  const db = await getDb()
  const map = {}
  for (const m of await stockMoves(db, { excludeBillNo })) map[m.key] = (map[m.key] || 0) + m.grams
  return map
}

// Manual stock change. direction 'in' adds, 'out' removes; wt in grams (net).
export async function addStockAdjustment({ name, direction, wt, reason, note, ts }) {
  const item = String(name ?? '').trim()
  if (!item) throw new Error('Pick an item')
  const grams = Number(wt)
  if (!(grams > 0)) throw new Error('Enter the weight in grams')
  if (!String(reason ?? '').trim()) throw new Error('Pick a reason')
  const db = await getDb()
  const now = Date.now()
  const row = {
    id: createId('stock'),
    amount: (direction === 'out' ? -1 : 1) * toMg(grams),
  }
  await db.runAsync(
    'INSERT INTO stock_adjust (id, item_name, amount, reason, note, ts, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    row.id,
    item,
    row.amount,
    String(reason).trim(),
    String(note ?? '').trim(),
    Number(ts) || now,
    now
  )
  return row.id
}

// Hides an adjustment (kept as history, like every other delete).
export async function deleteStockAdjustment(id) {
  const db = await getDb()
  const r = await db.runAsync('UPDATE stock_adjust SET deleted = 1 WHERE id = ? AND deleted = 0', id)
  if (!r.changes) throw new Error('Adjustment not found')
}

// ---- App settings (meta table, key/value) -------------------------------------

export async function getSetting(key, fallback = null) {
  const db = await getDb()
  const r = await db.getFirstAsync('SELECT value FROM meta WHERE key = ?', key)
  return r ? r.value : fallback
}

export async function setSetting(key, value) {
  const db = await getDb()
  await db.runAsync('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, String(value))
}

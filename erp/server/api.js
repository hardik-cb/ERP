import { findPrinter, sendRaw } from './printer.js'
import { backupNow, cloudConfigured, getBackupState, listAppVersions, listBackups, restoreBackup, startDailyBackup, streamApp } from './backup.js'

// Dev-server API so the web app can save to and read from data/erp.db.
// Only runs under `vite` (dev/preview); a static build has no backend.
import { updateNote, getStock, getItemStock, getStockMap, addStockAdjustment, deleteStockAdjustment, getPartyItemRates, getPartyItemLabour, addNote, deleteNote, listNotes, getBillLog, getTransactionLog, addItem, addParty, deleteItem, deleteParty, getParty, listParties, updateItem, updateParty, addTransaction, deleteTransaction, getBalances, getStatement, getTransaction, getTransactions, updateTransaction, createItem, createParty, deleteBill, getBill, getBills, getItems, getNextBillNo, getParties, getPartyDues, saveBill, updateBill } from './db.js'

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = ''
    req.on('data', (c) => (body += c))
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {})
      } catch (e) {
        reject(e)
      }
    })
    req.on('error', reject)
  })
}

function send(res, status, data) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(data))
}

export function apiPlugin() {
  const handler = async (req, res, next) => {
    const url = new URL(req.url, 'http://localhost')
    try {
      if (req.method === 'GET' && url.pathname === '/api/parties') {
        return send(res, 200, await getParties())
      }
      if (req.method === 'GET' && url.pathname === '/api/parties/all') {
        return send(res, 200, await listParties())
      }
      const partyMatch = url.pathname.match(/^\/api\/parties\/([^/]+)$/)
      if (partyMatch && partyMatch[1] !== 'new') {
        const id = decodeURIComponent(partyMatch[1])
        if (req.method === 'GET') return send(res, 200, await getParty(id))
        if (req.method === 'PUT') {
          await updateParty(id, await readJson(req))
          return send(res, 200, { ok: true })
        }
        if (req.method === 'DELETE') {
          await deleteParty(id)
          return send(res, 200, { ok: true })
        }
      }
      const itemMatch = url.pathname.match(/^\/api\/items\/([^/]+)$/)
      if (itemMatch && itemMatch[1] !== 'new') {
        const id = decodeURIComponent(itemMatch[1])
        if (req.method === 'PUT') {
          await updateItem(id, await readJson(req))
          return send(res, 200, { ok: true })
        }
        if (req.method === 'DELETE') {
          await deleteItem(id)
          return send(res, 200, { ok: true })
        }
      }
      // Inventory
      if (req.method === 'GET' && url.pathname === '/api/stock') return send(res, 200, await getStock())
      if (req.method === 'GET' && url.pathname === '/api/stock/map') {
        const ex = url.searchParams.get('excludeBillNo')
        return send(res, 200, await getStockMap({ excludeBillNo: ex ? Number(ex) : undefined }))
      }
      if (req.method === 'GET' && url.pathname === '/api/stock/item') return send(res, 200, await getItemStock(url.searchParams.get('name') || ''))
      if (req.method === 'POST' && url.pathname === '/api/stock/adjust') return send(res, 200, { id: await addStockAdjustment(await readJson(req)) })
      const adjMatch = url.pathname.match(/^\/api\/stock\/adjust\/([^/]+)$/)
      if (adjMatch && req.method === 'DELETE') {
        await deleteStockAdjustment(decodeURIComponent(adjMatch[1]))
        return send(res, 200, { ok: true })
      }
      if (url.pathname === '/api/notes') {
        if (req.method === 'GET') return send(res, 200, await listNotes())
        if (req.method === 'POST') return send(res, 200, await addNote((await readJson(req)).text))
      }
      const noteMatch = url.pathname.match(/^\/api\/notes\/([^/]+)$/)
      if (noteMatch && req.method === 'PUT') {
        await updateNote(decodeURIComponent(noteMatch[1]), (await readJson(req)).text)
        return send(res, 200, { ok: true })
      }
      if (noteMatch && req.method === 'DELETE') {
        await deleteNote(decodeURIComponent(noteMatch[1]))
        return send(res, 200, { ok: true })
      }
      if (req.method === 'POST' && url.pathname === '/api/parties/new') {
        return send(res, 200, await addParty(await readJson(req)))
      }
      if (req.method === 'POST' && url.pathname === '/api/items/new') {
        return send(res, 200, await addItem(await readJson(req)))
      }
      if (req.method === 'POST' && url.pathname === '/api/parties') {
        return send(res, 200, await createParty((await readJson(req)).name))
      }
      if (req.method === 'POST' && url.pathname === '/api/items') {
        return send(res, 200, await createItem((await readJson(req)).name))
      }
      if (req.method === 'GET' && url.pathname === '/api/items') {
        return send(res, 200, await getItems())
      }
      if (req.method === 'GET' && url.pathname === '/api/next-bill-no') {
        return send(res, 200, { billNo: await getNextBillNo() })
      }
      const partyRates = url.pathname.match(/^\/api\/party\/([^/]+)\/rates$/)
      if (partyRates && req.method === 'GET') {
        return send(res, 200, await getPartyItemRates(decodeURIComponent(partyRates[1]), url.searchParams.get('kind') || 'sale'))
      }
      const partyLabour = url.pathname.match(/^\/api\/party\/([^/]+)\/labour$/)
      if (partyLabour && req.method === 'GET') {
        return send(res, 200, await getPartyItemLabour(decodeURIComponent(partyLabour[1]), url.searchParams.get('kind') || 'sale'))
      }
      const party = url.pathname.match(/^\/api\/party\/([^/]+)$/)
      if (req.method === 'GET' && party) {
        return send(res, 200, await getPartyDues(decodeURIComponent(party[1])))
      }
      const billMatch = url.pathname.match(/^\/api\/bills\/(\d+)$/)
      if (billMatch && req.method === 'GET') {
        return send(res, 200, await getBill(Number(billMatch[1])))
      }
      if (billMatch && req.method === 'PUT') {
        await updateBill(Number(billMatch[1]), await readJson(req))
        return send(res, 200, { billNo: Number(billMatch[1]) })
      }
      if (billMatch && req.method === 'DELETE') {
        await deleteBill(Number(billMatch[1]))
        return send(res, 200, { billNo: Number(billMatch[1]) })
      }
      // Live bhav REST fallback: the provider sends no CORS headers, so the browser
      // asks the dev server, which fetches it.
      // Receipt printer: the browser cannot open sockets, so the dev server finds the
      // printer on the network (server/printer.js) and forwards the ESC/POS bytes.
      if (req.method === 'GET' && url.pathname === '/api/printer') {
        const p = await findPrinter()
        if (!p) return send(res, 404, { error: 'No receipt printer found on this network' })
        return send(res, 200, p)
      }
      if (req.method === 'POST' && url.pathname === '/api/print') {
        const { data } = await readJson(req)
        if (!data) throw new Error('data is required')
        const bytes = Buffer.from(data, 'base64')
        let p = await findPrinter()
        if (!p) return send(res, 404, { error: 'No receipt printer found on this network' })
        try {
          await sendRaw(p.host, p.port, bytes)
        } catch {
          // The cached address stopped working mid-way: look again once.
          p = await findPrinter()
          if (!p) return send(res, 404, { error: 'No receipt printer found on this network' })
          await sendRaw(p.host, p.port, bytes)
        }
        return send(res, 200, { ok: true, ...p })
      }
      if (req.method === 'GET' && url.pathname === '/api/live-latest') {
        const upstream = await fetch('https://scapedws-production.up.railway.app/api/latest', { signal: AbortSignal.timeout(10000) })
        res.statusCode = upstream.status
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-store')
        return res.end(await upstream.text())
      }
      if (req.method === 'GET' && url.pathname === '/api/statement') {
        const q = url.searchParams
        return send(
          res,
          200,
          await getStatement({
            partyId: q.get('partyId') || undefined,
            from: q.get('from') ? Number(q.get('from')) : undefined,
            to: q.get('to') ? Number(q.get('to')) : undefined,
          })
        )
      }
      if (req.method === 'GET' && url.pathname === '/api/balances') {
        return send(res, 200, await getBalances({ partyId: url.searchParams.get('partyId') || undefined }))
      }
      const billLog = url.pathname.match(/^\/api\/bills\/(\d+)\/log$/)
      if (billLog && req.method === 'GET') return send(res, 200, await getBillLog(Number(billLog[1])))
      const txnLog = url.pathname.match(/^\/api\/transactions\/(\d+)\/log$/)
      if (txnLog && req.method === 'GET') return send(res, 200, await getTransactionLog(Number(txnLog[1])))
      const txnMatch = url.pathname.match(/^\/api\/transactions\/(\d+)$/)
      if (txnMatch && req.method === 'GET') {
        return send(res, 200, await getTransaction(Number(txnMatch[1])))
      }
      if (txnMatch && req.method === 'PUT') {
        return send(res, 200, { ok: true, ...(await updateTransaction(Number(txnMatch[1]), await readJson(req))) })
      }
      if (txnMatch && req.method === 'DELETE') {
        await deleteTransaction(Number(txnMatch[1]))
        return send(res, 200, { ok: true })
      }
      if (req.method === 'GET' && url.pathname === '/api/transactions') {
        const q = url.searchParams
        return send(
          res,
          200,
          await getTransactions({
            partyId: q.get('partyId') || undefined,
            query: q.get('q') || undefined,
            from: q.get('from') ? Number(q.get('from')) : undefined,
            to: q.get('to') ? Number(q.get('to')) : undefined,
          })
        )
      }
      if (req.method === 'POST' && url.pathname === '/api/transactions') {
        return send(res, 200, { ok: true, ...(await addTransaction(await readJson(req))) })
      }
      // Settings: cloud backup / restore / app versions.
      if (req.method === 'GET' && url.pathname === '/api/backup/status') {
        return send(res, 200, { configured: cloudConfigured, ...getBackupState() })
      }
      if (req.method === 'GET' && url.pathname === '/api/backup/list') return send(res, 200, await listBackups())
      if (req.method === 'POST' && url.pathname === '/api/backup/now') {
        await backupNow()
        return send(res, 200, { configured: cloudConfigured, ...getBackupState() })
      }
      if (req.method === 'POST' && url.pathname === '/api/backup/restore') {
        await restoreBackup((await readJson(req)).name)
        return send(res, 200, { ok: true })
      }
      if (req.method === 'GET' && url.pathname === '/api/app/list') return send(res, 200, await listAppVersions())
      if (req.method === 'GET' && url.pathname === '/api/app/download') return await streamApp(url.searchParams.get('name') || '', res)
      if (req.method === 'GET' && url.pathname === '/api/bills') {
        return send(res, 200, await getBills())
      }
      if (req.method === 'POST' && url.pathname === '/api/bills') {
        return send(res, 200, { billNo: await saveBill(await readJson(req)) })
      }
    } catch (e) {
      return send(res, 400, { error: String(e?.message || e) })
    }
    next()
  }

  return {
    name: 'erp-api',
    configureServer(server) {
      server.middlewares.use(handler)
      startDailyBackup()
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler)
    },
  }
}

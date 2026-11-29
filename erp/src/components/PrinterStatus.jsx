import { useEffect, useState } from 'react'
import { findPrinter } from '../api'

// One line above a print footer: is the receipt printer there, and how the
// last print went (printState: '' | 'finding' | 'printing' | 'done' | error text).
export default function PrinterStatus({ printState }) {
  const [printer, setPrinter] = useState(undefined) // undefined = looking, null = not found
  useEffect(() => {
    let live = true
    findPrinter()
      .then((p) => live && setPrinter(p?.host ? p : null))
      .catch(() => live && setPrinter(null))
    return () => {
      live = false
    }
  }, [printState === 'done'])

  let cls = ''
  let text
  if (printState === 'finding') text = 'Finding the receipt printer…'
  else if (printState === 'printing') text = 'Printing…'
  else if (printState === 'done') {
    cls = 'ok'
    text = 'Printed.'
  } else if (printState) {
    cls = 'bad'
    text = printState
  } else if (printer === undefined) text = 'Looking for the receipt printer…'
  else if (printer) {
    cls = 'ok'
    text = `Receipt printer ready · ${printer.host}`
  } else {
    cls = 'bad'
    text = 'Receipt printer not found on this Wi-Fi'
  }

  return (
    <div className={`printer-status ${cls}`} role="status">
      <span className="printer-dot" aria-hidden="true" />
      {text}
    </div>
  )
}

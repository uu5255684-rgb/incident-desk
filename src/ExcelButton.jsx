import { useState } from 'react'
import { Download } from 'lucide-react'
import { incidentExcel, listExcel } from './excel'

// Give it one incident, or a list with its period.
export default function ExcelButton({ one, list, period, short, setNote }) {
  const [busy, setBusy] = useState('')
  async function make() {
    if (busy) return
    setBusy('Making…')
    try {
      const lost = one ? await incidentExcel(one) : await listExcel(list, period, (n, of) => setBusy(`Making… ${n} of ${of}`))
      setNote(lost ? `Excel downloaded, but ${lost} ${lost === 1 ? 'photo' : 'photos'} could not be added.` : 'Excel downloaded')
    } catch (e) { setNote('The Excel file could not be made: ' + e.message) }
    setBusy('')
  }
  return <button className={short ? 'get' : 'btn'} onClick={make} disabled={!one && !list.length} aria-busy={!!busy} aria-label={short ? `Download ${one.ref} in Excel` : undefined}><Download size={18} />{busy || (short ? 'Excel' : 'Download Excel')}</button>
}

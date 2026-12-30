import { useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Upload, FileText, CheckCircle2, AlertTriangle, ArrowRight } from 'lucide-react'
import { useAccounts, useCategories, useBatchImportTransactions } from '@/lib/queries'
import { parseCsvRaw, detectColumnMapping, normalizeBankDate, normalizeAmount } from '@/lib/csv/parser'
import { predictCategory } from '@/lib/csv/categorizer'
import { FolioStore } from '@/lib/store'
import { formatCurrency } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import type { ParsedCsvRow, CsvColumnMapping } from '@/lib/types'

interface Props {
  open: boolean
  onClose: () => void
}

export function CsvImportModal({ open, onClose }: Props) {
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const batchImport = useBatchImportTransactions()

  const [step, setStep] = useState<'upload' | 'mapping' | 'preview'>('upload')
  const [selectedAccountId, setSelectedAccountId] = useState(accounts[0]?.id || '')
  const [fileName, setFileName] = useState('')
  const [headers, setHeaders] = useState<string[]>([])
  const [rawRows, setRawRows] = useState<string[][]>([])
  const [mapping, setMapping] = useState<CsvColumnMapping>({
    dateColumn: '',
    descriptionColumn: '',
  })
  const [parsedRows, setParsedRows] = useState<ParsedCsvRow[]>([])

  if (!open) return null

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setFileName(file.name)
    const reader = new FileReader()
    reader.onload = (evt) => {
      const text = evt.target?.result as string
      if (!text) return

      const table = parseCsvRaw(text)
      if (table.length < 2) return

      const parsedHeaders = table[0]
      if(parsedHeaders.includes('From account')||parsedHeaders.includes('amount_inr')){
        alert('Use Settings → Migration with your Paisa ZIP or JSON and optional Wallet CSV to preserve transfers.')
        return
      }
      const dataRows = table.slice(1).filter(row=>row.some(field=>field.trim()))

      setHeaders(parsedHeaders)
      setRawRows(dataRows)

      const detected = detectColumnMapping(parsedHeaders)
      setMapping(detected)
      setStep('mapping')
    }
    reader.readAsText(file)
  }

  const handleProceedToPreview = () => {
    const dateIdx = headers.indexOf(mapping.dateColumn)
    const descIdx = headers.indexOf(mapping.descriptionColumn)
    const amountIdx = mapping.amountColumn ? headers.indexOf(mapping.amountColumn) : -1
    const debitIdx = mapping.debitColumn ? headers.indexOf(mapping.debitColumn) : -1
    const creditIdx = mapping.creditColumn ? headers.indexOf(mapping.creditColumn) : -1

    const targetAccId = selectedAccountId || accounts[0]?.id || ''

    if(!targetAccId)return alert('Choose an account first.')
    const seen=new Set(FolioStore.getTransactions().filter(t=>t.accountId===targetAccId).map(t=>JSON.stringify([t.date,t.amount,t.type,t.note.toLowerCase().trim()])))
    const processed: ParsedCsvRow[] = rawRows.map((row) => {
      const rawDate = dateIdx >= 0 ? row[dateIdx] : ''
      const rawDesc = descIdx >= 0 ? row[descIdx] : ''
      const normalizedDate = normalizeBankDate(rawDate)

      let amount = 0
      let type: 'expense' | 'income' = 'expense'

      if (debitIdx >= 0 && creditIdx >= 0) {
        // Split columns (Debit vs Credit)
        const debitVal = parseFloat(row[debitIdx]?.replace(/[$ ]/g, '') || '0')
        const creditVal = parseFloat(row[creditIdx]?.replace(/[$ ]/g, '') || '0')

        if (!isNaN(creditVal) && creditVal > 0) {
          amount = creditVal
          type = 'income'
        } else if (!isNaN(debitVal) && debitVal > 0) {
          amount = debitVal
          type = 'expense'
        }
      } else if (amountIdx >= 0) {
        // Single Amount column
        const rawAmount = row[amountIdx] || '0'
        const norm = normalizeAmount(rawAmount)
        amount = norm.amount

        // Standard convention: negative amount is an expense or debit
        type = norm.isNegative ? 'expense' : 'income'
      }

      const predictedCat = predictCategory(rawDesc, categories, type)
      const key=JSON.stringify([normalizedDate,amount,type,rawDesc.toLowerCase().trim()])
      const isDuplicate=seen.has(key)
      seen.add(key)

      // Object mapping
      const recordRaw: Record<string, string> = {}
      headers.forEach((h, i) => {
        recordRaw[h] = row[i] || ''
      })

      return {
        raw: recordRaw,
        date: normalizedDate,
        description: rawDesc,
        amount,
        type,
        categoryId: predictedCat,
        isDuplicate,
        selected: !isDuplicate && amount > 0,
      }
    })

    if(processed.some(r=>!r.date||!Number.isFinite(Date.parse(r.date))||new Date(r.date).toISOString().slice(0,10)!==r.date))return alert('Check dates and mapping. Use YYYY-MM-DD for unambiguous dates.')
    setParsedRows(processed)
    setStep('preview')
  }

  const handleRowToggle = (index: number) => {
    setParsedRows((prev) => {
      const updated = [...prev]
      updated[index] = { ...updated[index], selected: !updated[index].selected }
      return updated
    })
  }

  const handleCategoryChange = (index: number, newCatId: string) => {
    setParsedRows((prev) => {
      const updated = [...prev]
      updated[index] = { ...updated[index], categoryId: newCatId }
      return updated
    })
  }

  const handleSelectAll = (select: boolean) => {
    setParsedRows((prev) =>
      prev.map((r) => ({
        ...r,
        selected: select && !r.isDuplicate,
      }))
    )
  }

  const handleCommit = () => {
    const toImport = parsedRows.filter((r) => r.selected && r.amount > 0)
    const targetAccId = selectedAccountId || accounts[0]?.id || ''

    const records = toImport.map((r) => ({
      accountId: targetAccId,
      categoryId: r.categoryId,
      amount: r.amount,
      type: r.type,
      date: r.date,
      note: r.description,
      tags: ['csv-import'],
    }))

    batchImport.mutate(records, {
      onSuccess: () => {
        onClose()
        // Reset state
        setStep('upload')
        setFileName('')
        setParsedRows([])
      },
    })
  }

  // Summary counts
  const selectedCount = parsedRows.filter((r) => r.selected).length
  const totalExpense = parsedRows
    .filter((r) => r.selected && r.type === 'expense')
    .reduce((sum, r) => sum + r.amount, 0)
  const totalIncome = parsedRows
    .filter((r) => r.selected && r.type === 'income')
    .reduce((sum, r) => sum + r.amount, 0)
  const duplicateCount = parsedRows.filter((r) => r.isDuplicate).length

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs"
    >
      <div className="w-full max-w-3xl max-h-[90vh] rounded-xl border border-border bg-card p-6 shadow-2xl relative flex flex-col justify-between overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-border shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <Upload className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-mono text-base font-bold text-foreground">
                Import Bank Statement (CSV)
              </h2>
              <p className="text-xs text-muted-foreground font-mono">
                {step === 'upload' && 'Step 1: Choose Account & File'}
                {step === 'mapping' && 'Step 2: Verify Column Mapping'}
                {step === 'preview' && 'Step 3: Review & Commit Transactions'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto py-5">
          {/* STEP 1: Upload */}
          {step === 'upload' && (
            <div className="space-y-5">
              <div>
                <Label htmlFor="target-acc" className="text-xs font-mono">
                  Destination Account
                </Label>
                <select
                  id="target-acc"
                  value={selectedAccountId}
                  onChange={(e) => setSelectedAccountId(e.target.value)}
                  className="mt-1 w-full h-10 rounded-md border border-input bg-background px-3 text-xs font-mono text-foreground"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.type}) — Balance: {formatCurrency(a.balance)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl border-2 border-dashed border-border hover:border-primary/50 transition-colors p-8 text-center bg-muted/20">
                <FileText className="h-10 w-10 text-muted-foreground/40 mx-auto mb-3" />
                <h3 className="font-mono text-sm font-semibold text-foreground">
                  Select Bank CSV File
                </h3>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto mt-1 mb-4">
                  Supports statements from Chase, Amex, Apple Card, BoA, Vanguard, and standard bank formats.
                </p>
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-primary-foreground font-mono text-xs font-semibold hover:opacity-90 cursor-pointer shadow-xs">
                  <Upload className="h-4 w-4" />
                  <span>Browse CSV File</span>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </label>
              </div>
            </div>
          )}

          {/* STEP 2: Column Mapping */}
          {step === 'mapping' && (
            <div className="space-y-4">
              <div className="rounded-lg bg-muted/50 p-3 text-xs font-mono border border-border">
                File: <strong className="text-foreground">{fileName}</strong> • Found {rawRows.length} rows & {headers.length} columns.
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label className="text-xs font-mono">Date Column</Label>
                  <select
                    value={mapping.dateColumn}
                    onChange={(e) => setMapping({ ...mapping, dateColumn: e.target.value })}
                    className="mt-1 w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs font-mono text-foreground"
                  >
                    {headers.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <Label className="text-xs font-mono">Description / Payee Column</Label>
                  <select
                    value={mapping.descriptionColumn}
                    onChange={(e) => setMapping({ ...mapping, descriptionColumn: e.target.value })}
                    className="mt-1 w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs font-mono text-foreground"
                  >
                    {headers.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <Label className="text-xs font-mono">Amount Column (Single)</Label>
                  <select
                    value={mapping.amountColumn || ''}
                    onChange={(e) => setMapping({ ...mapping, amountColumn: e.target.value })}
                    className="mt-1 w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs font-mono text-foreground"
                  >
                    <option value="">-- None (Using Split Debit/Credit) --</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <Label className="text-xs font-mono">Debit Column (If split)</Label>
                  <select
                    value={mapping.debitColumn || ''}
                    onChange={(e) => setMapping({ ...mapping, debitColumn: e.target.value })}
                    className="mt-1 w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs font-mono text-foreground"
                  >
                    <option value="">-- None --</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Preview & Deduplication */}
          {step === 'preview' && (
            <div className="space-y-4">
              {/* Batch Summary Bar */}
              <div className="rounded-lg bg-background p-3.5 border border-border flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
                <div className="flex items-center gap-4">
                  <span>Selected: <strong className="text-primary">{selectedCount}</strong> / {parsedRows.length}</span>
                  <span>Expenses: <strong className="text-red-500">{formatCurrency(totalExpense)}</strong></span>
                  <span>Income: <strong className="text-emerald-500">{formatCurrency(totalIncome)}</strong></span>
                </div>
                {duplicateCount > 0 && (
                  <span className="flex items-center gap-1.5 text-amber-500 font-semibold bg-amber-500/10 px-2 py-0.5 rounded">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span>{duplicateCount} duplicates auto-skipped</span>
                  </span>
                )}
              </div>

              {/* Toggles */}
              <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
                <div className="flex gap-2">
                  <button onClick={() => handleSelectAll(true)} className="hover:text-foreground underline">
                    Select All Valid
                  </button>
                  <span>•</span>
                  <button onClick={() => handleSelectAll(false)} className="hover:text-foreground underline">
                    Deselect All
                  </button>
                </div>
                <span>Review categorization before commit</span>
              </div>

              {/* Table */}
              <div className="rounded-lg border border-border bg-background overflow-hidden max-h-96 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="border-b border-border bg-muted/40 font-mono text-[11px] text-muted-foreground uppercase sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3 w-10">Import</th>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Description</th>
                      <th className="py-2.5 px-3">Category</th>
                      <th className="py-2.5 px-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {parsedRows.map((row, idx) => (
                      <tr
                        key={idx}
                        className={`transition-colors ${
                          row.isDuplicate ? 'bg-amber-500/5 opacity-60' : row.selected ? 'hover:bg-muted/30' : 'opacity-40'
                        }`}
                      >
                        <td className="py-2 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={() => handleRowToggle(idx)}
                            className="rounded border-input text-primary focus:ring-primary"
                          />
                        </td>
                        <td className="py-2 px-3 font-mono text-muted-foreground whitespace-nowrap">
                          {row.date}
                        </td>
                        <td className="py-2 px-3 max-w-xs truncate">
                          <div className="font-medium text-foreground truncate">{row.description}</div>
                          {row.isDuplicate && (
                            <span className="text-[10px] text-amber-500 font-mono font-semibold">
                              Already in ledger
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3">
                          <select
                            value={row.categoryId}
                            onChange={(e) => handleCategoryChange(idx, e.target.value)}
                            className="h-7 rounded border border-input bg-card px-1.5 text-xs text-foreground font-mono"
                          >
                            {categories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono font-bold whitespace-nowrap tnum ${
                            row.type === 'income' ? 'text-emerald-500' : 'text-foreground'
                          }`}
                        >
                          {row.type === 'income' ? '+' : '-'}
                          {formatCurrency(row.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="pt-4 border-t border-border flex items-center justify-between shrink-0">
          <Button variant="outline" onClick={onClose} className="text-xs font-mono">
            Cancel
          </Button>

          {step === 'mapping' && (
            <Button onClick={handleProceedToPreview} className="text-xs font-mono font-bold gap-1.5">
              <span>Preview Rows</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          )}

          {step === 'preview' && (
            <Button
              onClick={handleCommit}
              disabled={selectedCount === 0 || batchImport.isPending}
              className="text-xs font-mono font-bold gap-1.5"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{batchImport.isPending ? 'Importing...' : `Commit ${selectedCount} Transactions`}</span>
            </Button>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}

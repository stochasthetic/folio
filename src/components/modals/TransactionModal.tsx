import { LedgerIcon } from '@/components/ui/ledger-icon'
import { useLanguage } from '@/lib/language'
import { calculate, extractAmount } from '@/lib/quick'
import { localDate } from '@/lib/ledgerMath'
import { ReceiptScan } from './ReceiptScan'
import { useState, useEffect, useMemo, useRef } from 'react'
import {
  Receipt,
  Camera,
  FileText,
  X,
  Clock,
  ChevronDown,
  ChevronUp,
  Calculator,
  Split,
  Zap,
  User,
  MapPin,
  Plus,
} from 'lucide-react'
import {
  useAccounts,
  useCategories,
  useAddTransaction,
  useDeleteTransaction,
  useTransactions,
  useTemplates,
  useSaveTemplate,
  useBudgets,
  useBudgetTree,
} from '@/lib/queries'
import type {
  Transaction,
  TransactionType,
  TransactionAttachment,
  TransactionTemplate,
  TransactionSplit,
  BudgetTreeItem,
} from '@/lib/types'
import { DynamicIcon } from '@/components/ui/dynamic-icon'
import { BillSplitModal } from '@/components/modals/BillSplitModal'
import { CategoryModal } from '@/components/modals/CategoryModal'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { AdaptiveSheet } from '@/components/ui/adaptive-sheet'
import { ConfirmModal } from '@/components/modals/ConfirmModal'
import { useUndo } from '@/lib/undo'
import { FolioStore } from '@/lib/store'
import { useQueryClient } from '@tanstack/react-query'
import { processAttachmentFile, formatFileSize } from '@/lib/utils/image'
import { formatCurrency } from '@/lib/utils'
import { useCurrency, getCurrencySymbol } from '@/lib/currency'

interface Props {
  open: boolean
  onClose: () => void
  transaction?: Transaction | null
  repeat?: Transaction | null
}

const isManualBudget = (b: { manual?: boolean }) => Boolean(b.manual)

const COMMON_TAGS = [
  'food',
  'groceries',
  'dining',
  'coffee',
  'transit',
  'tech',
  'essential',
  'health',
  'travel',
  'payroll',
  'tax',
]

export function TransactionModal({ open, onClose, transaction, repeat }: Props) {
  const translate = useLanguage()
  const draftSource = transaction ?? repeat ?? null
  const { data: allAccounts = [] } = useAccounts()
  const accounts = useMemo(
    () =>
      allAccounts.filter(
        (a) =>
          (!a.archived && !a.id.startsWith('paisa-asset-')) ||
          a.id === draftSource?.accountId ||
          a.id === draftSource?.transferToAccountId,
      ),
    [allAccounts, draftSource],
  )
  const [destination, setDestination] = useState('')
  const [received, setReceived] = useState('')
  const [refund, setRefund] = useState('')
  const [quick, setQuick] = useState('')
  const [peerDebts, setPeerDebts] = useState<
    { contactName: string; amount: number; note: string; repaymentAccountId?: string }[]
  >([])
  const initialized = useRef(false)
  const { data: catalogue = [] } = useCategories()
  const categories = useMemo(
    () =>
      catalogue
        .filter((c) => !c.id.startsWith('wallet-category-') || c.id === draftSource?.categoryId)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [catalogue, draftSource],
  )
  const saveTx = useAddTransaction()
  const deleteTx = useDeleteTransaction()
  const { showUndo } = useUndo()
  const qc = useQueryClient()

  const isEditing = !!transaction
  const { defaultCurrency } = useCurrency()

  const [type, setType] = useState<TransactionType>('expense')
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState<string>(defaultCurrency)
  const [accountId, setAccountId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [payee, setPayee] = useState('')
  const [place, setPlace] = useState('')
  const [splits, setSplits] = useState<TransactionSplit[]>([])
  const [splitModalOpen, setSplitModalOpen] = useState(false)
  const [categoryModalOpen, setCategoryModalOpen] = useState(false)
  const [showKeypad, setShowKeypad] = useState(false)
  const [saveAsTemplateOpen, setSaveAsTemplateOpen] = useState(false)
  const [templateName, setTemplateName] = useState('')
  const [selectedBudgetId, setSelectedBudgetId] = useState<string | null>(null)
  const [userOverrodeBudget, setUserOverrodeBudget] = useState(false)
  const { data: allBudgets = [] } = useBudgets()
  const { data: budgetTree = [] } = useBudgetTree()
  const [date, setDate] = useState(localDate())
  const [time, setTime] = useState(new Date().toTimeString().slice(0, 5))
  const [note, setNote] = useState('')
  const [description, setDescription] = useState('')
  function fillNote(value: string) {
    const [title, ...rest] = value.split(' • ')
    setNote(title)
    setDescription(rest.join(' • '))
  }
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [customTag, setCustomTag] = useState('')
  const [attachments, setAttachments] = useState<TransactionAttachment[]>([])
  const [isCompressing, setIsCompressing] = useState(false)
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)

  const { data: allTransactions = [] } = useTransactions()
  const preferred = useMemo(() => {
    const counts = new Map<string, number>()
    for (const t of allTransactions) counts.set(t.categoryId, (counts.get(t.categoryId) ?? 0) + 1)
    return [...categories].sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0))
  }, [categories, allTransactions])
  const { data: templates = [] } = useTemplates()
  const saveTemplate = useSaveTemplate()

  const uniquePayees = useMemo(() => {
    const s = new Set<string>()
    for (const t of allTransactions) {
      if (t.payee?.trim()) s.add(t.payee.trim())
    }
    return Array.from(s)
  }, [allTransactions])

  const uniquePlaces = useMemo(() => {
    const s = new Set<string>()
    for (const t of allTransactions) {
      if (t.place?.trim()) s.add(t.place.trim())
    }
    return Array.from(s)
  }, [allTransactions])

  // Math expression evaluation
  const mathPreview = useMemo(() => calculate(amount), [amount])

  const handleApplyMath = () => {
    if (mathPreview !== null) {
      setAmount(mathPreview.toFixed(2))
    }
  }

  const handleApplyTemplate = (tmpl: TransactionTemplate) => {
    setType(tmpl.type)
    setAmount(String(tmpl.amount))
    setCategoryId(tmpl.categoryId)
    setAccountId(tmpl.accountId)
    setDestination(tmpl.transferToAccountId || '')
    setReceived(String(tmpl.receivedAmount || ''))
    setSelectedBudgetId(tmpl.budgetId || null)
    setUserOverrodeBudget(!!tmpl.budgetId)
    if (tmpl.currency) setCurrency(tmpl.currency)
    setPayee(tmpl.payee || '')
    setPlace(tmpl.place || '')
    setSelectedTags(tmpl.tags || [])
    setNote(tmpl.name)
    setDescription('')
  }

  const handleSaveCurrentAsTemplate = () => {
    if (!templateName.trim() || !selectedAccount) return
    const num = mathPreview !== null ? mathPreview : parseFloat(amount) || 0
    saveTemplate.mutate(
      {
        name: templateName.trim(),
        budgetId: selectedBudgetId || undefined,
        transferToAccountId: type === 'transfer' ? destination : undefined,
        receivedAmount: type === 'transfer' && received ? Number(received) : undefined,
        type,
        amount: num,
        categoryId: activeCategoryId,
        accountId: accountId || accounts[0]?.id || '',
        currency,
        payee: payee.trim() || undefined,
        place: place.trim() || undefined,
        tags: selectedTags,
      },
      {
        onSuccess: () => {
          setSaveAsTemplateOpen(false)
          setTemplateName('')
        },
      },
    )
  }
  // Collapsible section state
  const [collapsed, setCollapsed] = useState({
    account: false,
    category: false,
    budget: false,
    tags: false,
    attachments: false,
  })

  const toggleSection = (sec: 'account' | 'category' | 'budget' | 'tags' | 'attachments') => {
    setCollapsed((prev) => ({ ...prev, [sec]: !prev[sec] }))
  }

  // Initialize or reset form state
  useEffect(() => {
    if (!open) {
      initialized.current = false
      setCategoryModalOpen(false)
      setSplitModalOpen(false)
      setConfirmDeleteOpen(false)
      setShowKeypad(false)
      setSaveAsTemplateOpen(false)
      setTemplateName('')
      setQuick('')
      setCustomTag('')
      setPeerDebts([])
      setSelectedBudgetId(null)
      setUserOverrodeBudget(false)
      setDestination('')
      setReceived('')
      setRefund('')
      setSplits([])
      setAttachments([])
      setSelectedTags([])
      setPayee('')
      setPlace('')
      setNote('')
      setDescription('')
      setAmount('')
      setCategoryId('')
      setAccountId('')
      setType('expense')
      setCurrency(defaultCurrency)
      setCollapsed({
        account: false,
        category: false,
        budget: false,
        tags: false,
        attachments: false,
      })
      return
    }
    if (initialized.current || !accounts.length || !categories.length) return
    initialized.current = true
    setQuick('')
    setCustomTag('')
    setTemplateName('')
    setSaveAsTemplateOpen(false)
    setPeerDebts([])
    setCollapsed({
      account: false,
      category: false,
      budget: false,
      tags: false,
      attachments: false,
    })
    const nowTime = new Date().toTimeString().slice(0, 5)
    if (transaction) {
      setType(transaction.type)
      setAmount(String(transaction.amount))
      setCurrency(transaction.currency || defaultCurrency)
      setAccountId(transaction.accountId)
      setCategoryId(transaction.categoryId)
      setDestination(transaction.transferToAccountId || '')
      setReceived(transaction.receivedAmount ? String(transaction.receivedAmount) : '')
      setRefund(transaction.refundOfId || '')
      setPayee(transaction.payee || '')
      setPlace(transaction.place || '')
      setSplits(transaction.splits ? transaction.splits.map((s) => ({ ...s })) : [])
      setDate(transaction.date)
      setTime(transaction.time || nowTime)
      fillNote(transaction.note || '')
      setSelectedTags(transaction.tags ? [...transaction.tags] : [])
      setAttachments(transaction.attachments ? [...transaction.attachments] : [])
      setSelectedBudgetId(transaction.budgetId || null)
      setUserOverrodeBudget(true)
    } else if (repeat) {
      setType(repeat.type)
      setAmount(String(repeat.amount))
      setCurrency(repeat.currency || defaultCurrency)
      setAccountId(repeat.accountId)
      setCategoryId(repeat.categoryId)
      setDestination(repeat.transferToAccountId || '')
      setReceived(repeat.receivedAmount ? String(repeat.receivedAmount) : '')
      setRefund('')
      setPayee(repeat.payee || '')
      setPlace(repeat.place || '')
      setSplits(repeat.splits ? repeat.splits.map((s) => ({ ...s })) : [])
      setDate(localDate())
      setTime(nowTime)
      fillNote(repeat.note || '')
      setSelectedTags(repeat.tags ? [...repeat.tags] : [])
      setAttachments([])
      setSelectedBudgetId(repeat.budgetId || null)
      setUserOverrodeBudget(true)
    } else {
      setType('expense')
      setAmount('')
      setCurrency(defaultCurrency)
      const pendingId = FolioStore.getSplitDefaults().pendingAccountId
      setAccountId(
        accounts.find((a) => a.id === localStorage.getItem('last-folio-account') && a.id !== pendingId)?.id ||
          accounts.find((a) => a.id !== pendingId)?.id ||
          accounts[0]?.id ||
          '',
      )
      setCategoryId(preferred.find((c) => c.type === 'expense')?.id || '')
      setDestination('')
      setReceived('')
      setRefund('')
      setPayee('')
      setPlace('')
      setSplits([])
      setDate(localDate())
      setTime(nowTime)
      fillNote('')
      setSelectedTags([])
      setAttachments([])
      setSelectedBudgetId(null)
      setUserOverrodeBudget(false)
    }
  }, [transaction, repeat, open, accounts, categories, preferred, defaultCurrency])
  const filteredCategories = categories.filter((c) => c.type === type)
  const activeCategoryId = categoryId || filteredCategories[0]?.id || ''
  const selectedCategory = categories.find((c) => c.id === activeCategoryId)
  const selectedAccount = accounts.find((a) => a.id === (accountId || accounts[0]?.id))

  const target = accounts.find((a) => a.id === destination)
  const crossCurrency = target && target.currency !== selectedAccount?.currency
  useEffect(() => {
    if (selectedAccount) setCurrency(selectedAccount.currency)
  }, [selectedAccount, currency])
  const recent = useMemo(
    () =>
      [...allTransactions]
        .sort((a, b) => b.date.localeCompare(a.date))
        .filter(
          (t) => accounts.some((a) => a.id === t.accountId) && t.type !== 'transfer' && (t.note || t.payee),
        ),
    [allTransactions, accounts],
  )
  function applyQuick(raw: string, prior?: Transaction) {
    const lower = raw.toLowerCase()
    const match =
      prior ||
      recent.find((t) => [t.payee, t.note].some((x) => x && x.length > 2 && lower.includes(x.toLowerCase())))
    const acc =
      accounts.find((a) => lower.includes(a.name.toLowerCase())) ||
      accounts.find((a) => a.id === match?.accountId)
    const kind = match?.type || (/\b(received|earned|income|salary)\b/i.test(raw) ? 'income' : 'expense')
    const cat =
      categories.find((c) => c.type === kind && lower.includes(c.name.toLowerCase())) ||
      categories.find((c) => c.id === match?.categoryId) ||
      categories.find((c) => c.type === kind)
    const val = prior?.amount || extractAmount(raw)
    if (val) setAmount(String(val))
    if (acc) setAccountId(acc.id)
    setType(kind)
    setCategoryId(cat?.id || '')
    fillNote(prior?.note || raw)
    setPayee(match?.payee || '')
    setPlace(match?.place || '')
    setSelectedTags(match?.tags || [])
    if (/\byesterday\b/i.test(raw)) {
      const d = new Date()
      d.setDate(d.getDate() - 1)
      setDate(localDate(d))
    }
  }
  // Ancestor chain of selected budget
  const activeChainIds = useMemo(() => {
    if (!selectedBudgetId) return []
    const ancestors = FolioStore.getBudgetAncestors(selectedBudgetId)
    return ancestors.map((b) => b.id)
  }, [selectedBudgetId, allBudgets])

  // Category auto-defaulting (manual budgets are never auto-assigned)
  useEffect(() => {
    if (!open || !initialized.current) return
    // React batches the initialization above. Never overwrite a loaded draft in that same render.
    if (draftSource || userOverrodeBudget) return
    if (!activeCategoryId) return

    const cat = categories.find((c) => c.id === activeCategoryId)
    const cName = (cat?.name || '').trim().toLowerCase()
    const matchedBudget = allBudgets.find((b) => {
      if (isManualBudget(b)) return false
      if (b.categoryId === activeCategoryId) return true
      const bName = (b.name || '').trim().toLowerCase()
      return Boolean(bName && cName && (bName.includes(cName) || cName.includes(bName)))
    })
    setSelectedBudgetId(matchedBudget ? matchedBudget.id : null)
  }, [open, draftSource, activeCategoryId, allBudgets, categories, userOverrodeBudget])

  // Multi-tier levels for chip rendering
  const rootBudgets = useMemo(() => {
    return allBudgets.filter((b) => !b.parentBudgetId)
  }, [allBudgets])

  const activeRootBudget = useMemo(() => {
    const rootId = activeChainIds[0]
    return rootBudgets.find((b) => b.id === rootId) || null
  }, [activeChainIds, rootBudgets])

  const level2Budgets = useMemo(() => {
    if (!activeRootBudget) return []
    return allBudgets.filter((b) => b.parentBudgetId === activeRootBudget.id)
  }, [activeRootBudget, allBudgets])

  const activeL2Budget = useMemo(() => {
    const l2Id = activeChainIds[1]
    return level2Budgets.find((b) => b.id === l2Id) || null
  }, [activeChainIds, level2Budgets])

  const level3Budgets = useMemo(() => {
    if (!activeL2Budget) return []
    return allBudgets.filter((b) => b.parentBudgetId === activeL2Budget.id)
  }, [activeL2Budget, allBudgets])

  const activeL3Budget = useMemo(() => {
    const l3Id = activeChainIds[2]
    return level3Budgets.find((b) => b.id === l3Id) || null
  }, [activeChainIds, level3Budgets])

  const activeBudgetNode = useMemo(() => {
    if (!selectedBudgetId) return null
    return allBudgets.find((b) => b.id === selectedBudgetId) || null
  }, [selectedBudgetId, allBudgets])

  const activeBudgetBreadcrumbs = useMemo(() => {
    if (!selectedBudgetId) return ''
    const chain = FolioStore.getBudgetAncestors(selectedBudgetId)
    return chain.map((b) => b.name || 'Untitled').join(' ↳ ')
  }, [selectedBudgetId, allBudgets])

  const activeBudgetStats = useMemo(() => {
    if (!selectedBudgetId) return null

    const findInTree = (nodes: BudgetTreeItem[]): BudgetTreeItem | null => {
      for (const n of nodes) {
        if (n.id === selectedBudgetId) return n
        if (n.children && n.children.length > 0) {
          const res = findInTree(n.children)
          if (res) return res
        }
      }
      return null
    }

    return findInTree(budgetTree)
  }, [selectedBudgetId, budgetTree])

  const handleSelectBudget = (bId: string | null) => {
    setUserOverrodeBudget(true)
    setSelectedBudgetId(bId)
    if (bId) {
      const b = allBudgets.find((item) => item.id === bId)
      if (b?.categoryId) {
        setCategoryId(b.categoryId)
      }
    }
  }

  if (!open) return null

  // Tags toggle
  const handleToggleTag = (tag: string) => {
    setSelectedTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]))
  }

  const handleAddCustomTag = () => {
    const clean = customTag.trim().toLowerCase().replace(/^#/, '')
    if (clean && !selectedTags.includes(clean)) {
      setSelectedTags((prev) => [...prev, clean])
      setCustomTag('')
    }
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return

    setIsCompressing(true)
    try {
      const processed: TransactionAttachment[] = []
      for (let i = 0; i < files.length; i++) {
        const att = await processAttachmentFile(files[i])
        processed.push(att)
      }
      setAttachments((prev) => [...prev, ...processed])
      // Ensure attachments section is open when uploading
      setCollapsed((prev) => ({ ...prev, attachments: false }))
    } catch (err) {
      console.error('File compression failed:', err)
      alert('Could not attach image/PDF file.')
    } finally {
      setIsCompressing(false)
      e.target.value = ''
    }
  }

  const handleRemoveAttachment = (attId: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== attId))
  }

  const handleSetCurrentTime = () => {
    setTime(new Date().toTimeString().slice(0, 5))
  }

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const num = mathPreview ?? Number(amount)
    if (saveTx.isPending || isCompressing) return
    if (!Number.isFinite(num) || num <= 0 || !date) return alert('Enter an amount and date.')
    if (!selectedAccount) return alert('Add an account first.')
    if (filteredCategories.length && (!selectedCategory || selectedCategory.type !== type))
      return alert('Choose a valid category.')
    if (type === 'transfer' && (!target || target.id === selectedAccount.id))
      return alert('Select another account to receive the transfer.')
    if (type === 'transfer' && crossCurrency && !(Number(received) > 0))
      return alert('Enter the amount received.')
    if (
      type === 'expense' &&
      splits.length &&
      Math.abs(splits.reduce((n, x) => n + x.amount, 0) - num) > 0.005
    )
      return alert('Split amounts must match the total.')

    const selectedAcc = accountId || accounts[0]?.id || ''
    const selectedCat = activeCategoryId

    saveTx.mutate(
      {
        ...transaction,
        peerDebts: type === 'expense' ? peerDebts : [],
        id: transaction?.id,
        transferToAccountId: type === 'transfer' ? destination : undefined,
        receivedAmount: type === 'transfer' ? (crossCurrency ? Number(received) : num) : undefined,
        exchangeRate: type === 'transfer' && crossCurrency ? Number(received) / num : undefined,
        refundOfId: type === 'income' ? refund || undefined : undefined,
        type,
        amount: num,
        currency,
        accountId: selectedAcc,
        categoryId: selectedCat,
        budgetId: type === 'transfer' ? undefined : selectedBudgetId || undefined,
        date,
        time,
        note: [note.trim(), description.trim()].filter(Boolean).join(' • '),
        payee: payee.trim() || undefined,
        place: place.trim() || undefined,
        splits: type === 'expense' && splits.length > 0 ? splits : undefined,
        tags: selectedTags,
        attachments,
      },
      {
        onSuccess: () => {
          onClose()
          localStorage.setItem('last-folio-account', selectedAcc)
        },
      },
    )
  }

  const handleConfirmDelete = () => {
    if (!transaction) return
    const backup = { ...transaction }
    deleteTx.mutate(transaction.id, {
      onSuccess: () => {
        onClose()
        showUndo(`Deleted transaction "${backup.note || 'Untitled'}"`, () => {
          FolioStore.saveTransaction(backup)
          qc.invalidateQueries({ queryKey: ['transactions'] })
          qc.invalidateQueries({ queryKey: ['accounts'] })
          qc.invalidateQueries({ queryKey: ['net-worth'] })
          qc.invalidateQueries({ queryKey: ['budget-summaries'] })
        })
      },
    })
  }

  // Combine suggested tags with any custom tags on record
  const allTagOptions = Array.from(new Set([...COMMON_TAGS, ...selectedTags]))

  return (
    <AdaptiveSheet
      open={open}
      onClose={() => {
        if (!categoryModalOpen) onClose()
      }}
      title={isEditing ? translate('Edit Transaction') : repeat ? 'Repeat Transaction' : 'Transaction'}
      stickySave
      subtitle={
        isEditing
          ? 'Modify details, category attribution, or attachments'
          : repeat
            ? 'New draft copied for today without old ID, attachments, refunds, or recurrence'
            : '1-tap flow recording with time and receipt archiving'
      }
      icon={<Receipt className="h-4 w-4" />}
      onSave={handleSubmit}
      saveLabel={isEditing ? translate('Update Transaction') : translate('Save Transaction')}
      isSaving={saveTx.isPending || isCompressing}
      onDelete={isEditing ? () => setConfirmDeleteOpen(true) : undefined}
      deleteLabel="Delete Transaction"
    >
      <form onSubmit={handleSubmit} className="entry-form space-y-3">
        {!accounts.length && (
          <a className="block text-primary underline" href="/accounts">
            Create an account before recording transactions
          </a>
        )}
        <div className="grid grid-cols-3 gap-1 bg-muted p-1 rounded-lg">
          {(['expense', 'income', 'transfer'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                if (t === type) return
                setType(t)
                const firstMatchingCat = preferred.find((c) => c.type === t)
                setCategoryId(firstMatchingCat?.id || '')
                setPeerDebts([])
              }}
              className={`min-h-11 rounded-xl text-xs font-mono font-medium capitalize transition-all cursor-pointer ${
                type === t
                  ? 'bg-primary text-primary-foreground shadow-xs font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {translate(t)}
            </button>
          ))}
        </div>

        {/* Templates Bar */}
        <div className="flex items-center justify-between text-xs font-mono pb-2 border-b border-border/40">
          <div className="flex items-center gap-1.5 text-muted-foreground text-[10px]">
            <Zap className="h-3 w-3 text-amber-500" />
            <span className="uppercase">Templates:</span>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 min-w-0 flex-1">
            {templates
              .filter((t) => !t.accountId || accounts.some((a) => a.id === t.accountId))
              .map((tmpl) => (
                <button
                  key={tmpl.id}
                  type="button"
                  onClick={() => handleApplyTemplate(tmpl)}
                  className="min-h-10 px-3 rounded-full border border-border bg-muted/60 hover:bg-muted text-xs whitespace-nowrap text-foreground hover:border-primary/50 cursor-pointer transition-colors"
                  title={`Apply ${tmpl.name}`}
                >
                  {tmpl.name}
                </button>
              ))}
            <button
              type="button"
              onClick={() => setSaveAsTemplateOpen(!saveAsTemplateOpen)}
              className="min-h-10 px-3 rounded-full border border-dashed border-border hover:border-primary text-xs whitespace-nowrap text-muted-foreground hover:text-foreground cursor-pointer"
            >
              + Save
            </button>
          </div>
        </div>

        {/* Save As Template Inline Row */}
        {saveAsTemplateOpen && (
          <div className="p-2 rounded-lg border border-primary/30 bg-primary/5 flex items-center gap-2 text-xs font-mono">
            <Input
              placeholder="Template name (e.g. Lunch with team)"
              value={templateName}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTemplateName(e.target.value)}
              className="h-8 text-xs font-mono flex-1"
              autoFocus
            />
            <Button
              type="button"
              size="sm"
              onClick={handleSaveCurrentAsTemplate}
              className="h-8 px-2.5 text-xs font-mono"
            >
              Save
            </Button>
            <button
              type="button"
              onClick={() => setSaveAsTemplateOpen(false)}
              className="p-1 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        {(splits.length > 0 || peerDebts.length > 0) && type === 'expense' && (
          <div className="text-xs">
            {peerDebts.map((d) => (
              <p key={d.contactName}>
                {d.contactName} owes {formatCurrency(d.amount, currency)} on save (via Pending Splits)
              </p>
            ))}
            <button
              type="button"
              className="underline"
              onClick={() => {
                setPeerDebts([])
                setSplits([])
              }}
            >
              Clear splits
            </button>
          </div>
        )}
        <Input
          id="tx-note"
          aria-label="Transaction name"
          autoFocus={!isEditing}
          placeholder={type.charAt(0).toUpperCase() + type.slice(1) + ' name'}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="h-12 text-base"
        />
        {/* Amount, Calculator & Currency Input */}
        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="tx-amount" className="text-[11px] font-mono text-muted-foreground uppercase">
              {translate('Amount')} ({getCurrencySymbol(currency)})
            </Label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                hidden={type !== 'expense'}
                onClick={() =>
                  (mathPreview ?? Number(amount)) > 0
                    ? setSplitModalOpen(true)
                    : alert('Enter the bill total first.')
                }
                className={`text-[10px] font-mono flex items-center gap-1 px-2 min-h-9 px-2 rounded-lg border transition-colors cursor-pointer ${
                  splits.length > 0
                    ? 'border-primary/40 bg-primary/10 text-primary font-bold'
                    : 'border-border text-muted-foreground hover:text-foreground'
                }`}
                title="Split bill or categories"
              >
                <Split className="h-2.5 w-2.5" />
                <span>{splits.length > 0 ? `Split (${splits.length})` : 'Split Bill'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowKeypad(!showKeypad)}
                className={`text-[10px] font-mono flex items-center gap-1 px-1.5 min-h-9 px-2 rounded-lg border transition-colors cursor-pointer ${
                  showKeypad
                    ? 'border-primary/40 bg-primary/10 text-primary'
                    : 'border-border text-muted-foreground hover:text-foreground'
                }`}
                title="Toggle numeric keypad calculator"
              >
                <Calculator className="h-3 w-3" />
              </button>
            </div>
          </div>

          <div className="mt-1 flex items-center gap-2">
            <div className="relative flex-1">
              <Input
                id="tx-amount"
                type="text"
                inputMode="decimal"
                required
                placeholder="0.00"
                value={amount}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                  const value = e.target.value.trim()
                  setAmount(
                    /^(?:₹|INR|Rs\.?)?\s*(?:\d{1,3}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/i.test(
                      value,
                    )
                      ? value.replace(/^(?:₹|INR|Rs\.?)?\s*/i, '').replaceAll(',', '')
                      : value,
                  )
                  setPeerDebts([])
                }}
                onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
                  if (e.key === '=' || e.key === 'Enter') {
                    if (mathPreview !== null) {
                      e.preventDefault()
                      setAmount(mathPreview.toFixed(2))
                    }
                  }
                }}
                className="font-mono text-2xl font-bold h-12"
              />
            </div>
          </div>

          {/* Math calculation live preview banner */}
          {mathPreview !== null && (
            <div
              onClick={handleApplyMath}
              className="mt-1.5 px-2.5 py-1 rounded bg-primary/10 border border-primary/20 text-primary text-xs font-mono flex items-center justify-between cursor-pointer hover:bg-primary/15 transition-colors"
            >
              <span>
                Calculation:{' '}
                <strong>
                  ={getCurrencySymbol(currency)}
                  {mathPreview.toFixed(2)}
                </strong>
              </span>
              <span className="text-[10px] underline">Click or press Enter to apply</span>
            </div>
          )}

          {/* Tactile Keypad Popover */}
          {showKeypad && (
            <div className="mt-2 p-2 rounded-lg border border-border bg-muted/40 shadow-sm animate-in fade-in-0">
              <div className="grid grid-cols-4 gap-1 text-xs font-mono">
                {['7', '8', '9', '/'].map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setAmount((p) => p + k)}
                    className="h-8 rounded bg-card hover:bg-muted border border-border/70 font-bold text-foreground cursor-pointer"
                  >
                    {k}
                  </button>
                ))}
                {['4', '5', '6', '*'].map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setAmount((p) => p + k)}
                    className="h-8 rounded bg-card hover:bg-muted border border-border/70 font-bold text-foreground cursor-pointer"
                  >
                    {k}
                  </button>
                ))}
                {['1', '2', '3', '-'].map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setAmount((p) => p + k)}
                    className="h-8 rounded bg-card hover:bg-muted border border-border/70 font-bold text-foreground cursor-pointer"
                  >
                    {k}
                  </button>
                ))}
                {['0', '.', 'C', '+'].map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      if (k === 'C') setAmount('')
                      else setAmount((p) => p + k)
                    }}
                    className={`h-8 rounded border border-border/70 font-bold cursor-pointer ${
                      k === 'C'
                        ? 'bg-destructive/15 text-destructive hover:bg-destructive/20'
                        : 'bg-card hover:bg-muted text-foreground'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleApplyMath}
                className="mt-1 w-full h-8 rounded bg-primary text-primary-foreground font-mono text-xs font-bold cursor-pointer hover:opacity-90"
              >
                = Calculate & Apply
              </button>
            </div>
          )}
        </div>

        <Input
          id="tx-description"
          aria-label="Description"
          placeholder="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="h-12 text-base"
        />
        {/* Date & Time Row (Strictly Pixel-Aligned Side-by-Side) */}
        <div className="grid grid-cols-2 gap-2.5 items-start">
          <div>
            <div className="h-5 flex items-center justify-between">
              <Label
                htmlFor="tx-date"
                className="text-[11px] font-mono text-muted-foreground uppercase leading-none"
              >
                Date
              </Label>
            </div>
            <Input
              id="tx-date"
              type="date"
              required
              value={date}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDate(e.target.value)}
              className="mt-1.5 text-xs font-mono h-10 px-2.5 w-full leading-normal"
            />
          </div>

          <div>
            <div className="h-5 flex items-center justify-between">
              <Label
                htmlFor="tx-time"
                className="text-[11px] font-mono text-muted-foreground uppercase leading-none"
              >
                Time
              </Label>
              <button
                type="button"
                onClick={handleSetCurrentTime}
                className="text-[10px] font-mono text-primary hover:underline flex items-center gap-1 cursor-pointer leading-none"
              >
                <Clock className="h-2.5 w-2.5" />
                <span>Now</span>
              </button>
            </div>
            <Input
              id="tx-time"
              type="time"
              value={time}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTime(e.target.value)}
              className="mt-1.5 text-xs font-mono h-10 px-2.5 w-full leading-normal"
            />
          </div>
        </div>

        {/* Account Collapsible Section (Side-by-side chips, no balance text) */}
        <div className="space-y-1.5 pt-1 border-t border-border/50">
          <button
            type="button"
            onClick={() => toggleSection('account')}
            className="w-full flex items-center justify-between py-1 text-[11px] font-mono text-muted-foreground uppercase hover:text-foreground transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-2 truncate">
              <span>{translate('Account')}</span>
              {selectedAccount && collapsed.account && (
                <span className="text-foreground font-semibold normal-case flex items-center gap-1.5 text-xs truncate">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: selectedAccount.color || '#3B82F6' }}
                  />
                  <span className="truncate">{selectedAccount.name}</span>
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 text-[10px] text-muted-foreground font-sans group-hover:text-primary">
              <span>{collapsed.account ? 'Expand' : 'Collapse'}</span>
              {collapsed.account ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" />
              )}
            </div>
          </button>

          {!collapsed.account && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {accounts.map((a) => {
                const isSelected = (accountId || accounts[0]?.id) === a.id
                return (
                  <button
                    key={a.id}
                    aria-pressed={isSelected}
                    type="button"
                    onClick={() => {
                      setAccountId(a.id)
                      if (destination === a.id) setDestination('')
                      setReceived('')
                    }}
                    className={`flex items-center gap-1.5 min-h-11 px-3 py-2 rounded-2xl border text-[13px] font-mono transition-all cursor-pointer ${
                      isSelected
                        ? 'border-primary bg-primary text-primary-foreground font-bold shadow-xs ring-1 ring-primary'
                        : 'border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <LedgerIcon name={a.name} kind={a.type} color={a.color} />
                    <span>{a.name}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {type === 'transfer' && (
          <div className="space-y-2">
            <label className="block text-xs">
              {translate('To account')}
              <select
                id="tx-to"
                className="block w-full p-3 rounded-lg bg-muted mt-1"
                value={destination}
                onChange={(e) => {
                  setDestination(e.target.value)
                  setReceived('')
                }}
              >
                <option value="">Select destination</option>
                {accounts
                  .filter((a) => a.id !== selectedAccount?.id)
                  .map((a) => (
                    <option value={a.id} key={a.id}>
                      {a.name} · {a.currency}
                    </option>
                  ))}
              </select>
            </label>
            {crossCurrency && (
              <Input
                aria-label="Received amount"
                type="number"
                step="any"
                placeholder={'Received in ' + target.currency}
                value={received}
                onChange={(e) => setReceived(e.target.value)}
              />
            )}
          </div>
        )}
        {type === 'income' && (
          <label className="block text-xs">
            Link a refund
            <select
              className="block w-full rounded bg-muted p-2"
              value={refund}
              onChange={(e) => setRefund(e.target.value)}
            >
              <option value="">No original expense</option>
              {allTransactions
                .filter((t) => t.type === 'expense' && t.id !== transaction?.id)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.date} · {t.note.slice(0, 35)} · {t.amount}
                  </option>
                ))}
            </select>
          </label>
        )}
        {/* Category Collapsible Section */}
        <div className="space-y-1.5 pt-1 border-t border-border/50">
          <button
            type="button"
            onClick={() => toggleSection('category')}
            className="w-full flex items-center justify-between py-1 text-[11px] font-mono text-muted-foreground uppercase hover:text-foreground transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-2 truncate">
              <span>{translate('Category')}</span>
              {selectedCategory && collapsed.category && (
                <span className="text-foreground font-semibold normal-case flex items-center gap-1.5 text-xs truncate">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: selectedCategory.color }}
                  />
                  <span className="truncate">{selectedCategory.name}</span>
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 text-[10px] text-muted-foreground font-sans group-hover:text-primary">
              <span>{collapsed.category ? 'Expand' : 'Collapse'}</span>
              {collapsed.category ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" />
              )}
            </div>
          </button>

          {!collapsed.category && (
            <div className="flex flex-wrap gap-1.5 pt-0.5 md:max-h-60 md:overflow-y-auto p-0.5">
              {filteredCategories.map((c) => {
                const isSelected = activeCategoryId === c.id
                return (
                  <button
                    key={c.id}
                    aria-pressed={isSelected}
                    type="button"
                    onClick={() => setCategoryId(c.id)}
                    className={`flex items-center gap-1.5 min-h-11 px-3 py-2 rounded-2xl border text-[13px] font-medium transition-all cursor-pointer ${
                      isSelected
                        ? 'border-primary bg-primary text-primary-foreground font-bold shadow-xs ring-1 ring-primary'
                        : 'border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <LedgerIcon name={c.name} icon={c.icon} color={c.color} />
                    <span>{c.name}</span>
                  </button>
                )
              })}
              <button
                type="button"
                onClick={() => setCategoryModalOpen(true)}
                className="flex items-center gap-1.5 min-h-11 px-3 py-2 rounded-2xl border border-dashed border-border bg-card hover:bg-muted hover:border-primary/50 text-[13px] font-medium text-muted-foreground hover:text-foreground transition-all cursor-pointer"
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span>Add category</span>
              </button>
            </div>
          )}
        </div>

        {/* Hierarchical Budget Envelope Section */}
        {type === 'expense' && (
          <div className="space-y-2 pt-1 border-t border-border/50">
            <button
              type="button"
              onClick={() => toggleSection('budget')}
              className="w-full min-h-11 flex items-center justify-between py-1 text-[11px] font-mono text-muted-foreground uppercase hover:text-foreground transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-2 truncate">
                <span>Budget</span>
                {activeBudgetNode && collapsed.budget && (
                  <span className="text-foreground font-semibold normal-case flex items-center gap-1.5 text-xs truncate">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: activeBudgetNode.color || '#3B82F6' }}
                    />
                    <span className="truncate">{activeBudgetBreadcrumbs}</span>
                  </span>
                )}
                {!selectedBudgetId && collapsed.budget && (
                  <span className="text-muted-foreground font-normal normal-case text-xs">
                    No budget
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 text-[10px] text-muted-foreground font-sans group-hover:text-primary">
                <span>{collapsed.budget ? 'Expand' : 'Collapse'}</span>
                {collapsed.budget ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronUp className="h-3.5 w-3.5" />
                )}
              </div>
            </button>

            {!collapsed.budget && (
              <div className="space-y-3 pt-1">
                {allBudgets.some(isManualBudget) && selectedBudgetId === null && (
                  <p className="text-[11px] text-muted-foreground font-mono">
                    Manual budgets are never auto-assigned. Tap one below to assign this expense.
                  </p>
                )}
                {/* Level 1: Root Budgets */}
                <div>
                  <div className="flex flex-wrap gap-1.5 p-0.5">
                    <button
                      type="button"
                      aria-pressed={selectedBudgetId === null}
                      onClick={() => handleSelectBudget(null)}
                      className={`flex items-center gap-1.5 min-h-11 px-3 py-2 rounded-2xl border text-[13px] font-mono transition-all cursor-pointer ${
                        selectedBudgetId === null
                          ? 'border-primary bg-primary text-primary-foreground font-bold shadow-xs'
                          : 'border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <span>No budget</span>
                    </button>
                    {rootBudgets.map((b) => {
                      const isSelected = activeChainIds.includes(b.id)
                      const manual = isManualBudget(b)
                      return (
                        <button
                          key={b.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => handleSelectBudget(b.id)}
                          className={`flex items-center gap-1.5 min-h-11 px-3 py-2 rounded-2xl border text-[13px] font-mono transition-all cursor-pointer ${
                            isSelected
                              ? 'border-primary bg-primary text-primary-foreground font-bold shadow-xs ring-1 ring-primary'
                              : 'border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          <DynamicIcon
                            name={b.icon || 'Target'}
                            className="h-3.5 w-3.5 shrink-0"
                            style={{ color: isSelected ? 'inherit' : b.color }}
                          />
                          <span>{b.name || 'Untitled'}</span>
                          {manual && (
                            <span className="text-[10px] uppercase px-1.5 py-0.5 rounded-full border border-current/30">
                              Manual
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Level 2: Children of active Level 1 */}
                {level2Budgets.length > 0 && (
                  <div className="pl-2.5 border-l-2 border-border/80 space-y-1 animate-in fade-in-0">
                    <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground uppercase mb-1">
                      <span>Level 2: Sub-Budget of {activeRootBudget?.name}</span>
                      {activeL2Budget && (
                        <span className="text-primary font-bold">{activeL2Budget.name}</span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5 p-0.5">
                      {level2Budgets.map((b) => {
                        const isSelected = activeChainIds.includes(b.id)
                        const manual = isManualBudget(b)
                        return (
                          <button
                            key={b.id}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => handleSelectBudget(b.id)}
                            className={`flex items-center gap-1.5 min-h-11 px-3 py-2 rounded-2xl border text-[13px] font-mono transition-all cursor-pointer ${
                              isSelected
                                ? 'border-primary bg-primary text-primary-foreground font-bold shadow-xs ring-1 ring-primary'
                                : 'border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            <DynamicIcon
                              name={b.icon || 'Target'}
                              className="h-3.5 w-3.5 shrink-0"
                              style={{ color: isSelected ? 'inherit' : b.color }}
                            />
                            <span>{b.name}</span>
                            {manual && (
                              <span className="text-[10px] uppercase px-1.5 py-0.5 rounded-full border border-current/30">
                                Manual
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* Level 3: Children of active Level 2 */}
                {level3Budgets.length > 0 && (
                  <div className="pl-4 border-l-2 border-primary/40 space-y-1 animate-in fade-in-0">
                    <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground uppercase mb-1">
                      <span>Level 3: Sub-Budget of {activeL2Budget?.name}</span>
                      {activeL3Budget && (
                        <span className="text-primary font-bold">{activeL3Budget.name}</span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5 p-0.5">
                      {level3Budgets.map((b) => {
                        const isSelected = activeChainIds.includes(b.id)
                        const manual = isManualBudget(b)
                        return (
                          <button
                            key={b.id}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => handleSelectBudget(b.id)}
                            className={`flex items-center gap-1.5 min-h-11 px-3 py-2 rounded-2xl border text-[13px] font-mono transition-all cursor-pointer ${
                              isSelected
                                ? 'border-primary bg-primary text-primary-foreground font-bold shadow-xs ring-1 ring-primary'
                                : 'border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            <DynamicIcon
                              name={b.icon || 'Target'}
                              className="h-3.5 w-3.5 shrink-0"
                              style={{ color: isSelected ? 'inherit' : b.color }}
                            />
                            <span>{b.name}</span>
                            {manual && (
                              <span className="text-[10px] uppercase px-1.5 py-0.5 rounded-full border border-current/30">
                                Manual
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* Active Budget Live Capacity Banner */}
                {activeBudgetStats && (
                  <div className="p-3 rounded-xl bg-muted/40 border border-border space-y-2 text-xs font-mono">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <DynamicIcon
                          name={activeBudgetStats.icon}
                          className="h-4 w-4"
                          style={{ color: activeBudgetStats.color }}
                        />
                        <span className="font-bold text-foreground">{activeBudgetBreadcrumbs}</span>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                          activeBudgetStats.status === 'over'
                            ? 'bg-red-500/15 text-red-400'
                            : activeBudgetStats.status === 'warning'
                              ? 'bg-amber-500/15 text-amber-400'
                              : 'bg-emerald-500/15 text-emerald-400'
                        }`}
                      >
                        {activeBudgetStats.percentUsed}% used
                      </span>
                    </div>

                    <div className="w-full bg-muted rounded-full h-1.5 overflow-hidden flex">
                      <div
                        className={`h-full ${activeBudgetStats.status === 'over' ? 'bg-red-500' : activeBudgetStats.status === 'warning' ? 'bg-amber-500' : 'bg-emerald-500'}`}
                        style={{ width: `${Math.min(activeBudgetStats.percentUsed, 100)}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>Spent: {formatCurrency(activeBudgetStats.totalSpend, currency)}</span>
                      <span>Ceiling: {formatCurrency(activeBudgetStats.effectiveLimit, currency)}</span>
                      <span>
                        {activeBudgetStats.remaining >= 0
                          ? `${formatCurrency(activeBudgetStats.remaining, currency)} left`
                          : `${formatCurrency(Math.abs(activeBudgetStats.remaining), currency)} over`}
                      </span>
                    </div>

                    {parseFloat(amount) > 0 && activeBudgetStats.effectiveLimit > 0 && (
                      <div className="pt-1.5 border-t border-border/40 text-[10px] text-muted-foreground flex items-center justify-between">
                        <span>Projected after this flow:</span>
                        <span className="font-bold text-foreground">
                          {formatCurrency(
                            activeBudgetStats.totalSpend +
                              (mathPreview !== null ? mathPreview : parseFloat(amount)),
                            currency,
                          )}{' '}
                          (
                          {Math.round(
                            ((activeBudgetStats.totalSpend +
                              (mathPreview !== null ? mathPreview : parseFloat(amount))) /
                              activeBudgetStats.effectiveLimit) *
                              100,
                          )}
                          %)
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {!isEditing && (
          <details className="text-xs space-y-2">
            <summary className="cursor-pointer text-primary py-1">
              Quick entry · Repeat or scan a receipt
            </summary>
            <div className="flex gap-1">
              <Input
                placeholder="Spent 250 on lunch using SBI"
                value={quick}
                onChange={(e) => setQuick(e.target.value)}
              />
              <Button type="button" onClick={() => applyQuick(quick)}>
                Fill
              </Button>
            </div>
            <div className="flex gap-1 flex-wrap">
              {[
                ...new Map(
                  recent
                    .slice(0, 30)
                    .reverse()
                    .map((t) => [t.payee || t.note, t]),
                ).values(),
              ]
                .reverse()
                .slice(0, 5)
                .map((t) => (
                  <Button
                    key={t.id}
                    type="button"
                    variant="outline"
                    className="max-w-44 truncate text-xs"
                    onClick={() => applyQuick(t.note, t)}
                  >
                    {(t.payee || t.note).slice(0, 16)} · {t.amount}
                  </Button>
                ))}
            </div>
            <ReceiptScan
              onScan={(label, value, image) => {
                setPayee(label)
                if (value) setAmount(String(value))
                setAttachments((prev) => [...prev, image])
              }}
            />
          </details>
        )}
        {/* Description, Payee & Location Fields */}
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-mono text-muted-foreground uppercase mb-1">
                <User className="h-3 w-3 text-primary" />
                <Label htmlFor="tx-payee" className="cursor-pointer">
                  {translate('Person / Payee')}
                </Label>
              </div>
              <Input
                id="tx-payee"
                list="tx-payee-list"
                placeholder="Name or merchant"
                value={payee}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPayee(e.target.value)}
                className="text-xs font-mono h-9"
              />
              <datalist id="tx-payee-list">
                {uniquePayees.map((p: string) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>

            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-mono text-muted-foreground uppercase mb-1">
                <MapPin className="h-3 w-3 text-primary" />
                <Label htmlFor="tx-place" className="cursor-pointer">
                  {translate('Place / Venue')}
                </Label>
              </div>
              <Input
                id="tx-place"
                list="tx-place-list"
                placeholder="Place or website"
                value={place}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPlace(e.target.value)}
                className="text-xs font-mono h-9"
              />
              <datalist id="tx-place-list">
                {uniquePlaces.map((pl: string) => (
                  <option key={pl} value={pl} />
                ))}
              </datalist>
            </div>
          </div>
        </div>

        {/* Tags Collapsible Section (Stable Sizing - Zero Layout Shift) */}
        <div className="space-y-2 pt-1 border-t border-border/50">
          <button
            type="button"
            onClick={() => toggleSection('tags')}
            className="w-full flex items-center justify-between py-1 text-[11px] font-mono text-muted-foreground uppercase hover:text-foreground transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-2 truncate">
              <span>Tags</span>
              {selectedTags.length > 0 && collapsed.tags && (
                <span className="text-foreground font-semibold normal-case text-xs truncate">
                  {selectedTags.map((t) => `#${t}`).join(' ')}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 text-[10px] text-muted-foreground font-sans group-hover:text-primary">
              <span>{collapsed.tags ? 'Expand' : 'Collapse'}</span>
              {collapsed.tags ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" />
              )}
            </div>
          </button>

          {!collapsed.tags && (
            <div className="space-y-2 pt-0.5">
              <div className="flex flex-wrap gap-1.5">
                {allTagOptions.map((tag) => {
                  const isSelected = selectedTags.includes(tag)
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleToggleTag(tag)}
                      className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors cursor-pointer border ${
                        isSelected
                          ? 'bg-primary text-primary-foreground font-bold shadow-xs border-primary ring-1 ring-primary'
                          : 'bg-muted/60 text-muted-foreground hover:text-foreground border-transparent'
                      }`}
                    >
                      #{tag}
                    </button>
                  )
                })}
              </div>

              <div className="flex gap-2 pt-1">
                <Input
                  placeholder="Add custom tag (e.g. vacation, hardware)"
                  value={customTag}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCustomTag(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleAddCustomTag()
                    }
                  }}
                  className="text-xs font-mono h-9"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleAddCustomTag}
                  className="text-xs font-mono shrink-0 h-9"
                >
                  + Add
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Receipt / Invoice Attachments Collapsible Section */}
        <div className="space-y-2 pt-1 border-t border-border/50">
          <button
            type="button"
            onClick={() => toggleSection('attachments')}
            className="w-full flex items-center justify-between py-1 text-[11px] font-mono text-muted-foreground uppercase hover:text-foreground transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-2 truncate">
              <span>Receipts &amp; Invoices</span>
              {attachments.length > 0 && (
                <span className="text-primary font-semibold normal-case text-xs font-mono">
                  ({attachments.length} attached)
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 text-[10px] text-muted-foreground font-sans group-hover:text-primary">
              <span>{collapsed.attachments ? 'Expand' : 'Collapse'}</span>
              {collapsed.attachments ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" />
              )}
            </div>
          </button>

          {!collapsed.attachments && (
            <div className="space-y-2 pt-0.5">
              <div className="flex flex-wrap gap-3 items-center">
                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-border hover:border-primary/50 bg-card hover:bg-muted text-xs font-mono text-foreground cursor-pointer transition-colors shadow-2xs">
                  <Camera className="h-4 w-4 text-primary" />
                  <span>Snap Photo / Attach Document</span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    capture="environment"
                    multiple
                    className="hidden"
                    onChange={handleFileUpload}
                  />
                </label>

                {isCompressing && (
                  <span className="text-xs font-mono text-primary animate-pulse">Compressing image...</span>
                )}
              </div>

              {/* Attached Files List */}
              {attachments.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg border border-border bg-muted/30 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {att.type.startsWith('image/') ? (
                          <a href={att.dataUrl} download={att.name} className="shrink-0">
                            <img
                              src={att.dataUrl}
                              alt={att.name}
                              className="h-10 w-10 rounded object-cover border border-border hover:opacity-80 transition-opacity"
                            />
                          </a>
                        ) : (
                          <div className="h-10 w-10 rounded bg-primary/10 text-primary flex items-center justify-center shrink-0">
                            <FileText className="h-5 w-5" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-mono text-xs text-foreground truncate max-w-[130px]">
                            <a className="underline" href={att.dataUrl} download={att.name}>
                              {att.name}
                            </a>
                          </div>
                          <div className="text-[10px] text-muted-foreground font-mono">
                            {formatFileSize(att.size)}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveAttachment(att.id)}
                        className="p-1.5 text-muted-foreground hover:text-destructive transition-colors shrink-0 rounded hover:bg-destructive/10 cursor-pointer"
                        title="Remove attachment"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </form>

      {/* Confirm Delete Dialog */}
      <ConfirmModal
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Transaction?"
        description={`Are you sure you want to remove "${transaction?.note || 'Untitled'}" (${formatCurrency(transaction?.amount || 0, currency)})? This will adjust your account balance.`}
      />

      {/* Bill Splitter Modal */}
      {splitModalOpen && (
        <BillSplitModal
          open={splitModalOpen}
          onClose={() => setSplitModalOpen(false)}
          totalAmount={mathPreview !== null ? mathPreview : parseFloat(amount) || 0}
          currency={currency}
          initialSplits={splits}
          onApplyCategorySplits={(newSplits) => setSplits(newSplits)}
          onCreatePeerDebts={setPeerDebts}
        />
      )}

      {/* Add Category Modal */}
      {categoryModalOpen && (
        <CategoryModal
          open={categoryModalOpen}
          onClose={() => setCategoryModalOpen(false)}
          defaultType={type}
          onSaved={(saved) => {
            if (saved.type !== type) setType(saved.type)
            setCategoryId(saved.id)
            setCollapsed((prev) => ({ ...prev, category: false }))
          }}
        />
      )}
    </AdaptiveSheet>
  )
}

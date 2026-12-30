import { useState } from 'react'
import type { TransactionAttachment } from '@/lib/types'
import { processAttachmentFile } from '@/lib/utils/image'
import { extractAmount } from '@/lib/quick'
import workerPath from 'tesseract.js/dist/worker.min.js?url'
import corePath from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url'

export function ReceiptScan({
  onScan,
}: {
  onScan: (label: string, value: number | null, image: TransactionAttachment) => void
}) {
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  async function scan(file: File) {
    setBusy(true)
    setStatus('Reading on this device…')
    try {
      const { createWorker, OEM } = await import('tesseract.js')
      const image = await processAttachmentFile(file)
      const worker = await createWorker('eng', OEM.LSTM_ONLY, {
        workerPath,
        corePath,
        langPath: location.origin + '/ocr',
        workerBlobURL: false,
      })
      try {
        const { data } = await worker.recognize(image.dataUrl)
        const merchant = data.text.split('\n').find((s) => /[a-z]{3}/i.test(s)) || ''
        const amount = extractAmount(
          data.text
            .split('\n')
            .filter((s) => /\b(total|payable|paid|amount due)\b/i.test(s))
            .join('\n'),
        )
        onScan(merchant.trim().slice(0, 80), amount, image)
        setStatus(
          amount
            ? 'Receipt attached. Check merchant and amount before saving.'
            : 'Receipt attached. Enter the total manually.',
        )
      } finally {
        await worker.terminate()
      }
    } catch {
      setStatus('Scan failed. Attach the photo manually and enter the total.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div>
      <label className="text-primary cursor-pointer">
        Scan receipt on device
        <input
          type="file"
          accept="image/*"
          disabled={busy}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void scan(file)
            e.target.value = ''
          }}
        />
      </label>
      <p role="status">{status}</p>
    </div>
  )
}

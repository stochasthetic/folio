import { useState } from 'react'
import { Download, Share2 } from 'lucide-react'
import { FolioStore } from '@/lib/store'
import { backupFile, downloadFile } from '@/lib/backup'
import { dateKey } from '@/lib/planning'

export function ExportData() {
  const [format, setFormat] = useState('json')
  const [message, setMessage] = useState('')
  async function generate(share: boolean) {
    setMessage('')
    let file: File
    let attachment: File
    try {
      const backup = format === 'csv' ? null : FolioStore.exportFullBackup()
      file =
        format === 'csv'
          ? new File([FolioStore.exportTransactionsCsv()], 'folio-transactions-' + dateKey() + '.csv', {
              type: 'text/csv',
            })
          : backupFile(backup!, format === 'zip')
      // Chrome for Android can report canShare=true for ZIP and JSON but
      // reject the request. A plain text JSON document is also restorable.
      attachment =
        share && backup
          ? new File(
              [format === 'zip' ? JSON.stringify(backup) : file],
              file.name.replace(/\.(zip|json)$/, '.txt'),
              { type: 'text/plain' },
            )
          : file
      downloadFile(file)
    } catch {
      setMessage('Could not create the export. Check available storage and try again.')
      return
    }
    if (!share) {
      setMessage('Download requested for ' + file.name)
      return
    }
    try {
      if (!navigator.share || !navigator.canShare?.({ files: [attachment] })) {
        setMessage('This browser cannot share this file type. Open Downloads and share the file from there.')
        return
      }
      await navigator.share({ files: [attachment], title: 'Folio export' })
      setMessage('Share sheet closed. A download was also requested.')
    } catch (error) {
      setMessage(
        error instanceof Error && error.name === 'AbortError'
          ? 'Sharing cancelled. The download was still requested.'
          : 'Sharing unavailable. Share the file from Downloads.',
      )
    }
  }
  return (
    <section className="space-y-3 min-w-0">
      <h3 className="font-semibold">Export data</h3>
      <div className="flex rounded-xl p-1 gap-1 bg-muted">
        {['json', 'zip', 'csv'].map((f) => (
          <button
            key={f}
            type="button"
            className="flex-1 min-h-11 rounded-lg text-sm font-medium aria-pressed:bg-card aria-pressed:text-primary"
            aria-pressed={format === f}
            onClick={() => {
              setFormat(f)
              setMessage('')
            }}
          >
            {f.toUpperCase()}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        {format === 'csv'
          ? 'Transactions for spreadsheets. Cannot restore the app.'
          : 'Full backup with attachments and preferences.'}{' '}
        {format !== 'csv' && 'Share sends the full JSON as a restorable .txt file. '}This file is unencrypted.
        Share only with a trusted recipient.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => generate(false)}
          className="min-h-12 px-3 grow flex items-center justify-center gap-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold"
        >
          <Download size={17} />
          Only download
        </button>
        <button
          type="button"
          onClick={() => generate(true)}
          className="min-h-12 px-4 grow flex items-center justify-center gap-2 rounded-xl border text-sm font-semibold"
        >
          <Share2 size={17} />
          Share
        </button>
      </div>
      <p role="status" className="text-xs break-words text-muted-foreground">
        {message || 'Share also saves a copy in Downloads.'}
      </p>
    </section>
  )
}

import type { TransactionAttachment } from '../types'

/**
 * Compresses an image or reads a PDF on the client side
 * Shrinks photos to max 1200px dimension and converts to JPEG 0.8
 * Prevents exhausting browser storage quotas while keeping receipts crystal clear
 */
export async function processAttachmentFile(file: File): Promise<TransactionAttachment> {
  const id = `att-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`

  // Case 1: PDF Document
  if (file.type === 'application/pdf') {
    const dataUrl = await readFileAsDataUrl(file)
    return {
      id,
      name: file.name,
      type: file.type,
      size: file.size,
      dataUrl,
      uploadedAt: new Date().toISOString(),
    }
  }

  // Case 2: Image (JPEG, PNG, HEIC, WebP, etc.)
  if (file.type.startsWith('image/')) {
    const compressedDataUrl = await resizeImage(file, 1200, 0.8)
    // Approximate byte size of base64
    const approxSize = Math.round((compressedDataUrl.length * 3) / 4)

    return {
      id,
      name: file.name.replace(/\.[^/.]+$/, '') + '.jpg',
      type: 'image/jpeg',
      size: approxSize,
      dataUrl: compressedDataUrl,
      uploadedAt: new Date().toISOString(),
    }
  }

  // Fallback for other file types
  const dataUrl = await readFileAsDataUrl(file)
  return {
    id,
    name: file.name,
    type: file.type || 'application/octet-stream',
    size: file.size,
    dataUrl,
    uploadedAt: new Date().toISOString(),
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  const { promise, resolve, reject } = Promise.withResolvers<string>()
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result as string)
  reader.onerror = (err) => reject(err)
  reader.readAsDataURL(file)
  return promise
}

function resizeImage(file: File, maxDimension: number, quality: number): Promise<string> {
  const { promise, resolve, reject } = Promise.withResolvers<string>()
  const reader = new FileReader()
  reader.onload = (e) => {
    const img = new Image()
    img.onload = () => {
      let width = img.width
      let height = img.height

      if (width > maxDimension || height > maxDimension) {
        if (width > height) {
          height = Math.round((height * maxDimension) / width)
          width = maxDimension
        } else {
          width = Math.round((width * maxDimension) / height)
          height = maxDimension
        }
      }

      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height

      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(e.target?.result as string)
        return
      }

      // Draw and compress
      ctx.drawImage(img, 0, 0, width, height)
      const dataUrl = canvas.toDataURL('image/jpeg', quality)
      resolve(dataUrl)
    }
    img.onerror = (err) => reject(err)
    img.src = e.target?.result as string
  }
  reader.onerror = (err) => reject(err)
  reader.readAsDataURL(file)
  return promise
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

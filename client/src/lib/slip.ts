import { useEffect, useState } from 'react'
import { api } from './api'

/**
 * Deposit slips are private: the API only serves them to the owning branch and
 * to admins. A plain <img src> / <a href> cannot send the auth header, so the
 * file is fetched with the session token and shown from a temporary blob URL.
 */
async function fetchSlipBlob(reportId: string): Promise<Blob> {
  const res = await api.get(`/reports/${reportId}/slip`, { responseType: 'blob' })
  return res.data as Blob
}

/** Blob URL for a report's slip (null while loading / when disabled). `version` refetches after a re-upload. */
export function useSlipUrl(reportId: string | undefined, enabled: boolean, version?: string | null) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setUrl(null)
    setFailed(false)
    if (!reportId || !enabled) return
    let cancelled = false
    let objectUrl: string | null = null
    fetchSlipBlob(reportId)
      .then((blob) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      })
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [reportId, enabled, version])

  return { url, failed }
}

/** Open a slip (image or PDF) in a new tab. */
export async function openSlip(reportId: string) {
  // Open the tab synchronously so the browser does not treat it as a blocked popup.
  const tab = window.open('', '_blank')
  try {
    const url = URL.createObjectURL(await fetchSlipBlob(reportId))
    if (tab) tab.location.href = url
    else window.location.href = url
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (err) {
    tab?.close()
    throw err
  }
}

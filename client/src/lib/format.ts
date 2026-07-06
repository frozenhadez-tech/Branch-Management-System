import dayjs from 'dayjs'

const pesoFmt = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 2,
})

export const peso = (n: number | null | undefined) => (n == null ? '—' : pesoFmt.format(n))

export const num = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString('en-PH'))

/** '2026-07-06' or ISO datetime -> 'Jul 6, 2026' */
export const fmtDate = (d: string | Date | null | undefined) => (d ? dayjs(d).format('MMM D, YYYY') : '—')

export const fmtDateTime = (d: string | Date | null | undefined) =>
  d ? dayjs(d).format('MMM D, YYYY h:mm A') : '—'

export const fmtTime = (d: string | Date | null | undefined) => (d ? dayjs(d).format('h:mm A') : '—')

/** date-only string from ISO */
export const dateOnly = (iso: string) => iso.slice(0, 10)

export const todayStr = () => dayjs().format('YYYY-MM-DD')

export const thisMonth = () => dayjs().format('YYYY-MM')

import dayjs from 'dayjs'

export const DATE_FMT = 'YYYY-MM-DD'

/** Local business date (the server runs in the branch's timezone). */
export function todayStr(): string {
  return dayjs().format(DATE_FMT)
}

/** 'YYYY-MM-DD' -> Date stored as UTC midnight, so date-only comparisons are exact. */
export function toDbDate(s: string): Date {
  return new Date(`${s}T00:00:00.000Z`)
}

export function fromDbDate(d: Date): string {
  return d.toISOString().slice(0, 10)
}

/** 'YYYY-MM' -> [startInclusive, endExclusive] as DB dates. */
export function monthRange(month: string): [Date, Date] {
  const start = toDbDate(`${month}-01`)
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1))
  return [start, end]
}

export function isValidDateStr(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && dayjs(s, DATE_FMT).format(DATE_FMT) === s
}

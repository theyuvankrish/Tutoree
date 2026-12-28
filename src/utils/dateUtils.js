export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
]

export const MONTH_NAMES_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
]

/**
 * Returns today's local date formatted as YYYY-MM-DD (timezone-safe).
 */
export function getTodayDateString() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * Converts an ISO timestamp to a local YYYY-MM-DD string.
 */
export function isoToLocalDateString(isoStr) {
  if (!isoStr) return null
  const d = new Date(isoStr)
  if (isNaN(d.getTime())) return null
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * Gets a student's effective joining date as YYYY-MM-DD.
 * Uses explicit `joined_date` when available, falling back to `created_at`.
 */
export function getStudentJoinedDate(student) {
  if (!student) return null
  if (student.joined_date) return student.joined_date
  if (student.created_at) return isoToLocalDateString(student.created_at)
  return null
}

/**
 * Checks whether a student had joined on or before the given (month, year).
 * Students who joined after (month, year) must not appear in fee expectations
 * or pending amounts for that earlier month.
 */
export function isStudentEnrolledInMonth(student, month, year) {
  const joinedDate = getStudentJoinedDate(student)
  if (!joinedDate) return true
  const parts = joinedDate.split('-').map(Number)
  if (parts.length < 2 || isNaN(parts[0]) || isNaN(parts[1])) return true
  const [joinYear, joinMonth] = parts
  return year * 12 + month >= joinYear * 12 + joinMonth
}

/**
 * Formats a YYYY-MM-DD string cleanly without UTC day-shift bugs.
 */
export function formatDateDisplay(dateStr, includeYear = true) {
  if (!dateStr) return '—'
  const parts = dateStr.split('-').map(Number)
  if (parts.length < 3 || parts.some(isNaN)) return dateStr
  const [y, m, d] = parts
  const dateObj = new Date(y, m - 1, d)
  return dateObj.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(includeYear ? { year: 'numeric' } : {})
  })
}

export function getPrevMonthYear(month, year) {
  if (month === 1) return { month: 12, year: year - 1 }
  return { month: month - 1, year }
}

export function getNextMonthYear(month, year) {
  if (month === 12) return { month: 1, year: year + 1 }
  return { month: month + 1, year }
}

import { useState } from 'react'
import { X, Check, ArrowRight, RotateCcw } from 'lucide-react'
import {
  MONTH_NAMES,
  MONTH_NAMES_SHORT,
  getPrevMonthYear,
  getNextMonthYear,
  getTodayDateString,
  formatDateDisplay
} from '../utils/dateUtils'

function formatCurrency(amount) {
  return '₹' + Number(amount || 0).toLocaleString('en-IN')
}

export function PaymentModal({
  student,
  month,
  year,
  existingPayment = null,
  incomingCarryForward = 0,
  onMarkPaid,
  onCarryForward,
  onUndo,
  onClose
}) {
  const baseFee = student.monthly_fee || 0
  const totalDue = baseFee + incomingCarryForward
  const { month: prevMonth, year: prevYear } = getPrevMonthYear(month, year)
  const { month: nextMonth, year: nextYear } = getNextMonthYear(month, year)

  const initialAmount = existingPayment && existingPayment.amount > 0
    ? existingPayment.amount.toString()
    : totalDue.toString()

  const [amount, setAmount] = useState(initialAmount)
  const [paidOn, setPaidOn] = useState(existingPayment?.paid_on || getTodayDateString())
  const [carryRemainder, setCarryRemainder] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const parsedAmount = parseInt(amount, 10) || 0
  const remainder = Math.max(0, totalDue - parsedAmount)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!amount || parsedAmount <= 0) {
      setError('Amount must be greater than 0')
      return
    }
    setSaving(true)
    setError('')
    const remainderToCarry = parsedAmount < totalDue && carryRemainder ? remainder : 0
    const result = await onMarkPaid(student.id, parsedAmount, paidOn, remainderToCarry)
    if (result?.error) {
      setError(result.error.message || 'Something went wrong')
      setSaving(false)
    } else {
      onClose()
    }
  }

  const handleCarryForwardFull = async () => {
    if (!onCarryForward) return
    setSaving(true)
    setError('')
    const result = await onCarryForward(student.id, totalDue)
    if (result?.error) {
      setError(result.error.message || 'Something went wrong')
      setSaving(false)
    } else {
      onClose()
    }
  }

  const handleUndo = async () => {
    if (!onUndo) return
    setSaving(true)
    setError('')
    const result = await onUndo(student.id)
    if (result?.error) {
      setError(result.error.message || 'Something went wrong')
      setSaving(false)
    } else {
      onClose()
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-sm p-6 animate-slideUp">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Manage Fee</h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Student & Fee Breakdown Card */}
        <div className="mb-4 p-3.5 bg-gray-50 dark:bg-gray-900 rounded-xl border border-gray-100 dark:border-gray-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-gray-900 dark:text-gray-100">{student.name}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">{MONTH_NAMES[month - 1]} {year}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-gray-400 dark:text-gray-500 uppercase tracking-wide">Total Due</p>
              <p className="text-base font-bold text-gray-900 dark:text-gray-100">{formatCurrency(totalDue)}</p>
            </div>
          </div>

          {incomingCarryForward > 0 && (
            <div className="mt-2.5 pt-2.5 border-t border-gray-200/70 dark:border-gray-700/70 space-y-1 text-xs">
              <div className="flex justify-between text-gray-500 dark:text-gray-400">
                <span>Monthly fee ({MONTH_NAMES_SHORT[month - 1]})</span>
                <span>{formatCurrency(baseFee)}</span>
              </div>
              <div className="flex justify-between text-indigo-600 dark:text-indigo-400 font-medium">
                <span>Carried from {MONTH_NAMES_SHORT[prevMonth - 1]} {prevYear}</span>
                <span>+ {formatCurrency(incomingCarryForward)}</span>
              </div>
            </div>
          )}
        </div>

        {/* Existing Record Status Banner */}
        {existingPayment && (
          <div className="mb-4 px-3 py-2 rounded-lg text-xs font-medium bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-800/50">
            {existingPayment.is_carried_forward && existingPayment.amount === 0 ? (
              <span>
                Currently carried forward ({formatCurrency(existingPayment.carried_forward_amount)}) to {MONTH_NAMES_SHORT[nextMonth - 1]} {nextYear}.
              </span>
            ) : existingPayment.is_carried_forward ? (
              <span>
                Paid {formatCurrency(existingPayment.amount)} · Carried {formatCurrency(existingPayment.carried_forward_amount)} to {MONTH_NAMES_SHORT[nextMonth - 1]}.
              </span>
            ) : (
              <span>
                Paid {formatCurrency(existingPayment.amount)} on {formatDateDisplay(existingPayment.paid_on, false)}.
              </span>
            )}
          </div>
        )}

        {error && (
          <div className="mb-4 px-3 py-2 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-lg text-sm text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Amount Paid (₹)</label>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              min="0"
              className="w-full px-3 py-2.5 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 border border-gray-200 dark:border-gray-700 rounded-lg text-lg font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 transition-colors"
              autoFocus
            />
          </div>

          {parsedAmount > 0 && parsedAmount < totalDue && (
            <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-indigo-50/70 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-800/40 cursor-pointer">
              <input
                type="checkbox"
                checked={carryRemainder}
                onChange={(e) => setCarryRemainder(e.target.checked)}
                className="mt-0.5 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span className="text-xs text-indigo-800 dark:text-indigo-300 leading-relaxed">
                Carry forward remaining <strong>{formatCurrency(remainder)}</strong> to {MONTH_NAMES[nextMonth - 1]} {nextYear}
              </span>
            </label>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Payment Date</label>
            <input
              type="date"
              value={paidOn}
              onChange={(e) => setPaidOn(e.target.value)}
              className="w-full px-3 py-2.5 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm cursor-pointer"
          >
            <Check size={16} />
            {saving ? 'Saving...' : 'Mark as Paid'}
          </button>
        </form>

        {/* Carry Forward Full Fee Option */}
        {onCarryForward && !(existingPayment?.is_carried_forward && existingPayment?.amount === 0) && (
          <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-700">
            <button
              type="button"
              disabled={saving}
              onClick={handleCarryForwardFull}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-700/60 rounded-lg text-sm font-medium hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <ArrowRight size={15} />
              Carry Forward {formatCurrency(totalDue)} to {MONTH_NAMES_SHORT[nextMonth - 1]} {nextYear}
            </button>
          </div>
        )}

        {/* Undo Existing Payment / Carry Forward */}
        {existingPayment && onUndo && (
          <div className="mt-2.5">
            <button
              type="button"
              disabled={saving}
              onClick={handleUndo}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw size={13} />
              Reset to Unpaid
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

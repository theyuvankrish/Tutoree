import { useState, useMemo } from 'react'
import { Layout } from '../components/Layout'
import { MonthSelector } from '../components/MonthSelector'
import { SummaryCard } from '../components/SummaryCard'
import { PaymentModal } from '../components/PaymentModal'
import { useStudents } from '../hooks/useStudents'
import { useFees } from '../hooks/useFees'
import {
  MONTH_NAMES,
  MONTH_NAMES_SHORT,
  isStudentEnrolledInMonth,
  getPrevMonthYear,
  getNextMonthYear,
  formatDateDisplay
} from '../utils/dateUtils'
import { IndianRupee, UserCheck, UserX, ArrowRight, RotateCcw } from 'lucide-react'

function formatCurrency(amount) {
  return '₹' + Number(amount || 0).toLocaleString('en-IN')
}

export function FeesPage() {
  const now = new Date()
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1)
  const [selectedYear, setSelectedYear] = useState(now.getFullYear())
  const [paymentStudent, setPaymentStudent] = useState(null)
  const [actionError, setActionError] = useState('')

  const { students } = useStudents()
  const {
    markPaid,
    carryForwardFee,
    markUnpaid,
    getPaymentForStudent,
    getIncomingCarryForward,
    getStudentDueAmount
  } = useFees(selectedMonth, selectedYear)

  const { month: prevMonth } = getPrevMonthYear(selectedMonth, selectedYear)
  const { month: nextMonth, year: nextYear } = getNextMonthYear(selectedMonth, selectedYear)

  // Include active students enrolled on or before selected month, plus any student with an existing fee record in this month
  const enrolledStudents = useMemo(() => {
    return students.filter(s => {
      const hasRecordThisMonth = Boolean(getPaymentForStudent(s.id))
      if (hasRecordThisMonth) return true
      return s.is_active && isStudentEnrolledInMonth(s, selectedMonth, selectedYear)
    })
  }, [students, selectedMonth, selectedYear, getPaymentForStudent])

  const { paidStudents, unpaidStudents, carriedStudents, totalCollected, totalCarriedOut } = useMemo(() => {
    const paid = []
    const unpaid = []
    const carried = []
    let collected = 0
    let carriedSum = 0

    enrolledStudents.forEach(student => {
      const payment = getPaymentForStudent(student.id)
      const incomingCarry = getIncomingCarryForward(student)
      const totalDue = getStudentDueAmount(student)

      if (payment) {
        if (payment.amount > 0) {
          paid.push({ ...student, payment, incomingCarry, totalDue })
          collected += payment.amount
        }
        if (payment.is_carried_forward && payment.carried_forward_amount > 0) {
          carried.push({ ...student, payment, incomingCarry, totalDue })
          carriedSum += payment.carried_forward_amount
        }
      } else {
        unpaid.push({ ...student, incomingCarry, totalDue })
      }
    })

    return {
      paidStudents: paid,
      unpaidStudents: unpaid,
      carriedStudents: carried,
      totalCollected: collected,
      totalCarriedOut: carriedSum
    }
  }, [enrolledStudents, getPaymentForStudent, getIncomingCarryForward, getStudentDueAmount])

  const handleQuickCarryForward = async (student) => {
    setActionError('')
    const due = getStudentDueAmount(student)
    const result = await carryForwardFee(student.id, due)
    if (result?.error) {
      setActionError(result.error.message || 'Unable to carry forward fee')
    }
  }

  const handleUndoCarryForward = async (studentId) => {
    setActionError('')
    const result = await markUnpaid(studentId)
    if (result?.error) {
      setActionError(result.error.message || 'Unable to undo carry forward')
    }
  }

  return (
    <Layout>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Fees</h2>
          <p className="text-sm text-gray-400">
            {MONTH_NAMES[selectedMonth - 1]} {selectedYear} · {enrolledStudents.length} enrolled student{enrolledStudents.length !== 1 ? 's' : ''}
          </p>
        </div>
        <MonthSelector month={selectedMonth} year={selectedYear} onChange={(m, y) => { setSelectedMonth(m); setSelectedYear(y); setActionError('') }} />
      </div>

      {actionError && (
        <div className="mb-6 px-4 py-3 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-xl text-sm text-red-600 dark:text-red-400">
          {actionError}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <SummaryCard
          label="Collected"
          value={formatCurrency(totalCollected)}
          color="green"
          icon={<IndianRupee size={18} />}
        />
        <SummaryCard
          label="Paid"
          value={paidStudents.length}
          subtitle={`of ${enrolledStudents.length} students`}
          color="blue"
          icon={<UserCheck size={18} />}
        />
        <SummaryCard
          label="Unpaid"
          value={unpaidStudents.length}
          subtitle={unpaidStudents.length > 0 ? 'needs follow up' : 'all clear!'}
          color={unpaidStudents.length > 0 ? 'amber' : 'green'}
          icon={<UserX size={18} />}
        />
        <SummaryCard
          label="Carried Forward"
          value={formatCurrency(totalCarriedOut)}
          subtitle={`${carriedStudents.length} student${carriedStudents.length !== 1 ? 's' : ''} → ${MONTH_NAMES_SHORT[nextMonth - 1]}`}
          color="purple"
          icon={<ArrowRight size={18} />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Paid Students */}
        <div>
          <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            Paid Students ({paidStudents.length})
          </h3>
          {paidStudents.length === 0 ? (
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-8 text-center">
              <p className="text-sm text-gray-400">No payments recorded yet</p>
            </div>
          ) : (
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 overflow-hidden shadow-sm">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-100 dark:border-gray-700">
                    <th className="text-left text-xs font-medium text-gray-400 uppercase tracking-wider px-4 py-2.5">Student</th>
                    <th className="text-left text-xs font-medium text-gray-400 uppercase tracking-wider px-4 py-2.5">Class</th>
                    <th className="text-right text-xs font-medium text-gray-400 uppercase tracking-wider px-4 py-2.5">Amount</th>
                    <th className="text-right text-xs font-medium text-gray-400 uppercase tracking-wider px-4 py-2.5">Paid On</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 dark:divide-gray-700">
                  {paidStudents.map(s => (
                    <tr
                      key={s.id}
                      onClick={() => setPaymentStudent(s)}
                      className="hover:bg-gray-50/50 dark:hover:bg-gray-700/50 transition-colors cursor-pointer"
                      title="Click to edit or reset payment"
                    >
                      <td className="px-4 py-2.5 text-sm font-medium text-gray-900 dark:text-gray-100">{s.name}</td>
                      <td className="px-4 py-2.5 text-sm text-gray-500 dark:text-gray-400">{s.class || '—'}</td>
                      <td className="px-4 py-2.5 text-right">
                        <span className="text-sm text-emerald-700 dark:text-emerald-400 font-medium">
                          {formatCurrency(s.payment.amount)}
                        </span>
                        {s.payment.is_carried_forward && s.payment.carried_forward_amount > 0 && (
                          <span className="block text-[11px] text-indigo-600 dark:text-indigo-400">
                            +{formatCurrency(s.payment.carried_forward_amount)} → {MONTH_NAMES_SHORT[nextMonth - 1]}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-sm text-gray-400 text-right">
                        {formatDateDisplay(s.payment.paid_on, false)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Unpaid Students */}
        <div>
          <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            Unpaid Students ({unpaidStudents.length})
          </h3>
          {unpaidStudents.length === 0 ? (
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-8 text-center">
              <p className="text-sm text-emerald-600 dark:text-emerald-400">
                {enrolledStudents.length === 0 ? 'No students enrolled in this month' : '🎉 No pending unpaid students!'}
              </p>
            </div>
          ) : (
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 overflow-hidden shadow-sm">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-100 dark:border-gray-700">
                    <th className="text-left text-xs font-medium text-gray-400 uppercase tracking-wider px-4 py-2.5">Student</th>
                    <th className="text-left text-xs font-medium text-gray-400 uppercase tracking-wider px-4 py-2.5">Class</th>
                    <th className="text-right text-xs font-medium text-gray-400 uppercase tracking-wider px-4 py-2.5">Due</th>
                    <th className="text-right text-xs font-medium text-gray-400 uppercase tracking-wider px-4 py-2.5">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 dark:divide-gray-700">
                  {unpaidStudents.map(s => (
                    <tr key={s.id} className="hover:bg-gray-50/50 dark:hover:bg-gray-700/50 transition-colors">
                      <td className="px-4 py-2.5 text-sm font-medium text-gray-900 dark:text-gray-100">{s.name}</td>
                      <td className="px-4 py-2.5 text-sm text-gray-500 dark:text-gray-400">{s.class || '—'}</td>
                      <td className="px-4 py-2.5 text-right">
                        <span className="text-sm text-gray-700 dark:text-gray-300 font-medium">
                          {formatCurrency(s.totalDue)}
                        </span>
                        {s.incomingCarry > 0 && (
                          <span className="block text-[11px] text-indigo-600 dark:text-indigo-400">
                            incl. {formatCurrency(s.incomingCarry)} from {MONTH_NAMES_SHORT[prevMonth - 1]}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setPaymentStudent(s)}
                            className="px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors cursor-pointer"
                          >
                            Mark Paid
                          </button>
                          <button
                            onClick={() => handleQuickCarryForward(s)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors cursor-pointer"
                            title={`Carry forward ${formatCurrency(s.totalDue)} to ${MONTH_NAMES[nextMonth - 1]} ${nextYear}`}
                          >
                            <ArrowRight size={12} />
                            {MONTH_NAMES_SHORT[nextMonth - 1]}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Carried Forward Students Section */}
      {carriedStudents.length > 0 && (
        <div className="mt-6">
          <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-indigo-500" />
            Carried Forward to {MONTH_NAMES[nextMonth - 1]} {nextYear} ({carriedStudents.length})
          </h3>
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 overflow-hidden shadow-sm">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700">
                  <th className="text-left text-xs font-medium text-gray-400 uppercase tracking-wider px-4 py-2.5">Student</th>
                  <th className="text-left text-xs font-medium text-gray-400 uppercase tracking-wider px-4 py-2.5">Class</th>
                  <th className="text-right text-xs font-medium text-gray-400 uppercase tracking-wider px-4 py-2.5">Paid Now</th>
                  <th className="text-right text-xs font-medium text-gray-400 uppercase tracking-wider px-4 py-2.5">
                    Carried → {MONTH_NAMES_SHORT[nextMonth - 1]}
                  </th>
                  <th className="text-right text-xs font-medium text-gray-400 uppercase tracking-wider px-4 py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-700">
                {carriedStudents.map(s => (
                  <tr key={s.id} className="hover:bg-gray-50/50 dark:hover:bg-gray-700/50 transition-colors">
                    <td className="px-4 py-2.5 text-sm font-medium text-gray-900 dark:text-gray-100">{s.name}</td>
                    <td className="px-4 py-2.5 text-sm text-gray-500 dark:text-gray-400">{s.class || '—'}</td>
                    <td className="px-4 py-2.5 text-sm text-gray-500 dark:text-gray-400 text-right">
                      {s.payment.amount > 0 ? formatCurrency(s.payment.amount) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-sm font-semibold text-indigo-700 dark:text-indigo-400 text-right">
                      {formatCurrency(s.payment.carried_forward_amount)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setPaymentStudent(s)}
                          className="px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors cursor-pointer"
                        >
                          Mark Paid
                        </button>
                        <button
                          onClick={() => handleUndoCarryForward(s.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-gray-500 dark:text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors cursor-pointer"
                          title="Undo carry forward"
                        >
                          <RotateCcw size={12} />
                          Undo
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Payment & Carry Forward Modal */}
      {paymentStudent && (
        <PaymentModal
          student={paymentStudent}
          month={selectedMonth}
          year={selectedYear}
          existingPayment={getPaymentForStudent(paymentStudent.id)}
          incomingCarryForward={getIncomingCarryForward(paymentStudent)}
          onMarkPaid={markPaid}
          onCarryForward={carryForwardFee}
          onUndo={markUnpaid}
          onClose={() => setPaymentStudent(null)}
        />
      )}
    </Layout>
  )
}

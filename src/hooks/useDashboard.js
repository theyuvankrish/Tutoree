import { useState, useEffect, useCallback, useMemo } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import {
  MONTH_NAMES,
  MONTH_NAMES_SHORT,
  isStudentEnrolledInMonth,
  getStudentJoinedDate,
  getPrevMonthYear
} from '../utils/dateUtils'

export function useDashboard(students = [], selectedMonth, selectedYear) {
  const { user } = useAuth()
  const [rawPayments, setRawPayments] = useState([])
  const [loading, setLoading] = useState(true)

  const fetchPaymentsData = useCallback(async () => {
    if (!user) return
    setLoading(true)

    const { data, error } = await supabase
      .from('fee_payments')
      .select('*')
      .eq('teacher_id', user.id)

    if (!error && data) {
      setRawPayments(data)
    }

    setLoading(false)
  }, [user])

  useEffect(() => {
    fetchPaymentsData()
  }, [fetchPaymentsData])

  const { monthlyData, totalCollected } = useMemo(() => {
    const now = new Date()
    const currentMonth = now.getMonth() + 1
    const currentYear = now.getFullYear()
    const currentIdx = currentYear * 12 + (currentMonth - 1)

    // Default minimum window: 12 months ending at current month
    let minIdx = currentIdx - 11
    let maxIdx = currentIdx

    if (selectedMonth && selectedYear) {
      const selIdx = selectedYear * 12 + (selectedMonth - 1)
      if (selIdx < minIdx) minIdx = selIdx
      if (selIdx > maxIdx) maxIdx = selIdx
    }

    // Expand range to cover all recorded payments (and carry-forward destination months)
    rawPayments.forEach(p => {
      if (!p.month || !p.year) return
      const idx = p.year * 12 + (p.month - 1)
      if (idx < minIdx) minIdx = idx
      if (idx > maxIdx) maxIdx = idx
      if (p.is_carried_forward && p.carried_forward_amount > 0 && idx + 1 > maxIdx) {
        maxIdx = idx + 1
      }
    })

    // Also include earliest active student's joining month (bounded safely from 2020+)
    students.forEach(s => {
      const joined = getStudentJoinedDate(s)
      if (!joined) return
      const [jy, jm] = joined.split('-').map(Number)
      if (!isNaN(jy) && !isNaN(jm) && jy >= 2020) {
        const idx = jy * 12 + (jm - 1)
        if (idx < minIdx) minIdx = idx
      }
    })

    // Index payments by "year-month" for O(1) lookup
    const paymentsByMonthKey = new Map()
    rawPayments.forEach(p => {
      const key = `${p.year}-${p.month}`
      if (!paymentsByMonthKey.has(key)) paymentsByMonthKey.set(key, [])
      paymentsByMonthKey.get(key).push(p)
    })

    const timeline = []
    let prevCollected = null

    for (let idx = minIdx; idx <= maxIdx; idx++) {
      const year = Math.floor(idx / 12)
      const month = (idx % 12) + 1
      const key = `${year}-${month}`
      const monthRecords = paymentsByMonthKey.get(key) || []

      const { month: prevM, year: prevY } = getPrevMonthYear(month, year)
      const prevRecords = paymentsByMonthKey.get(`${prevY}-${prevM}`) || []
      const prevByStudent = new Map()
      prevRecords.forEach(pr => prevByStudent.set(pr.student_id, pr))

      const recordByStudent = new Map()
      monthRecords.forEach(mr => recordByStudent.set(mr.student_id, mr))

      // Never hide actual recorded money collected
      const paidRecords = monthRecords.filter(p => p.amount && p.amount > 0)
      const collected = paidRecords.reduce((sum, p) => sum + p.amount, 0)

      // Compute expected target for this month across enrolled students
      let expected = 0
      students.forEach(s => {
        const rec = recordByStudent.get(s.id)
        const enrolled = (s.is_active && isStudentEnrolledInMonth(s, month, year)) || Boolean(rec)
        if (!enrolled) return

        const prevRec = prevByStudent.get(s.id)
        const incomingCarry =
          prevRec?.is_carried_forward && isStudentEnrolledInMonth(s, prevM, prevY)
            ? (prevRec.carried_forward_amount || 0)
            : 0
        const carriedOut = rec?.is_carried_forward ? (rec.carried_forward_amount || 0) : 0
        const netExpected = Math.max(0, (s.monthly_fee || 0) + incomingCarry - carriedOut)
        expected += netExpected
      })

      // Ensure expected is at least collected if inactive/deleted adjustments happened
      const displayExpected = Math.max(expected, collected)
      const collectionRate = displayExpected > 0
        ? Math.min(100, Math.round((collected / displayExpected) * 100))
        : 0

      let momChange = null
      if (prevCollected !== null && prevCollected > 0) {
        momChange = Math.round(((collected - prevCollected) / prevCollected) * 100)
      }

      const shortYear = String(year).slice(-2)
      timeline.push({
        key,
        name: `${MONTH_NAMES[month - 1]} ${year}`,
        shortName: `${MONTH_NAMES_SHORT[month - 1]} '${shortYear}`,
        monthOnly: MONTH_NAMES_SHORT[month - 1],
        month,
        year,
        collected,
        expected: displayExpected,
        pending: Math.max(0, displayExpected - collected),
        count: paidRecords.length,
        collectionRate,
        momChange
      })

      prevCollected = collected
    }

    const allTimeTotal = rawPayments
      .filter(p => p.amount && p.amount > 0)
      .reduce((sum, p) => sum + p.amount, 0)

    return { monthlyData: timeline, totalCollected: allTimeTotal }
  }, [rawPayments, students, selectedMonth, selectedYear])

  return {
    monthlyData,
    totalCollected,
    loading,
    refetch: fetchPaymentsData
  }
}

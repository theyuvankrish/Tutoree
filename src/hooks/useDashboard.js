import { useState, useEffect, useCallback, useMemo } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { isStudentEnrolledInMonth, MONTH_NAMES_SHORT } from '../utils/dateUtils'

export function useDashboard(students = []) {
  const { user } = useAuth()
  const [rawPayments, setRawPayments] = useState([])
  const [loading, setLoading] = useState(true)

  const fetchPaymentsData = useCallback(async () => {
    if (!user) return
    setLoading(true)

    const { data, error } = await supabase
      .from('fee_payments')
      .select('student_id, month, year, amount')
      .eq('teacher_id', user.id)

    if (!error && data) {
      setRawPayments(data)
    }

    setLoading(false)
  }, [user])

  useEffect(() => {
    fetchPaymentsData()
  }, [fetchPaymentsData])

  const studentMap = useMemo(() => {
    const map = new Map()
    students.forEach(s => map.set(s.id, s))
    return map
  }, [students])

  // Filter out 0-amount carry-forward markers and any payment prior to a student's joining month
  const validPayments = useMemo(() => {
    return rawPayments.filter(p => {
      if (!p.amount || p.amount <= 0) return false
      const student = studentMap.get(p.student_id)
      if (student && !isStudentEnrolledInMonth(student, p.month, p.year)) {
        return false
      }
      return true
    })
  }, [rawPayments, studentMap])

  const { monthlyData, totalCollected } = useMemo(() => {
    const now = new Date()
    const months = []
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      months.push({ month: d.getMonth() + 1, year: d.getFullYear() })
    }

    const chartData = months.map(m => {
      const monthPayments = validPayments.filter(p => p.month === m.month && p.year === m.year)
      const total = monthPayments.reduce((sum, p) => sum + p.amount, 0)
      return {
        name: `${MONTH_NAMES_SHORT[m.month - 1]} ${m.year}`,
        shortName: MONTH_NAMES_SHORT[m.month - 1],
        month: m.month,
        year: m.year,
        collected: total,
        count: monthPayments.length
      }
    })

    const allTimeTotal = validPayments.reduce((sum, p) => sum + p.amount, 0)

    return { monthlyData: chartData, totalCollected: allTimeTotal }
  }, [validPayments])

  return {
    monthlyData,
    totalCollected,
    loading,
    refetch: fetchPaymentsData
  }
}

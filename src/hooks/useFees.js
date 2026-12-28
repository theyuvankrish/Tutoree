import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { getPrevMonthYear, getTodayDateString, isStudentEnrolledInMonth } from '../utils/dateUtils'

function normalizeCarryForwardError(error) {
  if (!error) return null
  const msg = error.message || ''
  if (error.code === 'PGRST204' || msg.includes('carried_forward')) {
    return {
      ...error,
      message: 'Database update required: Please run supabase-migration.sql in your Supabase SQL Editor to enable fee carry-forward.'
    }
  }
  return error
}

export function useFees(month, year) {
  const { user } = useAuth()
  const [payments, setPayments] = useState([])
  const [prevPayments, setPrevPayments] = useState([])
  const [loading, setLoading] = useState(true)

  const { month: prevMonth, year: prevYear } = getPrevMonthYear(month, year)

  const fetchPayments = useCallback(async () => {
    if (!user || !month || !year) return
    setLoading(true)

    const { data, error } = await supabase
      .from('fee_payments')
      .select('*')
      .eq('teacher_id', user.id)
      .or(`and(month.eq.${month},year.eq.${year}),and(month.eq.${prevMonth},year.eq.${prevYear})`)

    if (!error && data) {
      setPayments(data.filter(p => p.month === month && p.year === year))
      setPrevPayments(data.filter(p => p.month === prevMonth && p.year === prevYear))
    }
    setLoading(false)
  }, [user, month, year, prevMonth, prevYear])

  useEffect(() => {
    fetchPayments()
  }, [fetchPayments])

  const markPaid = async (studentId, amount, paidOn, carryForwardRemainder = 0) => {
    const parsedAmount = parseInt(amount, 10) || 0
    const parsedCarry = Math.max(0, parseInt(carryForwardRemainder, 10) || 0)
    const paymentDate = paidOn || getTodayDateString()

    const basePayload = {
      student_id: studentId,
      teacher_id: user.id,
      month,
      year,
      amount: parsedAmount,
      paid_on: paymentDate
    }

    const fullPayload = {
      ...basePayload,
      is_carried_forward: parsedCarry > 0,
      carried_forward_amount: parsedCarry
    }

    let { data, error } = await supabase
      .from('fee_payments')
      .upsert(fullPayload, { onConflict: 'student_id,month,year' })
      .select()
      .single()

    // Fallback for normal full payments if migration hasn't been executed yet
    if (error && parsedCarry === 0 && (error.code === 'PGRST204' || error.message?.includes('carried_forward'))) {
      const retry = await supabase
        .from('fee_payments')
        .upsert(basePayload, { onConflict: 'student_id,month,year' })
        .select()
        .single()
      data = retry.data
      error = retry.error
    }

    if (error) return { error: normalizeCarryForwardError(error) }
    await fetchPayments()
    return { data }
  }

  const carryForwardFee = async (studentId, carriedAmount) => {
    const parsedCarry = parseInt(carriedAmount, 10) || 0
    const { data, error } = await supabase
      .from('fee_payments')
      .upsert({
        student_id: studentId,
        teacher_id: user.id,
        month,
        year,
        amount: 0,
        is_carried_forward: true,
        carried_forward_amount: parsedCarry,
        paid_on: getTodayDateString()
      }, {
        onConflict: 'student_id,month,year'
      })
      .select()
      .single()

    if (error) return { error: normalizeCarryForwardError(error) }
    await fetchPayments()
    return { data }
  }

  const markUnpaid = async (studentId) => {
    const { error } = await supabase
      .from('fee_payments')
      .delete()
      .eq('student_id', studentId)
      .eq('teacher_id', user.id)
      .eq('month', month)
      .eq('year', year)

    if (error) return { error }
    await fetchPayments()
    return {}
  }

  const getPaymentForStudent = useCallback((studentId) => {
    return payments.find(p => p.student_id === studentId)
  }, [payments])

  const getIncomingCarryForward = useCallback((studentOrId) => {
    if (!studentOrId) return 0
    const isObj = typeof studentOrId === 'object'
    const studentId = isObj ? studentOrId.id : studentOrId
    if (isObj && !isStudentEnrolledInMonth(studentOrId, prevMonth, prevYear)) {
      return 0
    }
    const prev = prevPayments.find(p => p.student_id === studentId)
    if (prev && prev.is_carried_forward) {
      return prev.carried_forward_amount || 0
    }
    return 0
  }, [prevPayments, prevMonth, prevYear])

  const getStudentDueAmount = useCallback((student) => {
    if (!student) return 0
    return (student.monthly_fee || 0) + getIncomingCarryForward(student)
  }, [getIncomingCarryForward])

  return {
    payments,
    prevPayments,
    loading,
    markPaid,
    carryForwardFee,
    markUnpaid,
    getPaymentForStudent,
    getIncomingCarryForward,
    getStudentDueAmount,
    refetch: fetchPayments
  }
}

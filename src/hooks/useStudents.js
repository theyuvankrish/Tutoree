import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { getTodayDateString, getStudentJoinedDate } from '../utils/dateUtils'

function normalizeSchemaError(error) {
  if (!error) return null
  const msg = error.message || ''
  if (error.code === 'PGRST204' || msg.includes('joined_date')) {
    return {
      ...error,
      message: 'Database update required: Please run supabase-migration.sql in your Supabase SQL Editor to save joining dates.'
    }
  }
  return error
}

export function useStudents() {
  const { user } = useAuth()
  const [students, setStudents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const fetchStudents = useCallback(async () => {
    if (!user) return
    setLoading(true)

    const [studentsRes, paymentsRes] = await Promise.all([
      supabase
        .from('students')
        .select('*')
        .eq('teacher_id', user.id)
        .order('is_active', { ascending: false })
        .order('name', { ascending: true }),
      supabase
        .from('fee_payments')
        .select('student_id, month, year')
        .eq('teacher_id', user.id)
    ])

    if (studentsRes.error) {
      setError(studentsRes.error.message)
      setLoading(false)
      return
    }

    const rawStudents = studentsRes.data || []
    const allPayments = paymentsRes.data || []

    // Find earliest recorded fee month per student so historical data (e.g. May/June)
    // entered before the student row's created_at date is never hidden
    const earliestByStudent = new Map()
    allPayments.forEach(p => {
      if (!p.month || !p.year) return
      const idx = p.year * 12 + p.month
      const existing = earliestByStudent.get(p.student_id)
      if (!existing || idx < existing.idx) {
        earliestByStudent.set(p.student_id, { idx, month: p.month, year: p.year })
      }
    })

    const updatesToPersist = []
    const normalizedStudents = rawStudents.map(student => {
      const earliest = earliestByStudent.get(student.id)
      if (!earliest) return student

      const joinedStr = getStudentJoinedDate(student)
      if (!joinedStr) return student

      const [jy, jm] = joinedStr.split('-').map(Number)
      if (!isNaN(jy) && !isNaN(jm) && jy * 12 + jm > earliest.idx) {
        const correctedDate = `${earliest.year}-${String(earliest.month).padStart(2, '0')}-01`
        if (Object.prototype.hasOwnProperty.call(student, 'joined_date')) {
          updatesToPersist.push({ id: student.id, joined_date: correctedDate })
        }
        return { ...student, joined_date: correctedDate }
      }

      return student
    })

    setStudents(normalizedStudents)
    setError(null)
    setLoading(false)

    // Sync healed joined_date values back to Supabase in background
    if (updatesToPersist.length > 0) {
      Promise.all(
        updatesToPersist.map(u =>
          supabase
            .from('students')
            .update({ joined_date: u.joined_date })
            .eq('id', u.id)
            .eq('teacher_id', user.id)
        )
      ).catch(() => {})
    }
  }, [user])

  useEffect(() => {
    fetchStudents()
  }, [fetchStudents])

  const addStudent = async ({ name, phone, class: cls, monthly_fee, joined_date, is_active }) => {
    const payload = {
      teacher_id: user.id,
      name,
      phone: phone || '',
      class: cls || '',
      monthly_fee: parseInt(monthly_fee, 10) || 0,
      joined_date: joined_date || getTodayDateString(),
      is_active: is_active !== false
    }

    const { data, error } = await supabase
      .from('students')
      .insert(payload)
      .select()
      .single()

    if (error) return { error: normalizeSchemaError(error) }
    await fetchStudents()
    return { data }
  }

  const updateStudent = async (id, updates) => {
    const payload = {
      name: updates.name,
      phone: updates.phone || '',
      class: updates.class || '',
      monthly_fee: parseInt(updates.monthly_fee, 10) || 0,
      is_active: updates.is_active
    }
    if (updates.joined_date) {
      payload.joined_date = updates.joined_date
    }

    const { data, error } = await supabase
      .from('students')
      .update(payload)
      .eq('id', id)
      .eq('teacher_id', user.id)
      .select()
      .single()

    if (error) return { error: normalizeSchemaError(error) }
    await fetchStudents()
    return { data }
  }

  const toggleActive = async (id, is_active) => {
    const { error } = await supabase
      .from('students')
      .update({ is_active })
      .eq('id', id)
      .eq('teacher_id', user.id)

    if (error) return { error }
    await fetchStudents()
    return {}
  }

  const deleteStudent = async (id) => {
    const { error } = await supabase
      .from('students')
      .delete()
      .eq('id', id)
      .eq('teacher_id', user.id)

    if (error) return { error }
    await fetchStudents()
    return {}
  }

  return {
    students,
    loading,
    error,
    addStudent,
    updateStudent,
    toggleActive,
    deleteStudent,
    refetch: fetchStudents
  }
}

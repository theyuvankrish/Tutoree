import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { getTodayDateString } from '../utils/dateUtils'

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
    const { data, error } = await supabase
      .from('students')
      .select('*')
      .eq('teacher_id', user.id)
      .order('is_active', { ascending: false })
      .order('name', { ascending: true })

    if (error) {
      setError(error.message)
    } else {
      setStudents(data || [])
      setError(null)
    }
    setLoading(false)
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

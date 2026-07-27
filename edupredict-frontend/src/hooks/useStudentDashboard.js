import React from 'react'
import dashboardService from '../services/dashboardService'

export function useStudentDashboard() {
  const [state, setState] = React.useState({ data: null, loading: true, error: '' })

  const load = React.useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: '' }))
    try {
      const response = await dashboardService.getDashboard('student')
      if (!response?.success || !response?.data) throw new Error(response?.message || 'Student records are unavailable.')
      setState({ data: response.data, loading: false, error: '' })
    } catch (error) {
      const status = error.response?.status
      const message = status === 403
        ? 'You do not have permission to view this student record.'
        : error.response?.data?.error?.message || error.response?.data?.message || error.message || 'The student dashboard API is unavailable.'
      setState({ data: null, loading: false, error: message })
    }
  }, [])

  React.useEffect(() => { load() }, [load])
  return { ...state, retry: load }
}

export default useStudentDashboard

import React from 'react'
import dashboardService from '../services/dashboardService'

export function useTeacherDashboard() {
  const [state, setState] = React.useState({ data: null, loading: true, error: '' })
  const load = React.useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: '' }))
    try {
      const response = await dashboardService.getDashboard('teacher')
      if (!response?.success || !response?.data) throw new Error(response?.message || 'Teacher records are unavailable.')
      setState({ data: response.data, loading: false, error: '' })
    } catch (error) {
      setState({
        data: null,
        loading: false,
        error: error.response?.data?.error?.message || error.response?.data?.message || error.message || 'The teacher dashboard API is unavailable.'
      })
    }
  }, [])
  React.useEffect(() => { load() }, [load])
  return { ...state, retry: load }
}

export default useTeacherDashboard

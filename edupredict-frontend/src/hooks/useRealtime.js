import { useEffect } from 'react'
import { useAuth } from './useAuth'
import { realtimeService } from '../services/realtimeService'

export function useRealtime() {
  const { token } = useAuth()

  useEffect(() => {
    if (token) {
      realtimeService.connect()
    } else {
      realtimeService.disconnect()
    }

    return () => {
      realtimeService.disconnect()
    }
  }, [token])
}
export default useRealtime

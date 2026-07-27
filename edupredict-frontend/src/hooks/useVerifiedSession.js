import React from 'react'
import { useAuthStore } from '../store/authStore'
import { authService } from '../services/authService'


let verificationRequest = null
let verificationToken = null


function ensureVerifiedSession(token) {
  if (!token) return Promise.resolve()
  if (verificationRequest && verificationToken === token) return verificationRequest

  verificationToken = token
  useAuthStore.getState().beginSessionVerification()
  verificationRequest = authService.getCurrentUser()
    .then((response) => {
      if (useAuthStore.getState().token !== token) return
      if (response?.status === 'success' && response.user) {
        useAuthStore.getState().verifySession(response.user)
      } else {
        useAuthStore.getState().logout()
      }
    })
    .catch(() => {
      if (useAuthStore.getState().token === token) {
        useAuthStore.getState().logout()
      }
    })
    .finally(() => {
      if (verificationToken === token) {
        verificationRequest = null
        verificationToken = null
      }
    })
  return verificationRequest
}

export function useVerifiedSession() {
  const user = useAuthStore((state) => state.user)
  const token = useAuthStore((state) => state.token)
  const sessionStatus = useAuthStore((state) => state.sessionStatus)
  React.useEffect(() => {
    if (token && sessionStatus !== 'verified' && sessionStatus !== 'anonymous') {
      void ensureVerifiedSession(token)
    }
  }, [token, sessionStatus])

  return {
    user,
    token,
    sessionStatus,
    isVerified: Boolean(token && user && sessionStatus === 'verified')
  }
}

export default useVerifiedSession

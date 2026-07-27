import { useAuthStore } from '../store/authStore'
import { authService } from '../services/authService'

export function useAuth() {
  const user = useAuthStore((state) => state.user)
  const token = useAuthStore((state) => state.token)
  const impersonatingUser = useAuthStore((state) => state.impersonatingUser)
  const login = useAuthStore((state) => state.login)
  const clearSession = useAuthStore((state) => state.logout)
  const impersonate = useAuthStore((state) => state.impersonate)
  const stopImpersonating = useAuthStore((state) => state.stopImpersonating)

  const logout = () => {
    const sessionToken = token
    clearSession()
    if (!sessionToken) return Promise.resolve()
    return authService.logout(sessionToken).catch(() => {
      // The browser session is already safely cleared if the API is unavailable.
    })
  }

  return {
    user,
    token,
    impersonatingUser,
    login,
    logout,
    impersonate,
    stopImpersonating,
    isAuthenticated: !!token
  }
}
export default useAuth

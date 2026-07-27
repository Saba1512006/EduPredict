import { create } from 'zustand'

const storedToken = localStorage.getItem('edu_token') || null

export const useAuthStore = create((set) => ({
  user: (() => {
    try {
      const stored = localStorage.getItem('edu_user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  })(),
  token: storedToken,
  sessionStatus: storedToken ? 'unverified' : 'anonymous',
  impersonatingUser: (() => {
    try {
      const stored = localStorage.getItem('edu_impersonate');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  })(),

  login: (token, user) => {
    localStorage.setItem('edu_token', token)
    localStorage.setItem('edu_user', JSON.stringify(user))
    localStorage.removeItem('edu_impersonate')
    set({ token, user, impersonatingUser: null, sessionStatus: 'verified' })
  },

  logout: () => {
    localStorage.removeItem('edu_token')
    localStorage.removeItem('edu_user')
    localStorage.removeItem('edu_impersonate')
    set({ token: null, user: null, impersonatingUser: null, sessionStatus: 'anonymous' })
  },

  beginSessionVerification: () => {
    set((state) => state.token && state.sessionStatus === 'unverified'
      ? { sessionStatus: 'checking' }
      : {})
  },

  verifySession: (user) => {
    localStorage.setItem('edu_user', JSON.stringify(user))
    localStorage.removeItem('edu_impersonate')
    set({ user, impersonatingUser: null, sessionStatus: 'verified' })
  },

  setUser: (user) => {
    localStorage.setItem('edu_user', JSON.stringify(user))
    set({ user })
  },

  impersonate: (targetUser, targetRole) => {
    set((state) => {
      if (state.impersonatingUser) return {};
      const originalUser = state.user;
      const impersonated = {
        ...targetUser,
        role: targetRole,
        isImpersonated: true
      };
      localStorage.setItem('edu_impersonate', JSON.stringify(originalUser));
      localStorage.setItem('edu_user', JSON.stringify(impersonated));
      return { impersonatingUser: originalUser, user: impersonated };
    });
  },

  stopImpersonating: () => {
    set((state) => {
      const originalUser = state.impersonatingUser;
      if (!originalUser) return {};
      localStorage.removeItem('edu_impersonate');
      localStorage.setItem('edu_user', JSON.stringify(originalUser));
      return { impersonatingUser: null, user: originalUser };
    });
  }
}))

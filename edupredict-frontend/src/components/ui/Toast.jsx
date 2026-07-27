import toast from 'react-hot-toast'

export const showToast = {
  success: (message) => toast.success(message, {
    style: {
      background: 'var(--bg-surface)',
      color: 'var(--text-primary)',
      border: 'var(--border-width) solid var(--border-color)',
    },
    iconTheme: {
      primary: 'var(--status-low)',
      secondary: '#fff'
    }
  }),
  error: (message) => toast.error(message, {
    style: {
      background: 'var(--bg-surface)',
      color: 'var(--text-primary)',
      border: 'var(--border-width) solid var(--border-color)',
    },
    iconTheme: {
      primary: 'var(--status-high)',
      secondary: '#fff'
    }
  }),
  info: (message) => toast(message, {
    style: {
      background: 'var(--bg-surface)',
      color: 'var(--text-primary)',
      border: 'var(--border-width) solid var(--border-color)',
    }
  })
}

export default showToast

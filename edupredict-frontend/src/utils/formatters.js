import { format, parseISO } from 'date-fns'

export const formatDate = (dateStr, formatStr = 'MMM dd, yyyy HH:mm') => {
  if (!dateStr) return '-'
  try {
    const date = typeof dateStr === 'string' ? parseISO(dateStr) : new Date(dateStr)
    return format(date, formatStr)
  } catch (e) {
    return String(dateStr)
  }
}

export const formatShortDate = (dateStr) => {
  return formatDate(dateStr, 'MMM dd, yyyy')
}

export const formatGPA = (gpa) => {
  const val = parseFloat(gpa)
  return isNaN(val) ? '0.00' : val.toFixed(2)
}

export const formatPercentage = (val) => {
  const num = parseFloat(val)
  return isNaN(num) ? '0%' : `${num.toFixed(1)}%`
}

export const formatNumber = (num) => {
  const val = Number(num)
  return isNaN(val) ? '0' : val.toLocaleString()
}

export const formatBytes = (bytes, decimals = 2) => {
  if (!bytes) return '0 Bytes'
  const k = 1024
  const dm = decimals < 0 ? 0 : decimals
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i]
}

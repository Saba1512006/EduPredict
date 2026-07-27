export const convertToCSV = (data, headers) => {
  if (!data || !data.length) return ''
  const headerKeys = Object.keys(headers)
  const headerLabels = Object.values(headers)
  
  return [
    headerLabels.join(','),
    ...data.map(row => 
      headerKeys.map(key => {
        const cell = row[key] === null || row[key] === undefined ? '' : row[key]
        const escaped = String(cell).replace(/"/g, '""')
        return `"${escaped}"`
      }).join(',')
    )
  ].join('\n')
}

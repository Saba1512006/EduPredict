import { useState } from 'react'

export function useExport() {
  const [exporting, setExporting] = useState(false)

  const exportPdf = async (elementId, filename = 'edu-report.pdf') => {
    setExporting(true)
    try {
      const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf')
      ])
      const element = document.getElementById(elementId)
      if (!element) {
        console.error(`Export failed: element #${elementId} not found`)
        return
      }

      // Hide elements temporarily during canvas capture if needed
      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff'
      })

      const imgData = canvas.toDataURL('image/png')
      const pdf = new jsPDF('p', 'mm', 'a4')
      const pdfWidth = pdf.internal.pageSize.getWidth()
      const pdfHeight = pdf.internal.pageSize.getHeight()
      const imgWidth = pdfWidth
      const imgHeight = (canvas.height * imgWidth) / canvas.width
      
      let heightLeft = imgHeight
      let position = 0

      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight)
      heightLeft -= pdfHeight

      while (heightLeft >= 0) {
        position = heightLeft - imgHeight
        pdf.addPage()
        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight)
        heightLeft -= pdfHeight
      }

      pdf.save(filename)
    } catch (e) {
      console.error('PDF generation failed:', e)
    } finally {
      setExporting(false)
    }
  }

  const exportCsv = (data, headers, filename = 'edu-export.csv') => {
    if (!data || !data.length) return
    
    const headerKeys = Object.keys(headers)
    const headerLabels = Object.values(headers)
    
    const csvContent = [
      headerLabels.join(','),
      ...data.map(row => 
        headerKeys.map(key => {
          const cell = row[key] === null || row[key] === undefined ? '' : row[key]
          const text = String(cell)
          const protectedCell = /^[=+\-@]/.test(text.trimStart()) ? `'${text}` : text
          const escaped = protectedCell.replace(/"/g, '""')
          return `"${escaped}"`
        }).join(',')
      )
    ].join('\n')

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    if (navigator.msSaveBlob) { // IE 10+
      navigator.msSaveBlob(blob, filename)
    } else {
      const url = URL.createObjectURL(blob)
      link.setAttribute('href', url)
      link.setAttribute('download', filename)
      link.style.visibility = 'hidden'
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    }
  }

  return { exportPdf, exportCsv, exporting }
}
export default useExport

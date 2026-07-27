import React from 'react'
import Button from '../ui/Button'
import Dropdown from '../ui/Dropdown'
import { useExport } from '../../hooks/useExport'
import { IconDownload, IconFileText, IconTable } from '@tabler/icons-react'

export function DataExportButton({ data, headers, elementId, filename = 'edu-export' }) {
  const { exportPdf, exportCsv, exporting } = useExport()

  const items = []
  
  if (data && headers) {
    items.push({
      label: 'Export to Spreadsheet (CSV)',
      icon: <IconTable size={16} />,
      onClick: () => exportCsv(data, headers, `${filename}.csv`)
    })
  }

  if (elementId) {
    items.push({
      label: 'Print Document (PDF)',
      icon: <IconFileText size={16} />,
      onClick: () => exportPdf(elementId, `${filename}.pdf`)
    })
  }

  return (
    <Dropdown
      trigger={
        <Button variant="secondary" size="sm" disabled={exporting}>
          <IconDownload size={16} />
          <span>{exporting ? 'Compiling...' : 'Export Data'}</span>
        </Button>
      }
      items={items}
      align="right"
    />
  )
}

export default DataExportButton

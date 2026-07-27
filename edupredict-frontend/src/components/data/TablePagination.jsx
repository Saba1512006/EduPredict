import React from 'react'
import Button from '../ui/Button'
import Select from '../ui/Select'

export function TablePagination({ table }) {
  return (
    <div 
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        fontSize: 'var(--fs-sm)',
        color: 'var(--text-muted)',
        flexWrap: 'wrap',
        gap: '12px',
        padding: '4px 0'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span>Show</span>
        <Select
          value={table.getState().pagination.pageSize}
          onChange={e => table.setPageSize(Number(e.target.value))}
          style={{ width: '70px', height: '28px', padding: '0 4px', fontSize: 'var(--fs-xs)' }}
          options={[
            { value: '5', label: '5' },
            { value: '10', label: '10' },
            { value: '20', label: '20' },
            { value: '50', label: '50' }
          ]}
        />
        <span>records</span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
        <span style={{ marginRight: '8px' }}>
          Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount() || 1}
        </span>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => table.setPageIndex(0)}
          disabled={!table.getCanPreviousPage()}
          style={{ height: '28px', padding: '0 8px' }}
        >
          {'<<'}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => table.previousPage()}
          disabled={!table.getCanPreviousPage()}
          style={{ height: '28px', padding: '0 8px' }}
        >
          {'<'}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => table.nextPage()}
          disabled={!table.getCanNextPage()}
          style={{ height: '28px', padding: '0 8px' }}
        >
          {'>'}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => table.setPageIndex(table.getPageCount() - 1)}
          disabled={!table.getCanNextPage()}
          style={{ height: '28px', padding: '0 8px' }}
        >
          {'>>'}
        </Button>
      </div>
    </div>
  )
}

export default TablePagination

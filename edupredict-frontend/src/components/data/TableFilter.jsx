import React from 'react'
import { IconSearch } from '@tabler/icons-react'
import Input from '../ui/Input'

export function TableFilter({ globalFilter, setGlobalFilter, placeholder }) {
  return (
    <div style={{ position: 'relative', maxWidth: '320px', width: '100%' }}>
      <IconSearch
        size={16}
        style={{
          position: 'absolute',
          left: '12px',
          top: '50%',
          transform: 'translateY(-50%)',
          color: 'var(--text-muted)',
          pointerEvents: 'none'
        }}
      />
      <Input
        placeholder={placeholder}
        value={globalFilter || ''}
        onChange={(e) => setGlobalFilter(e.target.value)}
        style={{ paddingLeft: '36px', height: '34px', fontSize: 'var(--fs-sm)' }}
      />
    </div>
  )
}

export default TableFilter

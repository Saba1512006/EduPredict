import React from 'react'
import Input from '../ui/Input'
import { IconSearch, IconX } from '@tabler/icons-react'

export function SearchInput({ value, onChange, placeholder = 'Search...', onClear }) {
  return (
    <div style={{ position: 'relative', width: '100%' }}>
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
        value={value}
        onChange={onChange}
        style={{ paddingLeft: '36px', paddingRight: onClear && value ? '32px' : '12px' }}
      />
      {onClear && value && (
        <button
          onClick={onClear}
          style={{
            position: 'absolute',
            right: '10px',
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            background: 'none',
            border: 'none',
            padding: 0,
            display: 'flex',
            alignItems: 'center'
          }}
        >
          <IconX size={14} />
        </button>
      )}
    </div>
  )
}

export default SearchInput

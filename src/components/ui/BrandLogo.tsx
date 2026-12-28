import { useState } from 'react'

interface BrandLogoProps {
  compact?: boolean
  className?: string
}

export function BrandLogo({ compact = false, className = '' }: BrandLogoProps) {
  const [imgError, setImgError] = useState(false)

  if (imgError) {
    return (
      <div
        className={`flex items-center justify-center rounded-lg bg-forest-700 font-display font-bold text-warm-50 ${
          compact ? 'h-9 w-9 text-xs' : 'h-9 w-9 text-sm'
        } ${className}`}
        aria-label="LEO WorkNest logo"
      >
        WN
      </div>
    )
  }

  return (
    <img
      src="/logo.png"
      alt="Legendary One"
      onError={() => setImgError(true)}
      className={`h-9 w-9 shrink-0 rounded-lg bg-white object-contain p-0.5 ring-1 ring-border ${className}`}
    />
  )
}

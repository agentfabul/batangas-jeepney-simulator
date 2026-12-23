import type { ButtonHTMLAttributes } from 'react'

export function Button({ primary, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean }) {
  const look = primary ? 'bg-sun text-ink hover:bg-paper' : 'bg-paper/12 text-paper hover:bg-paper hover:text-ink'
  return <button type="button" className={`cursor-pointer rounded px-5 py-2.5 text-xl font-bold transition-colors ${look} ${className}`} {...props} />
}

import type { ReactNode } from 'react'
import { Button } from './Button.tsx'

export function Page({ title, onBack, side, children }: { title: string; onBack: () => void; side?: boolean; children: ReactNode }) {
  return (
    <div className={`absolute inset-y-0 left-0 w-full overflow-y-auto bg-ink/90 p-6 short:p-3 ${side ? 'landscape:max-w-[58%]' : ''}`}>
      <div className={`mx-auto pb-8 ${side ? 'max-w-2xl' : 'max-w-4xl'}`}>
        <header className="flex items-center justify-between gap-4">
          <h1 className="font-sign text-3xl text-sun short:text-xl">{title}</h1>
          <Button onClick={onBack}>Back</Button>
        </header>
        <div className="stripes my-4 h-2 short:my-2" />
        {children}
      </div>
    </div>
  )
}

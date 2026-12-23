import { Button } from '../components/Button.tsx'

export function Message({ title, text, action, onAction }: { title: string; text?: string; action?: string; onAction?: () => void }) {
  return (
    <div role="status" className="absolute inset-0 grid place-items-center bg-ink">
      <div className="text-center">
        <div className="stripes mx-auto mb-6 h-3 w-64" />
        <h1 className="font-sign text-4xl text-sun">{title}</h1>
        {text && <p className="mt-3 text-xl">{text}</p>}
        {action && <Button primary className="mt-6" onClick={onAction}>{action}</Button>}
      </div>
    </div>
  )
}

import { Repeat, Layers, CalendarDays } from 'lucide-react'

export type Schedule = 'once' | 'monthly' | 'installments'

const options = [
  { id: 'once', label: 'Único', Icon: CalendarDays },
  { id: 'monthly', label: 'Mensal', Icon: Repeat },
  { id: 'installments', label: 'Parcelado', Icon: Layers },
] as const

export function SchedulePicker({ value, onChange, expense = false }: {
  value: Schedule
  onChange: (value: Schedule) => void
  expense?: boolean
}) {
  return <fieldset className="col-span-full min-w-0 space-y-2">
    <legend className="text-sm font-medium text-gray-700">Tipo de lançamento</legend>
    <div className="flex flex-wrap gap-2">
      {options.filter(o => expense || o.id !== 'installments').map(({ id, label, Icon }) =>
        <label key={id} className="cursor-pointer flex-1 sm:flex-none">
          <input type="radio" name="schedule" className="peer sr-only" checked={value === id}
            onChange={() => onChange(id)} />
          <span className="flex items-center justify-center gap-1.5 rounded-lg border px-2 sm:px-4 py-3 text-sm font-medium text-gray-600 peer-checked:border-primary-600 peer-checked:bg-primary-50 peer-checked:text-primary-700 peer-focus-visible:ring-2">
            <Icon size={16} aria-hidden />{label}
          </span>
        </label>)}
    </div>
    {value === 'monthly' && <p className="text-sm text-gray-600">Repete todo mês a partir da data informada. Em meses mais curtos, usamos o último dia disponível.</p>}
  </fieldset>
}

export function ScheduleBadge({ entry }: { entry: {
  isRecurring?: boolean
  startDate?: string
  installmentNumber?: number
  installmentCount?: number
} }) {
  if (entry.isRecurring) return <span className="inline-flex items-center gap-1 rounded-md bg-primary-50 text-primary-700 text-xs font-medium px-2 py-1 ml-2">
    <Repeat size={13} aria-hidden /> Mensal{entry.startDate && ' desde ' + entry.startDate.slice(0, 10).split('-').reverse().join('/')}
  </span>
  if (entry.installmentCount && entry.installmentCount > 1) return <span className="inline-block rounded-md bg-amber-50 text-amber-800 text-xs font-medium px-2 py-1 ml-2">
    {entry.installmentNumber ? 'Parcela ' + entry.installmentNumber + '/' + entry.installmentCount : entry.installmentCount + ' parcelas'}
  </span>
  return null
}

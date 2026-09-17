import { useId } from 'react'
import { FIELD, LABEL } from '../styles.js'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Read once at load: calling Date in render would make rendering impure.
const THIS_YEAR = new Date().getFullYear()
const YEARS = Array.from({ length: 46 }, (_, index) => String(THIS_YEAR + 6 - index))

const partsOf = (value) => {
    const [year = '', month = ''] = typeof value === 'string' && value ? value.split('-') : []
    return { year, month }
}

const valueOf = (year, month) => (year ? (month ? `${year}-${month}` : year) : '')

/** Year first, then an optional month: stored as "YYYY" or "YYYY-MM". */
function DateSelect({ legend, value, onChange, disabled }) {
    const id = useId()
    const { year, month } = partsOf(value)
    const years = year && !YEARS.includes(year) ? [year, ...YEARS] : YEARS

    return (
        <div className='flex min-w-0 flex-col gap-1.5'>
            <span id={`${id}-legend`} className={LABEL}>{legend}</span>
            <div role='group' aria-labelledby={`${id}-legend`} className='grid grid-cols-2 gap-2'>
                <select
                    aria-label={`${legend} year`}
                    value={year}
                    disabled={disabled}
                    onChange={(event) => onChange(valueOf(event.target.value, event.target.value ? month : ''))}
                    className={FIELD}
                >
                    <option value=''>Year</option>
                    {years.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
                <select
                    aria-label={`${legend} month (optional)`}
                    value={month}
                    disabled={disabled || !year}
                    onChange={(event) => onChange(valueOf(year, event.target.value))}
                    className={FIELD}
                >
                    <option value=''>Month</option>
                    {MONTHS.map((name, index) => (
                        <option key={name} value={String(index + 1).padStart(2, '0')}>{name}</option>
                    ))}
                </select>
            </div>
        </div>
    )
}

export default DateSelect

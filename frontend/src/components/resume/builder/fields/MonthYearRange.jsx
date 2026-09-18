import { HINT, LABEL } from '../styles.js'
import DateSelect from './DateSelect.jsx'

/**
 * Start and end dates with a "present" checkbox. Education keeps its end date
 * while current, printed as the expected year. Picking a date replaces any
 * legacy free-text date.
 */
function MonthYearRange({ start, end, current, dateText, onChange, currentLabel = 'I currently work here', expectedEnd = false }) {
    const change = (fields) => onChange({ ...fields, dateText: '' })

    return (
        <fieldset className='flex min-w-0 flex-col gap-2'>
            <legend className={`${LABEL} mb-1.5`}>Dates</legend>

            {dateText && !start && !end && !current ? (
                <p className={HINT}>Dates were saved as “{dateText}”, which prints as typed. Pick them below to format them consistently.</p>
            ) : null}

            <div className='grid gap-3 sm:grid-cols-2'>
                <DateSelect legend='Start' value={start} onChange={(value) => change({ start: value })} />
                <DateSelect
                    legend={current && expectedEnd ? 'Expected end' : 'End'}
                    value={end}
                    disabled={current && !expectedEnd}
                    onChange={(value) => change({ end: value })}
                />
            </div>

            <label className='inline-flex min-h-11 cursor-pointer items-center gap-[var(--space-2)] text-[14px] text-[var(--text-70)] sm:min-h-8'>
                <input
                    type='checkbox'
                    checked={current}
                    onChange={(event) => change({ current: event.target.checked })}
                    className='h-4 w-4 accent-[var(--color-accent)]'
                />
                {currentLabel}
            </label>
        </fieldset>
    )
}

export default MonthYearRange

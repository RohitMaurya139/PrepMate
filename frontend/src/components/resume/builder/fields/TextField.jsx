import { useId } from 'react'
import { FIELD, FIELD_ISSUE, HINT, ISSUE, LABEL } from '../styles.js'

/** A labelled text input with an optional hint and a non-blocking issue message. */
function TextField({
    label,
    value,
    onChange,
    onBlur,
    hint,
    issue,
    type = 'text',
    placeholder,
    autoComplete,
    inputMode,
    list,
    maxLength,
    className = '',
}) {
    const id = useId()
    const hintId = hint ? `${id}-hint` : undefined
    const issueId = issue ? `${id}-issue` : undefined
    const describedBy = [hintId, issueId].filter(Boolean).join(' ') || undefined

    return (
        <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
            <label htmlFor={id} className={LABEL}>{label}</label>
            <input
                id={id}
                type={type}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                onBlur={onBlur}
                placeholder={placeholder}
                autoComplete={autoComplete}
                inputMode={inputMode}
                list={list}
                maxLength={maxLength}
                aria-invalid={issue ? true : undefined}
                aria-describedby={describedBy}
                className={`${FIELD} ${issue ? FIELD_ISSUE : ''}`}
            />
            {hint ? <p id={hintId} className={HINT}>{hint}</p> : null}
            {issue ? <p id={issueId} className={ISSUE}>{issue}</p> : null}
        </div>
    )
}

export default TextField

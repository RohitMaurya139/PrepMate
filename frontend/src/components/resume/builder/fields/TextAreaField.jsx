import { useId } from 'react'
import { FIELD, HINT, LABEL } from '../styles.js'

/** A labelled, vertically resizable textarea; `children` render below it (for example AI help). */
function TextAreaField({ label, value, onChange, hint, placeholder, rows = 4, maxLength, children }) {
    const id = useId()
    const hintId = hint ? `${id}-hint` : undefined

    return (
        <div className='flex min-w-0 flex-col gap-1.5'>
            <label htmlFor={id} className={LABEL}>{label}</label>
            <textarea
                id={id}
                value={value}
                rows={rows}
                maxLength={maxLength}
                placeholder={placeholder}
                aria-describedby={hintId}
                onChange={(event) => onChange(event.target.value)}
                className={`${FIELD} resize-y leading-6`}
            />
            {hint ? <p id={hintId} className={HINT}>{hint}</p> : null}
            {children}
        </div>
    )
}

export default TextAreaField

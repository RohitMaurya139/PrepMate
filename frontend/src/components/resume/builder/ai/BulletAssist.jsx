import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle } from 'lucide-react'
import { costLabel } from '../../../../hooks/usePricing'
import { lintBullet } from '../../model/lint.js'
import { refKey } from '../../model/paths.js'
import { GHOST_BUTTON, PRIMARY_BUTTON } from '../styles.js'
import SuggestionOptions from './SuggestionOptions.jsx'
import { ALERT, LINK } from '../styles.js'

/** Matches the resume service: a rewrite needs a few words to work from. */
const MIN_CHARS = 10

const MODES = [
    ['improve', 'Improve'],
    ['shorten', 'Shorten'],
    ['impact', 'Add impact'],
]

const MODE_BUTTON = `${GHOST_BUTTON} !border-[var(--color-divider)] !px-[var(--space-2)] !text-[12px]`

/**
 * Under one bullet: its most important writing check, and AI rewrites in
 * three modes. Suggestions live in the builder (useAiAssist), so a paid
 * rewrite survives moving between sections.
 */
function BulletAssist({ assist, target, index, text, targetRole, context, cost, onApply }) {
    const [choosing, setChoosing] = useState(false)
    const focusTarget = useRef(null)

    const key = refKey(target)
    const { busy, suggestion, error } = assist.stateOf(key)
    const finding = lintBullet(text).find((item) => item.severity !== 'info')
    const ready = text.trim().length >= MIN_CHARS

    // Opening the modes focuses the first one; closing them returns focus to "Rewrite".
    const bindFocus = (name) => (node) => {
        if (node && focusTarget.current === name) {
            focusTarget.current = null
            node.focus()
        }
    }

    const open = () => {
        focusTarget.current = 'modes'
        setChoosing(true)
    }

    const cancel = () => {
        focusTarget.current = 'toggle'
        setChoosing(false)
    }

    const run = (mode) => {
        setChoosing(false)
        assist.run(key, { mode, text, targetRole, context }, { kind: 'bullet' })
    }

    if (!finding && !ready && !suggestion && !error && !busy) return null

    return (
        <div className='ml-[18px] flex flex-col gap-[var(--space-2)]'>
            <div className='flex flex-wrap items-center justify-between gap-x-[var(--space-2)] gap-y-[4px]'>
                {finding ? (
                    <p className='m-0 flex min-w-0 items-start gap-[6px] text-[11px] leading-[1.5] text-[var(--color-accent-800)]'>
                        <AlertCircle size={14} strokeWidth={1.6} aria-hidden='true' className='mt-[1px] shrink-0' />
                        {finding.message}
                    </p>
                ) : <span />}

                {ready && !choosing && (
                    <button ref={bindFocus('toggle')} type='button' onClick={open} disabled={busy}
                        className={`${finding ? PRIMARY_BUTTON : GHOST_BUTTON} !min-h-[28px] !py-[2px] !text-[11px] max-sm:!min-h-11`}>
                        {busy ? 'Rewriting…' : 'Rewrite'}
                        <span className='sr-only'> bullet {index + 1} with AI</span>
                    </button>
                )}
            </div>

            {choosing && (
                <div role='group' aria-label={`Rewrite bullet ${index + 1}`} className='flex flex-wrap items-center gap-[var(--space-2)]'>
                    {MODES.map(([mode, label], position) => (
                        <button key={mode} ref={position === 0 ? bindFocus('modes') : undefined} type='button'
                            onClick={() => run(mode)} className={MODE_BUTTON}>
                            {label}{costLabel(cost)}
                        </button>
                    ))}
                    <button type='button' onClick={cancel}
                        className={`${GHOST_BUTTON} !text-[12px] !text-[var(--text-60)]`}>
                        Cancel
                    </button>
                </div>
            )}

            {error && (
                <p role='alert' className={ALERT}>
                    {error.message}
                    {error.needsCoins && <> <Link to='/billing' className={LINK}>Buy coins</Link></>}
                </p>
            )}

            {suggestion && (
                <SuggestionOptions
                    title='AI rewrites'
                    options={suggestion.options}
                    tips={suggestion.tips}
                    onUse={(option) => {
                        onApply(option)
                        assist.dismiss(key)
                    }}
                    onDiscard={() => assist.dismiss(key)}
                />
            )}
        </div>
    )
}

export default BulletAssist

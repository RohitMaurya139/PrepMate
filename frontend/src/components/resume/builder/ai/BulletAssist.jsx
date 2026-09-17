import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiAlertCircle, FiAlertTriangle, FiZap } from 'react-icons/fi'
import { costLabel } from '../../../../hooks/usePricing'
import { lintBullet } from '../../model/lint.js'
import { refKey } from '../../model/paths.js'
import SuggestionOptions from './SuggestionOptions.jsx'

/** Matches the resume service: a rewrite needs a few words to work from. */
const MIN_CHARS = 10

const MODES = [
    ['improve', 'Improve'],
    ['shorten', 'Shorten'],
    ['impact', 'Add impact'],
]

const MODE_BUTTON =
    'inline-flex min-h-11 items-center rounded-lg border border-violet-300 bg-violet-50 px-2.5 text-xs font-semibold text-violet-800 transition hover:bg-violet-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 sm:min-h-8'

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
        <div className='ml-4 flex flex-col gap-2'>
            <div className='flex flex-wrap items-center justify-between gap-x-3 gap-y-1'>
                {finding ? (
                    <p className={`flex min-w-0 items-start gap-1.5 text-xs leading-5 ${finding.severity === 'error' ? 'text-red-700' : 'text-amber-800'}`}>
                        {finding.severity === 'error'
                            ? <FiAlertCircle aria-hidden='true' className='mt-0.5 shrink-0' />
                            : <FiAlertTriangle aria-hidden='true' className='mt-0.5 shrink-0' />}
                        {finding.message}
                    </p>
                ) : <span />}

                {ready && !choosing && (
                    <button ref={bindFocus('toggle')} type='button' onClick={open} disabled={busy}
                        className='inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-violet-700 transition hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 disabled:cursor-wait disabled:opacity-60 sm:min-h-8'>
                        <FiZap aria-hidden='true' />
                        {busy ? 'Rewriting…' : 'Rewrite'}
                        <span className='sr-only'> bullet {index + 1} with AI</span>
                    </button>
                )}
            </div>

            {choosing && (
                <div role='group' aria-label={`Rewrite bullet ${index + 1}`} className='flex flex-wrap items-center gap-2'>
                    {MODES.map(([mode, label], position) => (
                        <button key={mode} ref={position === 0 ? bindFocus('modes') : undefined} type='button'
                            onClick={() => run(mode)} className={MODE_BUTTON}>
                            {label}{costLabel(cost)}
                        </button>
                    ))}
                    <button type='button' onClick={cancel}
                        className='min-h-11 rounded-lg px-2.5 text-xs text-black/60 transition hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/25 sm:min-h-8'>
                        Cancel
                    </button>
                </div>
            )}

            {error && (
                <p role='alert' className='rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700'>
                    {error.message}
                    {error.needsCoins && <> <Link to='/billing' className='font-semibold underline'>Buy coins</Link></>}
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

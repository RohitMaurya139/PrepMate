import { Link } from 'react-router-dom'
import { FiZap } from 'react-icons/fi'
import { costLabel } from '../../../../hooks/usePricing'
import SuggestionOptions from './SuggestionOptions.jsx'

/** Matches the resume service: rewriting needs real text to work from. */
const MIN_ASSIST_CHARS = 20

/**
 * Ask the AI for better versions of a section. The alternatives are shown
 * next to the original, and one only replaces it when the user chooses "Use this".
 * Its state lives in the builder (useAiAssist), so a paid suggestion that
 * arrives after the user has moved to another section is still there on return.
 */
function AiAssist({ assist, assistKey, section, text, context, targetRole, cost, onApply }) {
    const { busy, suggestion, error } = assist.stateOf(assistKey)

    const hasContext = Object.values(context).some((value) => typeof value === 'string' && value.trim())
    const ready = text.trim().length >= MIN_ASSIST_CHARS || (section === 'summary' && hasContext)
    const verb = section === 'summary' && !text.trim() ? 'Write with AI' : 'Improve with AI'

    return (
        <div className='flex flex-col gap-2'>
            <div className='flex flex-wrap items-center gap-2'>
                <button
                    type='button'
                    onClick={() => assist.run(assistKey, { section, text, targetRole, context })}
                    disabled={!ready || busy}
                    className='inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-violet-300 bg-violet-50 px-3 text-sm font-semibold text-violet-800 transition hover:bg-violet-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-9'
                >
                    <FiZap size={13} aria-hidden='true' />
                    {busy ? 'Thinking…' : `${verb}${costLabel(cost)}`}
                </button>
                {!ready && (
                    <span className='text-xs text-black/50'>
                        {section === 'summary' ? 'Add your skills or experience first.' : 'Write a sentence or two first.'}
                    </span>
                )}
            </div>

            {error && (
                <p role='alert' className='rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700'>
                    {error.message}
                    {error.needsCoins && <> <Link to='/billing' className='font-semibold underline'>Buy coins</Link></>}
                </p>
            )}

            {suggestion && (
                <SuggestionOptions
                    options={suggestion.options}
                    tips={suggestion.tips}
                    onUse={(option) => {
                        onApply(option)
                        assist.dismiss(assistKey)
                    }}
                    onDiscard={() => assist.dismiss(assistKey)}
                />
            )}
        </div>
    )
}

export default AiAssist

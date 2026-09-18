import { Link } from 'react-router-dom'
import { costLabel } from '../../../../hooks/usePricing'
import { BUTTON } from '../styles.js'
import SuggestionOptions from './SuggestionOptions.jsx'
import { ALERT, LINK } from '../styles.js'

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
        <div className='flex flex-col gap-[var(--space-2)]'>
            <div className='flex flex-wrap items-center gap-[var(--space-2)]'>
                <button
                    type='button'
                    onClick={() => assist.run(assistKey, { section, text, targetRole, context })}
                    disabled={!ready || busy}
                    className={BUTTON}
                >
                    {busy ? 'Thinking…' : `${verb}${costLabel(cost)}`}
                </button>
                {!ready && (
                    <span className='text-[12px] text-[var(--text-55)]'>
                        {section === 'summary' ? 'Add your skills or experience first.' : 'Write a sentence or two first.'}
                    </span>
                )}
            </div>

            {error && (
                <p role='alert' className={ALERT}>
                    {error.message}
                    {error.needsCoins && <> <Link to='/billing' className={LINK}>Buy coins</Link></>}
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

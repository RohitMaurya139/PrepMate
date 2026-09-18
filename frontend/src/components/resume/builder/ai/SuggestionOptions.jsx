import { GHOST_BUTTON, PRIMARY_BUTTON } from '../styles.js'

/** An [X] the user must fill, marked with a dashed accent rule so it can't be missed. */
function WithPlaceholders({ text }) {
    return text.split(/(\[X\])/i).map((part, index) =>
        /^\[X\]$/i.test(part) ? (
            <span key={index} className='border-b border-dashed border-[var(--color-accent-600)]'>{part}</span>
        ) : (
            part
        )
    )
}

/**
 * The AI's alternatives, each with its own "Use this". Nothing changes until
 * the user picks one, and every choice can be undone.
 *
 * An accent-400 panel on a 6% accent tint, as the design's "Suggested" block;
 * it was violet on white.
 */
function SuggestionOptions({ options, tips = [], onUse, onDiscard, title = 'AI suggestions' }) {
    const placeholders = options.some((option) => option.includes('[X]'))

    return (
        <div className='rounded-[4px] border border-[var(--color-accent-400)] bg-[color-mix(in_srgb,var(--color-accent)_6%,transparent)] p-[var(--space-3)]' aria-live='polite'>
            <p className='m-0 text-[10px] uppercase tracking-[0.1em] text-[var(--color-accent-800)]'>{title}</p>

            <ol className='m-0 mt-[var(--space-2)] flex list-none flex-col gap-[var(--space-2)] p-0'>
                {options.map((option, index) => (
                    <li key={`${index}:${option}`}
                        className='flex flex-col gap-[var(--space-2)] border-t border-[color-mix(in_srgb,var(--color-accent)_30%,transparent)] pt-[var(--space-2)] first:border-t-0 first:pt-0 sm:flex-row sm:items-start sm:justify-between'>
                        <p className='m-0 min-w-0 whitespace-pre-line text-[14px] leading-[1.7]'><WithPlaceholders text={option} /></p>
                        <button type='button' onClick={() => onUse(option)} aria-label={`Use this, option ${index + 1}`}
                            className={`${PRIMARY_BUTTON} shrink-0 !text-[12px]`}>
                            Use this
                        </button>
                    </li>
                ))}
            </ol>

            {placeholders && (
                <p className='m-0 mt-[var(--space-2)] text-[12px] leading-[1.6] text-[var(--text-65)]'>
                    [X] marks where a real number belongs: the rewrite will not invent one. Replace it with yours, or remove it, before you download.
                </p>
            )}

            {tips.length > 0 && (
                <ul className='m-0 mt-[var(--space-2)] list-disc space-y-[2px] pl-[var(--space-4)] text-[12px] text-[var(--text-60)]'>
                    {tips.map((tip, index) => <li key={`${index}:${tip}`}>{tip}</li>)}
                </ul>
            )}

            <button type='button' onClick={onDiscard} className={`${GHOST_BUTTON} mt-[var(--space-2)] !text-[12px]`}>
                Discard
            </button>
        </div>
    )
}

export default SuggestionOptions

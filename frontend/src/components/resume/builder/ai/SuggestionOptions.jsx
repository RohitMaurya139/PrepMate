/**
 * The AI's alternatives, each with its own "Use this". Nothing changes until
 * the user picks one, and every choice can be undone.
 */
function SuggestionOptions({ options, tips = [], onUse, onDiscard, title = 'AI suggestions' }) {
    const placeholders = options.some((option) => option.includes('[X]'))

    return (
        <div className='rounded-lg border border-violet-200 bg-white p-3' aria-live='polite'>
            <p className='text-xs font-semibold uppercase tracking-wider text-violet-700'>{title}</p>

            <ol className='mt-2 flex flex-col gap-2'>
                {options.map((option, index) => (
                    <li key={`${index}:${option}`}
                        className='flex flex-col gap-2 rounded-md border border-black/8 bg-[#FAFAFA] p-2.5 sm:flex-row sm:items-start sm:justify-between'>
                        <p className='min-w-0 whitespace-pre-line text-sm leading-6 text-[#0A0A0A]'>{option}</p>
                        <button type='button' onClick={() => onUse(option)} aria-label={`Use this, option ${index + 1}`}
                            className='min-h-11 shrink-0 rounded-lg bg-black px-3 text-sm font-semibold text-white transition hover:bg-[#1f1f1f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/40 focus-visible:ring-offset-2 sm:min-h-8'>
                            Use this
                        </button>
                    </li>
                ))}
            </ol>

            {placeholders && (
                <p className='mt-2 text-xs leading-5 text-amber-800'>
                    [X] marks where a real number belongs. Replace it with yours, or remove it, before you download.
                </p>
            )}

            {tips.length > 0 && (
                <ul className='mt-2 list-disc space-y-0.5 pl-4 text-xs text-black/55'>
                    {tips.map((tip, index) => <li key={`${index}:${tip}`}>{tip}</li>)}
                </ul>
            )}

            <button type='button' onClick={onDiscard}
                className='mt-3 min-h-11 rounded-lg border border-black/15 px-3 text-sm text-black/65 transition hover:border-black/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/25 sm:min-h-8'>
                Discard
            </button>
        </div>
    )
}

export default SuggestionOptions

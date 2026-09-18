/** A short explanation shown where a section has no entries yet. */
function EmptyState({ title, children }) {
    return (
        <div className='rounded-[4px] border border-dashed border-[color-mix(in_srgb,var(--color-text)_25%,transparent)] px-[var(--space-4)] py-[var(--space-5)] text-center'>
            <p className='m-0 font-display text-[15px] font-semibold'>{title}</p>
            <p className='m-0 mx-auto mt-[4px] max-w-sm text-[13px] leading-[1.7] text-[var(--text-60)]'>{children}</p>
        </div>
    )
}

export default EmptyState

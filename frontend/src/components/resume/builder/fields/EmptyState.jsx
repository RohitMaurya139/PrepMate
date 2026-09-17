/** A short explanation shown where a section has no entries yet. */
function EmptyState({ title, children }) {
    return (
        <div className='rounded-xl border border-dashed border-black/15 bg-[#FAFAFA] px-4 py-6 text-center'>
            <p className='text-sm font-semibold text-[#0A0A0A]'>{title}</p>
            <p className='mx-auto mt-1 max-w-sm text-sm leading-6 text-black/55'>{children}</p>
        </div>
    )
}

export default EmptyState

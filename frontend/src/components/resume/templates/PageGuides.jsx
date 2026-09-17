/**
 * Dashed lines where the printed pages break, drawn over the preview.
 * Offsets are in unscaled sheet pixels; the guides sit inside the scaled box.
 */
function PageGuides({ offsets }) {
    return offsets.map((top, index) => (
        <div
            key={top}
            aria-hidden='true'
            className='pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-amber-500/70'
            style={{ top }}
        >
            <span className='absolute right-2 top-1 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700'>
                Page {index + 2}
            </span>
        </div>
    ))
}

export default PageGuides

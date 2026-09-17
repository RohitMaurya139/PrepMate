import { PANEL, PANEL_HEADER, PANEL_META, PANEL_TITLE } from './ui'

/** The seven marking-scheme categories as labelled meters. */
function CategoryMarks({ categories, score }) {
    return (
        <section aria-labelledby="marks-heading" className={PANEL}>
            <div className={PANEL_HEADER}>
                <h3 id="marks-heading" className={PANEL_TITLE}>Marks by category</h3>
                <span className={PANEL_META}>{score} of 100</span>
            </div>

            <ul className='mt-4 space-y-3.5'>
                {categories.map((category) => {
                    const percent = category.max ? Math.round((category.marks / category.max) * 100) : 0

                    return (
                        <li key={category.id}>
                            <div className='flex items-baseline justify-between gap-3 text-sm'>
                                <span className='text-black/75'>{category.label}</span>
                                <span className='font-semibold tabular-nums text-[#0A0A0A]'>
                                    {category.marks}<span className='font-normal text-black/60'>/{category.max}</span>
                                </span>
                            </div>
                            <div
                                role="progressbar"
                                aria-label={`${category.label}: ${category.marks} of ${category.max} marks`}
                                aria-valuemin={0}
                                aria-valuemax={category.max}
                                aria-valuenow={category.marks}
                                className='mt-1.5 h-2 overflow-hidden rounded-full bg-violet-100'>
                                <div className='h-full rounded-r-full bg-violet-600' style={{ width: `${percent}%` }} />
                            </div>
                        </li>
                    )
                })}
            </ul>
        </section>
    )
}

export default CategoryMarks

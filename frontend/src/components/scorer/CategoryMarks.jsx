import { PANEL, PANEL_HEADER, PANEL_META, PANEL_TITLE } from './ui'

/**
 * The seven marking-scheme categories as 3px meters: a divider track and an
 * accent fill. They were violet bars on a violet track.
 */
function CategoryMarks({ categories, score }) {
    return (
        <section aria-labelledby="marks-heading" className={PANEL}>
            <div className={PANEL_HEADER}>
                <h3 id="marks-heading" className={PANEL_TITLE}>Marks by category</h3>
                <span className={PANEL_META}>{score} of 100</span>
            </div>

            <ul className='m-0 flex list-none flex-col gap-[11px] p-0'>
                {categories.map((category) => {
                    const percent = category.max ? Math.round((category.marks / category.max) * 100) : 0

                    return (
                        <li key={category.id}>
                            <div className='flex items-baseline justify-between gap-[var(--space-2)] text-[13px]'>
                                <span>{category.label}</span>
                                <span className='tnum'>
                                    {category.marks}
                                    <span className='text-[var(--text-50)]'>/{category.max}</span>
                                </span>
                            </div>
                            <div
                                role="progressbar"
                                aria-label={`${category.label}: ${category.marks} of ${category.max} marks`}
                                aria-valuemin={0}
                                aria-valuemax={category.max}
                                aria-valuenow={category.marks}
                                className='mt-[5px] h-[3px] bg-[var(--color-divider)]'
                            >
                                <div className='h-[3px] bg-[var(--color-accent)]' style={{ width: `${percent}%` }} />
                            </div>
                        </li>
                    )
                })}
            </ul>
        </section>
    )
}

export default CategoryMarks

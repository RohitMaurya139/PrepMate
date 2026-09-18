import SectionHeading from '../SectionHeading'

const SUBHEADING = 'm-0 mb-[var(--space-2)] text-[11px] uppercase tracking-[0.08em] text-[var(--text-60)]'

/**
 * Skills judged against the target role. Found skills are accent tags,
 * expected-but-missing ones are outlined — no green ticks against grey.
 */
function RoleSkills({ skills, targetRole }) {
    const found = skills?.found ?? []
    const missing = skills?.missing ?? []

    if (!found.length && !missing.length) return null

    return (
        <section aria-labelledby="skills-heading" className='mt-[var(--space-8)]'>
            <SectionHeading
                id="skills-heading"
                size="lg"
                title={`Skills for ${targetRole || "your target role"}`}
                aside={<span className='tnum'>{found.length} found · {missing.length} missing</span>}
            />

            <div className='grid gap-[var(--space-4)] [grid-template-columns:repeat(auto-fit,minmax(240px,1fr))]'>
                {found.length > 0 && (
                    <div className='rounded-[4px] border border-[var(--color-divider)] p-[var(--space-4)]'>
                        <h3 className={SUBHEADING}>Found in your resume</h3>
                        <ul className='m-0 flex list-none flex-wrap gap-[6px] p-0'>
                            {found.map((skill) => (
                                <li key={skill} className='rounded-[3px] bg-[var(--color-accent-100)] px-[10px] py-[3px] text-[11px] tracking-[0.02em] text-[var(--color-accent-800)]'>
                                    {skill}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                {missing.length > 0 && (
                    <div className='rounded-[4px] border border-[var(--color-divider)] p-[var(--space-4)]'>
                        <h3 className={SUBHEADING}>Often expected, not found</h3>
                        <ul className='m-0 flex list-none flex-wrap gap-[6px] p-0'>
                            {missing.map((skill) => (
                                <li key={skill} className='rounded-[3px] border border-[var(--color-accent)] px-[10px] py-[3px] text-[11px] tracking-[0.02em] text-[var(--color-accent-700)]'>
                                    {skill}
                                </li>
                            ))}
                        </ul>
                        <p className='m-0 mt-[var(--space-3)] text-[12px] leading-[1.6] text-[var(--text-60)]'>
                            Add a skill only when a project shows you have used it.
                        </p>
                    </div>
                )}
            </div>
        </section>
    )
}

export default RoleSkills

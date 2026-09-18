import { Link } from 'react-router-dom'
import { profileRows } from './reportView'
import SectionHeading from '../SectionHeading'

/** What the scorer extracted, so a misread resume is noticed instead of silently scored. */
function ParsedProfile({ profile }) {
    const rows = profileRows(profile)

    if (!rows.length) return null

    return (
        <section aria-labelledby="parsed-heading" className='mt-[var(--space-8)]'>
            <SectionHeading
                id="parsed-heading"
                size="lg"
                title="What the ATS read"
                aside={
                    <Link to="/resume" className='text-[var(--color-accent-700)] no-underline hover:underline'>
                        Something wrong? Fix it in the builder
                    </Link>
                }
            />

            <dl className='m-0 grid grid-cols-1 text-[14px] sm:grid-cols-[9rem_minmax(0,1fr)]'>
                {rows.map((row) => (
                    <div key={row.label} className='contents'>
                        <dt className='border-t border-[var(--color-divider)] pt-[var(--space-2)] text-[13px] text-[var(--text-60)] sm:pb-[var(--space-2)]'>
                            {row.label}
                        </dt>
                        <dd className='m-0 pb-[var(--space-2)] [overflow-wrap:anywhere] sm:border-t sm:border-[var(--color-divider)] sm:pt-[var(--space-2)]'>
                            {row.values.length
                                ? row.values.map((value) => <p key={value} className='m-0'>{value}</p>)
                                : <span className='text-[var(--color-accent-800)]'>Not found</span>}
                        </dd>
                    </div>
                ))}
            </dl>
        </section>
    )
}

export default ParsedProfile

import { Link } from 'react-router-dom'
import { profileRows } from './reportView'
import { PANEL, PANEL_HEADER, PANEL_TITLE } from './ui'

/** What the scorer extracted, so a misread resume is noticed instead of silently scored. */
function ParsedProfile({ profile }) {
    const rows = profileRows(profile)

    if (!rows.length) return null

    return (
        <section aria-labelledby="parsed-heading" className={PANEL}>
            <div className={PANEL_HEADER}>
                <h3 id="parsed-heading" className={PANEL_TITLE}>What the ATS read from your PDF</h3>
                <Link to="/resume" className='text-xs font-semibold text-violet-700 underline-offset-2 hover:underline'>
                    Something wrong? Fix it in the builder
                </Link>
            </div>

            <dl className='mt-3 grid grid-cols-1 text-sm sm:grid-cols-[9rem_minmax(0,1fr)]'>
                {rows.map((row) => (
                    <div key={row.label} className='contents'>
                        <dt className='border-t border-black/10 pt-2.5 text-black/60 sm:pb-2.5'>{row.label}</dt>
                        <dd className='pb-2.5 text-[#0A0A0A] [overflow-wrap:anywhere] sm:border-t sm:border-black/10 sm:pt-2.5'>
                            {row.values.length
                                ? row.values.map((value) => <p key={value}>{value}</p>)
                                : <span className='font-medium text-red-700'>Not found</span>}
                        </dd>
                    </div>
                ))}
            </dl>
        </section>
    )
}

export default ParsedProfile

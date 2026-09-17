import { FiCheck } from 'react-icons/fi'
import { PANEL, PANEL_HEADER, PANEL_META, PANEL_TITLE } from './ui'

const SUBHEADING = 'mt-3.5 text-xs font-semibold uppercase tracking-wide text-black/60'

/** Skills judged against the target role: chips suit these, because each one is a single keyword. */
function RoleSkills({ skills, targetRole }) {
    const found = skills?.found ?? []
    const missing = skills?.missing ?? []

    if (!found.length && !missing.length) return null

    return (
        <section aria-labelledby="skills-heading" className={PANEL}>
            <div className={PANEL_HEADER}>
                <h3 id="skills-heading" className={PANEL_TITLE}>Skills for {targetRole || "your target role"}</h3>
                <span className={PANEL_META}>{found.length} found · {missing.length} missing</span>
            </div>

            {found.length > 0 && (
                <>
                    <h4 className={SUBHEADING}>Found in your resume</h4>
                    <ul className='mt-2 flex flex-wrap gap-1.5'>
                        {found.map((skill) => (
                            <li key={skill} className='inline-flex items-center gap-1 rounded-full border border-black/10 px-2.5 py-0.5 text-[13px] text-[#0A0A0A]'>
                                <FiCheck className='text-green-700' aria-hidden="true" />
                                {skill}
                            </li>
                        ))}
                    </ul>
                </>
            )}

            {missing.length > 0 && (
                <>
                    <h4 className={SUBHEADING}>Often expected, not found</h4>
                    <ul className='mt-2 flex flex-wrap gap-1.5'>
                        {missing.map((skill) => (
                            <li key={skill} className='rounded-full border border-dashed border-black/30 px-2.5 py-0.5 text-[13px] text-black/75'>{skill}</li>
                        ))}
                    </ul>
                    <p className='mt-3 text-xs leading-5 text-black/60'>Add a skill only when a project shows you have used it.</p>
                </>
            )}
        </section>
    )
}

export default RoleSkills

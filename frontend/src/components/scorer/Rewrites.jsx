import CopyText from './CopyText'
import { placeholderParts } from './reportView'
import { PANEL, PANEL_HEADER, PANEL_META, PANEL_TITLE } from './ui'

/**
 * Weak bullets rewritten from the resume's own text. The service drops any
 * rewrite that invents a number, so figures only appear as [placeholders].
 */
function Rewrites({ rewrites }) {
    if (!rewrites?.length) return null

    return (
        <section aria-labelledby="rewrites-heading" className={PANEL}>
            <div className={PANEL_HEADER}>
                <h3 id="rewrites-heading" className={PANEL_TITLE}>Rewrite suggestions</h3>
                <span className={PANEL_META}>From your own bullets</span>
            </div>

            <ul className='mt-1 divide-y divide-black/10'>
                {rewrites.map((rewrite) => (
                    <li key={rewrite.before} className='py-3.5'>
                        <p className='text-xs font-semibold uppercase tracking-wide text-black/60'>Before</p>
                        <p className='mt-1 font-serif text-sm leading-6 text-black/60 line-through decoration-black/30'>{rewrite.before}</p>

                        <p className='mt-2.5 text-xs font-semibold uppercase tracking-wide text-black/60'>After</p>
                        <div className='mt-1 flex items-start gap-3'>
                            <p className='flex-1 font-serif text-[15px] leading-6 text-[#0A0A0A]'>
                                {placeholderParts(rewrite.after).map((part, index) =>
                                    part.placeholder
                                        ? <mark key={index} className='rounded bg-violet-100 px-1 font-sans text-[13px] font-semibold text-violet-800'>{part.text}</mark>
                                        : <span key={index}>{part.text}</span>
                                )}
                            </p>
                            <CopyText text={rewrite.after} description="rewritten bullet" />
                        </div>
                    </li>
                ))}
            </ul>

            <p className='text-xs leading-5 text-black/60'>
                Brackets mark numbers only you know. Replace them with real figures before you use the line.
            </p>
        </section>
    )
}

export default Rewrites

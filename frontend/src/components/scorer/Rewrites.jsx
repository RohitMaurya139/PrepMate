import CopyText from './CopyText'
import { placeholderParts } from './reportView'
import SectionHeading from '../SectionHeading'

/**
 * Weak bullets rewritten from the resume's own text. The service drops any
 * rewrite that invents a number, so figures only appear as [placeholders],
 * marked with a dashed accent rule rather than a violet highlight.
 */
function Rewrites({ rewrites }) {
    if (!rewrites?.length) return null

    return (
        <section aria-labelledby="rewrites-heading" className='mt-[var(--space-8)]'>
            <SectionHeading id="rewrites-heading" size="lg" title="Rewrite suggestions" aside="From your own bullets" />

            <ul className='m-0 list-none rounded-[4px] border border-[var(--color-divider)] p-0'>
                {rewrites.map((rewrite) => (
                    <li key={rewrite.before} className='border-t border-[var(--color-divider)] px-[var(--space-4)] py-[var(--space-3)] first:border-t-0'>
                        <p className='m-0 text-[10px] uppercase tracking-[0.1em] text-[var(--text-55)]'>Before</p>
                        <p className='m-0 mt-[var(--space-1)] text-[14px] leading-[1.7] text-[var(--text-55)] line-through decoration-[var(--color-divider)]'>
                            {rewrite.before}
                        </p>

                        <p className='m-0 mt-[var(--space-2)] text-[10px] uppercase tracking-[0.1em] text-[var(--color-accent-700)]'>After</p>
                        <div className='mt-[var(--space-1)] flex items-start gap-[var(--space-3)]'>
                            <p className='m-0 flex-1 text-[15px] leading-[1.7]'>
                                {placeholderParts(rewrite.after).map((part, index) =>
                                    part.placeholder ? (
                                        <mark key={index} className='border-b border-dashed border-[var(--color-accent-600)] bg-transparent text-[var(--color-accent-800)]'>
                                            {part.text}
                                        </mark>
                                    ) : (
                                        <span key={index}>{part.text}</span>
                                    )
                                )}
                            </p>
                            <CopyText text={rewrite.after} description="rewritten bullet" />
                        </div>
                    </li>
                ))}
            </ul>

            <p className='m-0 mt-[var(--space-2)] text-[12px] leading-[1.6] text-[var(--text-60)]'>
                Brackets mark numbers only you know. Replace them with real figures before you use the line.
            </p>
        </section>
    )
}

export default Rewrites

import { AlertTriangle, Check, X } from 'lucide-react'
import { passLabel, summariseChecks } from './reportView'
import { PANEL, PANEL_HEADER, PANEL_META, PANEL_TITLE } from './ui'

/**
 * The deterministic checks, worst first (the service already sorts them).
 *
 * Status is a ramp step, an icon and a word — never a hue. A failed check reads
 * in accent-800 with an X; a check to review keeps body ink with a triangle; a
 * pass is a check mark in accent-700. The word is there for screen readers and
 * for anyone who does not see the icons, since the red/amber/green chips went.
 */
const STATUS = {
    fail: { Icon: X, word: "Fix", row: "text-[var(--color-accent-800)]", icon: "text-[var(--color-accent-800)]" },
    warn: { Icon: AlertTriangle, word: "Check", row: "", icon: "text-[var(--color-accent-700)]" },
    pass: { Icon: Check, word: "Pass", row: "", icon: "text-[var(--color-accent-700)]" },
}

function AtsChecks({ checks }) {
    return (
        <section aria-labelledby="checks-heading" className={PANEL}>
            <div className={PANEL_HEADER}>
                <h3 id="checks-heading" className={PANEL_TITLE}>ATS checks</h3>
                <span className={PANEL_META}>{passLabel(summariseChecks(checks))}</span>
            </div>

            <ul className='m-0 list-none p-0 text-[13px] leading-[1.5]'>
                {checks.map((check) => {
                    const { Icon, word, row, icon } = STATUS[check.status] ?? STATUS.warn

                    return (
                        <li
                            key={check.id}
                            className={`grid grid-cols-[18px_minmax(0,1fr)] gap-[var(--space-2)] border-t border-[var(--color-divider)] py-[6px] ${row}`}
                        >
                            <Icon size={14} strokeWidth={2} className={`mt-[3px] ${icon}`} aria-hidden="true" />
                            <span>
                                <span className='sr-only'>{word}: </span>
                                {check.label}
                            </span>
                        </li>
                    )
                })}
            </ul>
        </section>
    )
}

export default AtsChecks

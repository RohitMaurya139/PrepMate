import { FiAlertTriangle, FiCheckCircle, FiXCircle } from 'react-icons/fi'
import { checksLabel, summariseChecks } from './reportView'
import { PANEL, PANEL_HEADER, PANEL_META, PANEL_TITLE } from './ui'

/** Every status has an icon and a word, so colour is never the only signal. */
const STATUS = {
    fail: { Icon: FiXCircle, word: "Fix", icon: "text-red-700", chip: "bg-red-50 text-red-700" },
    warn: { Icon: FiAlertTriangle, word: "Check", icon: "text-amber-700", chip: "bg-amber-50 text-amber-800" },
    pass: { Icon: FiCheckCircle, word: "Pass", icon: "text-green-700", chip: "bg-green-50 text-green-700" },
}

/** The deterministic checks, worst first (the service already sorts them). */
function AtsChecks({ checks }) {
    return (
        <section aria-labelledby="checks-heading" className={PANEL}>
            <div className={PANEL_HEADER}>
                <h3 id="checks-heading" className={PANEL_TITLE}>ATS checks</h3>
                <span className={PANEL_META}>{checksLabel(summariseChecks(checks))}</span>
            </div>

            <ul className='mt-3.5 space-y-2.5'>
                {checks.map((check) => {
                    const { Icon, word, icon, chip } = STATUS[check.status] ?? STATUS.warn

                    return (
                        <li key={check.id} className='grid grid-cols-[18px_minmax(0,1fr)_auto] items-start gap-2.5 text-sm'>
                            <Icon className={`mt-0.5 ${icon}`} aria-hidden="true" />
                            <span className='text-black/80'>{check.label}</span>
                            <span className={`rounded px-1.5 text-xs font-semibold leading-5 ${chip}`}>{word}</span>
                        </li>
                    )
                })}
            </ul>
        </section>
    )
}

export default AtsChecks

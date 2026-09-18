import { fitReadout } from './previewReadouts.js'
import { BUTTON, HINT } from './styles.js'

/**
 * How full the page is, above "Fit to one page". It sits under the section
 * list; where that list is hidden, the preview carries it instead.
 */
function FitReadout({ sheetHeight, pages, metrics, fit }) {
    const readout = fitReadout(sheetHeight, pages, metrics)

    return (
        <div>
            <p className='m-0 mb-[6px] text-[11px] uppercase tracking-[0.08em] text-[var(--text-55)]'>Fit</p>
            <p aria-live='polite' className={`m-0 mb-[var(--space-2)] text-[12px] leading-[1.6] ${pages > 1 ? 'text-[var(--color-accent-800)]' : 'text-[var(--text-70)]'}`}>
                {readout || 'Measuring the page…'}
            </p>
            <button type='button' onClick={fit.fit} disabled={fit.busy} className={`${BUTTON} w-full`}>
                {fit.busy ? 'Fitting…' : 'Fit to one page'}
            </button>
            {fit.message && <p className={`${HINT} m-0 mt-[6px]`}>{fit.message}</p>}
        </div>
    )
}

export default FitReadout

import { useId } from 'react'
import { FiAlertTriangle, FiAward, FiCheckCircle, FiMinimize2, FiSliders, FiTarget } from 'react-icons/fi'
import { costLabel } from '../../../hooks/usePricing'
import DownloadBtn from '../DownloadBtn'
import PageGuides from '../templates/PageGuides'
import ResumeSheet from '../templates/ResumeSheet'
import { TEMPLATES, TEMPLATE_IDS } from '../templates/registry.js'
import CustomisePanel from './CustomisePanel'
import { BUTTON } from './styles.js'

const AI_BUTTON =
    'inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-violet-300 bg-violet-50 px-3 text-sm font-semibold text-violet-800 transition hover:bg-violet-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 sm:min-h-9'

/**
 * The live page: template and customise controls, the AI review and
 * tailoring, the page count with "Fit to one page", and the sheet scaled to
 * the column. The sheet node is what gets printed, so the scaling wrapper and
 * page guides sit outside it.
 */
function PreviewPane({
    resume,
    metrics,
    sheetRef,
    onSheet,
    sheetHeight,
    pages,
    offsets,
    containerRef,
    scale,
    customising,
    onToggleCustomise,
    onChangeSettings,
    fit,
    downloadTitle,
    placeholders,
    onReview,
    onTailor,
    reviewCost,
    tailorCost,
    reviewScore,
}) {
    const templateId = useId()
    const panelId = useId()
    const frameHeight = Math.max(sheetHeight, metrics.pageHeightPx)
    const overflowing = pages > 1

    return (
        <section aria-label='Resume preview' className='flex flex-col gap-3'>
            <div className='flex flex-wrap items-end justify-between gap-2'>
                <div className='flex flex-wrap items-end gap-2'>
                    <div className='flex flex-col gap-1'>
                        <label htmlFor={templateId} className='text-xs font-semibold text-black/60'>Template</label>
                        <select id={templateId} value={resume.settings.template}
                            onChange={(event) => onChangeSettings({ template: event.target.value })}
                            className='min-h-11 rounded-lg border border-black/15 bg-white px-3 text-base text-[#0A0A0A] outline-none focus:border-black/60 focus:ring-2 focus:ring-black/10 sm:min-h-9 sm:text-sm'>
                            {TEMPLATE_IDS.map((id) => <option key={id} value={id}>{TEMPLATES[id].label}</option>)}
                        </select>
                    </div>
                    <button type='button' onClick={onToggleCustomise} aria-expanded={customising} aria-controls={panelId} className={BUTTON}>
                        <FiSliders aria-hidden='true' /> Customise
                    </button>
                </div>
                <DownloadBtn docRef={sheetRef} documentTitle={downloadTitle} settings={resume.settings} placeholders={placeholders} resume={resume} />
            </div>

            <div className='flex flex-wrap gap-2'>
                <button type='button' onClick={onReview} className={AI_BUTTON}>
                    <FiAward aria-hidden='true' />
                    {Number.isFinite(reviewScore) ? `Review · ${reviewScore}/100` : `Review${costLabel(reviewCost)}`}
                </button>
                <button type='button' onClick={onTailor} className={AI_BUTTON}>
                    <FiTarget aria-hidden='true' /> Tailor to a job{costLabel(tailorCost)}
                </button>
            </div>

            <div id={panelId} hidden={!customising}>
                {customising && <CustomisePanel settings={resume.settings} onChange={onChangeSettings} />}
            </div>

            <div className='flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-white px-3 py-2 text-sm shadow-[0_1px_2px_rgba(0,0,0,0.06)]'>
                <span aria-live='polite' className={`flex items-center gap-1.5 font-medium ${overflowing ? 'text-amber-800' : 'text-emerald-700'}`}>
                    {overflowing ? <FiAlertTriangle aria-hidden='true' /> : <FiCheckCircle aria-hidden='true' />}
                    {overflowing ? `Prints on ${pages} pages` : 'Fits on one page'}
                </span>
                {overflowing && (
                    <button type='button' onClick={fit.fit} disabled={fit.busy} className={BUTTON}>
                        <FiMinimize2 aria-hidden='true' /> {fit.busy ? 'Fitting…' : 'Fit to one page'}
                    </button>
                )}
                {fit.message && <span className='basis-full text-xs text-black/55'>{fit.message}</span>}
                {placeholders > 0 && (
                    <span className='basis-full text-xs text-amber-800'>
                        {placeholders} [X] {placeholders === 1 ? 'placeholder is' : 'placeholders are'} still waiting for a real number.
                    </span>
                )}
            </div>

            <div ref={containerRef} className='mx-auto w-full' style={{ maxWidth: metrics.pageWidthPx }}>
                <div className='relative mx-auto' style={{ width: metrics.pageWidthPx * scale, height: frameHeight * scale }}>
                    <div className='absolute left-0 top-0 origin-top-left' style={{ width: metrics.pageWidthPx, transform: `scale(${scale})` }}>
                        <div className='bg-white shadow-[0_2px_24px_rgba(0,0,0,0.12)]' style={{ minHeight: metrics.pageHeightPx }}>
                            <ResumeSheet ref={onSheet} resume={resume} />
                        </div>
                        <PageGuides offsets={offsets} />
                    </div>
                </div>
            </div>
        </section>
    )
}

export default PreviewPane

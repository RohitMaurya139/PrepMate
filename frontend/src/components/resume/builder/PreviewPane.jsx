import { useId } from 'react'
import { Check } from 'lucide-react'
import DownloadBtn from '../DownloadBtn'
import { resolveSettings } from '../model/print.js'
import PageGuides from '../templates/PageGuides'
import ResumeSheet from '../templates/ResumeSheet'
import { TEMPLATES, TEMPLATE_IDS } from '../templates/registry.js'
import CustomisePanel from './CustomisePanel'
import FitReadout from './FitReadout'
import { writingChecks } from './previewReadouts.js'
import { BUTTON } from './styles.js'

/** Open checks listed before "and N more". */
const SHOWN_CHECKS = 6

/**
 * The live page: the template choice, the sheet scaled to the column, then
 * Customise, Word, the page count and the writing checks. The sheet node is
 * what gets printed, so the scaling wrapper and page guides sit outside it.
 *
 * The page is white rather than paper: it is the printed artefact, and
 * templates/resume.css — not the app — decides everything inside it.
 *
 * Review, tailoring and the PDF live in the builder's header now; the fit
 * readout lives under the section list, and comes here (`showFit`) only when
 * that list is hidden.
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
    showFit,
    downloadTitle,
    placeholders,
    onGoTo,
}) {
    const templateGroup = useId()
    const panelId = useId()
    const frameHeight = Math.max(sheetHeight, metrics.pageHeightPx)
    const paper = resolveSettings(resume.settings).paper
    const { open, pass } = writingChecks(resume)
    const placeholderListed = open.some((check) => check.code === 'placeholder')

    return (
        <section aria-label='Resume preview' className='flex flex-col gap-[var(--space-4)]'>
            <div className='flex flex-wrap items-center justify-between gap-[var(--space-2)]'>
                <p id={templateGroup} className='m-0 text-[11px] uppercase tracking-[0.08em] text-[var(--text-60)]'>
                    Live preview · {paper.id === 'Letter' ? 'US Letter' : paper.id}
                </p>
                <div role='radiogroup' aria-labelledby={templateGroup} className='inline-flex flex-wrap overflow-hidden rounded-[4px] border border-[var(--color-divider)]'>
                    {TEMPLATE_IDS.map((id, index) => {
                        const checked = resume.settings.template === id

                        return (
                            <label
                                key={id}
                                title={TEMPLATES[id].description}
                                className={`cursor-pointer px-[9px] py-[4px] text-[11px] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--color-accent)] ${
                                    index > 0 ? 'border-l border-[var(--color-divider)]' : ''
                                } ${
                                    checked
                                        ? 'text-[var(--color-accent-700)] shadow-[inset_0_0_0_1px_var(--color-accent)]'
                                        : 'hover:bg-[color-mix(in_srgb,var(--color-text)_7%,transparent)]'
                                }`}
                            >
                                <input type='radio' name={`${templateGroup}-template`} value={id} checked={checked}
                                    onChange={() => onChangeSettings({ template: id })} className='sr-only' />
                                {TEMPLATES[id].label.replace(/ style$/, '')}
                            </label>
                        )
                    })}
                </div>
            </div>

            <div ref={containerRef} className='mx-auto w-full' style={{ maxWidth: metrics.pageWidthPx }}>
                <div className='relative mx-auto' style={{ width: metrics.pageWidthPx * scale, height: frameHeight * scale }}>
                    <div className='absolute left-0 top-0 origin-top-left' style={{ width: metrics.pageWidthPx, transform: `scale(${scale})` }}>
                        <div className='border border-[var(--color-divider)] bg-white shadow-[var(--shadow-md)]' style={{ minHeight: metrics.pageHeightPx }}>
                            <ResumeSheet ref={onSheet} resume={resume} />
                        </div>
                        <PageGuides offsets={offsets} />
                    </div>
                </div>
            </div>

            <div className='flex flex-wrap items-start gap-[var(--space-2)]'>
                <button type='button' onClick={onToggleCustomise} aria-expanded={customising} aria-controls={panelId} className={BUTTON}>
                    Customise
                </button>
                <DownloadBtn docRef={sheetRef} documentTitle={downloadTitle} settings={resume.settings} placeholders={placeholders}
                    resume={resume} formats={['word']} />
                <span className='flex-1' />
                <span aria-live='polite' className={`tnum self-center text-[11px] ${pages > 1 ? 'text-[var(--color-accent-800)]' : 'text-[var(--text-55)]'}`}>
                    {pages > 1 ? `Prints on ${pages} pages` : '1 page'}
                </span>
            </div>

            <div id={panelId} hidden={!customising}>
                {customising && <CustomisePanel settings={resume.settings} onChange={onChangeSettings} />}
            </div>

            {showFit && (
                <div className='border-t border-[var(--color-divider)] pt-[var(--space-3)]'>
                    <FitReadout sheetHeight={sheetHeight} pages={pages} metrics={metrics} fit={fit} />
                </div>
            )}

            <div className='border-t border-[var(--color-divider)] pt-[var(--space-3)]'>
                <p className='m-0 mb-[var(--space-2)] text-[11px] uppercase tracking-[0.08em] text-[var(--text-60)]'>
                    Writing checks{open.length ? ` · ${open.length} open` : ''}
                </p>
                <ul className='m-0 flex list-none flex-col gap-[6px] p-0 text-[12px] leading-[1.55]'>
                    {open.slice(0, SHOWN_CHECKS).map((check, index) => (
                        <li key={`${check.code}-${index}`} className='grid grid-cols-[14px_minmax(0,1fr)] gap-[9px] text-[var(--color-accent-800)]'>
                            <span aria-hidden='true' className='font-display leading-[1.4]'>·</span>
                            <button type='button' onClick={() => onGoTo(check.ref)}
                                className='cursor-pointer text-left underline decoration-[color-mix(in_srgb,var(--color-accent-800)_35%,transparent)] underline-offset-2 hover:decoration-[var(--color-accent-800)]'>
                                {check.text}
                            </button>
                        </li>
                    ))}
                    {open.length > SHOWN_CHECKS && (
                        <li className='pl-[23px] text-[var(--text-55)]'>and {open.length - SHOWN_CHECKS} more</li>
                    )}
                    {placeholders > 0 && !placeholderListed && (
                        <li className='grid grid-cols-[14px_minmax(0,1fr)] gap-[9px] text-[var(--color-accent-800)]'>
                            <span aria-hidden='true' className='font-display leading-[1.4]'>·</span>
                            <span>{placeholders} [X] {placeholders === 1 ? 'placeholder is' : 'placeholders are'} still waiting for a real number.</span>
                        </li>
                    )}
                    {pass && (
                        <li className='grid grid-cols-[14px_minmax(0,1fr)] gap-[9px] text-[var(--text-55)]'>
                            <Check size={13} strokeWidth={1.8} className='mt-[2px]' aria-hidden='true' />
                            <span>{pass}</span>
                        </li>
                    )}
                    {!open.length && !pass && !placeholders && (
                        <li className='text-[var(--text-55)]'>Checks run as you write.</li>
                    )}
                </ul>
            </div>
        </section>
    )
}

export default PreviewPane

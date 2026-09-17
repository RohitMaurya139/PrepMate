import { useId } from 'react'
import { ACCENT_SWATCHES, readableOnWhite } from '../model/color.js'
import { DENSITIES, FONTS, PAPERS } from '../model/print.js'
import { TEMPLATES, TEMPLATE_IDS } from '../templates/registry.js'
import { FIELD, HINT, LABEL } from './styles.js'

const PAPER_LABELS = { A4: 'A4', Letter: 'US Letter' }

const choiceClass = (checked) =>
    `flex cursor-pointer flex-col gap-0.5 rounded-lg border p-3 transition focus-within:ring-2 focus-within:ring-black/30 ${checked ? 'border-black bg-black/[0.03]' : 'border-black/15 hover:border-black/35'}`

/** Template, font, spacing, paper and accent colour. Every change shows in the preview at once. */
function CustomisePanel({ settings, onChange }) {
    const id = useId()
    const presetAccent = ACCENT_SWATCHES.some((swatch) => swatch.value === settings.accent)

    return (
        <div className='flex flex-col gap-5 rounded-xl border border-black/10 bg-white p-4'>
            <fieldset>
                <legend className={LABEL}>Template</legend>
                <div className='mt-2 grid gap-2 sm:grid-cols-2'>
                    {TEMPLATE_IDS.map((templateId) => {
                        const template = TEMPLATES[templateId]
                        const checked = settings.template === templateId

                        return (
                            <label key={templateId} className={choiceClass(checked)}>
                                <input type='radio' name={`${id}-template`} value={templateId} checked={checked}
                                    onChange={() => onChange({ template: templateId })} className='sr-only' />
                                <span className='text-sm font-semibold text-[#0A0A0A]'>{template.label}</span>
                                <span className={HINT}>{template.description}</span>
                            </label>
                        )
                    })}
                </div>
            </fieldset>

            <div className='grid gap-4 sm:grid-cols-2'>
                <div className='flex flex-col gap-1.5'>
                    <label htmlFor={`${id}-font`} className={LABEL}>Font</label>
                    <select id={`${id}-font`} value={settings.font} onChange={(event) => onChange({ font: event.target.value })} className={FIELD}>
                        <option value='auto'>Template default</option>
                        {Object.entries(FONTS).map(([key, font]) => <option key={key} value={key}>{font.label}</option>)}
                    </select>
                </div>

                <div className='flex flex-col gap-1.5'>
                    <label htmlFor={`${id}-density`} className={LABEL}>Spacing</label>
                    <select id={`${id}-density`} value={settings.density}
                        onChange={(event) => onChange({ density: Number(event.target.value) })} className={FIELD}>
                        {DENSITIES.map((density, index) => <option key={density.label} value={index}>{density.label}</option>)}
                    </select>
                </div>
            </div>

            <fieldset>
                <legend className={LABEL}>Paper size</legend>
                <div className='mt-2 grid grid-cols-2 gap-2'>
                    {Object.keys(PAPERS).map((paper) => (
                        <label key={paper} className={choiceClass(settings.paper === paper)}>
                            <input type='radio' name={`${id}-paper`} value={paper} checked={settings.paper === paper}
                                onChange={() => onChange({ paper })} className='sr-only' />
                            <span className='text-sm font-semibold text-[#0A0A0A]'>{PAPER_LABELS[paper]}</span>
                            <span className={HINT}>{paper === 'A4' ? 'India, UK, Europe' : 'US and Canada'}</span>
                        </label>
                    ))}
                </div>
            </fieldset>

            <fieldset>
                <legend className={LABEL}>Accent colour</legend>
                <p className={HINT}>Colours the name, headings and bullets in the Modern template.</p>
                <div className='mt-2 flex flex-wrap items-center gap-1'>
                    {ACCENT_SWATCHES.map((swatch) => {
                        const checked = settings.accent === swatch.value

                        return (
                            <label key={swatch.value} title={swatch.label}
                                className='inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full focus-within:ring-2 focus-within:ring-black/40'>
                                <input type='radio' name={`${id}-accent`} value={swatch.value} checked={checked}
                                    onChange={() => onChange({ accent: swatch.value })} className='sr-only' />
                                <span aria-hidden='true' style={{ backgroundColor: swatch.value }}
                                    className={`h-7 w-7 rounded-full ${checked ? 'ring-2 ring-black ring-offset-2' : ''}`} />
                                <span className='sr-only'>{swatch.label}</span>
                            </label>
                        )
                    })}

                    <label className='ml-1 inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-black/70'>
                        <input type='color' value={settings.accent} onChange={(event) => onChange({ accent: event.target.value })}
                            className='h-8 w-10 cursor-pointer rounded border border-black/15 bg-white p-0.5' />
                        Custom
                    </label>
                </div>

                {!presetAccent && !readableOnWhite(settings.accent) && (
                    <p className='mt-1.5 text-xs text-amber-800'>This colour is hard to read on white paper. Pick a darker shade.</p>
                )}
            </fieldset>
        </div>
    )
}

export default CustomisePanel

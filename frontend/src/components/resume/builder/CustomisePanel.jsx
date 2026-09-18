import { useId } from 'react'
import { ACCENT_SWATCHES, readableOnWhite } from '../model/color.js'
import { DENSITIES, FONTS, PAPERS } from '../model/print.js'
import { TEMPLATES, TEMPLATE_IDS } from '../templates/registry.js'
import { FIELD, HINT, LABEL } from './styles.js'

const PAPER_LABELS = { A4: 'A4', Letter: 'US Letter' }

// The chosen card carries the accent outline and tint, as a chosen resume does in the picker.
const choiceClass = (checked) =>
    `flex cursor-pointer flex-col gap-[2px] rounded-[4px] border p-[var(--space-3)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--color-accent)] ${
        checked
            ? 'border-[var(--color-accent)] bg-[color-mix(in_srgb,var(--color-accent)_8%,transparent)]'
            : 'border-[var(--color-divider)] hover:bg-[var(--surface-55)]'
    }`

/**
 * Template, font, spacing, paper and accent colour. Every change shows in the preview at once.
 *
 * The accent swatches are colours for the printed resume, chosen by the user,
 * so they keep their own values; everything around them is on the app's tokens.
 */
function CustomisePanel({ settings, onChange }) {
    const id = useId()
    const presetAccent = ACCENT_SWATCHES.some((swatch) => swatch.value === settings.accent)

    return (
        <div className='flex flex-col gap-[var(--space-5)] rounded-[4px] border border-[var(--color-divider)] p-[var(--space-4)]'>
            <fieldset>
                <legend className={LABEL}>Template</legend>
                <div className='mt-[var(--space-2)] grid gap-[var(--space-2)] sm:grid-cols-2'>
                    {TEMPLATE_IDS.map((templateId) => {
                        const template = TEMPLATES[templateId]
                        const checked = settings.template === templateId

                        return (
                            <label key={templateId} className={choiceClass(checked)}>
                                <input type='radio' name={`${id}-template`} value={templateId} checked={checked}
                                    onChange={() => onChange({ template: templateId })} className='sr-only' />
                                <span className='font-display text-[14px] font-semibold'>{template.label}</span>
                                <span className={HINT}>{template.description}</span>
                            </label>
                        )
                    })}
                </div>
            </fieldset>

            <div className='grid gap-[var(--space-4)] sm:grid-cols-2'>
                <div className='flex flex-col gap-[6px]'>
                    <label htmlFor={`${id}-font`} className={LABEL}>Font</label>
                    <select id={`${id}-font`} value={settings.font} onChange={(event) => onChange({ font: event.target.value })} className={FIELD}>
                        <option value='auto'>Template default</option>
                        {Object.entries(FONTS).map(([key, font]) => <option key={key} value={key}>{font.label}</option>)}
                    </select>
                </div>

                <div className='flex flex-col gap-[6px]'>
                    <label htmlFor={`${id}-density`} className={LABEL}>Spacing</label>
                    <select id={`${id}-density`} value={settings.density}
                        onChange={(event) => onChange({ density: Number(event.target.value) })} className={FIELD}>
                        {DENSITIES.map((density, index) => <option key={density.label} value={index}>{density.label}</option>)}
                    </select>
                </div>
            </div>

            <fieldset>
                <legend className={LABEL}>Paper size</legend>
                <div className='mt-[var(--space-2)] grid grid-cols-2 gap-[var(--space-2)]'>
                    {Object.keys(PAPERS).map((paper) => (
                        <label key={paper} className={choiceClass(settings.paper === paper)}>
                            <input type='radio' name={`${id}-paper`} value={paper} checked={settings.paper === paper}
                                onChange={() => onChange({ paper })} className='sr-only' />
                            <span className='font-display text-[14px] font-semibold'>{PAPER_LABELS[paper]}</span>
                            <span className={HINT}>{paper === 'A4' ? 'India, UK, Europe' : 'US and Canada'}</span>
                        </label>
                    ))}
                </div>
            </fieldset>

            <fieldset>
                <legend className={LABEL}>Accent colour</legend>
                <p className={`${HINT} m-0`}>Colours the name, headings and bullets in the Modern template.</p>
                <div className='mt-[var(--space-2)] flex flex-wrap items-center gap-[4px]'>
                    {ACCENT_SWATCHES.map((swatch) => {
                        const checked = settings.accent === swatch.value

                        return (
                            <label key={swatch.value} title={swatch.label}
                                className='inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--color-accent)]'>
                                <input type='radio' name={`${id}-accent`} value={swatch.value} checked={checked}
                                    onChange={() => onChange({ accent: swatch.value })} className='sr-only' />
                                <span aria-hidden='true' style={{ backgroundColor: swatch.value }}
                                    className={`h-7 w-7 rounded-full ${checked ? 'shadow-[0_0_0_2px_var(--color-paper),0_0_0_4px_var(--color-text)]' : ''}`} />
                                <span className='sr-only'>{swatch.label}</span>
                            </label>
                        )
                    })}

                    <label className='ml-[4px] inline-flex min-h-11 cursor-pointer items-center gap-[var(--space-2)] text-[13px] text-[var(--text-70)]'>
                        <input type='color' value={settings.accent} onChange={(event) => onChange({ accent: event.target.value })}
                            className='h-8 w-10 cursor-pointer rounded-[4px] border border-[var(--color-divider)] bg-transparent p-[2px]' />
                        Custom
                    </label>
                </div>

                {!presetAccent && !readableOnWhite(settings.accent) && (
                    <p className='m-0 mt-[6px] text-[12px] text-[var(--color-accent-800)]'>This colour is hard to read on white paper. Pick a darker shade.</p>
                )}
            </fieldset>
        </div>
    )
}

export default CustomisePanel

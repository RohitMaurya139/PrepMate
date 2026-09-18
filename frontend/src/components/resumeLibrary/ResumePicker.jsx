import { useId, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Upload } from 'lucide-react'
import { MAX_RESUMES, resumeMeta } from './libraryFormat'

/**
 * Choose which library resume to match, or add one. Adding is free: the PDF's
 * text is read now, and the resume can be scored later in the Scorer.
 *
 * One bordered list of radio rows. The chosen row carries an 8% accent tint,
 * an inset 2px accent rule and a filled themed dot.
 */
function ResumePicker({ items, loaded, selectedId, onSelect, onUpload, uploading = false, uploadError = null }) {
    const labelId = useId()
    const inputRef = useRef(null)
    const full = items.length >= MAX_RESUMES
    const blocked = full || uploading

    const choose = (file) => {
        // Reset so choosing the same file again still fires onChange.
        if (inputRef.current) inputRef.current.value = ""
        if (file && !blocked) onUpload(file)
    }

    return (
        <div>
            <p id={labelId} className='m-0 mb-[6px] text-[11px] uppercase tracking-[0.08em] text-[var(--text-65)]'>Which resume</p>

            <div className='overflow-hidden rounded-[4px] border border-[var(--color-divider)]'>
                {!loaded ? (
                    <div className='p-[var(--space-3)]'>
                        <div className='skeleton h-[14px] w-[60%]' />
                        <div className='skeleton mt-[6px] h-[11px] w-[35%]' />
                    </div>
                ) : items.length === 0 ? (
                    <p className='m-0 p-[var(--space-3)] text-[13px] text-[var(--text-60)]'>
                        No resumes yet. Upload a PDF below to match it against a job.
                    </p>
                ) : (
                    <div role="radiogroup" aria-labelledby={labelId}>
                        {items.map((item) => {
                            const selected = item._id === selectedId

                            return (
                                <button
                                    key={item._id}
                                    type="button"
                                    role="radio"
                                    aria-checked={selected}
                                    onClick={() => onSelect(item._id)}
                                    className={`flex min-h-[48px] w-full cursor-pointer items-center gap-[var(--space-3)] border-b border-[var(--color-divider)] px-[var(--space-3)] py-[var(--space-2)] text-left ${
                                        selected
                                            ? "bg-[color-mix(in_srgb,var(--color-accent)_8%,transparent)] shadow-[inset_2px_0_0_var(--color-accent)]"
                                            : "hover:bg-[var(--surface-55)]"
                                    }`}
                                >
                                    <span
                                        aria-hidden="true"
                                        className={`h-[16px] w-[16px] shrink-0 rounded-full border-[1.5px] ${
                                            selected
                                                ? "border-[var(--color-accent)] bg-[var(--color-accent)] shadow-[inset_0_0_0_3px_var(--color-paper)]"
                                                : "border-[var(--color-divider)]"
                                        }`}
                                    />
                                    <span className='min-w-0 flex-1'>
                                        <span className='block truncate text-[14px]'>{item.label}</span>
                                        <span className='block text-[12px] text-[var(--text-55)]'>
                                            {resumeMeta(item)}
                                            {item.isDefault ? " · default" : ""}
                                        </span>
                                    </span>
                                </button>
                            )
                        })}
                    </div>
                )}

                <label
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                        event.preventDefault()
                        choose(event.dataTransfer.files?.[0])
                    }}
                    className={`flex min-h-[44px] items-center gap-[var(--space-2)] px-[var(--space-3)] text-[13px] has-[:focus-visible]:bg-[var(--surface-55)] ${
                        blocked ? "cursor-not-allowed text-[var(--text-50)]" : "cursor-pointer text-[var(--color-accent-700)] hover:bg-[var(--surface-55)]"
                    }`}
                >
                    <Upload size={14} strokeWidth={1.6} aria-hidden="true" />
                    {uploading ? "Uploading…" : full ? `Library full (${MAX_RESUMES} resumes)` : "Upload a PDF — free, text only"}
                    <input
                        ref={inputRef}
                        type="file"
                        accept=".pdf,application/pdf"
                        className='sr-only'
                        disabled={blocked}
                        onChange={(event) => choose(event.target.files?.[0])}
                    />
                </label>
            </div>

            {full && (
                <p className='m-0 mt-[6px] text-[12px] text-[var(--text-55)]'>
                    Delete a resume in the{" "}
                    <Link to="/scorer" className='text-[var(--color-accent-700)] underline underline-offset-2'>Resume scorer</Link> to add another.
                </p>
            )}

            {uploadError && (
                <p role="alert" className='m-0 mt-[6px] border-l-2 border-[var(--color-accent)] pl-[var(--space-3)] text-[13px] text-[var(--color-accent-800)]'>
                    {uploadError}
                </p>
            )}
        </div>
    )
}

export default ResumePicker

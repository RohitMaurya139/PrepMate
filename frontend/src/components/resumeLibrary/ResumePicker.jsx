import { useId, useRef } from 'react'
import { Link } from 'react-router-dom'
import { FiCheckCircle, FiFileText, FiUploadCloud } from 'react-icons/fi'
import { MAX_RESUMES, resumeMeta } from './libraryFormat'

/**
 * Choose which library resume to match, or add one. Adding is free: the PDF's
 * text is read now, and the resume can be scored later in the Scorer.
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
        <div className='space-y-2'>
            <p id={labelId} className='text-[10px] font-semibold uppercase tracking-wider text-black/70'>Which resume?</p>

            {!loaded ? (
                <p className='text-xs text-black/40'>Loading your resumes…</p>
            ) : items.length === 0 ? (
                <p className='rounded-xl border border-dashed border-black/15 bg-[#F8F9FA] px-3 py-2.5 text-xs text-black/55'>
                    No resumes yet. Upload a PDF below to match it against a job.
                </p>
            ) : (
                <div role="radiogroup" aria-labelledby={labelId} className='space-y-1.5'>
                    {items.map((item) => {
                        const selected = item._id === selectedId

                        return (
                            <button key={item._id} type="button" role="radio" aria-checked={selected} onClick={() => onSelect(item._id)}
                                className={`flex w-full items-center gap-2.5 rounded-xl border-2 px-3 py-2 text-left transition ${selected ? "border-black bg-black/[0.03]" : "border-black/10 hover:border-black/30"}`}>
                                <FiFileText className='shrink-0 text-black/40' aria-hidden="true" />
                                <span className='min-w-0 flex-1'>
                                    <span className='block truncate text-xs font-semibold'>{item.label}</span>
                                    <span className='block text-[10px] text-black/45'>{resumeMeta(item)}</span>
                                </span>
                                {item.isDefault && (
                                    <span className='shrink-0 rounded bg-black/5 px-1.5 py-0.5 text-[9px] font-medium text-black/60'>Default</span>
                                )}
                                {selected && <FiCheckCircle className='shrink-0' aria-hidden="true" />}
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
                className={`flex items-center justify-center gap-2 rounded-xl border-2 border-dashed px-3 py-2.5 text-xs transition ${blocked ? "cursor-not-allowed border-black/10 text-black/35" : "cursor-pointer border-black/20 text-black/60 hover:border-black/40 hover:text-[#0A0A0A]"}`}>
                <FiUploadCloud aria-hidden="true" />
                {uploading ? "Uploading…" : full ? `Library full (${MAX_RESUMES} resumes)` : "Upload a PDF · free"}
                <input ref={inputRef} type="file" accept=".pdf,application/pdf" className='sr-only' disabled={blocked}
                    onChange={(event) => choose(event.target.files?.[0])} />
            </label>

            {full && (
                <p className='text-[10px] text-black/45'>
                    Delete a resume in the <Link to="/scorer" className='font-semibold underline underline-offset-2'>Resume Scorer</Link> to add another.
                </p>
            )}

            {uploadError && (
                <p role="alert" className='rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700'>{uploadError}</p>
            )}
        </div>
    )
}

export default ResumePicker

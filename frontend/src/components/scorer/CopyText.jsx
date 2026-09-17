import { useEffect, useState } from 'react'
import { FiCheck, FiCopy } from 'react-icons/fi'

/** Copy a suggestion to the clipboard; says so when the browser blocks it. */
function CopyText({ text, label = "Copy", description }) {
    const [state, setState] = useState("idle")

    useEffect(() => {
        if (state === "idle") return undefined
        const timer = setTimeout(() => setState("idle"), 1800)
        return () => clearTimeout(timer)
    }, [state])

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(text)
            setState("copied")
        } catch {
            // Clipboard access can be blocked; the text stays selectable on the page.
            setState("blocked")
        }
    }

    return (
        <button type="button" onClick={copy} aria-label={description ? `${label}: ${description}` : label}
            className='inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg border border-black/10 bg-white px-2.5 text-xs font-semibold text-black/70 transition hover:border-black/30 hover:text-[#0A0A0A]'>
            {state === "copied" ? <FiCheck aria-hidden="true" /> : <FiCopy aria-hidden="true" />}
            <span aria-live="polite">{state === "copied" ? "Copied" : state === "blocked" ? "Select to copy" : label}</span>
        </button>
    )
}

export default CopyText

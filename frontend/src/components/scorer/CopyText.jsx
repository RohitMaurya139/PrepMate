import { useEffect, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { button } from '../controls'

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
        <button type="button" onClick={copy} aria-label={description ? `${label}: ${description}` : label} className={`${button("secondary", "xs")} shrink-0`}>
            {state === "copied" ? <Check size={13} strokeWidth={1.6} aria-hidden="true" /> : <Copy size={13} strokeWidth={1.6} aria-hidden="true" />}
            <span aria-live="polite">{state === "copied" ? "Copied" : state === "blocked" ? "Select to copy" : label}</span>
        </button>
    )
}

export default CopyText

import { useEffect, useState } from 'react';
import { ArrowRight, X } from "lucide-react";
import { signInWithPopup } from 'firebase/auth';
import { auth, provider } from '../utils/firebase';
import api, { errorMessage } from '../utils/axios';

/** Closing the Google popup is the user's choice, not a failure to report. */
const DISMISSED_CODES = new Set(["auth/popup-closed-by-user", "auth/cancelled-popup-request"]);

function LoginModel({ onClose, setUser }) {
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState("")

    useEffect(() => {
        const closeOnEscape = (event) => {
            if (event.key === "Escape") onClose()
        }

        window.addEventListener("keydown", closeOnEscape)
        return () => window.removeEventListener("keydown", closeOnEscape)
    }, [onClose])

    const handleGoogleAuth = async () => {
        if (busy) return

        setBusy(true)
        setError("")

        try {
            const result = await signInWithPopup(auth, provider)
            const token = await result.user.getIdToken()

            const response = await api.post("/api/auth/login", { token })

            setUser(response?.data?.user)
            onClose()
        } catch (loginError) {
            // Failures used to go to console.log only, so a broken sign-in
            // looked like a button that did nothing.
            if (!DISMISSED_CODES.has(loginError?.code)) {
                setError(
                    loginError?.response
                        ? errorMessage(loginError, "Sign-in failed. Please try again.")
                        : "Google sign-in could not be completed. Please try again."
                )
            }
        } finally {
            setBusy(false)
        }
    }

    /*
     * The design system's dialog: a surface panel with a 7px radius and the one
     * large shadow, over a half-strength neutral backdrop. There is no Google
     * "G" — its four colours are outside the tokens, and the design sets the
     * button as words alone. The sign-in call itself is unchanged.
     */
    return (
        <div className='fixed inset-0 z-50 grid place-items-center bg-[color-mix(in_srgb,var(--color-neutral-900)_50%,transparent)] p-[var(--space-4)]'>
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="login-dialog-title"
                className='relative flex w-full max-w-[440px] flex-col gap-[var(--space-3)] rounded-[7px] border border-[var(--color-divider)] bg-[var(--color-surface)] p-[var(--space-6)] text-[var(--color-text)] shadow-[var(--shadow-lg)]'>

                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close sign-in"
                    title="Close"
                    className='absolute right-[var(--space-3)] top-[var(--space-3)] grid h-[36px] w-[36px] cursor-pointer place-items-center rounded-[4px] text-[var(--text-55)] hover:bg-[color-mix(in_srgb,var(--color-text)_7%,transparent)] hover:text-[var(--color-text)]'>
                    <X size={16} strokeWidth={1.6} aria-hidden="true" />
                </button>

                <span
                    aria-hidden="true"
                    className='grid h-[26px] w-[26px] place-items-center rounded-[2px] border border-[var(--color-accent)] font-display text-[15px] leading-none text-[var(--color-accent-700)]'>
                    F
                </span>

                <h2 id="login-dialog-title" className='m-0 font-display text-[22px] font-semibold'>
                    Sign in to FresherAI
                </h2>
                <p className='m-0 text-[14px] leading-[1.7] text-[var(--text-70)]'>
                    One account for the scorer, the builder, interviews and your roadmap.
                </p>

                <button
                    type="button"
                    onClick={handleGoogleAuth}
                    disabled={busy}
                    className='mt-[var(--space-2)] inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-[6px] rounded-[4px] border border-[var(--color-accent)] font-display text-[15px] font-semibold text-[var(--color-accent-700)] hover:bg-[color-mix(in_srgb,var(--color-accent)_12%,transparent)] disabled:cursor-wait disabled:opacity-45'>
                    {busy ? "Signing in…" : <>Continue with Google <ArrowRight size={16} strokeWidth={1.6} aria-hidden="true" /></>}
                </button>

                {error && (
                    <p role="alert" className='m-0 border-l-2 border-[var(--color-accent)] pl-[var(--space-3)] text-[13px] leading-[1.6] text-[var(--color-accent-800)]'>
                        {error}
                    </p>
                )}

                <p className='m-0 border-t border-[var(--color-divider)] pt-[var(--space-3)] text-[12px] text-[var(--text-55)]'>
                    Authentication by Firebase. We never see your password.
                </p>
            </div>
        </div>
    )
}

export default LoginModel

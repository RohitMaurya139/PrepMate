import { useEffect, useState } from 'react';
import { FiX } from "react-icons/fi";
import { motion } from "motion/react"
import { FcGoogle } from "react-icons/fc";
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

    return (
        <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-md px-4'>
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="login-dialog-title"
                className='relative w-full max-w-sm
        bg-[#0A0A0A]/80 backdrop-blur-2xl
        border border-white/10
        rounded-2xl
        overflow-hidden
        shadow-[0_8px_32px_rgba(0,0,0,0.25)]'>

                <div className='absolute inset-0 bg-gradient-to-br from-white/[0.08] via-transparent to-transparent pointer-events-none' />

                <div className='relative p-7'>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close sign-in"
                        title="Close"
                        className='absolute top-4 right-4
              text-white/30 hover:text-white
              transition-colors'><FiX size={16} /></button>

                    <h2 id="login-dialog-title" className='text-lg font-bold text-center mb-2 text-white'>
                        Sign In to {" "}
                        <span className='font-extrabold text-lg tracking-tight text-white'>FresherAI</span>
                    </h2>
                    <p className='text-white/45 text-center text-xs'>
                        Continue your AI interview journey
                    </p>

                    <div className='mt-7'>
                        <motion.button
                            type="button"
                            onClick={handleGoogleAuth}
                            disabled={busy}
                            whileHover={busy ? undefined : { scale: 1.04 }}
                            whileTap={busy ? undefined : { scale: 0.97 }}
                            className='w-full flex items-center justify-center gap-3 py-3 rounded-xl border border-white/15 bg-white/10 backdrop-blur-md hover:border-white/25 hover:bg-white/[0.14] shadow-inner transition-all disabled:opacity-60 disabled:cursor-wait'
                        >
                            <FcGoogle size={18} aria-hidden="true" />
                            <span className='text-white font-medium text-sm'>
                                {busy ? "Signing in…" : "Continue with Google"}
                            </span>
                        </motion.button>

                        {error && (
                            <p role="alert" className='mt-3 rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-center text-xs text-red-300'>
                                {error}
                            </p>
                        )}
                    </div>
                </div>

                <div className='relative border-t border-white/10 bg-black/30 p-4 text-center'>
                    <p className='text-white/30 text-xs'>
                        Secure authentication powered by Firebase
                    </p>
                </div>
            </div>
        </div>
    )
}

export default LoginModel

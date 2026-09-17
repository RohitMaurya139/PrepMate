import { motion } from "motion/react"
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FiMenu, FiX } from 'react-icons/fi'
import { GiTwoCoins } from 'react-icons/gi'
import PricingCard from '../components/PricingCard'
import api, { errorMessage } from '../utils/axios'
import { usePricing } from '../hooks/usePricing'
import {
    clearPendingPayment,
    isRetryableVerifyFailure,
    loadPendingPayment,
    savePendingPayment,
} from '../components/billing/pendingPayment'

const RAZORPAY_SCRIPT = "https://checkout.razorpay.com/v1/checkout.js"

/** localStorage, or null where the browser blocks it. */
const browserStorage = () => {
    try {
        return window.localStorage
    } catch {
        return null
    }
}

/**
 * Load Razorpay's checkout script on demand, once.
 *
 * It used to sit in index.html and therefore ran on every page in the app,
 * including ones with nothing to pay for. A failed load also used to leave its
 * <script> tag behind: the next attempt waited for a load event that had
 * already come and gone, and checkout hung on "Processing…" until a reload.
 * A failure now removes the tag and forgets the attempt, so the next click
 * starts clean.
 */
let razorpayLoading = null

const loadRazorpay = () => {
    if (window.Razorpay) return Promise.resolve()

    if (!razorpayLoading) {
        razorpayLoading = new Promise((resolve, reject) => {
            document.querySelector(`script[src="${RAZORPAY_SCRIPT}"]`)?.remove()

            const script = document.createElement("script")
            script.src = RAZORPAY_SCRIPT
            script.async = true
            script.onload = () => resolve()
            script.onerror = () => {
                script.remove()
                razorpayLoading = null
                reject(new Error("script failed"))
            }
            document.body.appendChild(script)
        })
    }

    return razorpayLoading
}

const plan = [
    {
        title: "Free",
        price: "Free",
        coins: 150,
        button: "Claimed Coins",
        popular: false,
        disabled: true,
        features: [
            "150 Interview Coins",
            "Resume Builder",
            "Resume Scorer",
            "Roadmap Generator",
        ],
    },
    {
        title: "Starter",
        price: "199",
        coins: 300,
        button: "Buy Now",
        popular: true,
        disabled: false,
        // Coins are spent per use, so no "unlimited" promises.
        features: [
            "300 Interview Coins",
            "Six full mock interviews",
            "Resume analysis & JD matching",
            "Roadmaps & AI writing help",
        ],
    },
];
function Billing({ user, setUser }) {
    const [showMenu, setShowMenu] = useState(false)
    const [processing, setProcessing] = useState(false)
    const [error, setError] = useState("")
    const [notice, setNotice] = useState("")

    const userId = user?.userId

    // A payment Razorpay approved that the server has not confirmed yet. Kept
    // until it is, so the user can always get the coins they paid for.
    const [pending, setPending] = useState(() => loadPendingPayment(browserStorage(), userId))

    // Prices come from the server that charges them, so this list cannot drift.
    const pricing = usePricing()

    const navigate = useNavigate()

    /**
     * Ask the server to verify a payment and credit its coins.
     *
     * Safe to repeat, because the server credits each order once. A failure
     * that may pass (a dropped connection, a server error) keeps the payment
     * for another attempt; only a refusal about the payment itself drops it.
     */
    const confirmPayment = async (payment, { leaveOnSuccess }) => {
        setError("")
        setNotice("")
        setProcessing(true)

        try {
            const result = await api.post("/api/billing/verify", payment)

            clearPendingPayment(browserStorage(), userId)
            setPending(null)

            if (typeof result.data?.interviewCoin === "number") {
                setUser((prev) => ({
                    ...prev, interviewCoin: result.data.interviewCoin
                }))
            }

            if (leaveOnSuccess) {
                navigate("/dashboard")
            } else {
                setNotice("Your earlier payment is confirmed and its coins are in your balance.")
            }
        } catch (verifyError) {
            if (isRetryableVerifyFailure(verifyError?.response?.status)) {
                setPending(payment)
            } else {
                clearPendingPayment(browserStorage(), userId)
                setPending(null)
            }

            setError(errorMessage(verifyError, "Payment verification failed."))
        } finally {
            setProcessing(false)
        }
    }

    // A payment left unconfirmed by an earlier visit (verification failed, or
    // the tab closed part-way) is confirmed again when the page opens. The
    // timer is cleared on cleanup, so StrictMode's double effect sends it once.
    useEffect(() => {
        if (!pending) return

        const timer = setTimeout(() => confirmPayment(pending, { leaveOnSuccess: false }), 0)

        return () => clearTimeout(timer)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const handlePayment = async (plan) => {
        if (plan.disabled || processing) return;

        setError("")
        setNotice("")
        setProcessing(true)

        try {
            await loadRazorpay()
        } catch {
            setError("The payment window could not load. Check your connection and try again.")
            setProcessing(false)
            return
        }

        try {
            const result = await api.post("/api/billing/create",
                { planId: plan.title.toLowerCase() })

            const options = {
                key: import.meta.env.VITE_RAZORPAY_KEY_ID,
                amount: result.data.order.amount,
                currency: result.data.order.currency,
                name: "FresherAI",
                description: `${plan.title} - ${plan.coins} Interview Coins`,
                order_id: result.data.order.id,

                /**
                 * Verification credits the coins server-side, as part of the
                 * signature check. The signed payment is saved first, so a
                 * verification that fails can be retried instead of leaving
                 * the user with a payment and no coins.
                 */
                handler: (response) => {
                    savePendingPayment(browserStorage(), userId, response)
                    return confirmPayment(response, { leaveOnSuccess: true })
                },

                modal: {
                    // Razorpay fires this when the user closes the checkout.
                    ondismiss: () => setProcessing(false),
                },


                theme: {
                    color: "#000000",
                },

            }


            const razorpay = new window.Razorpay(options);
            razorpay.open()


        } catch (createError) {
            setError(errorMessage(createError, "Could not start the payment."))
            setProcessing(false)
        }
    }
    return (
        <div className='min-h-screen bg-white text-[#0A0A0A]'>
            <motion.nav
                initial={{ y: -60, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.5, ease: "easeOut" }}
                className='sticky top-0 z-20 border-b border-black/8 bg-white/80 backdrop-blur-xl'>
                <div className='mx-auto flex h-12 max-w-7xl items-center justify-between px-3 sm:px-5'>
                    <div onClick={() => navigate("/dashboard")}
                        className='flex cursor-pointer items-center gap-1.5'>
                        <span className='text-sm font-extrabold sm:text-base text-[#0A0A0A]'>FresherAI</span>
                        <span className='hidden rounded bg-black/5 px-1.5 py-0.5 text-[10px] text-black/50 sm:block'>Interview Coins</span>
                    </div>

                    <button
                        type="button"
                        onClick={() => setShowMenu(!showMenu)}
                        aria-label={showMenu ? "Hide coin prices" : "Show coin prices"}
                        aria-expanded={showMenu}
                        className='flex h-8 w-8 items-center justify-center rounded-lg border border-black/15 text-black/60 transition hover:border-black/35 hover:text-[#0A0A0A]'>
                        {showMenu ? <FiX size={16} /> : <FiMenu size={16} />}


                    </button>

                    {showMenu && (
                        <>
                            <div onClick={() => setShowMenu(false)} className='fixed inset-0 z-30 bg-black/20 lg:hidden' />

                            <div className='absolute right-1 top-11 z-40 w-[240px] max-w-[calc(100vw-24px)] rounded-xl overflow-hidden bg-[#000000]/90 backdrop-blur-2xl border border-white/10 p-3.5 shadow-[0_8px_32px_rgba(0,0,0,0.25)]'>
                                <div className='absolute inset-0 bg-gradient-to-br from-white/[0.08] via-transparent to-transparent pointer-events-none' />

                                <div className='relative flex items-center gap-2 border-b border-white/10 pb-3'>

                                    <div className='flex h-9 w-9 items-center justify-center rounded-lg bg-yellow-500/15 border border-yellow-400/20'>
                                        <GiTwoCoins className='text-yellow-400 text-sm' />
                                    </div>

                                    <div>
                                        <p className="text-[10px] text-white/40">
                                            Available Coins
                                        </p>
                                        <h3 className='text-lg font-bold text-white'>{user?.interviewCoin}</h3>
                                    </div>

                                </div>

                                <div className='relative mt-3.5 space-y-1.5'>
                                    {Object.values(pricing).map((item) => (
                                        <div key={item.action} className='flex items-center justify-between gap-2 rounded-lg bg-white/5 border border-white/8 px-2.5 py-1.5'>
                                            <span className="text-xs text-white/70">
                                                {item.label}
                                                {item.coinsByQuestions && (
                                                    <span className='text-white/40'> ({Object.keys(item.coinsByQuestions).join("/")} questions)</span>
                                                )}
                                            </span>
                                            <span className="text-xs font-bold text-red-400 whitespace-nowrap">
                                                {item.coinsByQuestions
                                                    ? `-${Object.values(item.coinsByQuestions).join(" / ")}`
                                                    : `-${item.coins}`}
                                            </span>
                                        </div>
                                    ))}

                                </div>

                                <div className='relative mt-3.5 rounded-lg border border-violet-400/20 bg-violet-500/10 p-2.5'>
                                    <p className="text-[10px] leading-4 text-violet-300">
                                        AI features use Interview Coins. Building your resume
                                        and downloading PDFs are free.
                                    </p>

                                </div>
                            </div>

                        </>
                    )}

                </div>

            </motion.nav>

            <div className='mx-auto max-w-4xl px-4 py-6'>

                <div className='text-center'>
                    <h1 className="text-3xl font-bold text-[#0A0A0A]">
                        Interview Coins
                    </h1>
                    <p className="mt-2 text-sm text-black/45">
                        Use coins for Resume Scoring, Resume Builder, AI Interviews, and Roadmap Generation.
                    </p>
                </div>

                {error && (
                    <p role="alert" className='mx-auto mt-6 max-w-md rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-center text-xs text-red-700'>
                        {error}
                    </p>
                )}

                {notice && (
                    <p role="status" className='mx-auto mt-6 max-w-md rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-center text-xs text-emerald-700'>
                        {notice}
                    </p>
                )}

                {pending && (
                    <div className='mx-auto mt-4 flex max-w-md flex-col items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-center text-xs text-amber-800'>
                        <p>A payment of yours has not been confirmed yet. Confirming again will not charge you twice.</p>
                        <button
                            type="button"
                            onClick={() => confirmPayment(pending, { leaveOnSuccess: true })}
                            disabled={processing}
                            className='rounded-md bg-black px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50'>
                            {processing ? "Confirming…" : "Confirm payment"}
                        </button>
                    </div>
                )}

                <div className='mt-8 grid place-items-center gap-3 md:grid-cols-2'>
                    {plan.map((plan) => (
                        <PricingCard key={plan.title}
                            {...plan}
                            onBuy={() => handlePayment(plan)}
                            busy={processing} />
                    ))
                    }

                </div>
            </div>

        </div>
    )
}

export default Billing

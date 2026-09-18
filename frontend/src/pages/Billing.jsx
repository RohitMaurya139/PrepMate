import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, Check } from 'lucide-react'
import AppShell from '../components/AppShell'
import PricingCard from '../components/PricingCard'
import SectionHeading from '../components/SectionHeading'
import { button, NOTICE } from '../components/controls'
import { getPaymentHistory } from '../apis/billing.api'
import api, { errorMessage } from '../utils/axios'
import { usePlans, usePricing } from '../hooks/usePricing'
import { ledgerRows, planFeatures, priceRows } from '../components/billing/billingView'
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

/** What the sign-up grant stands for: the parts of FresherAI that never cost a coin. */
const FREE_FEATURES = [
    "The resume builder, with PDF and Word downloads",
    "Five saved resumes",
    "The keyword check in JD match",
]

function Billing({ user, setUser, onSignOut }) {
    const [processing, setProcessing] = useState(false)
    const [error, setError] = useState("")
    const [notice, setNotice] = useState("")

    const userId = user?.userId

    // A payment Razorpay approved that the server has not confirmed yet. Kept
    // until it is, so the user can always get the coins they paid for.
    const [pending, setPending] = useState(() => loadPendingPayment(browserStorage(), userId))

    // Prices and plans come from the server that charges them, so this page cannot drift.
    const pricing = usePricing()
    const { plans: serverPlans, loaded: plansLoaded } = usePlans()
    const [history, setHistory] = useState([])

    const navigate = useNavigate()
    const location = useLocation()

    const starter = serverPlans.find((item) => item.id === "starter")

    // The cards Checkout is started from. handlePayment reads `title` as the
    // plan id and `coins` for Razorpay's description, as it always has.
    const plan = [
        { title: "Free", heading: "Given at sign-up", price: "Free", button: "Already claimed", disabled: true, features: FREE_FEATURES },
        ...(starter
            ? [{
                title: starter.label,
                price: `₹${starter.amount}`,
                priceNote: "one-off",
                coins: starter.interviewCoins,
                button: `Buy ${starter.interviewCoins} coins`,
                popular: true,
                disabled: false,
                features: planFeatures(starter, pricing),
            }]
            : []),
    ]

    // Purchases, re-read when an earlier payment is confirmed on this page.
    useEffect(() => {
        let cancelled = false

        getPaymentHistory()
            .then((payments) => { if (!cancelled) setHistory(payments) })
            .catch(() => {})

        return () => { cancelled = true }
    }, [notice])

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


                // --color-accent, so the checkout matches the page it opens over.
                theme: {
                    color: "#b68235",
                },

            }


            const razorpay = new window.Razorpay(options);
            razorpay.open()


        } catch (createError) {
            setError(errorMessage(createError, "Could not start the payment."))
            setProcessing(false)
        }
    }
    const balance = user?.interviewCoin
    const shortfall = location.state?.shortfall
    const rows = priceRows(pricing)
    const ledger = ledgerRows(history)

    return (
        <AppShell user={user} onSignOut={onSignOut ?? (() => setUser(null))}>
            <div className='max-w-[1000px] px-[var(--space-3)] py-[var(--space-6)] md:p-[var(--space-8)]'>
                {/* Arrived at from an action that could not be paid for: say which, and that nothing was taken. */}
                {shortfall && (
                    <section className={`${NOTICE} mb-[var(--space-6)] flex flex-wrap items-start gap-[var(--space-3)]`}>
                        <AlertCircle size={18} strokeWidth={1.8} className='mt-[3px] shrink-0 text-[var(--color-accent-700)]' aria-hidden='true' />
                        <div className='min-w-0 flex-1'>
                            <p className='m-0 mb-[3px] font-display text-[17px] font-semibold'>Not enough coins for {shortfall.what}</p>
                            <p className='m-0 text-[14px] leading-[1.7] text-[var(--text-78)]'>{shortfall.detail} Nothing was charged.</p>
                        </div>
                        {shortfall.back && (
                            <Link to={shortfall.back} className='whitespace-nowrap text-[13px] text-[var(--color-accent-700)] underline underline-offset-2'>
                                {shortfall.backLabel ?? "Go back"}
                            </Link>
                        )}
                    </section>
                )}

                <header className='relative grid items-center gap-[var(--space-6)] overflow-hidden rounded-[4px] bg-[var(--color-ink)] p-[var(--space-6)] text-[var(--ink-text)] md:grid-cols-[auto_minmax(0,1fr)] md:gap-[var(--space-8)]'>
                    <span aria-hidden='true' className='tnum pointer-events-none absolute right-[var(--space-5)] top-[-24px] font-display text-[170px] leading-none text-[var(--color-accent)] opacity-10'>
                        {balance ?? ""}
                    </span>
                    <div className='relative md:border-r md:border-[var(--ink-rule-strong)] md:pr-[var(--space-8)]'>
                        <p className='m-0 mb-[var(--space-1)] text-[10px] uppercase tracking-[0.12em] text-[var(--color-accent-300)]'>Balance</p>
                        <p className='tnum m-0 font-display text-[64px] font-normal leading-[0.9]'>{balance ?? "—"}</p>
                        <p className='m-0 mt-[6px] text-[12px] text-[var(--ink-text-55)]'>coins</p>
                    </div>
                    <div className='relative'>
                        <h1 className='m-0 mb-[var(--space-2)] font-display text-[24px] font-normal leading-[1.15] md:text-[28px]'>
                            Coins pay for the AI work, and nothing else
                        </h1>
                        <p className='m-0 max-w-[56ch] text-[15px] leading-[1.75] text-[var(--ink-text-85)]'>
                            Building a resume, keeping five of them, downloading a PDF or Word file and running the keyword check
                            are all free. Coins are taken when a model is asked to do something, and given back in full if it fails.
                        </p>
                    </div>
                </header>

                {error && (
                    <p role="alert" className='m-0 mt-[var(--space-5)] border-l-2 border-[var(--color-accent)] pl-[var(--space-3)] text-[14px] leading-[1.6] text-[var(--color-accent-800)]'>
                        {error}
                    </p>
                )}

                {notice && (
                    <p role="status" className='m-0 mt-[var(--space-5)] flex items-start gap-[var(--space-2)] text-[14px] leading-[1.6] text-[var(--color-accent-700)]'>
                        <Check size={16} strokeWidth={1.8} className='mt-[3px] shrink-0' aria-hidden='true' />
                        {notice}
                    </p>
                )}

                {pending && (
                    <div className={`${NOTICE} mt-[var(--space-5)] flex flex-wrap items-center justify-between gap-[var(--space-3)]`}>
                        <p className='m-0'>A payment of yours has not been confirmed yet. Confirming again will not charge you twice.</p>
                        <button
                            type="button"
                            onClick={() => confirmPayment(pending, { leaveOnSuccess: true })}
                            disabled={processing}
                            className={button("primary", "sm")}>
                            {processing ? "Confirming…" : "Confirm payment"}
                        </button>
                    </div>
                )}

                <section aria-labelledby="top-up" className='mt-[var(--space-8)]'>
                    <SectionHeading id="top-up" title="Top up" size="lg"
                        aside={<span className='hidden sm:inline'>Paid through Razorpay · UPI, card or netbanking</span>} />
                    <p className='m-0 -mt-[var(--space-2)] mb-[var(--space-4)] text-[12px] text-[var(--text-55)] sm:hidden'>Paid through Razorpay · UPI, card or netbanking</p>

                    <div className='grid gap-[var(--space-4)] sm:grid-cols-[repeat(auto-fit,minmax(280px,1fr))]'>
                        {plan.map((plan) => (
                            <PricingCard key={plan.title}
                                {...plan}
                                onBuy={() => handlePayment(plan)}
                                busy={processing} />
                        ))}
                    </div>

                    {plansLoaded && !starter && (
                        <p role="alert" className='m-0 mt-[var(--space-3)] text-[13px] text-[var(--color-accent-800)]'>
                            The coin plans could not be loaded. Reload the page to try again.
                        </p>
                    )}
                </section>

                <section aria-labelledby="action-prices" className='mt-[var(--space-8)]'>
                    <SectionHeading id="action-prices" title="What each action costs" size="lg" />

                    <div>
                        <table className='w-full border-collapse text-[14px]'>
                            <thead>
                                <tr>
                                    {["Action", "Where", "Coins"].map((heading) => (
                                        <th key={heading} scope="col"
                                            className={`border-b border-[var(--color-text)] py-[var(--space-2)] font-display text-[13px] font-semibold uppercase tracking-[0.04em] ${heading === "Coins" ? "text-right" : "pr-[var(--space-3)] text-left"} ${heading === "Where" ? "hidden sm:table-cell" : ""}`}>
                                            {heading}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {rows.length === 0 && (
                                    <tr>
                                        <td colSpan={3} className='border-b border-[var(--color-divider)] py-[var(--space-2)] text-[var(--text-60)]'>Loading prices…</td>
                                    </tr>
                                )}
                                {rows.map((row) => (
                                    <tr key={row.action}>
                                        <td className='border-b border-[var(--color-divider)] py-[var(--space-2)] pr-[var(--space-3)]'>
                                            {row.label}
                                            {/* On a phone the table is two-line rows: where it is used goes under the name. */}
                                            <span className='block text-[13px] text-[var(--text-60)] sm:hidden'>{row.where}</span>
                                        </td>
                                        <td className='hidden border-b border-[var(--color-divider)] py-[var(--space-2)] pr-[var(--space-3)] text-[var(--text-60)] sm:table-cell'>{row.where}</td>
                                        <td className='tnum whitespace-nowrap border-b border-[var(--color-divider)] py-[var(--space-2)] text-right'>{row.coins}</td>
                                    </tr>
                                ))}
                                <tr>
                                    <td className='border-b border-[var(--color-divider)] py-[var(--space-2)] pr-[var(--space-3)]'>
                                        Everything else
                                        <span className='block text-[13px] text-[var(--text-60)] sm:hidden'>Drafts, saved resumes, PDF and Word downloads, the keyword check</span>
                                    </td>
                                    <td className='hidden border-b border-[var(--color-divider)] py-[var(--space-2)] pr-[var(--space-3)] text-[var(--text-60)] sm:table-cell'>
                                        Drafts, saved resumes, PDF and Word downloads, the keyword check
                                    </td>
                                    <td className='border-b border-[var(--color-divider)] py-[var(--space-2)] text-right text-[var(--color-accent-700)]'>Free</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </section>

                {/* Purchases only: the billing service keeps payments, and what coins are spent on is not recorded here. */}
                {ledger.length > 0 && (
                    <section aria-labelledby="payments" className='mt-[var(--space-8)] border-t border-[var(--color-divider)] pt-[var(--space-4)]'>
                        <h2 id="payments" className='m-0 mb-[var(--space-3)] font-display text-[20px] font-semibold'>Your payments</h2>
                        <table className='w-full border-collapse text-[14px]'>
                            <tbody>
                                {ledger.map((row) => (
                                    <tr key={row.id}>
                                        <td className='whitespace-nowrap border-b border-[var(--color-divider)] py-[var(--space-2)] pr-[var(--space-3)] text-[var(--text-60)]'>{row.date}</td>
                                        <td className='border-b border-[var(--color-divider)] py-[var(--space-2)] pr-[var(--space-3)]'>
                                            {row.text}
                                            {row.note && <span className='text-[var(--text-60)]'> · {row.note}</span>}
                                        </td>
                                        <td className='tnum border-b border-[var(--color-divider)] py-[var(--space-2)] text-right text-[var(--color-accent-700)]'>{row.delta}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </section>
                )}
            </div>
        </AppShell>
    )
}

export default Billing

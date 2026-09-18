import { Check } from 'lucide-react'
import { button as buttonClass } from './controls'

/**
 * One way to get coins, as a bordered card: the plan name as a kicker, the
 * coins, the price, what they buy, and the button.
 *
 * The featured plan (`popular`) carries an accent border and a "Most bought"
 * label notched into its top rule; it was a violet glow on black. A disabled
 * plan (the sign-up grant) fades through the button's own :disabled rule.
 */
function PricingCard({
    title,
    heading,
    price,
    priceNote,
    coins,
    button,
    features,
    popular,
    disabled,
    onBuy,
    busy = false,
}) {
    return (
        <article
            className={`relative flex flex-col gap-[var(--space-3)] rounded-[4px] border p-[var(--space-5)] ${
                popular ? 'border-[var(--color-accent)] shadow-[var(--shadow-sm)]' : 'border-[var(--color-divider)]'
            }`}
        >
            {popular && (
                <span className='absolute left-[var(--space-5)] top-[-10px] bg-[var(--color-paper)] px-[6px] text-[10px] uppercase tracking-[0.1em] text-[var(--color-accent-800)]'>
                    Most bought
                </span>
            )}

            <div>
                <p className={`m-0 mb-[var(--space-1)] text-[10px] uppercase tracking-[0.1em] ${popular ? 'text-[var(--color-accent-700)]' : 'text-[var(--text-55)]'}`}>
                    {title}
                </p>
                <h3 className='tnum m-0 mb-[6px] font-display text-[22px] font-semibold'>{heading ?? `${coins} coins`}</h3>
                <p className={`tnum m-0 font-display ${disabled ? 'text-[20px] text-[var(--text-60)]' : 'text-[26px]'}`}>
                    {price}
                    {priceNote && <span className='ml-[6px] font-sans text-[13px] text-[var(--text-55)]'>{priceNote}</span>}
                </p>
            </div>

            <ul className='m-0 flex flex-1 list-none flex-col gap-[6px] p-0 text-[13px] leading-[1.6]'>
                {features.map((feature) => (
                    <li key={feature} className='grid grid-cols-[16px_minmax(0,1fr)] gap-[var(--space-2)]'>
                        <Check size={14} strokeWidth={1.8} className='mt-[3px] text-[var(--color-accent-700)]' aria-hidden='true' />
                        <span>{feature}</span>
                    </li>
                ))}
            </ul>

            <button type='button' disabled={disabled || busy} onClick={onBuy}
                className={`${buttonClass(popular ? 'primary' : 'secondary')} min-h-[44px] w-full`}>
                {busy && !disabled ? 'Processing…' : button}
            </button>
        </article>
    )
}

export default PricingCard

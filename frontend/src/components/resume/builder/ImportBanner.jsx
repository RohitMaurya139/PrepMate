import { Link } from 'react-router-dom'
import { NOTICE } from '../../controls'
import { BUTTON, PRIMARY_BUTTON } from './styles.js'

/**
 * Progress and failures of "Import resume". Editing is paused while an import
 * runs, so it can always be cancelled; a failed import offers a retry and,
 * when an analysis is loaded, the quick import that needs no AI.
 */
function ImportBanner({ status, message, code, onCancel, onRetry, onQuickImport, onDismiss }) {
    return (
        <div className='px-[var(--space-4)] md:px-[var(--space-6)]'>
            <div role='status' aria-live='polite'>
                {status === 'loading' && (
                    <div className='mt-[var(--space-3)] flex flex-wrap items-center justify-between gap-[var(--space-3)] rounded-[4px] border border-[var(--color-divider)] bg-[var(--surface-55)] px-[var(--space-4)] py-[var(--space-3)]'>
                        <div className='flex min-w-0 items-center gap-[var(--space-3)]'>
                            <span aria-hidden='true'
                                className='h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-[var(--color-divider)] border-t-[var(--color-accent)] motion-reduce:animate-none' />
                            <p className='m-0 text-[14px] text-[var(--text-70)]'>Reading your uploaded resume. This can take up to a minute.</p>
                        </div>
                        <button type='button' onClick={onCancel} className={BUTTON}>Cancel</button>
                    </div>
                )}
            </div>

            {status === 'error' && (
                <div role='alert' className={`${NOTICE} mt-[var(--space-3)] flex flex-col gap-[var(--space-3)] lg:flex-row lg:items-center lg:justify-between`}>
                    <div className='min-w-0'>
                        <p className='m-0'>{message}</p>
                        {onQuickImport && code !== 'RESUME_REQUIRED' && (
                            <p className='m-0 mt-[4px] text-[12px] text-[var(--text-70)]'>
                                Quick import copies your analysed resume as it is, without separate dates and bullets.
                            </p>
                        )}
                    </div>
                    <div className='flex flex-wrap gap-[var(--space-2)]'>
                        {code === 'RESUME_REQUIRED' ? (
                            <Link to='/scorer' className={PRIMARY_BUTTON}>Go to Resume Scorer</Link>
                        ) : (
                            <>
                                <button type='button' onClick={onRetry} className={PRIMARY_BUTTON}>Try again</button>
                                {onQuickImport && <button type='button' onClick={onQuickImport} className={BUTTON}>Quick import</button>}
                            </>
                        )}
                        <button type='button' onClick={onDismiss} className={BUTTON}>Dismiss</button>
                    </div>
                </div>
            )}
        </div>
    )
}

export default ImportBanner

import { Link } from 'react-router-dom'
import { BUTTON, PRIMARY_BUTTON } from './styles.js'

/**
 * Progress and failures of "Import resume". Editing is paused while an import
 * runs, so it can always be cancelled; a failed import offers a retry and,
 * when an analysis is loaded, the quick import that needs no AI.
 */
function ImportBanner({ status, message, code, onCancel, onRetry, onQuickImport, onDismiss }) {
    return (
        <div className='px-3 sm:px-5'>
            <div role='status' aria-live='polite' className='mx-auto max-w-[1440px]'>
                {status === 'loading' && (
                    <div className='mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-black/10 bg-[#FAFAFA] px-4 py-3'>
                        <div className='flex min-w-0 items-center gap-3'>
                            <span aria-hidden='true'
                                className='h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-black/15 border-t-black motion-reduce:animate-none' />
                            <p className='text-sm text-black/70'>Reading your uploaded resume. This can take up to a minute.</p>
                        </div>
                        <button type='button' onClick={onCancel} className={BUTTON}>Cancel</button>
                    </div>
                )}
            </div>

            {status === 'error' && (
                <div role='alert' className='mx-auto mt-3 flex max-w-[1440px] flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 lg:flex-row lg:items-center lg:justify-between'>
                    <div className='min-w-0'>
                        <p className='text-sm text-amber-900'>{message}</p>
                        {onQuickImport && code !== 'RESUME_REQUIRED' && (
                            <p className='mt-1 text-xs text-amber-900/75'>
                                Quick import copies your analysed resume as it is, without separate dates and bullets.
                            </p>
                        )}
                    </div>
                    <div className='flex flex-wrap gap-2'>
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

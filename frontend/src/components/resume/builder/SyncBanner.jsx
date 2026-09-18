import { useState } from 'react'
import { NOTICE } from '../../controls'
import { BUTTON, PRIMARY_BUTTON } from './styles.js'

/**
 * Amber, red and grey boxes before. Now a problem that needs the user (a
 * conflict, a refused save) is the accent notice, and a routine wait (saves
 * queued offline) is a quiet surface panel; the words carry the difference.
 */
const TONES = {
    notice: NOTICE,
    quiet: 'rounded-[4px] border border-[var(--color-divider)] bg-[var(--surface-55)] px-[var(--space-4)] py-[var(--space-3)] text-[14px] leading-[1.7]',
}

function Banner({ role, tone, title, detail, problem, children }) {
    return (
        <div className='px-[var(--space-3)] md:px-[var(--space-6)]'>
            <div role={role}
                className={`mt-[var(--space-3)] flex flex-col gap-[var(--space-3)] lg:flex-row lg:items-center lg:justify-between ${TONES[tone]}`}>
                <div className='min-w-0'>
                    <p className='m-0 font-display text-[15px] font-semibold'>{title}</p>
                    {detail && <p className='m-0 mt-[4px] text-[12px] leading-[1.6] text-[var(--text-70)]'>{detail}</p>}
                    {problem && <p className='m-0 mt-[4px] text-[12px] leading-[1.6] text-[var(--color-accent-800)]'>{problem}</p>}
                </div>
                <div className='flex shrink-0 flex-wrap gap-[var(--space-2)]'>{children}</div>
            </div>
        </div>
    )
}

/**
 * Saving problems that need the user, under the header on every screen size:
 * - a newer version saved in another tab or on another device: load it, or keep this one
 * - saves waiting for the connection or the server, kept on this device meanwhile
 * - a save the account refused
 *
 * Routine progress ("Saving…", "All changes saved") stays in the header. Keyed
 * by status where it is used, so a message from one problem never lingers on the next.
 */
function SyncBanner({ saved }) {
    const [busy, setBusy] = useState('')
    const [problem, setProblem] = useState('')

    const act = async (kind, action) => {
        setBusy(kind)
        setProblem('')

        const result = await action()

        setBusy('')
        if (!result.ok) setProblem(result.message)
    }

    if (saved.status === 'conflict') {
        const loadLatest = () => {
            if (!window.confirm('Load the latest version? The changes made here since it was saved will be lost.')) return

            act('latest', saved.loadLatest)
        }

        return (
            <Banner role='alert' tone='notice' problem={problem}
                title='This resume was changed in another tab or on another device.'
                detail='Load latest shows that version instead of this one. Keep mine saves this version over it.'>
                <button type='button' onClick={loadLatest} disabled={Boolean(busy)} className={BUTTON}>
                    {busy === 'latest' ? 'Loading…' : 'Load latest'}
                </button>
                <button type='button' onClick={() => act('mine', saved.keepMine)} disabled={Boolean(busy)} className={PRIMARY_BUTTON}>
                    Keep mine
                </button>
            </Banner>
        )
    }

    if (saved.status === 'offline') {
        return (
            <Banner role='status' tone='quiet'
                title={saved.ready ? 'Your latest changes aren’t saved to your account yet.' : 'Your saved resumes couldn’t be loaded.'}
                detail={saved.ready
                    ? 'They’re kept on this device, and saving tries again automatically.'
                    : 'You can keep editing: changes are kept on this device, and loading tries again automatically.'}>
                <button type='button' onClick={saved.retry} className={BUTTON}>Try now</button>
            </Banner>
        )
    }

    if (saved.status === 'error') {
        return (
            <Banner role='alert' tone='notice'
                title={saved.message || 'This resume couldn’t be saved to your account.'}
                detail='Your changes are kept on this device.'>
                <button type='button' onClick={saved.retry} className={BUTTON}>Try again</button>
            </Banner>
        )
    }

    return null
}

export default SyncBanner

import { useState } from 'react'
import { BUTTON, PRIMARY_BUTTON } from './styles.js'

const TONES = {
    amber: 'border-amber-200 bg-amber-50 text-amber-950',
    red: 'border-red-200 bg-red-50 text-red-900',
    grey: 'border-black/10 bg-[#FAFAFA] text-black/80',
}

function Banner({ role, tone, title, detail, problem, children }) {
    return (
        <div className='px-3 sm:px-5'>
            <div role={role}
                className={`mx-auto mt-3 flex max-w-[1440px] flex-col gap-3 rounded-xl border px-4 py-3 lg:flex-row lg:items-center lg:justify-between ${TONES[tone]}`}>
                <div className='min-w-0'>
                    <p className='text-sm font-semibold'>{title}</p>
                    {detail && <p className='mt-1 text-xs leading-5 opacity-80'>{detail}</p>}
                    {problem && <p className='mt-1 text-xs leading-5 text-red-700'>{problem}</p>}
                </div>
                <div className='flex shrink-0 flex-wrap gap-2'>{children}</div>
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
            <Banner role='alert' tone='amber' problem={problem}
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
            <Banner role='status' tone='grey'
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
            <Banner role='alert' tone='red'
                title={saved.message || 'This resume couldn’t be saved to your account.'}
                detail='Your changes are kept on this device.'>
                <button type='button' onClick={saved.retry} className={BUTTON}>Try again</button>
            </Banner>
        )
    }

    return null
}

export default SyncBanner

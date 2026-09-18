import { Component } from 'react'

import { AlertTriangle } from 'lucide-react'

import { button } from './controls'
import { isChunkLoadError, reloadOnce } from '../utils/chunkReload'

/**
 * Catches a render error anywhere in the app instead of leaving a blank page.
 *
 * A page file removed by a deploy reloads the page once, which picks up the new
 * build. Any other error, or a page file still missing after that reload, shows
 * a message with a Reload button.
 */
export default class AppErrorBoundary extends Component {
  state = { error: null, reloading: false }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    if (isChunkLoadError(error) && reloadOnce()) {
      this.setState({ reloading: true })
      return
    }

    console.error('[app] render failed', error, info?.componentStack)
  }

  render() {
    const { error, reloading } = this.state

    if (!error) return this.props.children

    if (reloading) {
      return (
        <p role="status" className="m-0 flex min-h-screen items-center justify-center bg-[var(--color-paper)] px-[var(--space-4)] text-[14px] text-[var(--text-60)]">
          Loading the latest version…
        </p>
      )
    }

    const updated = isChunkLoadError(error)

    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--color-paper)] px-[var(--space-4)] text-[var(--color-text)]">
        <div role="alert" className="w-full max-w-md rounded-[4px] border border-[var(--color-divider)] p-[var(--space-6)]">
          <AlertTriangle size={20} strokeWidth={1.6} className="text-[var(--color-accent-700)]" aria-hidden="true" />
          <h1 className="m-0 mt-[var(--space-3)] font-display text-[21px] font-semibold">
            {updated ? 'FresherAI has been updated' : 'Something went wrong'}
          </h1>

          <p className="m-0 mt-[var(--space-2)] text-[14px] leading-[1.7] text-[var(--text-70)]">
            {updated
              ? "This page couldn't load because a new version was released. Reload to continue."
              : 'This page hit an unexpected error. Reloading usually fixes it.'}
          </p>

          <button
            type="button"
            onClick={() => window.location.reload()}
            className={`${button("primary")} mt-[var(--space-5)] min-h-[44px]`}
          >
            Reload
          </button>
        </div>
      </main>
    )
  }
}

import { Component } from 'react'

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
        <p role="status" className="min-h-screen flex items-center justify-center px-4 text-sm text-gray-600">
          Loading the latest version…
        </p>
      )
    }

    const updated = isChunkLoadError(error)

    return (
      <main className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <div role="alert" className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-sm sm:p-8">
          <h1 className="text-xl font-semibold text-gray-900">
            {updated ? 'FresherAI has been updated' : 'Something went wrong'}
          </h1>

          <p className="mt-2 text-sm text-gray-600">
            {updated
              ? "This page couldn't load because a new version was released. Reload to continue."
              : 'This page hit an unexpected error. Reloading usually fixes it.'}
          </p>

          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 inline-flex items-center justify-center rounded-lg bg-black px-5 py-2.5 text-sm font-medium text-white hover:bg-gray-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2"
          >
            Reload
          </button>
        </div>
      </main>
    )
  }
}

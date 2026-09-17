/**
 * Checks the settings a production build is made with.
 *
 * Vite copies every VITE_* value into the JavaScript it ships. A build made with
 * the development .env therefore sends real visitors' API calls to
 * http://localhost:8000 -- their own machine -- and nobody can sign in.
 * vite.config.js runs this for production builds and stops the build with the
 * list of problems instead.
 *
 * Pure (the variables come in as an argument), so it can be unit tested and
 * linted with the same browser globals as the rest of the frontend.
 */

export const REQUIRED_VARIABLES = ['VITE_BACKEND_URL', 'VITE_FIREBASE_APIKEY', 'VITE_RAZORPAY_KEY_ID']

const LOOPBACK_HOSTS = new Set(['localhost', '0.0.0.0', '[::1]'])

const isLoopback = (hostname) =>
  LOOPBACK_HOSTS.has(hostname) || hostname.endsWith('.localhost') || /^127(\.\d{1,3}){3}$/.test(hostname)

/** What is wrong with the variables a production build would ship, one sentence each. Empty when the build can go ahead. */
export const checkBuildEnv = (env = {}) => {
  const problems = []

  for (const name of REQUIRED_VARIABLES) {
    if (!String(env[name] ?? '').trim()) problems.push(`${name} is not set.`)
  }

  const backend = String(env.VITE_BACKEND_URL ?? '').trim()

  if (!backend) return problems

  let url

  try {
    url = new URL(backend)
  } catch {
    problems.push(`VITE_BACKEND_URL is not a valid URL ("${backend}").`)
    return problems
  }

  if (url.protocol !== 'https:') {
    problems.push(
      `VITE_BACKEND_URL must use https ("${backend}"): an https page can't call an http API, and the session cookie is secure-only.`
    )
  }

  if (isLoopback(url.hostname)) {
    problems.push(`VITE_BACKEND_URL points at this machine ("${url.hostname}"), so every visitor's browser would call itself.`)
  }

  return problems
}

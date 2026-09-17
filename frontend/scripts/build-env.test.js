import { test } from 'node:test'
import assert from 'node:assert/strict'

import { REQUIRED_VARIABLES, checkBuildEnv } from './build-env.js'

const VALID = {
  VITE_BACKEND_URL: 'https://api.fresherai.example',
  VITE_FIREBASE_APIKEY: 'firebase-web-api-key',
  VITE_RAZORPAY_KEY_ID: 'razorpay-key-id',
}

test('a production build with every variable set to real values can go ahead', () => {
  assert.deepEqual(checkBuildEnv(VALID), [])
})

test('each missing or blank variable is named', () => {
  for (const name of REQUIRED_VARIABLES) {
    const problems = checkBuildEnv({ ...VALID, [name]: '   ' })

    assert.equal(problems.length, 1, name)
    assert.match(problems[0], new RegExp(`^${name} is not set`))
  }

  assert.equal(checkBuildEnv({}).length, REQUIRED_VARIABLES.length)
})

test('the development API address is refused twice over: http, and this machine', () => {
  const problems = checkBuildEnv({ ...VALID, VITE_BACKEND_URL: 'http://localhost:8000' })

  assert.equal(problems.length, 2)
  assert.match(problems[0], /must use https/)
  assert.match(problems[1], /points at this machine \("localhost"\)/)
})

test('every loopback spelling counts as this machine', () => {
  for (const address of ['https://127.0.0.1:8000', 'https://[::1]:8000', 'https://0.0.0.0', 'https://api.localhost']) {
    const problems = checkBuildEnv({ ...VALID, VITE_BACKEND_URL: address })

    assert.equal(problems.length, 1, address)
    assert.match(problems[0], /points at this machine/, address)
  }
})

test('a public API over plain http is refused', () => {
  const problems = checkBuildEnv({ ...VALID, VITE_BACKEND_URL: 'http://api.fresherai.example' })

  assert.equal(problems.length, 1)
  assert.match(problems[0], /must use https/)
})

test('an address that is not a URL is refused', () => {
  const problems = checkBuildEnv({ ...VALID, VITE_BACKEND_URL: 'api.fresherai.example' })

  assert.equal(problems.length, 1)
  assert.match(problems[0], /not a valid URL/)
})

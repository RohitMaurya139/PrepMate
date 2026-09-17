import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

import { checkBuildEnv } from './scripts/build-env.js'

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  // A production build ships the VITE_* values inside its JavaScript, so refuse
  // one that is missing them or points at a local API. Values exported in the
  // shell win over the .env files. `npm run build:dev` builds with the
  // development settings for a local check.
  if (command === 'build' && mode === 'production') {
    const problems = checkBuildEnv(loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), 'VITE_'))

    if (problems.length) {
      throw new Error(
        `This production build would not work for real visitors:\n  - ${problems.join('\n  - ')}\n` +
          'Set these in the shell or in frontend/.env.production (README: "Deploying the frontend"), ' +
          'or run `npm run build:dev` for a local build with the development settings.'
      )
    }
  }

  return {
    plugins: [react(), tailwindcss()],
  }
})

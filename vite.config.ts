import { execSync } from 'node:child_process'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Version affichée en bas de page : date et numéro du commit mis en ligne.
function appVersion() {
  const git = (args: string) => {
    try { return execSync(`git ${args}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch { return '' }
  }
  const commitDate = git('log -1 --format=%cI')
  const date = (commitDate ? new Date(commitDate) : new Date())
    .toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Paris' })
  const commit = (process.env.VERCEL_GIT_COMMIT_SHA || git('rev-parse HEAD')).slice(0, 7)
  return commit ? `${date} (${commit})` : date
}

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(appVersion()) },
})

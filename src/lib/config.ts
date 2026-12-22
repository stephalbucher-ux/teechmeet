/** Adresse officielle de l'application (celle reliée à la base de données). */
export const OFFICIAL_URL = 'https://teechmeet-7fkz.vercel.app'
/** Ancienne adresse, sans base de données : elle renvoie vers l'adresse officielle. */
const OLD_HOST = 'teechmeet.vercel.app'

const env = import.meta.env
export const hasDatabase = Boolean(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY)
/** La démo doit être demandée (VITE_DEMO=true) ; elle reste automatique en développement. */
const demoAllowed = env.DEV || env.VITE_DEMO === 'true'

/** Site en ligne sans base de données : ne jamais ouvrir la démo à la place d'un vrai compte. */
export const notConfigured = !hasDatabase && !demoAllowed
export const mustRedirect = notConfigured && window.location.hostname === OLD_HOST

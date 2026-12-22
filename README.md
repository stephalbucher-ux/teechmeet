# 🍎 Teachmeet

Prise de rendez-vous parents-enseignants pour l'école primaire. Gratuit, sans publicité.

- **Enseignant** : compte avec mot de passe, import de la classe depuis Excel (choix des colonnes), calendrier pour ouvrir des créneaux, liste des rendez-vous, export vers son agenda, relance des familles sans RDV.
- **Parents** : connexion avec un code reçu par mail (pas de mot de passe à retenir), réservation, changement, annulation, ajout à l'agenda du téléphone (.ics ou Google Agenda).
- **Installation** : à l'ouverture du lien, l'appli propose de s'installer sur le téléphone ou l'ordinateur, sans store. « Plus tard » la fait revenir 7 jours après ; un lien reste en bas de page.
- **Mails automatiques** : confirmation, annulation et rappel la veille, pour les parents et l'enseignant. Ils partent d'une seule adresse validée dans Brevo ; quand un parent répond, sa réponse arrive directement à l'adresse de l'enseignant (Reply-To).

**Adresse de l'application : https://teechmeet-7fkz.vercel.app** (définie dans `src/lib/config.ts`, à modifier si elle change).

Le **mode démo** (données fictives dans le navigateur) s'ouvre en développement, ou si le site est construit avec `VITE_DEMO=true`. Un site en ligne sans configuration Supabase n'ouvre pas la démo : il renvoie vers l'adresse de l'application.

---

## Mise en ligne gratuite (≈ 45 minutes, une seule fois)

Tout est gratuit : Supabase (base de données, offre Free), Brevo (300 mails/jour), Vercel ou Netlify (hébergement), GitHub (code).

### 1. Supabase : la base de données
1. Créez un compte sur supabase.com, puis **New project**. Choisissez la région **Europe (Frankfurt ou Paris)**. Notez le mot de passe de la base.
2. **SQL Editor > New query** : collez tout le fichier `supabase/schema.sql` et cliquez **Run**.
3. Toujours dans le SQL Editor, choisissez le **code établissement** que vous donnerez aux enseignants :
   ```sql
   update app_settings set value = 'VOTRE-CODE' where key = 'teacher_signup_code';
   ```
4. **Authentication > Sign In / Providers > Email** : laissez « Enable email provider » activé. Réglez « Email OTP length » sur 6 si l'option existe.
5. **Project Settings > API** : notez l'**URL** du projet et la clé **anon public**.

### 2. Brevo : l'envoi des mails
1. Créez un compte gratuit sur brevo.com et validez votre adresse d'expéditeur (**Senders, domains**).
2. **SMTP & API** : créez une **clé API** (pour la fonction mailer) et notez les identifiants **SMTP** (serveur `smtp-relay.brevo.com`, port 587, identifiant, mot de passe SMTP).
3. Dans Supabase, **Authentication > Emails > SMTP Settings** : activez « Custom SMTP » et saisissez les identifiants SMTP Brevo. (Obligatoire : le service mail par défaut de Supabase n'envoie qu'aux membres du projet.)
4. Dans **Authentication > Emails > Templates > Magic Link**, collez `supabase/email-code-template.html` : les parents recevront un code à 6 chiffres.
5. Dans **Authentication > Emails > Templates > Reset Password**, collez `supabase/email-reset-password-template.html` (mail « mot de passe oublié » des enseignants). Vérifiez aussi que **Authentication > URL Configuration > Site URL** contient bien l'adresse Vercel de l'appli : le lien du mail ramène vers cette adresse.

### 3. La fonction d'envoi des rappels
> ⚠️ Brevo bloque par défaut les appels venant d'adresses IP inconnues (erreur « Brevo 401 … unrecognised IP address » dans les logs de la fonction). Les serveurs de Supabase changent d'adresse : dans Brevo, ouvrez **Paramètres > Sécurité > IP autorisées** (app.brevo.com/security/authorised_ips) et **désactivez le blocage des IP inconnues**.

1. **Edge Functions > Deploy a new function > Via Editor**, nommez-la `mailer`, collez `supabase/functions/mailer/index.ts`, puis **Deploy**.
2. **Edge Functions > Secrets** : ajoutez `BREVO_API_KEY`, `MAIL_FROM` (adresse validée dans Brevo), `MAIL_FROM_NAME` (ex. « École des Tilleuls ») et `APP_URL` (l'adresse Netlify, étape 4).
3. **Database > Extensions** : activez `pg_cron` et `pg_net`. Puis dans le SQL Editor, collez `supabase/cron.sql` après y avoir mis l'URL et la clé anon.

### 4. Le site : Vercel (ou Netlify)
Sur Vercel : vercel.com/new > Import du dépôt, ajoutez les variables `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` (clé « publishable »), puis Deploy.

Sur Netlify :
1. Mettez ce dossier sur GitHub (dépôt privé).
2. Sur netlify.com : **Add new site > Import from Git**, choisissez le dépôt. Les réglages sont lus dans `netlify.toml`.
3. **Site configuration > Environment variables** : ajoutez `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`, puis relancez le déploiement.
4. Dans Supabase, **Authentication > URL Configuration** : mettez l'adresse Netlify dans « Site URL ».

### 5. Éviter la mise en veille
Le projet Supabase gratuit se met en pause après 7 jours sans activité. Le fichier `.github/workflows/keep-alive.yml` le réveille tous les 3 jours : ajoutez dans GitHub les secrets `SUPABASE_URL` et `SUPABASE_ANON_KEY`.

### 6. Avant d'ouvrir aux familles (RGPD)
- Complétez les passages entre [crochets] dans `src/pages/Privacy.tsx`.
- Faites valider par la direction ; informez le DPD de l'académie.
- En fin d'année, chaque enseignant supprime sa liste (onglet « Mes élèves »).

---

## Développement
```bash
npm install
npm run dev        # mode démo si pas de fichier .env
npm run build
```

## Sécurité
- Chaque enseignant ne voit que ses élèves et ses créneaux (Row Level Security).
- Les parents n'accèdent jamais directement aux tables : ils passent par des fonctions qui vérifient leur adresse mail et ne montrent jamais le nom des autres familles.
- La création d'un compte enseignant exige le code établissement.
- Le fichier Excel est lu dans le navigateur ; seules les colonnes choisies sont envoyées.

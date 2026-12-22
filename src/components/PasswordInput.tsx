import { useId, useState } from 'react'

type Props = Omit<React.ComponentProps<'input'>, 'type' | 'id'> & { label: string }

/** Champ mot de passe avec un bouton « œil » pour l'afficher ou le masquer. */
export default function PasswordInput({ label, ...input }: Props) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const action = visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="password-input">
        <input {...input} id={id} type={visible ? 'text' : 'password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        <button type="button" onClick={() => setVisible(!visible)} aria-label={action} title={action} aria-controls={id}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
            {visible && <path d="M4 4l16 16" />}
          </svg>
        </button>
      </div>
    </div>
  )
}

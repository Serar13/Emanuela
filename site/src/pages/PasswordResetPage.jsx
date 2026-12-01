import { useEffect, useState } from 'react';
import { confirmPasswordReset, verifyPasswordResetCode } from 'firebase/auth';
import { Link, useSearchParams } from 'react-router-dom';
import { auth } from '../firebase';
import { validateNewPassword } from '../services/passwordReset';
import './PasswordResetPage.css';

function getResetError(error) {
  if (error?.code === 'auth/expired-action-code') return 'Linkul a expirat. Solicită un email nou de resetare.';
  if (error?.code === 'auth/invalid-action-code') return 'Linkul este invalid sau a fost deja folosit.';
  if (error?.code === 'auth/weak-password') return 'Alege o parolă mai sigură.';
  return 'Nu am putut valida linkul. Verifică internetul și încearcă din nou.';
}

export default function PasswordResetPage() {
  const [searchParams] = useSearchParams();
  const oobCode = searchParams.get('oobCode');
  const mode = searchParams.get('mode');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState('checking');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (mode !== 'resetPassword' || !oobCode) {
      setError('Linkul de resetare este incomplet sau invalid.');
      setStatus('error');
      return () => { active = false; };
    }

    verifyPasswordResetCode(auth, oobCode)
      .then((verifiedEmail) => {
        if (!active) return;
        setEmail(verifiedEmail);
        setStatus('ready');
      })
      .catch((verificationError) => {
        if (!active) return;
        setError(getResetError(verificationError));
        setStatus('error');
      });
    return () => { active = false; };
  }, [mode, oobCode]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const passwordError = validateNewPassword(password);
    if (passwordError) {
      setError(passwordError);
      return;
    }
    if (password !== confirmation) {
      setError('Parolele introduse nu coincid.');
      return;
    }

    setStatus('saving');
    setError('');
    try {
      await confirmPasswordReset(auth, oobCode, password);
      setPassword('');
      setConfirmation('');
      setStatus('success');
    } catch (resetError) {
      setError(getResetError(resetError));
      setStatus('ready');
    }
  };

  return (
    <main className="password-reset-page">
      <div className="password-reset-glow password-reset-glow-left" />
      <div className="password-reset-glow password-reset-glow-right" />
      <section className="password-reset-card" aria-live="polite">
        <img src="/images/logo-emanuela.webp" alt="Laborator Emanuela" className="password-reset-logo" />
        <div className="password-reset-security">✓ Conexiune securizată Firebase</div>
        <h1>{status === 'success' ? 'Parola a fost schimbată' : 'Alege o parolă nouă'}</h1>

        {status === 'checking' && (
          <div className="password-reset-state">
            <span className="password-reset-spinner" />
            <p>Verificăm linkul primit prin email…</p>
          </div>
        )}

        {status === 'error' && (
          <div className="password-reset-state">
            <div className="password-reset-status-icon error">!</div>
            <p className="password-reset-error">{error}</p>
            <Link to="/" className="password-reset-secondary">Înapoi pe site</Link>
          </div>
        )}

        {status === 'success' && (
          <div className="password-reset-state">
            <div className="password-reset-status-icon success">✓</div>
            <p>Te poți autentifica acum cu noua parolă.</p>
            <Link to="/" className="password-reset-primary">Mergi la autentificare</Link>
          </div>
        )}

        {(status === 'ready' || status === 'saving') && (
          <form onSubmit={handleSubmit} className="password-reset-form">
            <p className="password-reset-email">{email}</p>
            <label htmlFor="new-password">Parolă nouă</label>
            <div className="password-reset-field">
              <input
                id="new-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                disabled={status === 'saving'}
                placeholder="Minimum 10 caractere"
                required
              />
              <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Ascunde parola' : 'Afișează parola'}>
                {showPassword ? 'Ascunde' : 'Arată'}
              </button>
            </div>
            <small>Minimum 10 caractere, literă mare, literă mică și cifră.</small>

            <label htmlFor="confirm-password">Confirmă parola</label>
            <input
              id="confirm-password"
              type={showPassword ? 'text' : 'password'}
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              autoComplete="new-password"
              disabled={status === 'saving'}
              placeholder="Repetă parola nouă"
              required
            />

            {!!error && <p className="password-reset-error">{error}</p>}
            <button type="submit" className="password-reset-primary" disabled={status === 'saving'}>
              {status === 'saving' ? 'Se salvează…' : 'Salvează parola nouă'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}

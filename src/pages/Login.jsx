import { useState } from 'react';
import { api } from '../api.js';

const DEMO_PASSWORD = 'demo1234';
const DEMO_ACCOUNTS = ['alice', 'bob', 'carol'];

export default function Login({ onSignIn }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  async function signIn(credentials) {
    setError('');
    try {
      onSignIn(await api.post('/auth/login', credentials));
    } catch (failure) {
      setError(failure.message);
    }
  }

  function submit(event) {
    event.preventDefault();
    signIn({ email, password });
  }

  return (
    <main className="login sheet">
      <h1>Docs editor</h1>
      <p className="muted">Write, format and share documents.</p>

      <form onSubmit={submit}>
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        <button className="primary">Sign in</button>
      </form>

      {error && <p className="error" role="alert">{error}</p>}

      <h2>Demo accounts</h2>
      <p className="muted">All use the password {DEMO_PASSWORD}.</p>
      <div className="row">
        {DEMO_ACCOUNTS.map((name) => (
          <button
            key={name}
            onClick={() => signIn({ email: `${name}@demo.test`, password: DEMO_PASSWORD })}
          >
            Sign in as {name[0].toUpperCase() + name.slice(1)}
          </button>
        ))}
      </div>
    </main>
  );
}

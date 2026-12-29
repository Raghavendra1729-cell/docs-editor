import { useEffect, useState } from 'react';
import { api } from './api.js';
import Editor from './pages/Editor.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';

// Two screens after login, so the address hash is enough: #/ and #/doc/7.
function useHash() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const update = () => setHash(window.location.hash);
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return hash;
}

export default function App() {
  const [user, setUser] = useState(undefined); // undefined means "still checking"
  const documentId = useHash().match(/^#\/doc\/(\d+)$/)?.[1];

  useEffect(() => {
    api.get('/auth/me').then(setUser, () => setUser(null));
    const signedOut = () => setUser(null);
    window.addEventListener('signed-out', signedOut);
    return () => window.removeEventListener('signed-out', signedOut);
  }, []);

  async function signOut() {
    await api.post('/auth/logout').catch(() => {});
    window.location.hash = '#/';
    setUser(null);
  }

  if (user === undefined) return null;
  if (!user) return <Login onSignIn={setUser} />;
  if (documentId) return <Editor key={documentId} id={documentId} />;
  return <Home user={user} onSignOut={signOut} />;
}

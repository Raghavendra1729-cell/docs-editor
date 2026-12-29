import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';

export default function ShareDialog({ documentId, onClose }) {
  const dialog = useRef(null);
  const [people, setPeople] = useState([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('viewer');
  const [error, setError] = useState('');
  const url = `/documents/${documentId}/shares`;

  async function update(action) {
    setError('');
    try {
      setPeople(await action());
      return true;
    } catch (failure) {
      setError(failure.message);
      return false;
    }
  }

  useEffect(() => {
    dialog.current.showModal();
    update(() => api.get(url));
  }, []);

  async function share(event) {
    event.preventDefault();
    if (await update(() => api.post(url, { email, role }))) setEmail('');
  }

  return (
    <dialog ref={dialog} onClose={onClose}>
      <h2>Share this document</h2>

      <form className="row" onSubmit={share}>
        <input
          type="email"
          aria-label="Email of the person"
          placeholder="bob@demo.test"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="viewer">Can view</option>
          <option value="editor">Can edit</option>
        </select>
        <button className="primary">Share</button>
      </form>

      {error && <p className="error" role="alert">{error}</p>}

      {people.length === 0 ? (
        <p className="muted">Only you can open this document.</p>
      ) : (
        <ul className="people">
          {people.map((person) => (
            <li key={person.userId}>
              <span>{person.name} ({person.email})</span>
              <span className="muted">Can {person.role === 'editor' ? 'edit' : 'view'}</span>
              <button
                className="quiet"
                onClick={() => update(() => api.delete(`${url}/${person.userId}`))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      <button onClick={() => dialog.current.close()}>Done</button>
    </dialog>
  );
}

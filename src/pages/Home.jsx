import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';

const open = (id) => (window.location.hash = `#/doc/${id}`);

const formatDate = (iso) =>
  new Date(iso).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

export default function Home({ user, onSignOut }) {
  const [documents, setDocuments] = useState(null);
  const [error, setError] = useState('');
  const fileInput = useRef(null);

  // Runs an action and shows its error on the page if it fails.
  async function run(action) {
    setError('');
    try {
      await action();
    } catch (failure) {
      setError(failure.message);
    }
  }

  const load = () => run(async () => setDocuments(await api.get('/documents')));

  useEffect(() => {
    load();
  }, []);

  const createDocument = () => run(async () => open((await api.post('/documents')).id));

  function importFile(event) {
    const file = event.target.files[0];
    event.target.value = ''; // so the same file can be picked again
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    run(async () => open((await api.post('/documents/import', form)).id));
  }

  function remove(document) {
    if (!window.confirm(`Delete "${document.title}"? This cannot be undone.`)) return;
    run(async () => {
      await api.delete(`/documents/${document.id}`);
      await load();
    });
  }

  const owned = documents?.filter((d) => d.role === 'owner');
  const shared = documents?.filter((d) => d.role !== 'owner');

  return (
    <main className="home">
      <header className="row spread">
        <h1>Documents</h1>
        <div className="row">
          <span className="muted">Signed in as {user.name}</span>
          <button onClick={onSignOut}>Sign out</button>
        </div>
      </header>

      <div className="row">
        <button className="primary" onClick={createDocument}>New document</button>
        <button onClick={() => fileInput.current.click()}>Import a file</button>
        <input ref={fileInput} type="file" accept=".txt,.md,.docx" onChange={importFile} hidden />
        <span className="muted">.txt, .md or .docx, up to 1 MB</span>
      </div>

      {error && <p className="error" role="alert">{error}</p>}

      {documents && (
        <>
          <DocumentList
            heading="Owned by you"
            documents={owned}
            empty="Nothing here. Make a new document or import a file."
            onRemove={remove}
          />
          <DocumentList
            heading="Shared with you"
            documents={shared}
            empty="Documents that others share with you show up here."
          />
        </>
      )}
    </main>
  );
}

function DocumentList({ heading, documents, empty, onRemove }) {
  return (
    <section>
      <h2>{heading}</h2>
      {documents.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <ul className="documents sheet">
          {documents.map((document) => (
            <li key={document.id}>
              <a href={`#/doc/${document.id}`}>{document.title}</a>
              {document.role !== 'owner' && (
                <span className="shared-by">
                  {document.ownerName} shared this, you can{' '}
                  {document.role === 'editor' ? 'edit' : 'view'}
                </span>
              )}
              <span className="muted">{formatDate(document.updatedAt)}</span>
              {onRemove && (
                <button className="quiet" onClick={() => onRemove(document)}>Delete</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

import StarterKit from '@tiptap/starter-kit';
import { EditorContent, useEditor } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import ShareDialog from '../components/ShareDialog.jsx';
import Toolbar from '../components/Toolbar.jsx';
import { useAutosave } from '../useAutosave.js';

const STATUS_TEXT = {
  saved: 'Saved',
  unsaved: 'Unsaved changes',
  saving: 'Saving...',
  error: 'Could not save',
  conflict: 'Not saved',
};

export default function Editor({ id }) {
  const [document, setDocument] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/documents/${id}`).then(setDocument, (failure) => setError(failure.message));
  }, [id]);

  if (error) {
    return (
      <main className="home">
        <p className="error" role="alert">{error}</p>
        <a href="#/">Back to your documents</a>
      </main>
    );
  }
  return document ? <OpenDocument document={document} /> : <p className="home muted">Opening...</p>;
}

function OpenDocument({ document }) {
  const canEdit = document.role !== 'viewer';
  const [title, setTitle] = useState(document.title);
  const [sharing, setSharing] = useState(false);
  const [copyError, setCopyError] = useState('');
  const { status, problem, queue, flush, hasUnsaved, discard } = useAutosave(
    document.id,
    document.version,
  );
  const lastTitle = useRef(document.title); // restored if the title box is left empty

  const editor = useEditor({
    extensions: [StarterKit],
    content: document.content,
    editable: canEdit,
    editorProps: { attributes: { 'aria-label': 'Document text' } },
    onUpdate: ({ editor }) => queue({ content: editor.getJSON() }),
  });

  function rename(value) {
    setTitle(value);
    if (value.trim()) {
      lastTitle.current = value;
      queue({ title: value });
    }
  }

  async function goBack(event) {
    event.preventDefault();
    await flush();
    if (hasUnsaved() && !window.confirm('Your latest changes are not saved. Leave anyway?')) return;
    window.location.hash = '#/';
  }

  function reloadLatest() {
    discard(); // the button already says so, no need for the browser to ask again
    window.location.reload();
  }

  async function saveAsCopy() {
    try {
      const copy = await api.post('/documents', {
        title: `${title.slice(0, 100)} (my copy)`,
        content: editor.getJSON(),
      });
      window.location.hash = `#/doc/${copy.id}`;
    } catch (failure) {
      setCopyError(failure.message);
    }
  }

  return (
    <>
      <div className="bar">
        <div className="row spread">
          <a href="#/" onClick={goBack}>All documents</a>
          <input
            className="title"
            aria-label="Document title"
            value={title}
            maxLength={120}
            readOnly={!canEdit}
            onChange={(e) => rename(e.target.value)}
            onBlur={() => !title.trim() && setTitle(lastTitle.current)}
          />
          {canEdit ? (
            <span className={`status ${status}`} role="status">{STATUS_TEXT[status]}</span>
          ) : (
            <span className="status">View only, shared by {document.ownerName}</span>
          )}
          {status === 'error' && (
            <>
              <span className="error">{problem}</span>
              <button onClick={flush}>Try again</button>
            </>
          )}
          {document.role === 'owner' && (
            <button className="primary" onClick={() => setSharing(true)}>Share</button>
          )}
        </div>
        {canEdit && editor && <Toolbar editor={editor} />}
      </div>

      {status === 'conflict' && (
        <div className="conflict" role="alert">
          <span>Someone else saved this document while you were editing.</span>
          <button onClick={saveAsCopy}>Keep mine as a copy</button>
          <button onClick={reloadLatest}>Discard mine and reload</button>
          {copyError && <span className="error">{copyError}</span>}
        </div>
      )}

      <main className="sheet page">
        <EditorContent editor={editor} />
      </main>

      {sharing && <ShareDialog documentId={document.id} onClose={() => setSharing(false)} />}
    </>
  );
}

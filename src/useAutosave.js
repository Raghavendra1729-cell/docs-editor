import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

const DELAY_MS = 800;

// Saves shortly after the last change. Only one save runs at a time, so this
// browser never conflicts with itself. A conflict means someone else saved.
export function useAutosave(id, loadedVersion) {
  const [status, setStatus] = useState('saved');
  const [problem, setProblem] = useState(''); // why the last save failed
  const pending = useRef({});
  const version = useRef(loadedVersion);
  const running = useRef(null);
  const timer = useRef(null);
  const conflicted = useRef(false);

  const hasPending = () => Object.keys(pending.current).length > 0;

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    if (running.current) return running.current;
    if (conflicted.current || !hasPending()) return Promise.resolve();

    async function save() {
      while (hasPending()) {
        const changes = pending.current;
        pending.current = {};
        setStatus('saving');
        try {
          const saved = await api.put(`/documents/${id}`, { ...changes, version: version.current });
          version.current = saved.version;
        } catch (failure) {
          // Put the changes back, keeping anything typed while the request ran.
          pending.current = { ...changes, ...pending.current };
          conflicted.current = failure.status === 409;
          setProblem(failure.message);
          setStatus(conflicted.current ? 'conflict' : 'error');
          return;
        }
      }
      setStatus('saved');
    }

    running.current = save().finally(() => (running.current = null));
    return running.current;
  }, [id]);

  const queue = useCallback(
    (change) => {
      pending.current = { ...pending.current, ...change };
      if (conflicted.current) return;
      setStatus('unsaved');
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, DELAY_MS);
    },
    [flush],
  );

  useEffect(() => {
    const warn = (event) => {
      if (hasPending() || running.current) event.preventDefault();
    };
    const saveShortcut = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 's') {
        event.preventDefault();
        flush();
      }
    };
    window.addEventListener('beforeunload', warn);
    window.addEventListener('keydown', saveShortcut);
    return () => {
      window.removeEventListener('beforeunload', warn);
      window.removeEventListener('keydown', saveShortcut);
      flush(); // leaving with the back button still saves
    };
  }, [flush]);

  const hasUnsaved = useCallback(() => hasPending(), []);
  const discard = useCallback(() => (pending.current = {}), []);

  return { status, problem, queue, flush, hasUnsaved, discard };
}

import { useEditorState } from '@tiptap/react';

const HEADINGS = [1, 2, 3];

const BUTTONS = [
  { label: 'Bold', mark: 'bold', command: 'toggleBold' },
  { label: 'Italic', mark: 'italic', command: 'toggleItalic' },
  { label: 'Underline', mark: 'underline', command: 'toggleUnderline' },
  { label: 'Bulleted list', mark: 'bulletList', command: 'toggleBulletList' },
  { label: 'Numbered list', mark: 'orderedList', command: 'toggleOrderedList' },
];

export default function Toolbar({ editor }) {
  // Re-renders only when what the toolbar shows changes.
  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      heading: HEADINGS.find((level) => editor.isActive('heading', { level })) ?? 0,
      active: BUTTONS.filter((b) => editor.isActive(b.mark)).map((b) => b.mark),
      canUndo: editor.can().undo(),
      canRedo: editor.can().redo(),
    }),
  });

  const chain = () => editor.chain().focus();

  function setStyle(level) {
    if (level) chain().setHeading({ level }).run();
    else chain().setParagraph().run();
  }

  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      <button disabled={!state.canUndo} onClick={() => chain().undo().run()}>Undo</button>
      <button disabled={!state.canRedo} onClick={() => chain().redo().run()}>Redo</button>

      <select
        aria-label="Text style"
        value={state.heading}
        onChange={(e) => setStyle(Number(e.target.value))}
      >
        <option value={0}>Normal text</option>
        {HEADINGS.map((level) => (
          <option key={level} value={level}>Heading {level}</option>
        ))}
      </select>

      {BUTTONS.map(({ label, mark, command }) => (
        <button
          key={mark}
          className={`format-${mark}`}
          aria-pressed={state.active.includes(mark)}
          // Keep the text selected while the button is clicked.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => chain()[command]().run()}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

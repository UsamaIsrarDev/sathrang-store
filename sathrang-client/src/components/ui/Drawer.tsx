'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';

type Props = { open: boolean; onClose: () => void; title: string; children: ReactNode };

/**
 * A panel at the right edge, on the browser's own `<dialog>` like `Modal`: it traps focus,
 * closes on Escape, makes the page behind inert and gives the focus back to the button that
 * opened it. The page behind is locked from scrolling. It has no animation, which also
 * satisfies `prefers-reduced-motion`.
 */
export function Drawer({ open, onClose, title, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // A click on the dark area (the dialog element itself) is a click outside.
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="my-0 ml-auto mr-0 h-dvh max-h-dvh w-[min(26rem,100%)] max-w-full bg-surface-raised p-0 text-text shadow-lg backdrop:bg-black/40"
    >
      {open && (
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between gap-4 border-b border-border px-6 py-4">
            <h2 id={titleId} className="text-2xl">
              {title}
            </h2>
            <button type="button" onClick={onClose} className="min-h-11 px-2 text-sm underline">
              Close<span className="sr-only"> {title}</span>
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

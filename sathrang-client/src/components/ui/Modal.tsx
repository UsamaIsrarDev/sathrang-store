'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** False while something is being saved: Escape and a click outside then do nothing. */
  dismissible?: boolean;
  /** `lg` for a form, `sm` for a question. */
  size?: 'sm' | 'lg';
};

const WIDTH = { sm: 'w-[min(28rem,calc(100%-2rem))]', lg: 'w-[min(40rem,calc(100%-2rem))]' } as const;

/**
 * A dialog on the browser's own `<dialog>`: it traps focus, closes on Escape, makes the
 * page behind inert and gives the focus back to the button that opened it. The page
 * behind is also locked from scrolling.
 */
export function Modal({ open, onClose, title, children, dismissible = true, size = 'sm' }: Props) {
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
      // Escape fires `cancel` first. Stopping it keeps the dialog open while it is busy.
      onCancel={(event) => {
        event.preventDefault();
        if (dismissible) onClose();
      }}
      // A click on the dark area (the dialog element itself) is a click outside.
      onClick={(event) => {
        if (dismissible && event.target === event.currentTarget) onClose();
      }}
      className={`m-auto max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-lg bg-surface-raised p-0 text-text shadow-lg backdrop:bg-black/40 ${WIDTH[size]}`}
    >
      {open && (
        <div className="space-y-4 p-6">
          <h2 id={titleId} className="text-2xl">
            {title}
          </h2>
          {children}
        </div>
      )}
    </dialog>
  );
}

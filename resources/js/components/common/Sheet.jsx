import React, { useEffect, useRef } from 'react';

/**
 * Native <dialog> as a bottom sheet (mobile) / centered modal (sm+).
 * showModal() gives focus trap, Esc, inert background and focus return for free.
 */
export default function Sheet({ open, onClose, labelledBy, className = 'sm:max-w-md', children }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onCancel={(e) => {
        e.preventDefault(); // Esc: let React state close it
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()} // backdrop click
      className={`mb-0 mt-auto max-h-[88vh] w-full max-w-full overflow-hidden rounded-t-2xl bg-white p-0 shadow-2xl backdrop:bg-slate-900/50 backdrop:backdrop-blur-sm sm:m-auto sm:rounded-2xl ${className}`}
    >
      {open && children}
    </dialog>
  );
}

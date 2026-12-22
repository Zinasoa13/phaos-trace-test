import { useEffect, useId, type ReactNode } from 'react';

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  closeOnBackdrop?: boolean;
  showClose?: boolean;
  size?: 'default' | 'wide' | 'fullscreen';
  className?: string;
}

export default function Modal({
  title, onClose, children, closeOnBackdrop = true, showClose = true,
  size = 'default', className = '',
}: ModalProps) {
  const titleId = useId();

  useEffect(() => {
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = oldOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  return (
    <div className="modal-overlay" onMouseDown={closeOnBackdrop ? onClose : undefined}>
      <section
        className={`modal-dialog modal-${size} ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="modal-header">
          <h2 id={titleId}>{title}</h2>
          {showClose && <button type="button" className="modal-close" onClick={onClose} aria-label="Fermer la fenêtre">×</button>}
        </header>
        <div className="modal-content">{children}</div>
      </section>
    </div>
  );
}

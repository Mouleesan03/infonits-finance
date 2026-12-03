'use client';

import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { AlertTriangle } from 'lucide-react';

type ConfirmDialogProps = {
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

/** A small destructive-action confirmation. Cancel is focused first, so Enter never deletes by accident. */
export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const cancelRef = React.useRef<HTMLButtonElement>(null);

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onCancel()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="local-modal-layer" />
        <DialogPrimitive.Content
          role="alertdialog"
          className="local-modal confirm-dialog"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            cancelRef.current?.focus();
          }}
        >
          <span className="confirm-dialog-icon" aria-hidden="true">
            <AlertTriangle size={20} />
          </span>
          <DialogPrimitive.Title className="confirm-dialog-title">{title}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="confirm-dialog-text">
            {description}
          </DialogPrimitive.Description>
          <div className="confirm-dialog-actions">
            <button
              ref={cancelRef}
              type="button"
              className="button button-outline"
              onClick={onCancel}
            >
              Cancel
            </button>
            <button type="button" className="button confirm-dialog-danger" onClick={onConfirm}>
              {confirmLabel}
            </button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

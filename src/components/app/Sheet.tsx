import type { ComponentProps, ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';

/**
 * A sheet over the app: up from the foot of a phone, in the middle of the
 * screen from `sm`. For what is not the card's to hold (signing in, who is on
 * the map); everything else is a screen in the card.
 */
export function Sheet({
  open,
  onOpenChange,
  eyebrow,
  title,
  line,
  close,
  children,
  ...content
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eyebrow?: string;
  title: string;
  line: string;
  /** The words that put it away. */
  close: string;
  children: ReactNode;
} & Pick<ComponentProps<typeof Dialog.Content>, 'onEscapeKeyDown' | 'onOpenAutoFocus'>) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-scrim data-open:animate-in data-open:fade-in-0" />
        <Dialog.Content
          {...content}
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-dvh flex-col gap-5 overflow-y-auto border-t border-foreground bg-background px-6 pb-8 pt-3 text-foreground focus:outline-hidden data-open:animate-in data-open:fade-in-0 max-sm:data-open:slide-in-from-bottom sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:border sm:pt-6 sm:shadow-mcm"
        >
          <div aria-hidden="true" className="h-0.75 w-10 self-center bg-border sm:hidden" />

          <div className="flex flex-col gap-1.5">
            {eyebrow && <span className="label-caps text-secondary">{eyebrow}</span>}
            <Dialog.Title className="font-serif text-title font-bold">{title}</Dialog.Title>
            <Dialog.Description className="text-ui text-muted-foreground">{line}</Dialog.Description>
          </div>

          {children}

          <Dialog.Close className="link-quiet self-center px-2">{close}</Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

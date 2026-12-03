// The one «Enviar al panel» of Entrega: the final video, the texts and the miniaturas each send their
// own part to the team's panel with this same button (same text, same icon, same place: the bar at the
// foot of its card, the status on the left and the button on the right), so it reads as the same
// action everywhere. Primary while that part is not in the panel; secondary once it is (it can always
// be sent again, and the panel keeps the newest).
import type { ReactNode } from 'react';
import { CloudUpload } from 'lucide-react';
import { Button, cx } from './ui';

export const SEND_LABEL = 'Enviar al panel';

export function SendToPanelButton({
  sent,
  sending,
  percent,
  disabled,
  onClick,
}: {
  /** This part is already in the panel as it is now. */
  sent: boolean;
  sending: boolean;
  /** Upload progress, when there is one to show. */
  percent?: number;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      className="shrink-0"
      variant={sent ? 'secondary' : 'primary'}
      icon={<CloudUpload className="size-4" />}
      loading={sending && percent === undefined}
      disabled={disabled || sending}
      onClick={onClick}
    >
      {sending ? (percent !== undefined ? `Enviando… ${percent} %` : 'Enviando…') : SEND_LABEL}
    </Button>
  );
}

/** The foot of a section of Entrega: where its part stands (left) and «Enviar al panel» (right). */
export function SendBar({ status, progress, className, children }: { status: ReactNode; progress?: number; className?: string; children: ReactNode }) {
  return (
    <div className={cx('border-t border-line', className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 text-[12px] leading-snug">{status}</div>
        {children}
      </div>
      {progress !== undefined && (
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-panel-2" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-brand transition-[width]" style={{ width: `${progress}%` }} />
        </div>
      )}
    </div>
  );
}

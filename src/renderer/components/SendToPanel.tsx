// The foot of each part of Entrega (final video, texts, miniaturas): where it stands with the team's panel.
// Nothing is sent from here: «Enviar y entregar» (the last step) sends it all.
import type { ReactNode } from 'react';
import { cx } from './ui';

export function SendBar({ status, className }: { status: ReactNode; className?: string }) {
  return <div className={cx('min-w-0 border-t border-line text-[12px] leading-snug', className)}>{status}</div>;
}

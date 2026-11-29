// The team this AdFlow works for, at the bottom of the sidebar: its logo and name as set in the team
// admin (Producción de redes → Equipo), so another team's panel shows its own.
import { Users } from 'lucide-react';
import type { TeamIdentity } from '@shared/api';
import { cx } from './ui';

export function TeamCard({ team, fallbackName }: { team: TeamIdentity | null | undefined; fallbackName?: string }) {
  const loading = team === undefined;
  const name = team?.name ?? fallbackName ?? 'Sin equipo conectado';
  return (
    <div
      className="relative m-3 overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-brand/25 via-panel-2/70 to-brand-2/15 p-3.5 shadow-[0_0_0_1px_rgba(139,92,246,0.10),0_14px_32px_-14px_rgba(99,102,241,0.55)]"
      title={team ? `Equipo: ${team.name}` : undefined}
    >
      {/* Soft glow behind the logo. */}
      <div className="pointer-events-none absolute -left-6 -top-8 size-24 rounded-full bg-brand/30 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-10 -right-6 size-24 rounded-full bg-brand-2/20 blur-2xl" />
      <div className="relative flex items-center gap-3">
        <div className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-white/[0.06] p-1 ring-1 ring-white/15">
          {team?.logo ? (
            <img src={team.logo} alt={`Logo de ${team.name}`} className="max-h-full max-w-full object-contain" draggable={false} />
          ) : (
            <Users className={cx('size-5 text-mute', loading && 'animate-pulse')} />
          )}
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-faint">{team ? 'Equipo' : 'Playbook'}</p>
          {loading ? (
            <div className="mt-1.5 h-3.5 w-24 animate-pulse rounded bg-white/10" />
          ) : (
            <p className="truncate text-[14.5px] font-semibold leading-tight text-ink">{name}</p>
          )}
        </div>
      </div>
    </div>
  );
}

// The team this AdFlow works for, at the bottom of the sidebar: its logo and name as set in the team
// admin (Producción de redes → Equipo), so another team's panel shows its own. Below it, the person
// signed in: the owner of the AdFlow token saved in Ajustes.
import { KeyRound, Users } from 'lucide-react';
import type { TeamIdentity, TeamUser } from '@shared/api';
import { cx } from './ui';

/** «Ana María Pérez» → «AM»; a single name gives one letter. */
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => [...w][0] ?? '').join('').toUpperCase();

/** What the person's row says in each state of the token. */
function userRow(user: TeamUser | null): { title: string; status: string; dot: string; tip: string } {
  if (!user) return { title: 'Sin iniciar sesión', status: 'Conectar token', dot: 'bg-faint', tip: 'Agrega tu token en Ajustes → Playbook' };
  if (user.state === 'rejected') return { title: 'Token rechazado', status: 'Revisar token', dot: 'bg-bad', tip: user.error ?? '' };
  if (user.state === 'offline') return { title: user.name ?? 'Sin verificar', status: 'Sin conexión', dot: 'bg-warn', tip: user.error ?? '' };
  return { title: user.name ?? '', status: 'Sesión iniciada', dot: 'bg-ok', tip: `Sesión iniciada como ${user.name}${user.email ? `\n${user.email}` : ''}` };
}

function UserRow({ user, onClick }: { user: TeamUser | null | undefined; onClick: () => void }) {
  if (user === undefined) {
    return (
      <div className="relative flex items-center gap-2.5 border-t border-white/10 px-3.5 py-2.5">
        <div className="size-8 shrink-0 animate-pulse rounded-full bg-white/10" />
        <div className="h-3 w-20 animate-pulse rounded bg-white/10" />
      </div>
    );
  }
  const row = userRow(user);
  return (
    <button
      type="button"
      onClick={onClick}
      title={row.tip}
      className="no-drag relative flex w-full items-center gap-2.5 border-t border-white/10 px-3.5 py-2.5 text-left transition-colors hover:bg-white/[0.05] focus-visible:bg-white/[0.05] focus-visible:outline-none"
    >
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/[0.08] text-[11.5px] font-semibold tracking-wide text-ink ring-1 ring-white/15">
        {user?.name ? initials(user.name) : <KeyRound className="size-3.5 text-mute" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold leading-tight text-ink">{row.title}</span>
        <span className="mt-1 flex items-center gap-1.5 text-[11px] leading-none text-mute">
          <span className={cx('size-1.5 shrink-0 rounded-full', row.dot)} />
          {row.status}
        </span>
      </span>
    </button>
  );
}

export function TeamCard({ team, user, onUser }: { team: TeamIdentity | null | undefined; user: TeamUser | null | undefined; onUser: () => void }) {
  const loading = team === undefined;
  const name = team?.name ?? 'Sin playbook';
  return (
    <div
      className="relative m-3 overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-brand/25 via-panel-2/70 to-brand-2/15 shadow-[0_0_0_1px_rgba(139,92,246,0.10),0_14px_32px_-14px_rgba(99,102,241,0.55)]"
    >
      {/* Soft glow behind the logo. */}
      <div className="pointer-events-none absolute -left-6 -top-8 size-24 rounded-full bg-brand/30 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-10 -right-6 size-24 rounded-full bg-brand-2/20 blur-2xl" />
      <div className="relative flex items-center gap-3 p-3.5" title={team ? `${team.own ? 'Playbook' : 'Equipo'}: ${team.name}` : undefined}>
        <div className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-white/[0.06] p-1 ring-1 ring-white/15">
          {team?.logo ? (
            <img src={team.logo} alt={`Logo de ${team.name}`} className="max-h-full max-w-full object-contain" draggable={false} />
          ) : (
            <Users className={cx('size-5 text-mute', loading && 'animate-pulse')} />
          )}
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-faint">{team && !team.own ? 'Equipo' : 'Playbook'}</p>
          {loading ? (
            <div className="mt-1.5 h-3.5 w-24 animate-pulse rounded bg-white/10" />
          ) : (
            <p className="truncate text-[14.5px] font-semibold leading-tight text-ink">{name}</p>
          )}
        </div>
      </div>
      {/* One's own playbook needs no token. */}
      {!team?.own && <UserRow user={user} onClick={onUser} />}
    </div>
  );
}

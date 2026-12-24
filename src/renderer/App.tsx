import { useEffect, useState } from 'react';
import { Activity, BriefcaseBusiness, Gauge, Library, Settings as SettingsIcon, WandSparkles } from 'lucide-react';
import type { AppInfo } from '@shared/api';
import type { Settings, StepId } from '@shared/types';
import { api, useQueue, useTeamIdentity, useTeamUser } from './lib/api';
import { cx, Logo } from './components/ui';
import { TeamCard } from './components/TeamCard';
import { Dashboard } from './views/Dashboard';
import { CreateView } from './views/CreateView';
import { LibraryView } from './views/Library';
import { EpisodeView } from './views/EpisodeView';
import { SettingsView } from './views/SettingsView';
import { UsageView } from './views/UsageView';
import { MonitorView, unseenErrors, useMonitor } from './views/MonitorView';

type Route = { view: 'create'; pick?: string } | { view: 'jobs' } | { view: 'library' } | { view: 'settings' } | { view: 'usage' } | { view: 'monitor' } | { view: 'episode'; id: string; step?: StepId };

/** The initial route can come from the URL hash (used by screenshot checks): episode:<id>[@step]. */
function initialRoute(): Route {
  const h = decodeURIComponent(location.hash.replace(/^#/, ''));
  if (h.startsWith('episode:')) {
    const [id, step] = h.slice(8).split('@');
    return { view: 'episode', id, step: step as StepId | undefined };
  }
  if (h.startsWith('create:')) return { view: 'create', pick: h.slice(7) };
  if (h === 'jobs' || h === 'library' || h === 'settings' || h === 'usage' || h === 'monitor') return { view: h };
  if (h.startsWith('settings:')) return { view: 'settings' }; // the tab is read by SettingsView

  return { view: 'create' };
}

export default function App() {
  const [route, setRoute] = useState<Route>(initialRoute);
  // A link that sets the hash (e.g. «Ir a Diagnóstico» from the Guion's narration test) opens that view.
  useEffect(() => {
    const onHash = () => setRoute(initialRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const [settings, setSettings] = useState<Settings>();
  const q = useQueue();
  const monitorEntries = useMonitor();
  const errors = route.view === 'monitor' ? 0 : unseenErrors(monitorEntries);
  const team = useTeamIdentity();
  const user = useTeamUser();
  const running = q ? Object.values(q.lanes).reduce((a, l) => a + l.running, 0) : 0;
  useEffect(() => {
    api.getSettings().then(setSettings);
  }, [route.view]);
  const [appInfo, setAppInfo] = useState<AppInfo>();
  useEffect(() => {
    api.appInfo().then(setAppInfo);
    return api.on('update', (u) => setAppInfo((a) => a && { ...a, ...u }));
  }, []);
  const pb = settings?.playbooks.find((p) => p.id === settings.activePlaybookId);

  const nav = [
    { id: 'create', label: 'Crear', icon: WandSparkles },
    { id: 'jobs', label: 'Jobs', icon: BriefcaseBusiness },
    { id: 'library', label: 'Biblioteca', icon: Library },
    { id: 'usage', label: 'Uso', icon: Gauge },
    { id: 'monitor', label: 'Monitoreo', icon: Activity },
    { id: 'settings', label: 'Ajustes', icon: SettingsIcon },
  ] as const;
  const active = route.view === 'episode' ? 'jobs' : route.view;
  /** Ajustes → Playbook, where the token is; the hash also switches the tab when Ajustes is already open. */
  const openConnection = () => {
    history.replaceState(null, '', '#settings:playbook');
    window.dispatchEvent(new Event('hashchange'));
  };
  const open = (id: string, step?: StepId) => setRoute({ view: 'episode', id, step });

  return (
    <div className="grain flex h-full">
      <aside className="flex w-[216px] shrink-0 flex-col border-r border-line bg-panel/70">
        <div className="drag flex h-14 items-center gap-2.5 px-5">
          <Logo size={26} />
          <span className="text-[16px] font-semibold tracking-tight">
            Ad<span className="brand-text">Flow</span>
          </span>
          {appInfo && (
            <span className="font-mono text-[11px] text-mute">
              {/* In dev, package.json only holds major.minor; the patch comes from the release workflow. */}
              {appInfo.packaged ? `v${appInfo.version}` : `v${appInfo.version.split('.').slice(0, 2).join('.')} · dev`}
            </span>
          )}
        </div>
        <nav className="flex-1 space-y-1 px-3 pt-2">
          {nav.map((n) => (
            <button
              key={n.id}
              onClick={() => setRoute({ view: n.id })}
              className={cx(
                'no-drag flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors',
                active === n.id ? 'bg-panel-2 text-ink' : 'text-mute hover:bg-panel-2/60 hover:text-ink',
              )}
            >
              <n.icon className="size-4" />
              {n.label}
              {n.id === 'monitor' && errors > 0 && (
                <span className="ml-auto rounded-full bg-bad/15 px-1.5 text-[11px] font-semibold text-bad" title={`${errors} error${errors > 1 ? 'es' : ''} nuevo${errors > 1 ? 's' : ''}`}>
                  {errors > 99 ? '99+' : errors}
                </span>
              )}
            </button>
          ))}
        </nav>
        {appInfo?.readyVersion && (
          <div className="mx-3 rounded-xl border border-brand/30 bg-brand/10 p-3">
            <p className="text-[12px] font-medium text-ink">Versión {appInfo.readyVersion} lista</p>
            <p className="mt-0.5 text-[11px] text-mute">
              {running ? 'Se instalará al cerrar AdFlow. Para instalarla ahora, espera a que terminen las tareas en curso.' : 'Se instalará al cerrar AdFlow, o puedes instalarla ahora.'}
            </p>
            <button
              onClick={() => api.restartToUpdate()}
              disabled={running > 0}
              className="no-drag mt-2 w-full rounded-lg bg-brand px-3 py-1.5 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Reiniciar e instalar
            </button>
          </div>
        )}
        <TeamCard team={team} fallbackName={pb?.name} user={user} onUser={openConnection} />
      </aside>

      <main className="min-w-0 flex-1 overflow-hidden">
        {route.view === 'episode' ? (
          <EpisodeView key={`${route.id}@${route.step ?? ''}`} id={route.id} initialStep={route.step} onBack={() => setRoute({ view: 'jobs' })} />
        ) : (
          <div className={route.view === 'library' || route.view === 'jobs' || route.view === 'usage' || route.view === 'monitor' ? 'flex h-full flex-col overflow-hidden' : 'h-full overflow-y-auto'}>
            <div className="drag h-10 shrink-0" />
            {route.view === 'create' && <CreateView key={route.pick ?? ''} initialPick={route.pick} onOpen={open} onLibrary={() => setRoute({ view: 'library' })} onSettings={() => setRoute({ view: 'settings' })} />}
            {route.view === 'jobs' && <Dashboard onOpen={(id) => open(id)} onCreate={() => setRoute({ view: 'create' })} />}
            {route.view === 'library' && <LibraryView onOpen={(id) => open(id)} onCreate={(pick) => setRoute({ view: 'create', pick })} />}
            {route.view === 'settings' && <SettingsView />}
            {route.view === 'usage' && <UsageView />}
            {route.view === 'monitor' && <MonitorView entries={monitorEntries} onOpen={open} />}
          </div>
        )}
      </main>
    </div>
  );
}

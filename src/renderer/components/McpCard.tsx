// Ajustes → MCP: lets an AI on this computer create videos in AdFlow, and gives what to paste to connect it.
import { useEffect, useState } from 'react';
import { Check, Copy, UserCheck } from 'lucide-react';
import type { McpServerState } from '@shared/api';
import { api } from '../lib/api';
import { Button, Card, SectionTitle, Tag } from './ui';

const CLIENTS = [
  { id: 'claude', label: 'Claude Code', hint: 'Copia un comando: pégalo en una terminal.' },
  { id: 'codex', label: 'Codex', hint: 'Copia un bloque: pégalo al final de ~/.codex/config.toml.' },
  { id: 'json', label: 'Cursor y otros', hint: 'Copia el JSON de mcpServers para la configuración de tu cliente.' },
] as const;

export function McpCard() {
  const [s, setS] = useState<McpServerState>();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState('');
  const [failed, setFailed] = useState('');
  useEffect(() => void api.mcpState().then(setS), []);
  if (!s) return null;
  const toggle = async () => {
    if (s.enabled && !confirm('¿Apagar el MCP? Las IA conectadas pierden el acceso y tendrás que conectarlas de nuevo.')) return;
    setBusy(true);
    setFailed('');
    try {
      setS(await api.mcpEnable(!s.enabled));
    } catch (err) {
      setFailed(String((err as Error).message ?? err).replace(/^.*?Error: /, ''));
    } finally {
      setBusy(false);
    }
  };
  const copy = async (id: (typeof CLIENTS)[number]['id']) => {
    await api.mcpCopy(id);
    setCopied(id);
    setTimeout(() => setCopied(''), 2000);
  };
  const error = failed || s.error;
  return (
    <Card className="p-5">
      <SectionTitle
        title="Crear videos desde otra IA (MCP)"
        hint="Una IA de esta computadora puede pedirle videos a AdFlow, varios a la vez y con el estilo que quieras. AdFlow debe estar abierto."
        right={
          <Button size="sm" variant={s.enabled ? 'secondary' : 'primary'} loading={busy} onClick={() => void toggle()}>
            {s.enabled ? 'Apagar' : 'Activar'}
          </Button>
        }
      />
      <p className="flex items-start gap-2 text-[12.5px] leading-relaxed text-mute">
        <UserCheck className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden="true" />
        <span>
          Los videos se hacen uno tras otro, con el modo automático, y quedan para tu aprobación. La IA no puede entregarlos ni publicarlos. Cada video gasta uso de
          Claude y Codex, y créditos de voz y clips.
        </span>
      </p>
      {error && (
        <p className="selectable mt-4 rounded-lg border border-bad/30 bg-bad/10 px-3 py-2 text-[12px] text-bad" role="alert">
          {error}
        </p>
      )}
      {s.enabled && (
        <>
          <div className="mt-5 flex flex-wrap items-center gap-2 text-[12px] text-mute">
            <Tag tone={s.running ? 'ok' : 'bad'}>{s.running ? 'Activo' : 'Sin abrir'}</Tag>
            <span className="selectable font-mono">{s.url}</span>
          </div>
          <ul className="mt-3 space-y-2">
            {CLIENTS.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-panel-2/30 px-4 py-3">
                <div>
                  <p className="text-[13px] font-medium text-ink">{c.label}</p>
                  <p className="text-[12px] text-faint">{c.hint}</p>
                </div>
                <Button size="sm" icon={copied === c.id ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} onClick={() => void copy(c.id)}>
                  {copied === c.id ? 'Copiado' : 'Copiar'}
                </Button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12px] text-faint">Lo que copias lleva una clave privada: no la compartas. Apagar y volver a activar crea una nueva.</p>
        </>
      )}
    </Card>
  );
}

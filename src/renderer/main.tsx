import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import App from './App';
import './styles.css';
import './lib/oneMedia';
import { api } from './lib/api';

// Errors of the window go to Monitoreo too.
const report = (message: string, err: unknown) =>
  void api.monitorLog({ level: 'error', message, detail: err instanceof Error ? err.stack : err === undefined ? undefined : String(err) }).catch(() => {});
window.addEventListener('error', (e) => report(e.message || 'Error en la ventana', e.error));
window.addEventListener('unhandledrejection', (e) => {
  const msg = String((e.reason as Error)?.message ?? e.reason);
  // A failed call to the main process is already logged there, with its arguments.
  if (!msg.startsWith('Error invoking remote method')) report(`Promesa sin controlar: ${msg}`, e.reason);
});

createRoot(document.getElementById('root')!, {
  // A screen that broke while drawing: which component, so it can be found.
  onUncaughtError: (err, info) => report(`La pantalla falló al dibujarse: ${String((err as Error)?.message ?? err)}`, `${(err as Error)?.stack ?? err}\n${info.componentStack ?? ''}`),
}).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>,
);

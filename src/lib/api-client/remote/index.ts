// Switches the shared `api` object from the in-browser mock to the real backend (Staff_Portal_Backend).
// main.tsx calls enableRemote(cfg.apiBaseUrl) before the first render when app-config.json sets "apiBaseUrl".
import { api } from '../api';
import { configureHttp } from './http';
import type { Overrides } from './types';
import { overrides as auth, initSession, clearSession } from './auth';
import { overrides as admin } from './admin';
import { overrides as inbox } from './inbox';
import { overrides as clients } from './clients';
import { overrides as gate } from './gate';
import { overrides as fleet } from './fleet';
import { overrides as rescueRepair } from './rescueRepair';
import { overrides as finance } from './finance';
import { overrides as credit } from './credit';
import { overrides as stock } from './stock';

let enabled = false;
export const remoteEnabled = () => enabled;

export function install(o: Overrides) {
  for (const [ns, methods] of Object.entries(o)) Object.assign((api as Record<string, object>)[ns], methods);
}

/** Point every staff call at the backend, then load the current session (if the cookie is still valid). */
export async function enableRemote(apiBaseUrl: string) {
  configureHttp(apiBaseUrl, { onUnauthenticated: clearSession });
  for (const o of [auth, admin, inbox, clients, gate, fleet, rescueRepair, finance, credit, stock]) install(o);
  enabled = true;
  await initSession();
}

export { rememberFile, uploadFile, downloadUrl } from './http';

// Remote (real backend) implementations — area: auth (staff sign-in, session, password). See ./types.ts.
//
// The screens read me() and demoAccounts() synchronously, so both are cached here: the profile comes from /auth/me
// (at start-up) and /auth/login, and is cleared on logout or any 401; the demo list is loaded once (development only).
import { RESOURCES, resolveGrants, type Action, type Grants, type RoleCode, type User } from '../../shared';
import { get, post, setCsrfToken } from './http';
import type { Api, Overrides } from './types';

type A = Api['auth'];
export type SessionUser = User & { grants: Grants };

/** Fired on window when the backend says the session is gone (401) — auth.tsx signs the user out of the screens. */
export const SESSION_ENDED_EVENT = 'delbros:session-ended';

let current: SessionUser | null = null;
type DemoRow = { userId: string; name: string; designation: string; realm: User['realm']; roles: RoleCode[]; branchCode: string; branchAccess: string[] | 'ALL'; department?: string };
let demo: DemoRow[] = [];

/** Backend profile → the session shape the screens use (same as the mock's me()). */
export function toSessionUser(p: Record<string, unknown> | null | undefined): SessionUser | null {
  if (!p || !p.userId) return null;
  const s = (k: string) => (p[k] === null || p[k] === undefined ? undefined : String(p[k]));
  return {
    userId: String(p.userId), name: s('name') ?? '', designation: s('designation') ?? '', status: p.status === 'Inactive' ? 'Inactive' : 'Active',
    branchCode: s('branchCode') ?? 'HO', branchAccess: p.branchAccess === 'ALL' ? 'ALL' : ((p.branchAccess as string[]) ?? []), warehouseCode: s('warehouseCode'),
    email: s('email') ?? '', mobile: s('mobile'), roles: (p.roles as RoleCode[]) ?? [], realm: 'INTERNAL', lastLogin: s('lastLogin'), previousLogin: s('previousLogin'),
    department: s('department'), employeeNo: s('employeeNo'), regionScope: s('regionScope'), delegateUserId: s('delegateUserId'), delegateUntil: s('delegateUntil'),
    createdAt: s('createdAt'), createdBy: s('createdBy'), grants: (p.grants as Grants) ?? {},
  };
}
const copy = () => (current ? structuredClone(current) : null);

/** Load the current session and (development only) the demo account list before the first render. */
export async function initSession() {
  try { current = toSessionUser(await get<Record<string, unknown>>('/auth/me')); } catch { current = null; }
  try { demo = (await get<{ items: DemoRow[] }>('/auth/demo-accounts')).items; } catch { demo = []; }
}
/** Forget the cached session (called on any 401 UNAUTHENTICATED). */
export function clearSession() {
  const had = !!current;
  current = null;
  if (had && typeof window !== 'undefined') window.dispatchEvent(new Event(SESSION_ENDED_EVENT));
}
/** The signed-in user, for other remote areas (e.g. default branch). */
export const sessionUser = () => current;

export const overrides: Overrides = {
  auth: {
    async login(userId, password) {
      const r = await post<{ user: Record<string, unknown>; csrfToken?: string }>('/auth/login', { userId: userId.trim(), password });
      setCsrfToken(r.csrfToken);
      current = toSessionUser(r.user);
      return copy() as Awaited<ReturnType<A['login']>>;
    },
    async logout() {
      try { await post('/auth/logout'); } finally { current = null; }
    },
    me() { return copy() as ReturnType<A['me']>; },
    async changePassword(currentPassword, next) {
      await post('/auth/change-password', { currentPassword, newPassword: next });
      return true;
    },
    async forgotPassword(idOrEmail) {
      await post('/auth/forgot-password', { userId: idOrEmail.trim() });
      return true;
    },
    demoAccounts() {
      // Same summary as the mock: modules each sample account can open / approve in (from the role templates).
      return demo.map((u) => {
        const g = resolveGrants(u.roles);
        const mods = (a: Action) => [...new Set(RESOURCES.filter((r) => g[r.id]?.includes(a)).map((r) => r.module))];
        return { ...u, department: u.department,
          scope: u.branchAccess === 'ALL' ? 'All branches' : u.branchAccess.length ? u.branchAccess.join(', ') : '—',
          viewModules: mods('view'), approveModules: mods('approve'), resources: Object.keys(g).length,
          specialApprovals: u.roles.includes('ACCOUNT_EXECUTIVE') ? ['portal registrations of own clients (DBL-CLT-019)'] : [] as string[] };
      }) as ReturnType<A['demoAccounts']>;
    },
    resetDemo() { current = null; void post('/auth/logout').catch(() => undefined); },
  },
};

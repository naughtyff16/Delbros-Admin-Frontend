// Remote (real backend) implementations — area: fleet (mock namespaces `chassis` and `alloc`). See ./types.ts.
// Not overridden (kept from the mock): chassis.whereabouts and chassis.pmState — synchronous helpers (pure calculations).
// The backend already returns whereabouts (location, lastMove, daysInStatus, openJo…) on every chassis row and pmState on
// every asset row, so the screens read those fields. chassis.regState IS overridden (cache, see below).
import { get, post, seg } from './http';
import type { Api, Overrides } from './types';

type C = Api['chassis'];
type A = Api['alloc'];
type R<F extends (...args: never[]) => unknown> = Awaited<ReturnType<F>>;
type Reg = ReturnType<C['regState']>;

// chassis.regState is synchronous: it answers from a cache filled by every chassis row the backend returns
// (list / get / allocation board carry regState + registration from delbros_portal.chassis_registrations, computed server-side
// with alo.reg_warn_days). On a miss it starts one background load of GET /fleet/chassis and answers 'Missing' meanwhile.
const regCache = new Map<string, Reg>();
let regLoading: Promise<unknown> | null = null;
function keepReg(rows: { chassisNo: string; regState?: string; registration?: { expiryDate?: string } | null }[]) {
  for (const r of rows) if (r.regState) regCache.set(r.chassisNo, { state: r.regState as Reg['state'], expiryDate: r.registration?.expiryDate ?? undefined });
  return rows;
}
function loadRegs() {
  regLoading ??= get<{ items: R<C['list']> }>('/fleet/chassis').then((r) => keepReg(r.items)).catch(() => { regLoading = null; });
}

export const overrides: Overrides = {
  chassis: {
    regState(no) { const r = regCache.get(no); if (!r) loadRegs(); return r ?? { state: 'Missing' }; },
    async list(f = {}) { return keepReg((await get<{ items: R<C['list']> }>('/fleet/chassis', { ...f })).items) as R<C['list']>; },
    async get(no) {
      const d = await get<R<C['get']>>(`/fleet/chassis/${seg(no)}`);
      regCache.set(no, { state: d.regState, expiryDate: d.registration?.expiryDate });
      return d;
    },
    async save(input, isNew) { return post<R<C['save']>>(isNew ? '/fleet/chassis' : `/fleet/chassis/${seg(input.chassisNo)}`, input); },
    async changeStatus(no, to, reason) { return post<R<C['changeStatus']>>(`/fleet/chassis/${seg(no)}/status`, { to, reason }); },
    async markAvailable(no) { return post<R<C['markAvailable']>>(`/fleet/chassis/${seg(no)}/mark-available`); },
    async assets(f = {}) { return (await get<{ items: R<C['assets']> }>('/fleet/assets', { ...f })).items; },
    async asset(id) { return get<R<C['asset']>>(`/fleet/assets/${seg(id)}`); },
    async issueTool(id, p) { return post<R<C['issueTool']>>(`/fleet/assets/${seg(id)}/issues`, p); },
    async returnTool(id, issueId, p) { return post<R<C['returnTool']>>(`/fleet/assets/${seg(id)}/issues/${seg(issueId)}/return`, p); },
    async saveAsset(a, isNew) { return post<R<C['saveAsset']>>(isNew ? '/fleet/assets' : `/fleet/assets/${seg(a.assetId)}`, a); },
    async changeAssetStatus(id, to, reason) { return post<R<C['changeAssetStatus']>>(`/fleet/assets/${seg(id)}/status`, { to, reason }); },
    async logMaintenance(id, e) { return post<R<C['logMaintenance']>>(`/fleet/assets/${seg(id)}/maintenance`, e); },
    async requestDisposal(id, action, reason) { return (await post<{ workflowId: string }>(`/fleet/assets/${seg(id)}/disposal`, { action, reason })).workflowId; },
  },
  alloc: {
    async board(f = {}) { return keepReg((await get<{ items: R<A['board']> }>('/alloc/board', { ...f })).items) as R<A['board']>; },
    async eligibleClients() { return (await get<{ items: R<A['eligibleClients']> }>('/alloc/eligible-clients')).items; },
    async allocate(input) { return post<R<A['allocate']>>('/alloc/allocate', input); },
    async release(chassisNo) { return post<R<A['release']>>(`/alloc/chassis/${seg(chassisNo)}/release`); },
    async signoff(chassisNo, remarks) { return post<R<A['signoff']>>(`/alloc/chassis/${seg(chassisNo)}/signoff`, { remarks }); },
    async requestTransfer(chassisNo, toBranch, reason) { return post<R<A['requestTransfer']>>(`/alloc/chassis/${seg(chassisNo)}/transfer`, { toBranch, reason }); },
    async unitRequests(f = {}) { return (await get<{ items: R<A['unitRequests']> }>('/alloc/unit-requests', { ...f })).items; },
    async createUnitRequest(input) { return post<R<A['createUnitRequest']>>('/alloc/unit-requests', input); },
    async cancelUnitRequest(reqNo, reason) { return post<R<A['cancelUnitRequest']>>(`/alloc/unit-requests/${seg(reqNo)}/cancel`, { reason }); },
    async dcir(f = {}) {
      const o = Array.isArray(f) ? { branches: f } : f;
      return get<R<A['dcir']>>('/alloc/dcir', { branches: o.branches?.join(','), date: o.date, region: o.region, standard: o.standard });
    },
    async parkFix(f = {}) { return (await get<{ items: R<A['parkFix']> }>('/alloc/park-fix', { ...f })).items; },
    async parkIn(p) { return post<R<A['parkIn']>>('/alloc/park-fix', p); },
    async parkOut(id, g) { return post<R<A['parkOut']>>(`/alloc/park-fix/${seg(id)}/park-out`, { gate: g }); },
    async parkFixDymSignoff(id, note) { return post<R<A['parkFixDymSignoff']>>(`/alloc/park-fix/${seg(id)}/dym-signoff`, { note }); },
    async reprintParkReceipt(id, which) { return (await post<{ print: number }>(`/alloc/park-fix/${seg(id)}/print`, { which })).print; },
  },
};

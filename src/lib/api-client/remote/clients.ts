// Remote (real backend) implementations — area: clients (api.clients, api.contracts). See ./types.ts.
// Backend: Staff_Portal_Backend App/routes/clientsRoutes.js. Every method keeps the mock's signature and returns the mock's shape.
//
// Synchronous mock helpers (cached from the last async load):
//  - clients.nextClientCode  cached from GET /clients (the server's peek at the CLIENT number series). The code typed on the form is
//                            used as is; when it equals the peek, the server takes that number from the series (so the client portal
//                            never assigns it twice). A stale peek only means the user types / accepts another free code.
//  - contracts.peekNo        formatted from the contract number series returned by GET /contracts (preview only; assigned on save).
//  - contracts.rateTemplate  the current rate cards (BR-18) returned by GET /contracts — the same figures the server checks the
//                            variance tolerance against. Empty until the contracts list has loaded once.
//  - contracts.refundPreview the BR-14 preview the server sends with each bond in GET /cash-bonds; the server re-checks it
//                            when the withdrawal is requested and again before Accounting records the settlement.
// Not overridden: clients.registerPortal — it simulates the CLIENT portal's self-registration inside the staff mock; real
// registrations come from the client portal (they appear here as access requests and Draft clients).
import { get, post, seg, uploadFile, pickedFile } from './http';
import type { Api, Overrides } from './types';

type CL = Api['clients'];
type CT = Api['contracts'];
type Ret<F extends (...args: never[]) => unknown> = Awaited<ReturnType<F>>;
type Preview = ReturnType<CT['refundPreview']>;
type Template = ReturnType<CT['rateTemplate']>;
type ContractType = Parameters<CT['peekNo']>[0];

/** A picked file is uploaded and its fileId sent along with its name; otherwise only the name is sent. */
async function fileRef(name: string | undefined, purpose: string) {
  if (!name) return undefined;
  const fileId = pickedFile(name) ? await uploadFile(name, purpose) : null;
  return { fileId: fileId ?? undefined, fileName: name };
}
/** Same, as one value: the uploaded fileId when there is one, else the name. */
async function fileVal(name: string | undefined, purpose: string) {
  const r = await fileRef(name, purpose);
  return r ? r.fileId ?? r.fileName : undefined;
}

let nextClient = '';
let contractSeq = { last: 0, year: new Date().getFullYear() };
let rateCards: { contractType: string; equipmentType: string; dailyRate: number; indemnity: number }[] = [];
const previews = new Map<string, Preview>();

async function loadContracts(f: { client?: string; status?: string } = {}) {
  const r = await get<{ items: Ret<CT['list']>; lastContractSeq: number; year: number; rateCards: typeof rateCards }>('/contracts', { ...f });
  contractSeq = { last: r.lastContractSeq ?? 0, year: r.year ?? new Date().getFullYear() };
  rateCards = r.rateCards ?? [];
  return r.items;
}

export const overrides: Overrides = {
  clients: {
    async list(f = {}) {
      const r = await get<{ items: Ret<CL['list']>; nextClientCode: string }>('/clients', { ...f });
      nextClient = r.nextClientCode ?? nextClient;
      return r.items;
    },
    nextClientCode() {
      if (!nextClient) void overrides.clients!.list!({ status: 'Draft' }).catch(() => undefined); // prime the cache
      return nextClient;
    },
    async addContact(code, p) {
      const e = p.signatoryEvidence;
      const evidence = e ? { ...e, idFile: await fileVal(e.idFile, 'SIGNATORY_ID'), specimenFile: await fileVal(e.specimenFile, 'SPECIMEN_SIGNATURE') } : undefined;
      return post<Ret<CL['addContact']>>(`/clients/${seg(code)}/contacts`, { ...p, signatoryEvidence: evidence });
    },
    async get(code) { return get<Ret<CL['get']>>(`/clients/${seg(code)}`); },
    async createInternal(f) {
      const r = await post<Ret<CL['createInternal']>>('/clients', f);
      nextClient = ''; // consumed (or another code typed): reload on next use
      void overrides.clients!.list!({ status: 'Draft' }).catch(() => undefined);
      return r;
    },
    async update(code, patch) { return post<Ret<CL['update']>>(`/clients/${seg(code)}`, patch); },
    async approvePortal(code, approve, reason) { return post<Ret<CL['approvePortal']>>(`/clients/${seg(code)}/portal-approval`, { approve, reason }); },
    async submitAccreditation(code, bici, docs = []) {
      const files = [];
      for (const d of docs) if (d.fileName) files.push({ kind: d.kind, ...(await fileRef(d.fileName, 'ACCREDITATION_DOC')) });
      return post<Ret<CL['submitAccreditation']>>(`/clients/${seg(code)}/accreditations`, { bici, docs: files });
    },
    async accreditations() { return (await get<{ items: Ret<CL['accreditations']> }>('/clients/accreditations')).items; },
    async saveBici(id, bici) { return post<Ret<CL['saveBici']>>(`/clients/accreditations/${seg(id)}/bici`, { bici }); },
    async addAccreditationDoc(id, kind, fileName) {
      return post<Ret<CL['addAccreditationDoc']>>(`/clients/accreditations/${seg(id)}/documents`, { kind, ...(await fileRef(fileName, 'ACCREDITATION_DOC')) });
    },
    async addAccreditationNote(id, text) { return post<Ret<CL['addAccreditationNote']>>(`/clients/accreditations/${seg(id)}/notes`, { text }); },
    async decideAccreditation(id, decision, comment, opts = {}) {
      return post<Ret<CL['decideAccreditation']>>(`/clients/accreditations/${seg(id)}/decision`, { decision, comment, bici: opts.bici, activation: opts.activation });
    },
    async setFlags(code, flags) { return post<Ret<CL['setFlags']>>(`/clients/${seg(code)}/flags`, flags); },
    async placeHold(code, reason) { return post<Ret<CL['placeHold']>>(`/clients/${seg(code)}/hold`, { reason }); },
    async salesKpis(f = {}) { return get<Ret<CL['salesKpis']>>('/clients/sales/kpis', { ...f }); },
    async logActivity(a) {
      return post<Ret<CL['logActivity']>>('/clients/sales/activities', { ...a, attachment: await fileVal(a.attachment, 'SALES_ATTACHMENT') });
    },
  },

  contracts: {
    async list(f = {}) { return loadContracts(f); },
    async get(no) { return get<Ret<CT['get']>>(`/contracts/${seg(no)}`); },
    peekNo(type: ContractType) { return `${type}-${contractSeq.year}-${String(contractSeq.last + 1).padStart(4, '0')}`; },
    rateTemplate(type: ContractType) {
      if (!rateCards.length) void loadContracts().catch(() => undefined);
      return rateCards.filter((r) => r.contractType === type).map((r) => ({ equipmentType: r.equipmentType, dailyRate: Number(r.dailyRate), indemnity: Number(r.indemnity) })) as Template;
    },
    async create(input) {
      const docs = [];
      for (const n of input.supportingDocs ?? []) if (n) docs.push(await fileRef(n, 'CONTRACT_DOC'));
      const r = await post<Ret<CT['create']>>('/contracts', { ...input, supportingDocs: docs });
      void loadContracts().catch(() => undefined); // refresh the number preview
      return r;
    },
    async advance(no, to, opts = {}) {
      return post<Ret<CT['advance']>>(`/contracts/${seg(no)}/advance`, { to, note: opts.note, ...(await fileRef(opts.fileName, 'CONTRACT_DOC')) });
    },
    async renew(no, dates) { return post<Ret<CT['renew']>>(`/contracts/${seg(no)}/renew`, dates); },
    async amend(no, patch) {
      const { fileName, ...rest } = patch;
      return post<Ret<CT['amend']>>(`/contracts/${seg(no)}/amend`, { ...rest, ...(await fileRef(fileName, 'CONTRACT_DOC')) });
    },
    async terminate(no, reason, effectiveDate) { return post<Ret<CT['terminate']>>(`/contracts/${seg(no)}/terminate`, { reason, effectiveDate }); },
    async cashBonds() {
      const items = (await get<{ items: (Ret<CT['cashBonds']>[number] & { preview?: Preview })[] }>('/cash-bonds')).items;
      previews.clear();
      return items.map(({ preview, ...b }) => { if (preview) previews.set(b.id, preview); return b; }) as Ret<CT['cashBonds']>;
    },
    async recordCashBond(b) {
      return post<Ret<CT['recordCashBond']>>('/cash-bonds', { ...b, receiptFile: await fileVal(b.receiptFile, 'CASHBOND_RECEIPT') });
    },
    refundPreview(bondId) {
      return previews.get(bondId) ?? ({ bond: 0, unpaid: 0, negativeWallet: 0, openDm: 0, alreadyDeducted: 0, refundable: 0, deductions: 0, shortfall: 0, contractEnded: false } as unknown as Preview);
    },
    async requestWithdrawal(bondId, amount, reason, opts = {}) {
      return post<Ret<CT['requestWithdrawal']>>(`/cash-bonds/${seg(bondId)}/withdrawals`, { amount, reason, earlyException: !!opts.earlyException });
    },
    async recordRefund(bondId, withdrawalId, r) {
      return post<Ret<CT['recordRefund']>>(`/cash-bonds/${seg(bondId)}/withdrawals/${seg(withdrawalId)}/refund`, r);
    },
  },
};

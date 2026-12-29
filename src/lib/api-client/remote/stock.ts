// Remote (real backend) implementations — area: stock (api.inventory, api.procurement). See ./types.ts.
//
// Synchronous mock helpers:
//  - inventory.whInfo     kept as the mock (pure calculation; balances / warehouses now come with branch and region from the server).
//  - procurement.tally    cached: worked out from the PO rows of the last procurement.overview() (ordered, received, invoiced, match).
//  - procurement.pettyCash cached: loaded with every procurement.overview() from GET /procurement/petty-cash. The server checks the
//                         fund again when the PCV is submitted, so a stale figure can never overspend the fund.
import { get, post, seg, uploadFile, pickedFile } from './http';
import type { Api, Overrides } from './types';
import { sessionUser } from './auth';

/** Petty cash needs prc.payment or prc.pr view (skip the call otherwise — e.g. stockroom users only receive). */
const canSeePettyCash = () => { const g = sessionUser()?.grants ?? {}; return !!(g['prc.payment']?.includes('view') || g['prc.pr']?.includes('view')); };

type I = Api['inventory'];
type P = Api['procurement'];
type Overview = Awaited<ReturnType<P['overview']>>;
type Fund = ReturnType<P['pettyCash']>;

/** A picked file is uploaded and its fileId sent; otherwise the file name is sent as a plain reference. */
async function fileRef(name: string | undefined, purpose: string) {
  if (!name) return undefined;
  return pickedFile(name) ? (await uploadFile(name, purpose)) ?? name : name;
}

let lastPos: Overview['pos'] = [];
const funds = new Map<string, Fund>();

export const overrides: Overrides = {
  inventory: {
    async warehouses() { return (await get<{ items: Awaited<ReturnType<I['warehouses']>> }>('/inventory/warehouses')).items; },
    async lookups() { return get<Awaited<ReturnType<I['lookups']>>>('/inventory/lookups'); },
    async balances(f = {}) { return (await get<{ items: Awaited<ReturnType<I['balances']>> }>('/inventory/balances', { ...f })).items; },
    async txns(f = {}) {
      const q = typeof f === 'string' ? { partCode: f } : f;
      return (await get<{ items: Awaited<ReturnType<I['txns']>> }>('/inventory/txns', { ...q })).items;
    },
    async fulfilRequest(txnNo, qty) { return post(`/inventory/requests/${seg(txnNo)}/fulfil`, { qty }); },
    async cancelRequest(txnNo, reason) { return post(`/inventory/requests/${seg(txnNo)}/cancel`, { reason }); },
    async post(input) { return post('/inventory/txns', { ...input, attachment: await fileRef(input.attachment, 'STOCK_RECEIPT') }); },
    async submitCount(input) {
      const { photoName, ...rest } = input;
      return post('/inventory/counts', { ...rest, photo: await fileRef(photoName, 'STOCK_COUNT_PHOTO') });
    },
    async postCount(partCode, warehouseCode, counted) {
      return post('/inventory/counts', { partCode, warehouseCode, counted, auditType: 'Monthly cycle count', reason: 'Physical count', photo: 'bin-card.jpg' });
    },
  },
  procurement: {
    async overview() {
      const [o, f] = await Promise.all([get<Overview>('/procurement/overview'), (canSeePettyCash() ? get<{ items: (Fund & { entityCode: string })[] }>('/procurement/petty-cash').catch(() => ({ items: [] })) : Promise.resolve({ items: [] as (Fund & { entityCode: string })[] }))]);
      lastPos = o.pos;
      for (const x of f.items) funds.set(x.entityCode, { float: x.float, used: x.used, available: x.available });
      return o;
    },
    pettyCash(entityCode) { return funds.get(entityCode) ?? { float: 0, used: 0, available: 0 }; },
    tally(poNo) {
      const p = lastPos.find((x) => x.poNo === poNo);
      return { lines: p?.lines ?? [], ordered: p?.total ?? 0, received: p?.received ?? 0, invoiced: p?.invoiced ?? 0, matched: p?.matchStatus === 'Matched' };
    },
    async createPr(input) {
      const attachments = await Promise.all((input.attachments ?? []).map(async (n) => (await fileRef(n, 'PR_ATTACHMENT')) ?? n));
      return (await post<{ prNo: string }>('/procurement/prs', { ...input, attachments })).prNo;
    },
    async convertToPo(prNo, vendorId, terms, deliveryDate, prices) {
      return (await post<{ poNo: string }>(`/procurement/prs/${seg(prNo)}/convert`, { vendorId, terms, deliveryDate, prices })).poNo;
    },
    async receive(poNo, lines, warehouseCode, notes) { return post(`/procurement/pos/${seg(poNo)}/receive`, { lines, warehouseCode, notes }); },
    async createPayment(input) {
      const attachments = await Promise.all((input.attachments ?? []).map(async (n) => (await fileRef(n, 'PAYMENT_ATTACHMENT')) ?? n));
      return post('/procurement/payments', { ...input, attachments });
    },
    async markPaid(docNo) { return post(`/procurement/payments/${seg(docNo)}/paid`); },
    async setInvoiceStatus(id, status) { return post(`/procurement/vendor-invoices/${seg(id)}/status`, { status }); },
  },
};

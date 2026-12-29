// Remote (real backend) implementations — area: finance (billing, receipts, memos, e-wallets). See ./types.ts.
// Backend: Staff_Portal_Backend App/routes/financeRoutes.js. Every method keeps the mock's signature and returns the mock's shape.
// Not overridden: ewallet.requestTopup — client-portal only (the client app submits top-ups to its own backend).
import { get, post, seg, uploadFile, pickedFile } from './http';
import type { Api, Overrides } from './types';

type B = Api['billing'];
type E = Api['ewallet'];
type Ret<F extends (...args: never[]) => unknown> = Awaited<ReturnType<F>>;
type Items<F extends (...args: never[]) => unknown> = { items: Ret<F> };

/** Upload the files picked in this page (by name) and return their ids; names of files already stored are skipped. */
async function uploadPicked(names: string[] | undefined, purpose: string) {
  const ids: string[] = [];
  for (const n of names ?? []) {
    if (!pickedFile(n)) continue;
    const id = await uploadFile(n, purpose);
    if (id) ids.push(id);
  }
  return ids;
}

export const overrides: Overrides = {
  billing: {
    async invoices(f = {}) { return (await get<Items<B['invoices']>>('/billing/invoices', { ...f })).items; },
    async invoice(no) { return get<Ret<B['invoice']>>(`/billing/invoices/${seg(no)}`); },
    async resendInvoice(no, to) { return (await post<{ sentAt: string }>(`/billing/invoices/${seg(no)}/resend`, { to })).sentAt; },
    async changeInvoiceNo(no, newNo, reason) {
      return (await post<{ invoiceNo: string }>(`/billing/invoices/${seg(no)}/change-number`, { invoiceNo: newNo, reason })).invoiceNo;
    },
    async cancelInvoice(no, reason) { return (await post<{ invoiceNo: string }>(`/billing/invoices/${seg(no)}/cancel`, { reason })).invoiceNo; },
    async logInvoicePrint(no, copy) { return (await post<{ reprint: number }>(`/billing/invoices/${seg(no)}/print`, { copy })).reprint; },
    async preview(input) { return get<Ret<B['preview']>>('/billing/preview', { ...input }); },
    async finalize(input) { return post<Ret<B['finalize']>>('/billing/finalize', input); },
    async receipt(input) {
      const attachments = await uploadPicked(input.attachments, 'RECEIPT_ATTACHMENT');
      return (await post<{ receiptNo: string }>('/billing/receipts', { ...input, attachments })).receiptNo;
    },
    async confirmClearance(receiptNo, input) { return (await post<{ orNo: string }>(`/billing/receipts/${seg(receiptNo)}/clear`, input)).orNo; },
    async markDeposited(receiptNo, d = {}) {
      return (await post<{ depositStatus: Ret<B['markDeposited']> }>(`/billing/receipts/${seg(receiptNo)}/deposit`, d)).depositStatus;
    },
    async applyUnapplied(receiptNo, applications) {
      return (await post<Items<B['applyUnapplied']>>(`/billing/receipts/${seg(receiptNo)}/apply`, { applications })).items;
    },
    async bounceReceipt(receiptNo, reason) { return (await post<{ memoNo: string }>(`/billing/receipts/${seg(receiptNo)}/bounce`, { reason })).memoNo; },
    async cancelReceipt(receiptNo, reason) {
      return (await post<{ status: Ret<B['cancelReceipt']> }>(`/billing/receipts/${seg(receiptNo)}/cancel`, { reason })).status;
    },
    async receipts() { return (await get<Items<B['receipts']>>('/billing/receipts')).items; },
    async receiptDetail(no) { return get<Ret<B['receiptDetail']>>(`/billing/receipts/${seg(no)}`); },
    async memos() { return (await get<Items<B['memos']>>('/billing/memos')).items; },
    async applyMemoToInvoice(no, invoiceNo) { return post<Ret<B['applyMemoToInvoice']>>(`/billing/memos/${seg(no)}/apply`, { invoiceNo }); },
    async memo(no) { return get<Ret<B['memo']>>(`/billing/memos/${seg(no)}`); },
    async memoLinks(clientCode) { return get<Ret<B['memoLinks']>>(`/billing/memo-links/${seg(clientCode)}`); },
    async createMemo(input) {
      const evidence = await uploadPicked(input.evidence, 'MEMO_EVIDENCE');
      return (await post<{ memoNo: string }>('/billing/memos', { ...input, evidence })).memoNo;
    },
    async submitMemo(no) { return (await post<{ memoNo: string }>(`/billing/memos/${seg(no)}/submit`)).memoNo; },
    async discardMemo(no) { return (await post<{ memoNo: string }>(`/billing/memos/${seg(no)}/discard`)).memoNo; },
  },
  ewallet: {
    async list() { return (await get<Items<E['list']>>('/ewallet')).items; },
    async sendReminder(code) { return (await post<{ at: string }>(`/ewallet/${seg(code)}/reminder`)).at; },
    async eligibleClients() { return (await get<Items<E['eligibleClients']>>('/ewallet/eligible')).items; },
    async ledger(code) { return get<Ret<E['ledger']>>(`/ewallet/${seg(code)}`); },
    async create(code, treasuryRef, initial, x = {}) {
      const attachment = x.attachment && pickedFile(x.attachment) ? await uploadFile(x.attachment, 'EWALLET_ATTACHMENT') : null;
      return post<true>(`/ewallet/${seg(code)}/create`, { ...x, treasuryRef, initial, attachment });
    },
    async post(input) { return post<Ret<E['post']>>('/ewallet/post', input); },
    async topups() { return (await get<Items<E['topups']>>('/ewallet/topups')).items; },
    async processTopup(id, action, bankRef, x = {}) {
      return post<Ret<E['processTopup']>>(`/ewallet/topups/${seg(id)}/${action}`, { bankRef, receiptNo: x.receiptNo, reason: x.reason });
    },
  },
};

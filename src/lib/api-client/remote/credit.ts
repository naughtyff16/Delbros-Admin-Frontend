// Remote (real backend) implementations — area: credit (Credit & Collection + Regulatory). See ./types.ts.
// Backend: Staff_Portal_Backend App/routes/creditRoutes.js. Every method keeps the mock's signature and returns the mock's shape.
import { get, post, seg, uploadFile } from './http';
import type { Api, Overrides } from './types';

type C = Api['credit'];
type R = Api['regulatory'];
type Ret<F extends (...args: never[]) => unknown> = Awaited<ReturnType<F>>;

/** Upload the picked files (by name) and return their ids. Scanned registration copies: a name mentioning "CR" is the CR, else the OR. */
async function uploadRegDocs(names?: string[]) {
  const ids: string[] = [];
  for (const n of names ?? []) {
    const id = await uploadFile(n, /(^|[^a-z])cr([^a-z]|$)/i.test(n) ? 'LTO_CR' : 'LTO_OR');
    if (id) ids.push(id);
  }
  return ids;
}

export const overrides: Overrides = {
  credit: {
    async status(code) { return get<Ret<C['status']>>(`/credit/clients/${seg(code)}/status`); },
    async search(q) { return get<Ret<C['search']>>('/credit/clients', { q }); },
    async gateCheck(code, action) { return get<Ret<C['gateCheck']>>('/credit/gate', { client: code, action }); },
    async requestOverride(code, action, reason, validUntil) {
      return post<Ret<C['requestOverride']>>(`/credit/clients/${seg(code)}/overrides`, { action, reason, validUntil });
    },
    async manualHold(code, input) { return post<Ret<C['manualHold']>>(`/credit/clients/${seg(code)}/hold`, input); },
    async aging(f = {}) { return get<Ret<C['aging']>>('/credit/aging', { asOf: f.asOf, includeZero: f.includeZero }); },
    async advanceCollection(code, notes, letter) {
      return post<Ret<C['advanceCollection']>>(`/credit/clients/${seg(code)}/collection/advance`, { notes, letter });
    },
    async recordDelivery(code, target, d) {
      const podFileId = d.podFile ? await uploadFile(d.podFile, 'DELIVERY_POD') : null;
      return post<Ret<C['recordDelivery']>>(`/credit/clients/${seg(code)}/collection/delivery`,
        { target, status: d.status, at: d.at, receivedBy: d.receivedBy, podFileId, notes: d.notes });
    },
    async sendSoa(code, input) { return post<Ret<C['sendSoa']>>(`/credit/clients/${seg(code)}/soa/send`, input); },
    async logContact(code, input) { return post<Ret<C['logContact']>>(`/credit/clients/${seg(code)}/collection/contact`, input); },
    async acknowledgeSoa(code, date) { return post<Ret<C['acknowledgeSoa']>>(`/credit/clients/${seg(code)}/soa/acknowledge`, { date }); },
    async soa(code) { return get<Ret<C['soa']>>(`/credit/clients/${seg(code)}/soa`); },
    async requestHoldLift(code, basis, arrangement) {
      return post<Ret<C['requestHoldLift']>>(`/credit/clients/${seg(code)}/hold-lift`, { basis, arrangement });
    },
  },
  regulatory: {
    async list(f = {}) { return (await get<{ items: Ret<R['list']> }>('/regulatory/registrations', { ...f })).items; },
    async save(r, isNew) {
      return post<boolean>(isNew ? '/regulatory/registrations' : `/regulatory/registrations/${seg(r.id || r.subjectId)}`, r);
    },
    async history(id) { return get<Ret<R['history']>>(`/regulatory/registrations/${seg(id)}/history`); },
    async attach(id, fileNames) {
      return post<Ret<R['attach']>>(`/regulatory/registrations/${seg(id)}/documents`, { fileIds: await uploadRegDocs(fileNames) });
    },
    async setFollowUp(id, input) { return post<Ret<R['setFollowUp']>>(`/regulatory/registrations/${seg(id)}/follow-up`, input); },
    async restartCycle(id) { return post<Ret<R['restartCycle']>>(`/regulatory/registrations/${seg(id)}/restart-cycle`); },
    async resendNotice(id) { return post<Ret<R['resendNotice']>>(`/regulatory/registrations/${seg(id)}/resend-notice`); },
    async renew(id, input) {
      const { documents, ...rest } = input;
      return post<Ret<R['renew']>>(`/regulatory/registrations/${seg(id)}/renew`, { ...rest, fileIds: await uploadRegDocs(documents) });
    },
    async markInProgress(id, input = {}) { return post<Ret<R['markInProgress']>>(`/regulatory/registrations/${seg(id)}/in-progress`, input); },
    async runNotices() { return post<number>('/regulatory/run-notices'); },
  },
};

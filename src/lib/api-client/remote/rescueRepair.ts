// Remote (real backend) implementations — area: rescueRepair (mock namespaces `rescue` and `repair`). See ./types.ts.
// Photos: the screens pass file names; each one is uploaded first (uploadFile) and the file ids are sent with the form.
import { get, post, seg, uploadFile } from './http';
import type { Api, Overrides } from './types';

type R = Api['rescue'];
type J = Api['repair'];
type Out<F extends (...a: never[]) => unknown> = Awaited<ReturnType<F>>;

/** Upload the picked files (by name) for one purpose; returns their file ids. */
async function uploadAll(names: string[] | undefined, purpose: string): Promise<string[]> {
  const ids = await Promise.all((names ?? []).map((n) => uploadFile(n, purpose)));
  return ids.filter((x): x is string => !!x);
}

export const overrides: Overrides = {
  rescue: {
    async list(f = {}) { return (await get<{ items: Out<R['list']> }>('/rescue', { ...f })).items; },
    async get(no) { return get<Out<R['get']>>(`/rescue/${seg(no)}`); },
    async request(f) { return post<Out<R['request']>>('/rescue', { ...f, photos: await uploadAll(f.photos, 'RESCUE_PHOTO') }); },
    async advance(no, action, data = {}) { return post<Out<R['advance']>>(`/rescue/${seg(no)}/advance`, { ...data, action }); },
    async acknowledge(no) { return post<Out<R['acknowledge']>>(`/rescue/${seg(no)}/acknowledge`); },
    async complete(no, cost) {
      const [beforePhotos, afterPhotos] = await Promise.all([uploadAll(cost.beforePhotos, 'RESCUE_BEFORE'), uploadAll(cost.afterPhotos, 'RESCUE_AFTER')]);
      return post<Out<R['complete']>>(`/rescue/${seg(no)}/complete`, { ...cost, beforePhotos, afterPhotos });
    },
    async generateDebitMemo(no) { return post<Out<R['generateDebitMemo']>>(`/rescue/${seg(no)}/debit-memo`); },
  },
  repair: {
    async list(f = {}) { return (await get<{ items: Out<J['list']> }>('/repair/jos', { ...f })).items; },
    async get(no) { return get<Out<J['get']>>(`/repair/jos/${seg(no)}`); },
    async create(input) { return post<Out<J['create']>>('/repair/jos', { ...input, photos: await uploadAll(input.photos, 'JO_PHOTO') }); },
    async transition(no, action, reason) { return post<Out<J['transition']>>(`/repair/jos/${seg(no)}/transition`, { action, reason }); },
    async closeSystem(no, system) { return post<Out<J['closeSystem']>>(`/repair/jos/${seg(no)}/close-system`, { system }); },
    async closeByRm(no, afterPhotos) {
      return post<Out<J['closeByRm']>>(`/repair/jos/${seg(no)}/close-rm`, { afterPhotos: await uploadAll(afterPhotos, 'JO_AFTER_PHOTO') });
    },
    async addBom(no, lines, warehouseCode) { return post<Out<J['addBom']>>(`/repair/jos/${seg(no)}/bom`, { lines, warehouseCode }); },
    async addLabor(no, l) { return post<Out<J['addLabor']>>(`/repair/jos/${seg(no)}/labor`, l); },
    async reports(f = {}) { return get<Out<J['reports']>>('/repair/reports', { ...f }); },
  },
};

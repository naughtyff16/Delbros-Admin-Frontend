// Remote (real backend) implementations — area: inbox (My approvals, notification centre, home alerts) and reports.
// Kept from the mock (static, synchronous): reports.catalog() (the report list) and reports.rolesFor() (role templates).
// reports.runStats() is synchronous on the screen: it returns the last figures loaded from GET /reports/run-stats and
// starts a refresh in the background (also refreshed after every report run).
import { api } from '../api';
import { get, post, seg } from './http';
import type { Api, Overrides } from './types';

type I = Api['inbox'];
type R = Api['reports'];
type Out<F extends (...a: never[]) => unknown> = Awaited<ReturnType<F>>;

let stats: ReturnType<R['runStats']> = {};
let statsLoading = false;
function refreshStats() {
  if (statsLoading) return;
  statsLoading = true;
  get<ReturnType<R['runStats']>>('/reports/run-stats').then((s) => { stats = s; }).catch(() => { /* keep the last figures */ }).finally(() => { statsLoading = false; });
}

export const overrides: Overrides = {
  inbox: {
    async approvals() { return get<Out<I['approvals']>>('/inbox/approvals'); },
    async workflow(id) { return get<Out<I['workflow']>>(`/inbox/workflows/${seg(id)}`); },
    async decide(id, decision, comment) { return post<Out<I['decide']>>(`/inbox/workflows/${seg(id)}/decide`, { decision, comment }); },
    async notifications(opts = {}) { return (await get<{ items: Out<I['notifications']> }>('/inbox/notifications', { archived: opts.archived ? 'true' : undefined })).items; },
    async markRead(id) { return post<boolean>('/inbox/notifications/read', { id }); },
    async markUnread(id) { return post<boolean>(`/inbox/notifications/${seg(id)}/unread`); },
    async archive(id, archived = true) { return post<boolean>(`/inbox/notifications/${seg(id)}/archive`, { archived }); },
    async ack(id) { return post<boolean>(`/inbox/notifications/${seg(id)}/ack`); },
    async homeAlerts() { return (await get<{ items: Out<I['homeAlerts']> }>('/inbox/home-alerts')).items; },
    async recordNotices(ref, link) { return (await get<{ items: Out<I['recordNotices']> }>('/inbox/record-notices', { ref, link })).items; },
    async counts() { return get<Out<I['counts']>>('/inbox/counts'); },
  },
  reports: {
    async executive(f = {}) { return get<Out<R['executive']>>('/reports/executive', { ...f }); },
    async run(code, f = {}) {
      const r = await get<Omit<Out<R['run']>, 'report'>>(`/reports/${seg(code)}/run`, { ...f });
      refreshStats();
      return { ...r, report: api.reports.catalog().find((x) => x.code === code)! };
    },
    runStats() { refreshStats(); return stats; },
  },
};

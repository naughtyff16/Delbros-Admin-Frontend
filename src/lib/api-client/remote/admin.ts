// Remote (real backend) implementations — area: admin (Users & roles, Audit log, System settings, Master data), ref.all and
// notification rules. See ./types.ts. Same signatures as the mock in ../api.ts.
//
// Kept from the mock (pure calculations over constants, no business data): admin.roles() (ROLE_TEMPLATES) and admin.resources() (RESOURCES).
// Settings: the backend sends key / value / last change; labels, groups and edit metadata come from DEFAULT_SETTINGS + settingMeta()
// (constants), and validateSetting() runs before the save as the mock does (the backend checks numbers / yes-no again).
import { ApiError } from '../core';
import { DEFAULT_SETTINGS, settingMeta, validateSetting, type SettingDef } from '../../shared';
import { get, post, seg } from './http';
import type { Api, Overrides } from './types';

type A = Api['admin'];
type R = Api['ref'];
type N = Api['notifications'];
type Ret<F extends (...a: never[]) => unknown> = Awaited<ReturnType<F>>;

type SettingRow = { key: string; value: unknown; valueType: 'number' | 'text' | 'bool' | 'list'; description?: string; pending?: boolean;
  updatedBy?: string; updatedAt?: string; effectiveFrom?: string; scheduled?: SettingDef['scheduled'] };
const NUMERIC = ['number', 'money', 'percent'];
/** Backend row → the SettingDef the Settings screen reads (same as the mock: DEFAULT_SETTINGS entry + current value + metadata). */
function toSetting(r: SettingRow): SettingDef {
  const d = DEFAULT_SETTINGS.find((x) => x.key === r.key);
  const base: SettingDef = d ?? { key: r.key, label: r.description || r.key, group: 'Client portal', rule: '', pending: r.pending,
    type: r.valueType === 'number' ? 'number' : r.valueType === 'bool' ? 'boolean' : 'text', value: r.value };
  const value = NUMERIC.includes(base.type) && typeof r.value === 'string' && r.value !== '' ? Number(r.value) : r.value;
  return settingMeta({ ...base, value, updatedBy: r.updatedBy, updatedAt: r.updatedAt, effectiveFrom: r.effectiveFrom, scheduled: r.scheduled });
}

export const overrides: Overrides = {
  admin: {
    async users() { return get<Ret<A['users']>>('/admin/users'); },
    async saveUser(input, isNew) {
      await post(isNew ? '/admin/users' : `/admin/users/${seg(input.userId)}`, input);
      return true;
    },
    async resetPassword(userId) { await post(`/admin/users/${seg(userId)}/reset-password`); return true; },
    async setUserActive(userId, active, reason) {
      if (!reason.trim()) throw new ApiError('VALIDATION_FAILED', 'A reason is required.', 422, { reason: 'Required' });
      await post(`/admin/users/${seg(userId)}/${active ? 'reactivate' : 'deactivate'}`, { reason });
      return true;
    },
    async unlock(userId) { await post(`/admin/users/${seg(userId)}/unlock`); return true; },
    async audit(filter = {}) { return get<Ret<A['audit']>>('/admin/audit', { ...filter }); },
    async verifyAudit() { return get<Ret<A['verifyAudit']>>('/admin/audit/verify'); },
    async logAuditExport(rows, filter) { await post('/admin/audit/export', { rows, filter }); return true; },
    async settings() { return (await get<SettingRow[]>('/admin/settings')).map(toSetting); },
    async settingHistory(key) { return get<Ret<A['settingHistory']>>(`/admin/settings/${seg(key)}/history`); },
    async settingImpact(key, value) { return get<Ret<A['settingImpact']>>(`/admin/settings/${seg(key)}/impact`, { value: String(value ?? '') }); },
    async saveSetting(key, value, reason, opts = {}) {
      // Same checks as the mock before the call (range / options / JSON from the shared setting metadata).
      const def = DEFAULT_SETTINGS.find((d) => d.key === key);
      if (def) { const err = validateSetting(def, value); if (err) throw new ApiError('VALIDATION_FAILED', err, 422, { value: err }); }
      return post<Ret<A['saveSetting']>>(`/admin/settings/${seg(key)}`, { value, reason, effectiveFrom: opts.effectiveFrom, expected: opts.expected });
    },
    async masterData() { return get<Ret<A['masterData']>>('/admin/master'); },
    async saveMaster(kind, record, isNew, reason) {
      const key = kind === 'part' ? 'partCode' : kind === 'vendor' ? 'vendorId' : 'code';
      await post(isNew ? `/admin/master/${kind}` : `/admin/master/${kind}/${seg(String(record[key] ?? ''))}`, { record, reason });
      return true;
    },
    async reviewSupplierRequest(vendorId, approve, reason) {
      return post<'Active' | 'Inactive'>(`/admin/vendors/${seg(vendorId)}/review`, { approve, reason });
    },
    async setMasterActive(kind, id, active, reason, list) {
      if (!reason.trim()) throw new ApiError('VALIDATION_FAILED', 'A reason is required.', 422, { reason: 'Required' });
      await post(`/admin/master/${kind}/${seg(id)}/${active ? 'reactivate' : 'deactivate'}`, { reason, list });
      return true;
    },
    async addRate(row, reason) { return post<Ret<A['addRate']>>('/admin/rate-cards', { row, reason }); },
    async addPartPrice(partCode, price, reason) { return post<Ret<A['addPartPrice']>>(`/admin/parts/${seg(partCode)}/prices`, { price, reason }); },
  },
  ref: {
    async all() { return get<Ret<R['all']>>('/ref/all'); },
  },
  notifications: {
    async rules() { return get<Ret<N['rules']>>('/notification-rules'); },
    async saveRule(input) { return post<Ret<N['saveRule']>>(`/notification-rules/${seg(input.id)}`, input); },
    async test(id) { await post(`/notification-rules/${seg(id)}/test`); return true; },
  },
};

/**
 * In-app notices of the signed-in user (bell / notification centre) are in the `inbox` namespace (group 05). The backend endpoints are
 * here for it: GET /notifications → { items: AppNotification[], unread }, POST /notifications/read { id?, read? }, POST /notifications/:id/ack.
 */
export const notificationEndpoints = {
  list: () => get<{ items: Ret<Api['inbox']['notifications']>; unread: number }>('/notifications'),
  markRead: (id?: string, read = true) => post('/notifications/read', { id, read }),
  ack: (id: string) => post(`/notifications/${seg(id)}/ack`),
};

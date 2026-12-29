// Remote (real backend) implementations — area: gate (mock namespace `gate`). See ./types.ts.
// Driver signatures: the SignaturePad gives a PNG data URL; it is uploaded as a file (GATE_SIGNATURE) and its fileId is sent.
// The backend answers with `signature` as a short-lived download link, so the EIR print shows it the same way.
// Photos / attachments: the screens pass file names; the names are stored as they are (as in the mock).
import { get, post, seg, uploadFile } from './http';
import type { Api, Overrides } from './types';

type G = Api['gate'];
type Out<F extends (...a: never[]) => unknown> = Awaited<ReturnType<F>>;

/** Upload the signature data URL as signature.png; returns the fileId (undefined when nothing was signed). */
async function signatureId(dataUrl?: string): Promise<string | undefined> {
  if (!dataUrl) return undefined;
  const blob = await (await fetch(dataUrl)).blob();
  return (await uploadFile(new File([blob], 'signature.png', { type: blob.type || 'image/png' }), 'GATE_SIGNATURE')) ?? undefined;
}

export const overrides: Overrides = {
  gate: {
    async ewas(f = {}) { return get<Out<G['ewas']>>('/gate/ewas', { ...f }); },
    async ewaDetail(euNo) { return get<Out<G['ewaDetail']>>(`/gate/ewas/${seg(euNo)}`); },
    async updateEwaCredentials(euNo, leg, cred, reason) { return post<Out<G['updateEwaCredentials']>>(`/gate/ewas/${seg(euNo)}/credentials`, { ...cred, leg, reason }); },
    async availability(branchCode) { return get<Out<G['availability']>>(`/gate/availability/${seg(branchCode)}`); },
    async createEwa(f) { return post<Out<G['createEwa']>>('/gate/ewas', f); },
    async requestExtension(euNo, reason) { return post<Out<G['requestExtension']>>(`/gate/ewas/${seg(euNo)}/extension`, { reason }); },
    async cancelEwa(euNo, reason) { return post<Out<G['cancelEwa']>>(`/gate/ewas/${seg(euNo)}/cancel`, { reason }); },
    async lookupEwa(euNo) { return get<Out<G['lookupEwa']>>('/gate/out/lookup', { euNo }); },
    async gateOut(input) {
      const { signature, ...rest } = input;
      return post<Out<G['gateOut']>>('/gate/out', { ...rest, signatureFileId: await signatureId(signature) });
    },
    async lookupInbound(q) { return get<Out<G['lookupInbound']>>('/gate/in/lookup', { q }); },
    async gateIn(input) {
      const { signature, ...rest } = input;
      return post<Out<G['gateIn']>>('/gate/in', { ...rest, signatureFileId: await signatureId(signature) });
    },
    async eirs(f = {}) { return get<Out<G['eirs']>>('/gate/eirs', { ...f }); },
    async chassisMovements(chassisNo) { return get<Out<G['chassisMovements']>>(`/gate/chassis/${seg(chassisNo)}/movements`); },
    async reprint(eirNo, reason = 'Reprint', copy = 'OUT') { return post<Out<G['reprint']>>(`/gate/eirs/${seg(eirNo)}/reprint`, { reason, copy }); },
    async lateEncodings() { return get<Out<G['lateEncodings']>>('/gate/late-encodings'); },
    async recordLateEncoding(gatePassNo, correctedDate, reason, attachment) {
      return post<Out<G['recordLateEncoding']>>('/gate/late-encodings', { gatePassNo, correctedDate, reason, attachment });
    },
    async gatePasses(q) { return get<Out<G['gatePasses']>>('/gate/passes', { q }); },
    async forceInboundContext(chassisNo) { return get<Out<G['forceInboundContext']>>(`/gate/force-inbound/${seg(chassisNo)}`); },
    async requestCrossBranchCode(chassisNo, toBranch) { return post<Out<G['requestCrossBranchCode']>>('/gate/cross-branch-codes', { chassisNo, toBranch }); },
    async requestForceInbound(chassisNo, indemnity, settlementRef, reason = '', details = {}) {
      return post<Out<G['requestForceInbound']>>('/gate/force-inbound', { ...details, chassisNo, indemnity, settlementRef, reason });
    },
  },
};

import React, { useMemo, useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Send,
  XCircle,
} from 'lucide-react';
import { useColdVaultStore } from '../store/useColdVaultStore';
import { useToastStore } from '../store/useToastStore';
import { hasPermission } from '../utils/permissions';
import { formatDate, todayISO } from '../utils/format';
import { exportToCSV } from '../utils/export';
import type { DestinationLabel, ReleaseTransfer } from '../types/domain';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { PrintHeader } from '../components/ui/PrintHeader';

export const ReleasesPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const pushToast = useToastStore((s) => s.push);
  const store = useColdVaultStore();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [slipTarget, setSlipTarget] = useState<ReleaseTransfer | null>(null);
  const [reverseTarget, setReverseTarget] = useState<ReleaseTransfer | null>(null);
  const [reverseReason, setReverseReason] = useState('');

  const canCreate = hasPermission(store.activeRole, 'releases:create');
  const canApprove = hasPermission(store.activeRole, 'releases:approve');
  const canComplete = hasPermission(store.activeRole, 'releases:complete');
  const canReverse = hasPermission(store.activeRole, 'releases:reverse');

  const eligibleLots = store.lots.filter(
    (l) => l.remainingQty > 0 && !l.quarantineFlag && l.status !== 'archived' && l.status !== 'released',
  );

  // Form
  const [lotId, setLotId] = useState(eligibleLots[0]?.id ?? '');
  const [requestedQty, setRequestedQty] = useState('5');
  const [releaseDate, setReleaseDate] = useState(todayISO());
  const [destinationLabel, setDestinationLabel] = useState<DestinationLabel>('Client Dispatch');
  const [destinationNote, setDestinationNote] = useState('');
  const [transferChamberId, setTransferChamberId] = useState('');
  const [transferBin, setTransferBin] = useState('');
  const [authorisedStaffId, setAuthorisedStaffId] = useState(store.staff[0]?.id ?? '');
  const [vehicleDemoRef, setVehicleDemoRef] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const newFor = searchParams.get('newForLot');
    if (newFor && canCreate) {
      const lot = eligibleLots.find((l) => l.id === newFor);
      if (lot) {
        setLotId(lot.id);
        setRequestedQty(String(Math.min(5, lot.remainingQty)));
        setModalOpen(true);
        searchParams.delete('newForLot');
        setSearchParams(searchParams, { replace: true });
      }
    }
    const sel = searchParams.get('selected');
    if (sel) {
      const found = store.releases.find((r) => r.id === sel);
      if (found) setSlipTarget(found);
    }
  }, [searchParams]);

  function openNew() {
    const first = eligibleLots[0];
    setLotId(first?.id ?? '');
    setRequestedQty(String(first ? Math.min(5, first.remainingQty) : 1));
    setReleaseDate(todayISO());
    setDestinationLabel('Client Dispatch');
    setDestinationNote('');
    setTransferChamberId('');
    setTransferBin('');
    setAuthorisedStaffId(store.staff[0]?.id ?? '');
    setVehicleDemoRef('');
    setFormError('');
    setModalOpen(true);
  }

  function submitRelease(e: React.FormEvent) {
    e.preventDefault();
    const res = store.addRelease({
      lotId,
      requestedQty: parseFloat(requestedQty) || 0,
      releaseDate,
      destinationLabel,
      destinationNote: destinationNote.trim() || 'Dock release (demo)',
      transferChamberId: destinationLabel === 'Cold Transfer' ? transferChamberId : undefined,
      transferBin: destinationLabel === 'Cold Transfer' ? transferBin : undefined,
      authorisedStaffId,
      vehicleDemoRef: vehicleDemoRef.trim() || undefined,
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Could not create release request.');
      return;
    }
    pushToast(
      'success',
      'Release request created',
      `${res.data?.refCode} (${res.data?.status.replace('_', ' ')})`,
    );
    setModalOpen(false);
  }

  const filteredReleases = useMemo(() => {
    const q = search.trim().toLowerCase();
    return store.releases
      .filter((r) => statusFilter === 'all' || r.status === statusFilter)
      .filter((r) => {
        if (!q) return true;
        const lot = store.lots.find((l) => l.id === r.lotId);
        const cli = store.clients.find((c) => c.id === r.clientId);
        return `${r.refCode} ${lot?.refCode ?? ''} ${cli?.alias ?? ''} ${r.destinationLabel}`
          .toLowerCase()
          .includes(q);
      });
  }, [store.releases, store.lots, store.clients, search, statusFilter]);

  const handlePrintSlip = (rel: ReleaseTransfer) => {
    setSlipTarget(rel);
    store.markReleaseSlipPrinted(rel.id);
    setTimeout(() => window.print(), 200);
  };

  const selectedLot = store.lots.find((l) => l.id === lotId);

  return (
    <div className="space-y-4">
      <div className="no-print space-y-4">
        <PageHeader
          title="Release & Transfer"
          subtitle="Split releases, internal cold transfers, balance reconciliation, and printable local release slips."
          actions={
            <>
              <button
                type="button"
                onClick={() => {
                  exportToCSV(
                    filteredReleases.map((r) => ({
                      Ref: r.refCode,
                      Lot: store.lots.find((l) => l.id === r.lotId)?.refCode ?? '',
                      Client: store.clients.find((c) => c.id === r.clientId)?.alias ?? '',
                      RequestedQty: r.requestedQty,
                      ReleasedQty: r.releasedQty,
                      Unit: r.unit,
                      ReleaseDate: r.releaseDate,
                      Destination: r.destinationLabel,
                      Status: r.status,
                    })),
                    'leo-coldvault-releases.csv',
                  );
                  pushToast('info', 'Exported releases CSV');
                }}
                className="cv-btn-secondary"
              >
                <Download className="h-4 w-4" />
                CSV
              </button>
              <button
                type="button"
                disabled={!canCreate || eligibleLots.length === 0}
                onClick={openNew}
                className="cv-btn-primary"
              >
                <Plus className="h-4 w-4" />
                New Release
              </button>
            </>
          }
        />

        <div className="cv-panel p-3.5 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search release ref, lot, client..."
              className="cv-input pl-8 py-1.5 text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="cv-select w-auto py-1.5 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="pending_approval">Pending Approval</option>
            <option value="approved">Approved</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
            <option value="reversed">Reversed</option>
          </select>
        </div>

        <div className="cv-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="cv-th">Release Ref</th>
                  <th className="cv-th">Lot / Client</th>
                  <th className="cv-th">Req / Released</th>
                  <th className="cv-th">Release Date</th>
                  <th className="cv-th">Destination</th>
                  <th className="cv-th">Authorised Staff</th>
                  <th className="cv-th">Status</th>
                  <th className="cv-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredReleases.map((r) => {
                  const lot = store.lots.find((l) => l.id === r.lotId);
                  const cli = store.clients.find((c) => c.id === r.clientId);
                  const staff = store.staff.find((s) => s.id === r.authorisedStaffId);
                  return (
                    <tr key={r.id} className="hover:bg-ice-50/40 dark:hover:bg-slate-800/50">
                      <td className="cv-td font-mono text-xs font-bold text-ice-700 dark:text-ice-300">
                        <button type="button" onClick={() => setSlipTarget(r)} className="hover:underline">
                          {r.refCode}
                        </button>
                      </td>
                      <td className="cv-td">
                        <div className="font-mono text-xs font-semibold">{lot?.refCode}</div>
                        <div className="text-[11px] text-slate-500">{cli?.alias}</div>
                      </td>
                      <td className="cv-td font-mono text-xs">
                        {r.requestedQty} / <strong>{r.releasedQty}</strong> {r.unit}
                      </td>
                      <td className="cv-td text-xs">{formatDate(r.releaseDate)}</td>
                      <td className="cv-td text-xs">
                        <div className="font-medium">{r.destinationLabel}</div>
                        <div className="max-w-[160px] truncate text-[11px] text-slate-500">
                          {r.destinationNote}
                        </div>
                      </td>
                      <td className="cv-td text-xs">{staff?.name ?? '—'}</td>
                      <td className="cv-td">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="cv-td text-right">
                        <div className="inline-flex items-center gap-1">
                          {canApprove && (r.status === 'draft' || r.status === 'pending_approval') && (
                            <button
                              type="button"
                              onClick={() => {
                                const res = store.approveRelease(r.id);
                                if (res.ok) pushToast('success', 'Release approved', r.refCode);
                                else pushToast('error', 'Error', res.error);
                              }}
                              className="cv-btn-secondary py-1 px-2 text-[11px]"
                              title="Approve"
                            >
                              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                              Approve
                            </button>
                          )}
                          {canComplete && r.status === 'approved' && (
                            <button
                              type="button"
                              onClick={() => {
                                const res = store.completeRelease(r.id);
                                if (res.ok) {
                                  pushToast(
                                    'success',
                                    'Release completed',
                                    'Lot balance reconciled and draft storage charge prepared.',
                                  );
                                } else {
                                  pushToast('error', 'Cannot complete', res.error);
                                }
                              }}
                              className="cv-btn-primary py-1 px-2 text-[11px]"
                              title="Complete Release"
                            >
                              <Send className="h-3 w-3" />
                              Dispatch
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handlePrintSlip(r)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
                            title="View / Print Release Slip"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          {canApprove && (r.status === 'draft' || r.status === 'pending_approval') && (
                            <button
                              type="button"
                              onClick={() => {
                                store.cancelRelease(r.id, 'Cancelled from release queue');
                                pushToast('warning', 'Release cancelled', r.refCode);
                              }}
                              className="rounded p-1.5 text-rose-500 hover:bg-rose-50"
                              title="Cancel"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canReverse && r.status === 'completed' && (
                            <button
                              type="button"
                              onClick={() => {
                                setReverseReason('');
                                setReverseTarget(r);
                              }}
                              className="rounded p-1.5 text-amber-600 hover:bg-amber-50"
                              title="Reverse Completed Release"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Printable Slip Area */}
      {slipTarget && (
        <div className="print-only">
          <PrintHeader documentTitle="Cold Storage Release Slip" referenceCode={slipTarget.refCode} />
          <div className="grid grid-cols-2 gap-4 text-sm border border-slate-300 rounded p-4 mb-4">
            <div>
              <strong>Client:</strong> {store.clients.find((c) => c.id === slipTarget.clientId)?.alias}
              <br />
              <strong>Lot Ref:</strong> {store.lots.find((l) => l.id === slipTarget.lotId)?.refCode}
              <br />
              <strong>Source Chamber / Bin:</strong>{' '}
              {store.chambers.find((c) => c.id === slipTarget.sourceChamberId)?.chamberCode} / {slipTarget.sourceBin}
            </div>
            <div>
              <strong>Release Date:</strong> {formatDate(slipTarget.releaseDate)}
              <br />
              <strong>Destination:</strong> {slipTarget.destinationLabel}
              <br />
              <strong>Quantity:</strong> {slipTarget.releasedQty || slipTarget.requestedQty} {slipTarget.unit}
              <br />
              <strong>Status:</strong> {slipTarget.status.toUpperCase()}
            </div>
          </div>
          <p className="text-xs text-slate-600 mb-12">{slipTarget.destinationNote}</p>
          <div className="grid grid-cols-3 gap-8 pt-8 border-t border-slate-300 text-xs text-slate-700">
            <div>Prepared By (Clerk)</div>
            <div>Authorised By (Supervisor)</div>
            <div>Driver / Receiver Signature</div>
          </div>
          <div className="mt-6 text-[10px] text-slate-500">
            {store.settings.releaseSlipFooterNote}
          </div>
        </div>
      )}

      {/* New Release Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Request Split Release / Cold Transfer"
        subtitle="Completing an outbound release reconciles lot balance and drafts a storage charge."
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="cv-btn-secondary">Cancel</button>
            <button type="submit" form="rel-form" className="cv-btn-primary">Create Request</button>
          </>
        }
      >
        <form id="rel-form" onSubmit={submitRelease} className="space-y-3.5">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </div>
          )}
          <div>
            <label className="cv-label">Eligible Lot *</label>
            <select value={lotId} onChange={(e) => setLotId(e.target.value)} className="cv-select" required>
              {eligibleLots.map((l) => {
                const cli = store.clients.find((c) => c.id === l.clientId);
                return (
                  <option key={l.id} value={l.id}>
                    {l.refCode} — {cli?.alias} (Avail: {l.remainingQty} {l.unit})
                  </option>
                );
              })}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="cv-label">
                Requested Qty ({selectedLot?.unit ?? 'MT'}) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={selectedLot?.remainingQty}
                value={requestedQty}
                onChange={(e) => setRequestedQty(e.target.value)}
                className="cv-input"
                required
              />
            </div>
            <div>
              <label className="cv-label">Release Date *</label>
              <input type="date" value={releaseDate} onChange={(e) => setReleaseDate(e.target.value)} className="cv-input" required />
            </div>
            <div>
              <label className="cv-label">Destination Label</label>
              <select value={destinationLabel} onChange={(e) => setDestinationLabel(e.target.value as DestinationLabel)} className="cv-select">
                {store.settings.destinationLabels.map((dl) => (
                  <option key={dl} value={dl}>{dl}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="cv-label">Authorised Staff</label>
              <select value={authorisedStaffId} onChange={(e) => setAuthorisedStaffId(e.target.value)} className="cv-select">
                {store.staff.map((st) => (
                  <option key={st.id} value={st.id}>{st.name} ({st.designation})</option>
                ))}
              </select>
            </div>
          </div>

          {destinationLabel === 'Cold Transfer' && (
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-frost-50 p-3 dark:bg-slate-800/50">
              <div>
                <label className="cv-label">Target Chamber</label>
                <select value={transferChamberId} onChange={(e) => setTransferChamberId(e.target.value)} className="cv-select" required>
                  <option value="">Select chamber...</option>
                  {store.chambers
                    .filter((c) => c.id !== selectedLot?.chamberId && !c.maintenanceHold && c.capacityUnit === selectedLot?.unit)
                    .map((c) => (
                      <option key={c.id} value={c.id}>{c.chamberCode} — {c.name}</option>
                    ))}
                </select>
              </div>
              <div>
                <label className="cv-label">Target Bin</label>
                <input value={transferBin} onChange={(e) => setTransferBin(e.target.value)} placeholder="e.g. C2-R2" className="cv-input" />
              </div>
            </div>
          )}

          <div>
            <label className="cv-label">Vehicle Reference (Demo)</label>
            <input value={vehicleDemoRef} onChange={(e) => setVehicleDemoRef(e.target.value)} placeholder="TN-38-CV-0000 (Demo)" className="cv-input" />
          </div>
          <div>
            <label className="cv-label">Destination Note</label>
            <textarea rows={2} value={destinationNote} onChange={(e) => setDestinationNote(e.target.value)} className="cv-input" />
          </div>
        </form>
      </Modal>

      {/* Slip Preview Modal */}
      {slipTarget && (
        <Modal
          open={Boolean(slipTarget)}
          onClose={() => setSlipTarget(null)}
          title={`Release Slip — ${slipTarget.refCode}`}
          subtitle="Printable local document (demo). No real dispatch/carrier integration."
          footer={
            <>
              <button type="button" onClick={() => window.print()} className="cv-btn-primary">
                <Printer className="h-4 w-4" />
                Print Slip
              </button>
              <button type="button" onClick={() => setSlipTarget(null)} className="cv-btn-secondary">
                Close
              </button>
            </>
          }
        >
          <div className="no-print space-y-3 text-xs">
            <div className="flex items-center justify-between rounded-lg bg-frost-50 p-3 dark:bg-slate-800/60">
              <div>
                <div className="font-bold text-slate-900 dark:text-white">
                  {store.clients.find((c) => c.id === slipTarget.clientId)?.alias}
                </div>
                <div className="text-slate-500">
                  Lot: {store.lots.find((l) => l.id === slipTarget.lotId)?.refCode}
                </div>
              </div>
              <StatusBadge status={slipTarget.status} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><strong>Requested:</strong> {slipTarget.requestedQty} {slipTarget.unit}</div>
              <div><strong>Released:</strong> {slipTarget.releasedQty} {slipTarget.unit}</div>
              <div><strong>Date:</strong> {formatDate(slipTarget.releaseDate)}</div>
              <div><strong>Destination:</strong> {slipTarget.destinationLabel}</div>
            </div>
            <div><strong>Note:</strong> {slipTarget.destinationNote}</div>
            {slipTarget.vehicleDemoRef && <div><strong>Vehicle (Demo):</strong> {slipTarget.vehicleDemoRef}</div>}
          </div>
        </Modal>
      )}

      {/* Reverse Modal */}
      {reverseTarget && (
        <Modal
          open={Boolean(reverseTarget)}
          onClose={() => setReverseTarget(null)}
          title={`Reverse Release — ${reverseTarget.refCode}`}
          subtitle={`Restores ${reverseTarget.releasedQty} ${reverseTarget.unit} back to the lot balance.`}
          size="sm"
          footer={
            <>
              <button type="button" onClick={() => setReverseTarget(null)} className="cv-btn-secondary">Cancel</button>
              <button
                type="button"
                onClick={() => {
                  const res = store.reverseRelease(reverseTarget.id, reverseReason);
                  if (res.ok) pushToast('warning', 'Release reversed', `${reverseTarget.refCode} restored.`);
                  else pushToast('error', 'Failed', res.error);
                  setReverseTarget(null);
                }}
                className="cv-btn-danger"
              >
                Reverse Release
              </button>
            </>
          }
        >
          <textarea
            rows={3}
            value={reverseReason}
            onChange={(e) => setReverseReason(e.target.value)}
            placeholder="Reason for reversal..."
            className="cv-input"
          />
        </Modal>
      )}
    </div>
  );
};

import React, { useMemo, useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Archive,
  Download,
  Eye,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Truck,
} from 'lucide-react';
import { useColdVaultStore } from '../store/useColdVaultStore';
import { useToastStore } from '../store/useToastStore';
import { hasPermission } from '../utils/permissions';
import { dwellDaysFrom, formatDate, todayISO } from '../utils/format';
import { getChamberOccupiedQty } from '../utils/selectors';
import { exportToCSV, exportToExcel } from '../utils/export';
import type { CapacityUnit, CommodityCategory, InboundLot } from '../types/domain';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';

export const LotsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const pushToast = useToastStore((s) => s.push);
  const store = useColdVaultStore();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [chamberFilter, setChamberFilter] = useState('all');
  const [detailLot, setDetailLot] = useState<InboundLot | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [quarantineTarget, setQuarantineTarget] = useState<InboundLot | null>(null);
  const [quarantineReason, setQuarantineReason] = useState('');

  const canCreate = hasPermission(store.activeRole, 'lots:create');
  const canQuarantine = hasPermission(store.activeRole, 'lots:quarantine');

  // Form fields
  const activeAgreements = store.agreements.filter((a) => a.status === 'active');
  const [agreementId, setAgreementId] = useState(activeAgreements[0]?.id ?? '');
  const [lotNumber, setLotNumber] = useState('');
  const [commodity, setCommodity] = useState('');
  const [receivedDate, setReceivedDate] = useState(todayISO());
  const [plannedReleaseDate, setPlannedReleaseDate] = useState(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + 14);
    return dt.toISOString().slice(0, 10);
  });
  const [initialQty, setInitialQty] = useState('10');
  const [unit, setUnit] = useState<CapacityUnit>('MT');
  const [splits, setSplits] = useState<{ chamberId: string; bin: string; qty: string }[]>([
    { chamberId: '', bin: '', qty: '10' },
  ]);
  const [conditionNote, setConditionNote] = useState('');
  const [quarantineFlag, setQuarantineFlag] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const sel = searchParams.get('selected');
    if (sel) {
      const found = store.lots.find((l) => l.id === sel);
      if (found) setDetailLot(found);
    }
    if (searchParams.get('new') === '1' && canCreate) {
      openNewLot();
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams]);

  function openNewLot() {
    const firstAgr = activeAgreements[0];
    setAgreementId(firstAgr?.id ?? '');
    const defaultUnit = firstAgr?.unitLabel ?? 'MT';
    setUnit(defaultUnit);
    const compatibleCh = store.chambers.find(
      (c) => !c.maintenanceHold && c.capacityUnit === defaultUnit,
    );
    setLotNumber(`LOT-${Math.floor(100 + Math.random() * 900)}`);
    setCommodity('');
    setReceivedDate(todayISO());
    const planned = new Date();
    planned.setDate(planned.getDate() + 14);
    setPlannedReleaseDate(planned.toISOString().slice(0, 10));
    setInitialQty('10');
    setSplits([
      {
        chamberId: compatibleCh?.id ?? store.chambers[0]?.id ?? '',
        bin: compatibleCh?.bins[0] ?? 'R1',
        qty: '10',
      },
    ]);
    setConditionNote('');
    setQuarantineFlag(false);
    setFormError('');
    setModalOpen(true);
  }

  function handleAgreementChange(id: string) {
    setAgreementId(id);
    const agr = store.agreements.find((a) => a.id === id);
    if (agr) {
      setUnit(agr.unitLabel);
      const compatible = store.chambers.find(
        (c) => !c.maintenanceHold && c.capacityUnit === agr.unitLabel,
      );
      if (compatible) {
        setSplits([{ chamberId: compatible.id, bin: compatible.bins[0] ?? 'R1', qty: initialQty }]);
      }
    }
  }

  function submitLot(e: React.FormEvent) {
    e.preventDefault();
    const agr = store.agreements.find((a) => a.id === agreementId);
    if (!agr) {
      setFormError('Select an active storage agreement.');
      return;
    }
    const qtyNum = parseFloat(initialQty);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setFormError('Initial quantity must be greater than zero.');
      return;
    }
    const parsedSplits = splits.map((s) => ({
      chamberId: s.chamberId,
      bin: s.bin.trim() || 'BIN-1',
      qty: parseFloat(s.qty) || 0,
    }));
    const res = store.addLot({
      lotNumber,
      clientId: agr.clientId,
      agreementId: agr.id,
      commodity: commodity.trim() || 'Cold Storage Batch',
      commodityCategory: agr.commodityCategory as CommodityCategory,
      receivedDate,
      initialQty: qtyNum,
      damagedQty: 0,
      unit,
      chamberId: parsedSplits[0]?.chamberId ?? '',
      bin: parsedSplits[0]?.bin ?? 'BIN-1',
      plannedReleaseDate,
      conditionNote: conditionNote.trim() || 'Checked on dock intake.',
      quarantineFlag,
      quarantineReason: quarantineFlag ? 'Flagged on inbound inspection' : undefined,
      customAllocations: parsedSplits,
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Could not receive lot.');
      return;
    }
    pushToast('success', 'Lot received & allocated', `${res.data?.refCode} stored in chamber.`);
    setModalOpen(false);
  }

  const filteredLots = useMemo(() => {
    const q = search.trim().toLowerCase();
    return store.lots.filter((l) => {
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (chamberFilter !== 'all' && l.chamberId !== chamberFilter) return false;
      if (!q) return true;
      const cli = store.clients.find((c) => c.id === l.clientId);
      const ch = store.chambers.find((c) => c.id === l.chamberId);
      return `${l.refCode} ${l.lotNumber} ${l.commodity} ${cli?.alias ?? ''} ${ch?.chamberCode ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [store.lots, store.clients, store.chambers, search, statusFilter, chamberFilter]);

  const handleExport = (type: 'csv' | 'xlsx') => {
    const rows = filteredLots.map((l) => ({
      RefCode: l.refCode,
      LotNumber: l.lotNumber,
      Client: store.clients.find((c) => c.id === l.clientId)?.alias ?? '',
      Commodity: l.commodity,
      Category: l.commodityCategory,
      ReceivedDate: l.receivedDate,
      DwellDays: l.status === 'released' ? 0 : dwellDaysFrom(l.receivedDate),
      InitialQty: l.initialQty,
      RemainingQty: l.remainingQty,
      Unit: l.unit,
      Chamber: store.chambers.find((c) => c.id === l.chamberId)?.chamberCode ?? '',
      Bin: l.bin,
      PlannedRelease: l.plannedReleaseDate,
      Status: l.status,
      Quarantined: l.quarantineFlag ? 'Yes' : 'No',
    }));
    if (type === 'csv') exportToCSV(rows, 'leo-coldvault-lots.csv');
    else exportToExcel(rows, 'leo-coldvault-lots.xlsx', 'Inbound Lots');
    pushToast('info', `Exported ${rows.length} lots`);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Inbound Lots & Allocation"
        subtitle="Register incoming batches, allocate compatible chamber capacity, split bins, and manage quarantine holds."
        actions={
          <>
            <button type="button" onClick={() => handleExport('csv')} className="cv-btn-secondary">
              <Download className="h-4 w-4" />
              CSV
            </button>
            <button type="button" onClick={() => handleExport('xlsx')} className="cv-btn-secondary">
              <Download className="h-4 w-4" />
              Excel
            </button>
            <button
              type="button"
              disabled={!canCreate || activeAgreements.length === 0}
              onClick={openNewLot}
              className="cv-btn-primary"
            >
              <Plus className="h-4 w-4" />
              Receive Lot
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
            placeholder="Search lot ref, commodity, client..."
            className="cv-input pl-8 py-1.5 text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="cv-select w-auto py-1.5 text-xs"
        >
          <option value="all">All Statuses</option>
          <option value="allocated">Allocated</option>
          <option value="partial_release">Partial Release</option>
          <option value="held">Held</option>
          <option value="quarantined">Quarantined</option>
          <option value="released">Released</option>
          <option value="archived">Archived</option>
        </select>
        <select
          value={chamberFilter}
          onChange={(e) => setChamberFilter(e.target.value)}
          className="cv-select w-auto py-1.5 text-xs"
        >
          <option value="all">All Chambers</option>
          {store.chambers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.chamberCode} — {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="cv-panel overflow-hidden">
        {filteredLots.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No matching inbound lots"
              description="Receive a new lot against an active agreement or clear filters."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="cv-th">Ref / Lot #</th>
                  <th className="cv-th">Client</th>
                  <th className="cv-th">Commodity</th>
                  <th className="cv-th">Received</th>
                  <th className="cv-th">Dwell</th>
                  <th className="cv-th">Balance / Qty</th>
                  <th className="cv-th">Chamber / Bin</th>
                  <th className="cv-th">Status</th>
                  <th className="cv-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredLots.map((l) => {
                  const cli = store.clients.find((c) => c.id === l.clientId);
                  const ch = store.chambers.find((c) => c.id === l.chamberId);
                  const dwell = l.status === 'released' ? 0 : dwellDaysFrom(l.receivedDate);
                  return (
                    <tr key={l.id} className="hover:bg-ice-50/40 dark:hover:bg-slate-800/50">
                      <td className="cv-td">
                        <button
                          type="button"
                          onClick={() => setDetailLot(l)}
                          className="font-mono text-xs font-bold text-ice-700 hover:underline dark:text-ice-300"
                        >
                          {l.refCode}
                        </button>
                        <div className="font-mono text-[10px] text-slate-500">{l.lotNumber}</div>
                      </td>
                      <td className="cv-td text-xs font-medium text-slate-900 dark:text-white">
                        {cli?.alias ?? '—'}
                      </td>
                      <td className="cv-td">
                        <div className="max-w-[200px] truncate text-xs font-medium">{l.commodity}</div>
                        <div className="text-[11px] text-slate-500">{l.commodityCategory}</div>
                      </td>
                      <td className="cv-td text-xs">{formatDate(l.receivedDate)}</td>
                      <td className="cv-td font-mono text-xs font-semibold">
                        {l.status === 'released' ? '—' : `${dwell}d`}
                      </td>
                      <td className="cv-td font-mono text-xs">
                        <strong className="text-slate-900 dark:text-white">{l.remainingQty}</strong> /{' '}
                        {l.initialQty} {l.unit}
                      </td>
                      <td className="cv-td text-xs">
                        <span className="font-mono font-semibold text-ice-700 dark:text-ice-300">
                          {ch?.chamberCode}
                        </span>{' '}
                        / {l.bin}
                        {l.allocations.length > 1 && (
                          <span className="ml-1 rounded bg-slate-100 px-1 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                            +{l.allocations.length - 1} split
                          </span>
                        )}
                      </td>
                      <td className="cv-td">
                        <StatusBadge status={l.status} />
                      </td>
                      <td className="cv-td text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailLot(l)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
                            title="Inspect lot"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          {l.remainingQty > 0 && !l.quarantineFlag && (
                            <button
                              type="button"
                              onClick={() => navigate(`/releases?newForLot=${l.id}`)}
                              className="rounded p-1.5 text-ice-600 hover:bg-ice-50"
                              title="Request Release"
                            >
                              <Truck className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canQuarantine && l.status !== 'released' && l.status !== 'archived' && (
                            <button
                              type="button"
                              onClick={() => {
                                if (l.quarantineFlag) {
                                  store.toggleLotQuarantine(l.id, false);
                                  pushToast('success', 'Quarantine cleared', l.refCode);
                                } else {
                                  setQuarantineReason('');
                                  setQuarantineTarget(l);
                                }
                              }}
                              className={`rounded p-1.5 ${
                                l.quarantineFlag
                                  ? 'text-emerald-600 hover:bg-emerald-50'
                                  : 'text-rose-600 hover:bg-rose-50'
                              }`}
                              title={l.quarantineFlag ? 'Clear Quarantine' : 'Quarantine Lot'}
                            >
                              {l.quarantineFlag ? (
                                <ShieldCheck className="h-3.5 w-3.5" />
                              ) : (
                                <ShieldAlert className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                          {l.remainingQty === 0 && l.status === 'released' && (
                            <button
                              type="button"
                              onClick={() => {
                                store.archiveLot(l.id);
                                pushToast('info', 'Lot archived', l.refCode);
                              }}
                              className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
                              title="Archive released lot"
                            >
                              <Archive className="h-3.5 w-3.5" />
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
        )}
      </div>

      {/* Receive Lot Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Receive Inbound Lot & Allocate Capacity"
        subtitle="Validates active agreement, unit compatibility, maintenance holds, and available chamber capacity."
        size="lg"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="cv-btn-secondary">
              Cancel
            </button>
            <button type="submit" form="lot-form" className="cv-btn-primary">
              Receive & Allocate
            </button>
          </>
        }
      >
        <form id="lot-form" onSubmit={submitLot} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="cv-label">Active Storage Agreement *</label>
              <select
                value={agreementId}
                onChange={(e) => handleAgreementChange(e.target.value)}
                className="cv-select"
                required
              >
                {activeAgreements.map((a) => {
                  const cli = store.clients.find((c) => c.id === a.clientId);
                  return (
                    <option key={a.id} value={a.id}>
                      {a.refCode} — {cli?.alias} ({a.commodityCategory}, {a.unitLabel})
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="cv-label">Lot Number *</label>
              <input value={lotNumber} onChange={(e) => setLotNumber(e.target.value)} className="cv-input font-mono" required />
            </div>
            <div>
              <label className="cv-label">Commodity Description *</label>
              <input value={commodity} onChange={(e) => setCommodity(e.target.value)} placeholder="IQF Shrimp Master Cartons" className="cv-input" required />
            </div>
            <div>
              <label className="cv-label">Received Date *</label>
              <input type="date" value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} className="cv-input" required />
            </div>
            <div>
              <label className="cv-label">Planned Release Date *</label>
              <input type="date" value={plannedReleaseDate} onChange={(e) => setPlannedReleaseDate(e.target.value)} className="cv-input" required />
            </div>
            <div>
              <label className="cv-label">Total Quantity *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={initialQty}
                onChange={(e) => {
                  setInitialQty(e.target.value);
                  if (splits.length === 1) {
                    setSplits([{ ...splits[0], qty: e.target.value }]);
                  }
                }}
                className="cv-input"
                required
              />
            </div>
            <div>
              <label className="cv-label">Unit</label>
              <input value={unit} readOnly className="cv-input bg-slate-100" />
            </div>
          </div>

          {/* Location Allocation Splits */}
          <div className="rounded-lg border border-slate-200 bg-frost-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                Chamber & Bin Allocation
              </span>
              {store.settings.allowSplitLocation && (
                <button
                  type="button"
                  onClick={() => {
                    const ch = store.chambers.find((c) => !c.maintenanceHold && c.capacityUnit === unit);
                    setSplits([...splits, { chamberId: ch?.id ?? '', bin: ch?.bins[0] ?? 'R1', qty: '0' }]);
                  }}
                  className="text-xs font-semibold text-ice-600 hover:underline"
                >
                  + Split Location
                </button>
              )}
            </div>
            <div className="space-y-2">
              {splits.map((sp, idx) => {
                const chObj = store.chambers.find((c) => c.id === sp.chamberId);
                return (
                  <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-end">
                    <div className="sm:col-span-6">
                      <label className="text-[10px] font-semibold uppercase text-slate-500">Chamber</label>
                      <select
                        value={sp.chamberId}
                        onChange={(e) => {
                          const ch = store.chambers.find((c) => c.id === e.target.value);
                          setSplits(
                            splits.map((row, i) =>
                              i === idx
                                ? { ...row, chamberId: e.target.value, bin: ch?.bins[0] ?? 'R1' }
                                : row,
                            ),
                          );
                        }}
                        className="cv-select py-1.5 text-xs"
                      >
                        {store.chambers.map((c) => {
                          const occ = getChamberOccupiedQty(c.id, store.lots);
                          const free = Math.max(0, c.capacityMax - occ);
                          return (
                            <option
                              key={c.id}
                              value={c.id}
                              disabled={c.maintenanceHold || c.capacityUnit !== unit}
                            >
                              {c.chamberCode} ({c.storageType}) — Free: {free} {c.capacityUnit}
                              {c.maintenanceHold ? ' [HOLD]' : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <label className="text-[10px] font-semibold uppercase text-slate-500">Bin</label>
                      <select
                        value={sp.bin}
                        onChange={(e) =>
                          setSplits(splits.map((r, i) => (i === idx ? { ...r, bin: e.target.value } : r)))
                        }
                        className="cv-select py-1.5 text-xs"
                      >
                        {(chObj?.bins ?? ['BIN-1']).map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-[10px] font-semibold uppercase text-slate-500">Qty</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={sp.qty}
                        onChange={(e) =>
                          setSplits(splits.map((r, i) => (i === idx ? { ...r, qty: e.target.value } : r)))
                        }
                        className="cv-input py-1.5 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      {splits.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setSplits(splits.filter((_, i) => i !== idx))}
                          className="rounded p-1.5 text-rose-500 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <label className="cv-label">Condition Note (Manual Intake Check)</label>
            <textarea rows={2} value={conditionNote} onChange={(e) => setConditionNote(e.target.value)} className="cv-input" />
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={quarantineFlag}
              onChange={(e) => setQuarantineFlag(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
            />
            Flag for immediate quarantine on intake
          </label>
        </form>
      </Modal>

      {/* Quarantine Modal */}
      {quarantineTarget && (
        <Modal
          open={Boolean(quarantineTarget)}
          onClose={() => setQuarantineTarget(null)}
          title={`Quarantine Lot ${quarantineTarget.refCode}`}
          subtitle="Blocks releases until cleared by supervisor."
          size="sm"
          footer={
            <>
              <button type="button" onClick={() => setQuarantineTarget(null)} className="cv-btn-secondary">Cancel</button>
              <button
                type="button"
                onClick={() => {
                  store.toggleLotQuarantine(quarantineTarget.id, true, quarantineReason);
                  pushToast('warning', 'Lot quarantined', quarantineTarget.refCode);
                  setQuarantineTarget(null);
                }}
                className="cv-btn-danger"
              >
                Place Hold
              </button>
            </>
          }
        >
          <div>
            <label className="cv-label">Quarantine Reason</label>
            <textarea
              rows={3}
              value={quarantineReason}
              onChange={(e) => setQuarantineReason(e.target.value)}
              placeholder="e.g., Outer carton condensation or temp excursion review"
              className="cv-input"
            />
          </div>
        </Modal>
      )}

      {/* Detail Modal */}
      {detailLot && (
        <Modal
          open={Boolean(detailLot)}
          onClose={() => setDetailLot(null)}
          title={`${detailLot.refCode} — ${detailLot.commodity}`}
          subtitle={`Lot # ${detailLot.lotNumber} • Received ${formatDate(detailLot.receivedDate)}`}
          size="lg"
          footer={
            <>
              {detailLot.remainingQty > 0 && !detailLot.quarantineFlag && (
                <button
                  type="button"
                  onClick={() => {
                    setDetailLot(null);
                    navigate(`/releases?newForLot=${detailLot.id}`);
                  }}
                  className="cv-btn-primary"
                >
                  Request Release / Transfer
                </button>
              )}
              <button type="button" onClick={() => setDetailLot(null)} className="cv-btn-secondary">
                Close
              </button>
            </>
          }
        >
          {(() => {
            const cli = store.clients.find((c) => c.id === detailLot.clientId);
            const agr = store.agreements.find((a) => a.id === detailLot.agreementId);
            const linkedReleases = store.releases.filter((r) => r.lotId === detailLot.id);
            const linkedCharges = store.charges.filter((c) => c.lotId === detailLot.id);
            return (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-frost-50 p-3 dark:bg-slate-800/60">
                  <div className="text-xs">
                    <div className="font-bold text-slate-900 dark:text-white">{cli?.alias}</div>
                    <div className="text-slate-500">Agreement: {agr?.refCode}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold">
                      {detailLot.remainingQty} / {detailLot.initialQty} {detailLot.unit}
                    </span>
                    <StatusBadge status={detailLot.status} />
                  </div>
                </div>

                <div>
                  <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Allocation Splits
                  </h4>
                  <div className="space-y-1.5">
                    {detailLot.allocations.map((alc) => {
                      const ch = store.chambers.find((c) => c.id === alc.chamberId);
                      return (
                        <div
                          key={alc.id}
                          className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                        >
                          <span className="font-mono font-semibold text-ice-700 dark:text-ice-300">
                            {ch?.chamberCode} / {alc.bin}
                          </span>
                          <span className="font-mono">
                            Active: <strong>{Math.max(0, alc.qty - alc.releasedQty)}</strong> • Released:{' '}
                            {alc.releasedQty} {detailLot.unit}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="text-xs">
                  <div className="font-semibold text-slate-700 dark:text-slate-300">Condition Note</div>
                  <p className="mt-1 text-slate-600 dark:text-slate-400">{detailLot.conditionNote}</p>
                </div>

                <div>
                  <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Release & Transfer History ({linkedReleases.length})
                  </h4>
                  {linkedReleases.length === 0 ? (
                    <div className="text-xs text-slate-500">No releases logged yet.</div>
                  ) : (
                    <div className="space-y-1.5">
                      {linkedReleases.map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                        >
                          <span>
                            <span className="font-mono font-semibold">{r.refCode}</span> •{' '}
                            {r.requestedQty} {r.unit} → {r.destinationLabel}
                          </span>
                          <StatusBadge status={r.status} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Linked Storage Charges ({linkedCharges.length})
                  </h4>
                  {linkedCharges.length === 0 ? (
                    <div className="text-xs text-slate-500">No billing entries linked yet.</div>
                  ) : (
                    <div className="space-y-1.5">
                      {linkedCharges.map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                        >
                          <span className="font-mono font-semibold">{c.invoiceRef}</span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono">₹{c.totalAmount.toLocaleString('en-IN')}</span>
                            <StatusBadge status={c.status} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </Modal>
      )}
    </div>
  );
};

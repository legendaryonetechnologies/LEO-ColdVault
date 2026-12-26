import React, { useMemo, useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Download,
  Edit2,
  LayoutGrid,
  List,
  Plus,
  Search,
  ThermometerSnowflake,
  Wrench,
} from 'lucide-react';
import { useColdVaultStore } from '../store/useColdVaultStore';
import { useToastStore } from '../store/useToastStore';
import { hasPermission } from '../utils/permissions';
import { computeChamberMetrics } from '../utils/selectors';
import { formatDateTime } from '../utils/format';
import { exportToCSV } from '../utils/export';
import type { CapacityUnit, Chamber, StorageTypeLabel } from '../types/domain';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { cn } from '../utils/cn';

export const ChambersPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const pushToast = useToastStore((s) => s.push);
  const store = useColdVaultStore();

  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [selectedChamber, setSelectedChamber] = useState<Chamber | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Chamber | null>(null);
  const [maintModal, setMaintModal] = useState<Chamber | null>(null);
  const [maintReason, setMaintReason] = useState('');
  const [maintUntil, setMaintUntil] = useState('');

  const canManage = hasPermission(store.activeRole, 'chambers:manage');
  const canMaint = hasPermission(store.activeRole, 'chambers:maintenance');

  // Form fields
  const [facilityId, setFacilityId] = useState(store.facilities[0]?.id ?? '');
  const [chamberCode, setChamberCode] = useState('');
  const [name, setName] = useState('');
  const [storageType, setStorageType] = useState<StorageTypeLabel>('Chilled');
  const [capacityMax, setCapacityMax] = useState('40');
  const [capacityUnit, setCapacityUnit] = useState<CapacityUnit>('MT');
  const [binsStr, setBinsStr] = useState('R1, R2, R3');
  const [tMin, setTMin] = useState('1');
  const [tMax, setTMax] = useState('5');
  const [hMin, setHMin] = useState('70');
  const [hMax, setHMax] = useState('90');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const sel = searchParams.get('selected');
    if (sel) {
      const ch = store.chambers.find((c) => c.id === sel);
      if (ch) setSelectedChamber(ch);
    }
  }, [searchParams, store.chambers]);

  function openNew() {
    setEditing(null);
    setFacilityId(store.activeFacilityId !== 'all' ? store.activeFacilityId : store.facilities[0]?.id ?? '');
    setChamberCode('');
    setName('');
    setStorageType('Chilled');
    setCapacityMax('40');
    setCapacityUnit('MT');
    setBinsStr('R1, R2, R3');
    setTMin('1');
    setTMax('5');
    setHMin('70');
    setHMax('90');
    setNotes('');
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(ch: Chamber) {
    setEditing(ch);
    setFacilityId(ch.facilityId);
    setChamberCode(ch.chamberCode);
    setName(ch.name);
    setStorageType(ch.storageType);
    setCapacityMax(String(ch.capacityMax));
    setCapacityUnit(ch.capacityUnit);
    setBinsStr(ch.bins.join(', '));
    setTMin(String(ch.allowedTempMinC));
    setTMax(String(ch.allowedTempMaxC));
    setHMin(String(ch.allowedHumidityMinPct));
    setHMax(String(ch.allowedHumidityMaxPct));
    setNotes(ch.notes ?? '');
    setFormError('');
    setModalOpen(true);
  }

  function submitChamber(e: React.FormEvent) {
    e.preventDefault();
    const cap = parseFloat(capacityMax);
    const minT = parseFloat(tMin);
    const maxT = parseFloat(tMax);
    const minH = parseFloat(hMin);
    const maxH = parseFloat(hMax);
    if (!chamberCode.trim() || !name.trim()) {
      setFormError('Chamber ID and Name are required.');
      return;
    }
    const bins = binsStr
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const payload = {
      facilityId,
      chamberCode: chamberCode.trim().toUpperCase(),
      name: name.trim(),
      storageType,
      capacityMax: cap,
      capacityUnit,
      bins: bins.length > 0 ? bins : ['BIN-1'],
      allowedTempMinC: minT,
      allowedTempMaxC: maxT,
      allowedHumidityMinPct: minH,
      allowedHumidityMaxPct: maxH,
      maintenanceHold: editing?.maintenanceHold ?? false,
      notes: notes.trim(),
    };
    const res = editing ? store.updateChamber(editing.id, payload) : store.addChamber(payload);
    if (!res.ok) {
      setFormError(res.error ?? 'Failed to save chamber.');
      return;
    }
    pushToast('success', editing ? 'Chamber updated' : 'Chamber configured', payload.chamberCode);
    setModalOpen(false);
  }

  const metricsList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return store.chambers
      .filter((c) => store.activeFacilityId === 'all' || c.facilityId === store.activeFacilityId)
      .filter((c) => typeFilter === 'all' || c.storageType === typeFilter)
      .filter((c) => !q || `${c.chamberCode} ${c.name} ${c.storageType}`.toLowerCase().includes(q))
      .map((c) => computeChamberMetrics(c, store, store.settings.notifications.capacityThresholdPct));
  }, [store, search, typeFilter]);

  const handleExport = () => {
    exportToCSV(
      metricsList.map((m) => ({
        Code: m.chamber.chamberCode,
        Name: m.chamber.name,
        Facility: store.facilities.find((f) => f.id === m.chamber.facilityId)?.name ?? '',
        StorageType: m.chamber.storageType,
        Occupied: m.occupiedQty,
        MaxCapacity: m.chamber.capacityMax,
        Unit: m.chamber.capacityUnit,
        OccupancyPct: m.occupancyPct,
        DemoTempRangeC: `${m.chamber.allowedTempMinC} to ${m.chamber.allowedTempMaxC}`,
        DemoHumidityPct: `${m.chamber.allowedHumidityMinPct} to ${m.chamber.allowedHumidityMaxPct}`,
        Availability: m.availability,
        MaintenanceHold: m.chamber.maintenanceHold ? 'Yes' : 'No',
      })),
      'leo-coldvault-chambers.csv',
    );
    pushToast('info', 'Exported chamber capacity CSV');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Chambers & Capacity"
        subtitle="Allocate configured capacity only. Allowed temp/humidity bands are operator-entered demo alert thresholds (not safe-storage advice)."
        actions={
          <>
            <button type="button" onClick={handleExport} className="cv-btn-secondary">
              <Download className="h-4 w-4" />
              CSV
            </button>
            <button
              type="button"
              disabled={!canManage}
              onClick={openNew}
              className="cv-btn-primary"
            >
              <Plus className="h-4 w-4" />
              Add Chamber
            </button>
          </>
        }
      />

      <div className="cv-panel p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search chamber code or name..."
              className="cv-input pl-8 py-1.5 text-xs"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="cv-select w-auto py-1.5 text-xs"
          >
            <option value="all">All Storage Types</option>
            {store.settings.storageTypes.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={cn(
              'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold',
              viewMode === 'grid'
                ? 'bg-white text-ice-700 shadow-sm dark:bg-slate-900 dark:text-ice-300'
                : 'text-slate-500',
            )}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Panels
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={cn(
              'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold',
              viewMode === 'table'
                ? 'bg-white text-ice-700 shadow-sm dark:bg-slate-900 dark:text-ice-300'
                : 'text-slate-500',
            )}
          >
            <List className="h-3.5 w-3.5" />
            Table
          </button>
        </div>
      </div>

      {viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {metricsList.map((m) => {
            const fac = store.facilities.find((f) => f.id === m.chamber.facilityId);
            const barColor = m.chamber.maintenanceHold
              ? 'bg-amber-500'
              : m.occupancyPct >= 90
              ? 'bg-rose-500'
              : m.occupancyPct >= store.settings.notifications.capacityThresholdPct
              ? 'bg-amber-500'
              : 'bg-ice-500';
            return (
              <div key={m.chamber.id} className="cv-panel flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-ice-700 dark:text-ice-300">
                          {m.chamber.chamberCode}
                        </span>
                        <StatusBadge status={m.availability} />
                      </div>
                      <h3 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                        {m.chamber.name}
                      </h3>
                      <div className="text-xs text-slate-500">
                        {fac?.name} • {m.chamber.storageType}
                      </div>
                    </div>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => openEdit(m.chamber)}
                        className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800"
                        title="Edit chamber"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Occupancy bar */}
                  <div className="mt-4 rounded-lg bg-frost-50 p-3 dark:bg-slate-800/50">
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-300">
                        Occupied: <strong>{m.occupiedQty}</strong> / {m.chamber.capacityMax}{' '}
                        {m.chamber.capacityUnit}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {m.occupancyPct}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div
                        className={cn('h-full rounded-full transition-all', barColor)}
                        style={{ width: `${m.occupancyPct}%` }}
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                      <span>Free: {m.availableQty} {m.chamber.capacityUnit}</span>
                      <span>{m.lotCount} active lot{m.lotCount === 1 ? '' : 's'}</span>
                    </div>
                  </div>

                  {/* Thresholds */}
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg border border-slate-200/80 px-2.5 py-2 dark:border-slate-800">
                      <div className="text-[10px] uppercase tracking-wide text-slate-400">
                        Demo Temp Range
                      </div>
                      <div className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {m.chamber.allowedTempMinC}°C .. {m.chamber.allowedTempMaxC}°C
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200/80 px-2.5 py-2 dark:border-slate-800">
                      <div className="text-[10px] uppercase tracking-wide text-slate-400">
                        Last Manual Log
                      </div>
                      <div className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {m.lastTempC !== undefined ? `${m.lastTempC}°C / ${m.lastHumidityPct}%` : 'No logs'}
                      </div>
                    </div>
                  </div>

                  {m.chamber.maintenanceHold && (
                    <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
                      <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        <strong>Hold:</strong> {m.chamber.maintenanceReason}
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setSelectedChamber(m.chamber)}
                    className="text-xs font-semibold text-ice-600 hover:underline dark:text-ice-400"
                  >
                    Inspect Lots & Bins
                  </button>
                  <div className="flex items-center gap-1.5">
                    {canMaint && (
                      <button
                        type="button"
                        onClick={() => {
                          if (m.chamber.maintenanceHold) {
                            store.toggleChamberMaintenance(m.chamber.id, false);
                            pushToast('success', 'Maintenance hold cleared', m.chamber.chamberCode);
                          } else {
                            setMaintReason('');
                            setMaintUntil('');
                            setMaintModal(m.chamber);
                          }
                        }}
                        className="cv-btn-secondary py-1 px-2 text-[11px]"
                      >
                        <Wrench className="h-3 w-3" />
                        {m.chamber.maintenanceHold ? 'Clear Hold' : 'Hold'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => navigate(`/conditions?chamber=${m.chamber.id}`)}
                      className="cv-btn-secondary py-1 px-2 text-[11px]"
                    >
                      <ThermometerSnowflake className="h-3 w-3" />
                      Logs
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="cv-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="cv-th">Chamber ID</th>
                  <th className="cv-th">Facility</th>
                  <th className="cv-th">Storage Type</th>
                  <th className="cv-th">Capacity</th>
                  <th className="cv-th">Occupied</th>
                  <th className="cv-th">Demo Temp Band</th>
                  <th className="cv-th">Availability</th>
                  <th className="cv-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {metricsList.map((m) => {
                  const fac = store.facilities.find((f) => f.id === m.chamber.facilityId);
                  return (
                    <tr key={m.chamber.id} className="hover:bg-ice-50/40 dark:hover:bg-slate-800/50">
                      <td className="cv-td">
                        <button
                          type="button"
                          onClick={() => setSelectedChamber(m.chamber)}
                          className="font-mono text-xs font-bold text-ice-700 hover:underline dark:text-ice-300"
                        >
                          {m.chamber.chamberCode}
                        </button>
                        <div className="text-[11px] text-slate-500">{m.chamber.name}</div>
                      </td>
                      <td className="cv-td text-xs">{fac?.city}</td>
                      <td className="cv-td text-xs">{m.chamber.storageType}</td>
                      <td className="cv-td text-xs font-mono">
                        {m.chamber.capacityMax} {m.chamber.capacityUnit}
                      </td>
                      <td className="cv-td text-xs font-mono font-semibold">
                        {m.occupiedQty} ({m.occupancyPct}%)
                      </td>
                      <td className="cv-td text-xs font-mono">
                        {m.chamber.allowedTempMinC}°C .. {m.chamber.allowedTempMaxC}°C
                      </td>
                      <td className="cv-td">
                        <StatusBadge status={m.availability} />
                      </td>
                      <td className="cv-td text-right">
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openEdit(m.chamber)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Chamber Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Chamber ${editing.chamberCode}` : 'Configure New Chamber'}
        subtitle="Thresholds are operator-supplied demo values only."
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="cv-btn-secondary">
              Cancel
            </button>
            <button type="submit" form="chb-form" className="cv-btn-primary">
              Save Chamber
            </button>
          </>
        }
      >
        <form id="chb-form" onSubmit={submitChamber} className="space-y-3.5">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="cv-label">Facility *</label>
              <select value={facilityId} onChange={(e) => setFacilityId(e.target.value)} className="cv-select">
                {store.facilities.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="cv-label">Chamber Code *</label>
              <input value={chamberCode} onChange={(e) => setChamberCode(e.target.value)} placeholder="CH-A04" className="cv-input" required />
            </div>
            <div className="sm:col-span-2">
              <label className="cv-label">Chamber Name *</label>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="West Chilled Rack" className="cv-input" required />
            </div>
            <div>
              <label className="cv-label">Storage Type</label>
              <select value={storageType} onChange={(e) => setStorageType(e.target.value as StorageTypeLabel)} className="cv-select">
                {store.settings.storageTypes.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="cv-label">Capacity *</label>
                <input type="number" step="0.1" min="1" value={capacityMax} onChange={(e) => setCapacityMax(e.target.value)} className="cv-input" required />
              </div>
              <div>
                <label className="cv-label">Unit</label>
                <select value={capacityUnit} onChange={(e) => setCapacityUnit(e.target.value as CapacityUnit)} className="cv-select">
                  <option value="MT">MT</option>
                  <option value="Pallets">Pallets</option>
                  <option value="Crates">Crates</option>
                </select>
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="cv-label">Bins / Rack Labels (comma-separated)</label>
              <input value={binsStr} onChange={(e) => setBinsStr(e.target.value)} className="cv-input" />
            </div>
            <div>
              <label className="cv-label">Demo Temp Min (°C)</label>
              <input type="number" step="0.1" value={tMin} onChange={(e) => setTMin(e.target.value)} className="cv-input" />
            </div>
            <div>
              <label className="cv-label">Demo Temp Max (°C)</label>
              <input type="number" step="0.1" value={tMax} onChange={(e) => setTMax(e.target.value)} className="cv-input" />
            </div>
            <div>
              <label className="cv-label">Demo Humidity Min (%)</label>
              <input type="number" min="0" max="100" value={hMin} onChange={(e) => setHMin(e.target.value)} className="cv-input" />
            </div>
            <div>
              <label className="cv-label">Demo Humidity Max (%)</label>
              <input type="number" min="0" max="100" value={hMax} onChange={(e) => setHMax(e.target.value)} className="cv-input" />
            </div>
          </div>
          <div>
            <label className="cv-label">Notes</label>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="cv-input" />
          </div>
        </form>
      </Modal>

      {/* Maintenance Hold Modal */}
      {maintModal && (
        <Modal
          open={Boolean(maintModal)}
          onClose={() => setMaintModal(null)}
          title={`Set Maintenance Hold — ${maintModal.chamberCode}`}
          subtitle="Blocks new inbound allocations while active."
          size="sm"
          footer={
            <>
              <button type="button" onClick={() => setMaintModal(null)} className="cv-btn-secondary">Cancel</button>
              <button
                type="button"
                onClick={() => {
                  store.toggleChamberMaintenance(maintModal.id, true, maintReason, maintUntil);
                  pushToast('warning', 'Maintenance hold enabled', maintModal.chamberCode);
                  setMaintModal(null);
                }}
                className="cv-btn-primary"
              >
                Enable Hold
              </button>
            </>
          }
        >
          <div className="space-y-3">
            <div>
              <label className="cv-label">Reason</label>
              <input value={maintReason} onChange={(e) => setMaintReason(e.target.value)} placeholder="Coil defrost inspection" className="cv-input" />
            </div>
            <div>
              <label className="cv-label">Expected Until</label>
              <input type="date" value={maintUntil} onChange={(e) => setMaintUntil(e.target.value)} className="cv-input" />
            </div>
          </div>
        </Modal>
      )}

      {/* Chamber Detail Modal */}
      {selectedChamber && (
        <Modal
          open={Boolean(selectedChamber)}
          onClose={() => setSelectedChamber(null)}
          title={`${selectedChamber.chamberCode} — ${selectedChamber.name}`}
          subtitle={`${selectedChamber.storageType} • Bins: ${selectedChamber.bins.join(', ')}`}
          size="lg"
        >
          {(() => {
            const chLots = store.lots.filter(
              (l) =>
                l.status !== 'released' &&
                l.status !== 'archived' &&
                (l.chamberId === selectedChamber.id || l.allocations.some((a) => a.chamberId === selectedChamber.id)),
            );
            const chLogs = store.conditionLogs
              .filter((lg) => lg.chamberId === selectedChamber.id)
              .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
              .slice(0, 5);
            return (
              <div className="space-y-4">
                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Active Allocated Lots ({chLots.length})
                  </h4>
                  {chLots.length === 0 ? (
                    <div className="text-xs text-slate-500">No active lots currently stored in this chamber.</div>
                  ) : (
                    <div className="space-y-1.5">
                      {chLots.map((l) => {
                        const cli = store.clients.find((c) => c.id === l.clientId);
                        return (
                          <div
                            key={l.id}
                            onClick={() => {
                              setSelectedChamber(null);
                              navigate(`/lots?selected=${l.id}`);
                            }}
                            className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs hover:bg-ice-50/50 dark:border-slate-800"
                          >
                            <div>
                              <span className="font-mono font-bold text-ice-700 dark:text-ice-300">
                                {l.refCode}
                              </span>{' '}
                              • {cli?.alias} — {l.commodity}
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-semibold">
                                {l.remainingQty} {l.unit}
                              </span>
                              <StatusBadge status={l.status} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Recent Manual Condition Readings
                  </h4>
                  {chLogs.length === 0 ? (
                    <div className="text-xs text-slate-500">No manual logs yet.</div>
                  ) : (
                    <div className="space-y-1.5">
                      {chLogs.map((lg) => (
                        <div
                          key={lg.id}
                          className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                        >
                          <div>
                            <span className="font-mono font-semibold">{lg.temperatureC}°C</span> /{' '}
                            {lg.humidityPct}% RH
                            <span className="ml-2 text-slate-500">{formatDateTime(lg.recordedAt)}</span>
                          </div>
                          <StatusBadge status={lg.reviewStatus} />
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

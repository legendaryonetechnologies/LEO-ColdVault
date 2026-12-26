import React, { useMemo, useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Plus,
  Search,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useColdVaultStore } from '../store/useColdVaultStore';
import { useToastStore } from '../store/useToastStore';
import { hasPermission } from '../utils/permissions';
import { formatDateTime } from '../utils/format';
import { exportToCSV } from '../utils/export';
import type { ConditionLog, ConditionReviewStatus } from '../types/domain';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';

export const ConditionsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const pushToast = useToastStore((s) => s.push);
  const store = useColdVaultStore();

  const [chamberFilter, setChamberFilter] = useState(searchParams.get('chamber') ?? 'all');
  const [exceptionOnly, setExceptionOnly] = useState(searchParams.get('filter') === 'exceptions');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<ConditionLog | null>(null);
  const [reviewStatus, setReviewStatus] = useState<ConditionReviewStatus>('acknowledged');
  const [reviewNote, setReviewNote] = useState('');

  const canLog = hasPermission(store.activeRole, 'conditions:log');
  const canReview = hasPermission(store.activeRole, 'conditions:review');

  // Entry form
  const [formChamberId, setFormChamberId] = useState(store.chambers[0]?.id ?? '');
  const [formRecordedAt, setFormRecordedAt] = useState(() =>
    new Date().toISOString().slice(0, 16),
  );
  const [formTemp, setFormTemp] = useState('-18.0');
  const [formHumidity, setFormHumidity] = useState('78');
  const [formNote, setFormNote] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const sel = searchParams.get('selected');
    if (sel) {
      const lg = store.conditionLogs.find((l) => l.id === sel);
      if (lg && canReview) {
        setReviewTarget(lg);
        setReviewStatus(lg.reviewStatus === 'ok' ? 'acknowledged' : lg.reviewStatus);
        setReviewNote(lg.reviewNote ?? '');
      }
    }
    if (searchParams.get('new') === '1' && canLog) {
      openNewLog();
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams]);

  function openNewLog() {
    const ch = store.chambers.find((c) => c.id === chamberFilter) ?? store.chambers[0];
    setFormChamberId(ch?.id ?? '');
    if (ch) {
      setFormTemp(String(((ch.allowedTempMinC + ch.allowedTempMaxC) / 2).toFixed(1)));
      setFormHumidity(String(Math.round((ch.allowedHumidityMinPct + ch.allowedHumidityMaxPct) / 2)));
    }
    setFormRecordedAt(new Date().toISOString().slice(0, 16));
    setFormNote('');
    setFormError('');
    setModalOpen(true);
  }

  function submitLog(e: React.FormEvent) {
    e.preventDefault();
    const t = parseFloat(formTemp);
    const h = parseFloat(formHumidity);
    const res = store.addConditionLog({
      chamberId: formChamberId,
      recordedAt: new Date(formRecordedAt).toISOString(),
      temperatureC: t,
      humidityPct: h,
      note: formNote.trim() || 'Routine manual clipboard check.',
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Could not save reading.');
      return;
    }
    if (res.data?.exceptionFlag) {
      pushToast('warning', 'Exception flagged', res.data.exceptionReason);
    } else {
      pushToast('success', 'Manual reading logged', `${res.data?.refCode} within configured range.`);
    }
    setModalOpen(false);
  }

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return store.conditionLogs
      .filter((lg) => chamberFilter === 'all' || lg.chamberId === chamberFilter)
      .filter((lg) => !exceptionOnly || lg.exceptionFlag)
      .filter((lg) => {
        if (!q) return true;
        const ch = store.chambers.find((c) => c.id === lg.chamberId);
        return `${lg.refCode} ${ch?.chamberCode ?? ''} ${lg.note} ${lg.exceptionReason ?? ''}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  }, [store.conditionLogs, store.chambers, chamberFilter, exceptionOnly, search]);

  const activeChartChamber =
    store.chambers.find((c) => c.id === chamberFilter) ?? store.chambers[0];

  const chartSeries = useMemo(() => {
    if (!activeChartChamber) return [];
    return store.conditionLogs
      .filter((lg) => lg.chamberId === activeChartChamber.id)
      .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
      .map((lg) => ({
        time: lg.recordedAt.slice(5, 16).replace('T', ' '),
        temp: lg.temperatureC,
        humidity: lg.humidityPct,
      }));
  }, [store.conditionLogs, activeChartChamber]);

  const handleExport = () => {
    exportToCSV(
      filteredLogs.map((lg) => ({
        Ref: lg.refCode,
        Chamber: store.chambers.find((c) => c.id === lg.chamberId)?.chamberCode ?? '',
        RecordedAt: lg.recordedAt,
        TempC: lg.temperatureC,
        HumidityPct: lg.humidityPct,
        ConfiguredTempBand: `${lg.configuredTempMinC}..${lg.configuredTempMaxC}`,
        ConfiguredHumidityBand: `${lg.configuredHumidityMinPct}..${lg.configuredHumidityMaxPct}`,
        Exception: lg.exceptionFlag ? 'Yes' : 'No',
        ExceptionReason: lg.exceptionReason ?? '',
        ReviewStatus: lg.reviewStatus,
        Note: lg.note,
      })),
      'leo-coldvault-condition-logs.csv',
    );
    pushToast('info', 'Exported condition logs CSV');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Condition Logs & Alerts"
        subtitle="Manually recorded fictional readings and threshold alerts. No actual sensors, guarantees, or cold-chain certification."
        actions={
          <>
            <button type="button" onClick={handleExport} className="cv-btn-secondary">
              <Download className="h-4 w-4" />
              CSV
            </button>
            <button type="button" disabled={!canLog} onClick={openNewLog} className="cv-btn-primary">
              <Plus className="h-4 w-4" />
              Record Reading
            </button>
          </>
        }
      />

      {/* Explicit Demo Banner */}
      <div className="flex items-start gap-2.5 rounded-xl border border-ice-200 bg-ice-50/70 px-4 py-2.5 text-xs text-ice-900 dark:border-ice-800/70 dark:bg-ice-950/40 dark:text-ice-200">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-ice-600 dark:text-ice-400" />
        <span>
          <strong>Manual Demonstration Log Only:</strong> Readings entered here simulate operator clipboard records against user-configured demo bands. This app does not connect to IoT sensors or provide cold-chain certification.
        </span>
      </div>

      {/* Time Series Chart */}
      <div className="cv-panel p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Chamber Reading Trend — {activeChartChamber?.chamberCode} ({activeChartChamber?.name})
            </h2>
            <p className="text-xs text-slate-500">
              Configured demo band: {activeChartChamber?.allowedTempMinC}°C to{' '}
              {activeChartChamber?.allowedTempMaxC}°C
            </p>
          </div>
          <select
            value={chamberFilter}
            onChange={(e) => setChamberFilter(e.target.value)}
            className="cv-select w-auto py-1.5 text-xs"
          >
            <option value="all">All Chambers (Chart: {store.chambers[0]?.chamberCode})</option>
            {store.chambers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.chamberCode} — {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartSeries} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis yAxisId="temp" tick={{ fontSize: 11, fill: '#0284c7' }} unit="°C" />
              <YAxis yAxisId="hum" orientation="right" tick={{ fontSize: 11, fill: '#64748b' }} unit="%" />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              {activeChartChamber && (
                <>
                  <ReferenceLine
                    yAxisId="temp"
                    y={activeChartChamber.allowedTempMaxC}
                    stroke="#e11d48"
                    strokeDasharray="4 4"
                  />
                  <ReferenceLine
                    yAxisId="temp"
                    y={activeChartChamber.allowedTempMinC}
                    stroke="#0284c7"
                    strokeDasharray="4 4"
                  />
                </>
              )}
              <Line
                yAxisId="temp"
                type="monotone"
                dataKey="temp"
                name="Temp (°C)"
                stroke="#0284c7"
                strokeWidth={2.5}
                dot={{ r: 4 }}
              />
              <Line
                yAxisId="hum"
                type="monotone"
                dataKey="humidity"
                name="Humidity (%)"
                stroke="#64748b"
                strokeWidth={1.8}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Filters */}
      <div className="cv-panel p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search log ref, chamber, note..."
            className="cv-input pl-8 py-1.5 text-xs"
          />
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={exceptionOnly}
            onChange={(e) => setExceptionOnly(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
          />
          Show Exceptions Only
        </label>
      </div>

      {/* Logs Table */}
      <div className="cv-panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className="cv-th">Log Ref</th>
                <th className="cv-th">Chamber</th>
                <th className="cv-th">Date / Time</th>
                <th className="cv-th">Manual Temp</th>
                <th className="cv-th">Humidity</th>
                <th className="cv-th">Configured Band</th>
                <th className="cv-th">Exception</th>
                <th className="cv-th">Status</th>
                <th className="cv-th text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.map((lg) => {
                const ch = store.chambers.find((c) => c.id === lg.chamberId);
                return (
                  <tr key={lg.id} className={lg.exceptionFlag ? 'bg-rose-50/30 dark:bg-rose-950/10' : ''}>
                    <td className="cv-td font-mono text-xs font-semibold text-ice-700 dark:text-ice-300">
                      {lg.refCode}
                    </td>
                    <td className="cv-td font-mono text-xs font-semibold">{ch?.chamberCode}</td>
                    <td className="cv-td text-xs">{formatDateTime(lg.recordedAt)}</td>
                    <td className="cv-td font-mono text-xs font-bold">{lg.temperatureC}°C</td>
                    <td className="cv-td font-mono text-xs">{lg.humidityPct}%</td>
                    <td className="cv-td font-mono text-[11px] text-slate-500">
                      {lg.configuredTempMinC}..{lg.configuredTempMaxC}°C / {lg.configuredHumidityMinPct}..
                      {lg.configuredHumidityMaxPct}%
                    </td>
                    <td className="cv-td text-xs">
                      {lg.exceptionFlag ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Flagged
                        </span>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400">Normal</span>
                      )}
                    </td>
                    <td className="cv-td">
                      <StatusBadge status={lg.reviewStatus} />
                    </td>
                    <td className="cv-td text-right">
                      {canReview && lg.exceptionFlag && (
                        <button
                          type="button"
                          onClick={() => {
                            setReviewTarget(lg);
                            setReviewStatus(lg.reviewStatus === 'pending_review' ? 'acknowledged' : lg.reviewStatus);
                            setReviewNote(lg.reviewNote ?? '');
                          }}
                          className="cv-btn-secondary py-1 px-2 text-[11px]"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Review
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

      {/* Record Reading Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Manual Chamber Reading"
        subtitle="Automatically flags out-of-configured-range demo alerts."
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="cv-btn-secondary">Cancel</button>
            <button type="submit" form="log-form" className="cv-btn-primary">Save Reading</button>
          </>
        }
      >
        <form id="log-form" onSubmit={submitLog} className="space-y-3">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </div>
          )}
          <div>
            <label className="cv-label">Chamber *</label>
            <select value={formChamberId} onChange={(e) => setFormChamberId(e.target.value)} className="cv-select">
              {store.chambers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.chamberCode} — {c.name} ({c.allowedTempMinC}..{c.allowedTempMaxC}°C)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="cv-label">Date / Time *</label>
            <input type="datetime-local" value={formRecordedAt} onChange={(e) => setFormRecordedAt(e.target.value)} className="cv-input" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="cv-label">Temperature (°C) *</label>
              <input type="number" step="0.1" value={formTemp} onChange={(e) => setFormTemp(e.target.value)} className="cv-input" required />
            </div>
            <div>
              <label className="cv-label">Humidity (%) *</label>
              <input type="number" min="0" max="100" value={formHumidity} onChange={(e) => setFormHumidity(e.target.value)} className="cv-input" required />
            </div>
          </div>
          <div>
            <label className="cv-label">Operator Note</label>
            <textarea rows={2} value={formNote} onChange={(e) => setFormNote(e.target.value)} placeholder="Shift dial observation..." className="cv-input" />
          </div>
        </form>
      </Modal>

      {/* Review Exception Modal */}
      {reviewTarget && (
        <Modal
          open={Boolean(reviewTarget)}
          onClose={() => setReviewTarget(null)}
          title={`Review Exception — ${reviewTarget.refCode}`}
          subtitle={reviewTarget.exceptionReason}
          size="sm"
          footer={
            <>
              <button type="button" onClick={() => setReviewTarget(null)} className="cv-btn-secondary">Cancel</button>
              <button
                type="button"
                onClick={() => {
                  store.reviewConditionLog(reviewTarget.id, reviewStatus, reviewNote);
                  pushToast('success', 'Exception review saved', reviewTarget.refCode);
                  setReviewTarget(null);
                }}
                className="cv-btn-primary"
              >
                Save Review
              </button>
            </>
          }
        >
          <div className="space-y-3 text-xs">
            <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800">
              Recorded: <strong>{reviewTarget.temperatureC}°C / {reviewTarget.humidityPct}% RH</strong>
              <br />
              Note: {reviewTarget.note}
            </div>
            <div>
              <label className="cv-label">Review Status</label>
              <select
                value={reviewStatus}
                onChange={(e) => setReviewStatus(e.target.value as ConditionReviewStatus)}
                className="cv-select"
              >
                <option value="acknowledged">Acknowledged</option>
                <option value="resolved">Resolved</option>
                <option value="escalated">Escalated</option>
              </select>
            </div>
            <div>
              <label className="cv-label">Supervisor Review Note</label>
              <textarea rows={3} value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} className="cv-input" />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

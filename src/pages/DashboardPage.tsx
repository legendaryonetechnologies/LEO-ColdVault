import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Clock,
  FileSignature,
  IndianRupee,
  Plus,
  ReceiptIndianRupee,
  ThermometerSnowflake,
  Truck,
  Warehouse,
  Wrench,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useColdVaultStore } from '../store/useColdVaultStore';
import { computeChamberMetrics, computeDashboardKPIs } from '../utils/selectors';
import { formatDate, formatDateTime, formatINR } from '../utils/format';
import { StatusBadge } from '../components/ui/StatusBadge';
import { PageHeader } from '../components/ui/PageHeader';
import { cn } from '../utils/cn';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const data = useColdVaultStore();
  const kpis = useMemo(() => computeDashboardKPIs(data), [data]);

  const chamberMetrics = useMemo(
    () =>
      kpis.chambers.map((ch) =>
        computeChamberMetrics(ch, data, data.settings.notifications.capacityThresholdPct),
      ),
    [kpis.chambers, data],
  );

  const [chartChamberId, setChartChamberId] = useState<string>(
    kpis.chambers[0]?.id ?? '',
  );
  const effectiveChartChamberId = kpis.chambers.some((c) => c.id === chartChamberId)
    ? chartChamberId
    : kpis.chambers[0]?.id ?? '';

  const selectedChamber = kpis.chambers.find((c) => c.id === effectiveChartChamberId);

  const chartData = useMemo(() => {
    return data.conditionLogs
      .filter((lg) => lg.chamberId === effectiveChartChamberId)
      .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
      .map((lg) => ({
        time: formatDateTime(lg.recordedAt).replace(/, /, '\n'),
        shortTime: lg.recordedAt.slice(5, 16).replace('T', ' '),
        temp: lg.temperatureC,
        humidity: lg.humidityPct,
        exception: lg.exceptionFlag,
      }));
  }, [data.conditionLogs, effectiveChartChamberId]);

  const openExceptions = useMemo(
    () =>
      data.conditionLogs
        .filter(
          (lg) =>
            lg.exceptionFlag &&
            (lg.reviewStatus === 'pending_review' || lg.reviewStatus === 'escalated'),
        )
        .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
        .slice(0, 5),
    [data.conditionLogs],
  );

  const pendingReleases = useMemo(
    () =>
      data.releases
        .filter((r) => r.status === 'pending_approval' || r.status === 'approved' || r.status === 'draft')
        .sort((a, b) => a.releaseDate.localeCompare(b.releaseDate))
        .slice(0, 5),
    [data.releases],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="ColdVault Operations Dashboard"
        subtitle={
          data.activeFacilityId === 'all'
            ? `Consolidated view across ${data.facilities.length} Tamil Nadu demo cold hubs • Manually recorded data`
            : `${data.facilities.find((f) => f.id === data.activeFacilityId)?.name ?? 'Facility'} • Demo data`
        }
        actions={
          <>
            <Link to="/agreements?new=1" className="cv-btn-secondary">
              <FileSignature className="h-4 w-4 text-ice-600" />
              New Agreement
            </Link>
            <Link to="/conditions?new=1" className="cv-btn-secondary">
              <ThermometerSnowflake className="h-4 w-4 text-ice-600" />
              Log Reading
            </Link>
            <Link to="/lots?new=1" className="cv-btn-primary">
              <Plus className="h-4 w-4" />
              Receive Lot
            </Link>
          </>
        }
      />

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <button
          type="button"
          onClick={() => navigate('/chambers')}
          className="cv-panel p-4 text-left transition-all hover:border-ice-300 hover:shadow-md dark:hover:border-ice-700"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Capacity Occupancy</span>
            <Warehouse className="h-4 w-4 text-ice-600 dark:text-ice-400" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {kpis.overallOccupancyPct}%
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {kpis.mtUsed}/{kpis.mtMax} MT • {kpis.palletUsed}/{kpis.palletMax} Pallets
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/lots')}
          className="cv-panel p-4 text-left transition-all hover:border-ice-300 hover:shadow-md dark:hover:border-ice-700"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Avg Dwell Time</span>
            <Clock className="h-4 w-4 text-ice-600 dark:text-ice-400" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {kpis.avgDwellDays}d
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {kpis.activeLots.length} active lot{kpis.activeLots.length === 1 ? '' : 's'} ({kpis.quarantinedLots} quarantined)
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/conditions?filter=exceptions')}
          className={cn(
            'cv-panel p-4 text-left transition-all hover:shadow-md',
            kpis.openTempExceptions > 0
              ? 'border-rose-200 bg-rose-50/40 hover:border-rose-300 dark:border-rose-900/60 dark:bg-rose-950/20'
              : 'hover:border-ice-300 dark:hover:border-ice-700',
          )}
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Temp Exceptions</span>
            <AlertTriangle
              className={cn(
                'h-4 w-4',
                kpis.openTempExceptions > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600',
              )}
            />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {kpis.openTempExceptions}
            <span className="ml-1 text-xs font-normal text-slate-500">open</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {kpis.totalTempExceptions} total flagged (manual logs)
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/releases')}
          className="cv-panel p-4 text-left transition-all hover:border-ice-300 hover:shadow-md dark:hover:border-ice-700"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Releases Due</span>
            <Truck className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {kpis.releasesDue}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {kpis.lotDueSoon} lot{kpis.lotDueSoon === 1 ? '' : 's'} planned in 3 days
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/billing')}
          className="cv-panel p-4 text-left transition-all hover:border-ice-300 hover:shadow-md dark:hover:border-ice-700"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Rental Revenue</span>
            <IndianRupee className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {formatINR(kpis.rentalRevenue)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            +{formatINR(kpis.accruedDraftRevenue)} draft accrued
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/billing?status=unpaid')}
          className="cv-panel p-4 text-left transition-all hover:border-ice-300 hover:shadow-md dark:hover:border-ice-700"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Pending Invoices</span>
            <ReceiptIndianRupee className="h-4 w-4 text-ice-600 dark:text-ice-400" />
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {formatINR(kpis.pendingInvoiceAmount)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {kpis.pendingInvoiceCount} open invoice{kpis.pendingInvoiceCount === 1 ? '' : 's'}
          </div>
        </button>
      </div>

      {/* Chamber Occupancy Panels (Hero Industry View) */}
      <section className="cv-panel p-4 sm:p-5">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Chamber Occupancy Panels
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Configured capacity vs. allocated stock. Temperature thresholds are operator-supplied demo values.
            </p>
          </div>
          <Link
            to="/chambers"
            className="inline-flex items-center gap-1 text-xs font-semibold text-ice-600 hover:text-ice-700 dark:text-ice-400"
          >
            Manage Chambers <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {chamberMetrics.map((m) => {
            const fac = data.facilities.find((f) => f.id === m.chamber.facilityId);
            const barColor = m.chamber.maintenanceHold
              ? 'bg-amber-500'
              : m.occupancyPct >= 90
              ? 'bg-rose-500'
              : m.occupancyPct >= data.settings.notifications.capacityThresholdPct
              ? 'bg-amber-500'
              : 'bg-ice-500';
            return (
              <div
                key={m.chamber.id}
                onClick={() => navigate(`/chambers?selected=${m.chamber.id}`)}
                className="group cursor-pointer rounded-xl border border-slate-200 bg-frost-50/60 p-3.5 transition-all hover:border-ice-300 hover:bg-white hover:shadow-sm dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-ice-700 dark:hover:bg-slate-800/80"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-ice-700 dark:text-ice-300">
                        {m.chamber.chamberCode}
                      </span>
                      {m.chamber.maintenanceHold && (
                        <Wrench className="h-3.5 w-3.5 text-amber-600" />
                      )}
                    </div>
                    <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                      {m.chamber.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {fac?.city} • {m.chamber.storageType}
                    </div>
                  </div>
                  <StatusBadge status={m.availability} />
                </div>

                {/* Progress bar */}
                <div className="mt-3">
                  <div className="mb-1 flex items-center justify-between text-[11px]">
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      {m.occupiedQty} / {m.chamber.capacityMax} {m.chamber.capacityUnit}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {m.occupancyPct}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <div
                      className={cn('h-full rounded-full transition-all', barColor)}
                      style={{ width: `${m.occupancyPct}%` }}
                    />
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2 text-[11px] dark:border-slate-700/70">
                  <span className="text-slate-500 dark:text-slate-400">
                    Last:{' '}
                    <strong className="font-mono text-slate-800 dark:text-slate-200">
                      {m.lastTempC !== undefined ? `${m.lastTempC}°C` : '—'}
                    </strong>{' '}
                    ({m.chamber.allowedTempMinC}..{m.chamber.allowedTempMaxC}°C)
                  </span>
                  {m.openExceptions > 0 && (
                    <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                      {m.openExceptions} alert
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Time-Series Log + Work Queue */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="cv-panel p-4 sm:p-5 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Manual Temperature Time-Series Log (Demo)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No live sensors connected — plotted from manually entered shift readings.
              </p>
            </div>
            <select
              value={effectiveChartChamberId}
              onChange={(e) => setChartChamberId(e.target.value)}
              className="cv-select w-auto py-1.5 text-xs"
              aria-label="Select chamber for temperature chart"
            >
              {kpis.chambers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.chamberCode} — {c.name}
                </option>
              ))}
            </select>
          </div>

          {chartData.length === 0 ? (
            <div className="flex h-60 items-center justify-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-500 dark:border-slate-700">
              No manual readings logged for this chamber yet.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="shortTime" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    unit="°C"
                    domain={['auto', 'auto']}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#cbd5e1',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  {selectedChamber && (
                    <>
                      <ReferenceLine
                        y={selectedChamber.allowedTempMaxC}
                        stroke="#e11d48"
                        strokeDasharray="4 4"
                        label={{
                          value: `Max ${selectedChamber.allowedTempMaxC}°C`,
                          position: 'insideTopRight',
                          fill: '#e11d48',
                          fontSize: 10,
                        }}
                      />
                      <ReferenceLine
                        y={selectedChamber.allowedTempMinC}
                        stroke="#0284c7"
                        strokeDasharray="4 4"
                        label={{
                          value: `Min ${selectedChamber.allowedTempMinC}°C`,
                          position: 'insideBottomRight',
                          fill: '#0284c7',
                          fontSize: 10,
                        }}
                      />
                    </>
                  )}
                  <Line
                    type="monotone"
                    dataKey="temp"
                    name="Manual Temp (°C)"
                    stroke="#0284c7"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#0284c7' }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Attention Queue */}
        <div className="cv-panel flex flex-col p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Exceptions & Pending Queue
            </h2>
            <span className="rounded-full bg-frost-100 px-2 py-0.5 text-[11px] font-semibold text-ice-700 dark:bg-slate-800 dark:text-ice-300">
              {openExceptions.length + kpis.pendingAgreements} items
            </span>
          </div>
          <div className="flex-1 space-y-2.5 overflow-y-auto">
            {openExceptions.map((lg) => {
              const ch = data.chambers.find((c) => c.id === lg.chamberId);
              return (
                <button
                  key={lg.id}
                  type="button"
                  onClick={() => navigate(`/conditions?selected=${lg.id}`)}
                  className="w-full rounded-lg border border-rose-200 bg-rose-50/50 p-2.5 text-left transition-colors hover:bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/20"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-rose-700 dark:text-rose-300">
                      {ch?.chamberCode} • {lg.temperatureC}°C
                    </span>
                    <StatusBadge status={lg.reviewStatus} />
                  </div>
                  <div className="mt-1 line-clamp-2 text-[11px] text-slate-600 dark:text-slate-400">
                    {lg.exceptionReason ?? lg.note}
                  </div>
                </button>
              );
            })}
            {data.agreements
              .filter((a) => a.status === 'pending_review')
              .slice(0, 2)
              .map((a) => {
                const cli = data.clients.find((c) => c.id === a.clientId);
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => navigate(`/agreements?selected=${a.id}`)}
                    className="w-full rounded-lg border border-amber-200 bg-amber-50/50 p-2.5 text-left transition-colors hover:bg-amber-50 dark:border-amber-900/60 dark:bg-amber-950/20"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-amber-800 dark:text-amber-300">
                        {a.refCode}
                      </span>
                      <StatusBadge status={a.status} />
                    </div>
                    <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                      {cli?.alias} • {a.commodityCategory}
                    </div>
                  </button>
                );
              })}
            {openExceptions.length === 0 && kpis.pendingAgreements === 0 && (
              <div className="py-8 text-center text-xs text-slate-500">
                No urgent exceptions or pending agreement reviews.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Grid: Upcoming Releases & Recent Activity */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="cv-panel p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Scheduled Releases & Transfers
            </h2>
            <Link
              to="/releases"
              className="text-xs font-semibold text-ice-600 hover:underline dark:text-ice-400"
            >
              View All
            </Link>
          </div>
          {pendingReleases.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              No pending release requests.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <th className="cv-th">Ref</th>
                    <th className="cv-th">Lot / Client</th>
                    <th className="cv-th">Qty</th>
                    <th className="cv-th">Date</th>
                    <th className="cv-th">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingReleases.map((r) => {
                    const lot = data.lots.find((l) => l.id === r.lotId);
                    const cli = data.clients.find((c) => c.id === r.clientId);
                    return (
                      <tr
                        key={r.id}
                        onClick={() => navigate(`/releases?selected=${r.id}`)}
                        className="cursor-pointer hover:bg-ice-50/50 dark:hover:bg-slate-800/60"
                      >
                        <td className="cv-td font-mono text-xs font-semibold text-ice-700 dark:text-ice-300">
                          {r.refCode}
                        </td>
                        <td className="cv-td">
                          <div className="text-xs font-medium text-slate-900 dark:text-white">
                            {lot?.refCode}
                          </div>
                          <div className="text-[11px] text-slate-500">{cli?.alias}</div>
                        </td>
                        <td className="cv-td text-xs font-medium">
                          {r.requestedQty} {r.unit}
                        </td>
                        <td className="cv-td text-xs">{formatDate(r.releaseDate)}</td>
                        <td className="cv-td">
                          <StatusBadge status={r.status} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="cv-panel p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Recent Operational Activity
            </h2>
            <span className="text-[11px] text-slate-400">Stored locally</span>
          </div>
          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {data.activities.slice(0, 8).map((act) => (
              <div
                key={act.id}
                className="flex items-start gap-2.5 rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <span
                  className={cn(
                    'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                    act.severity === 'danger'
                      ? 'bg-rose-500'
                      : act.severity === 'warning'
                      ? 'bg-amber-500'
                      : act.severity === 'success'
                      ? 'bg-emerald-500'
                      : 'bg-ice-500',
                  )}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      {act.action}
                      {act.recordRef && (
                        <span className="ml-1.5 font-mono text-[11px] text-ice-600 dark:text-ice-400">
                          {act.recordRef}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-[10px] text-slate-400">
                      {formatDateTime(act.timestamp)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                    {act.summary}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

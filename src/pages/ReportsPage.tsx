import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useColdVaultStore } from '../store/useColdVaultStore';
import { useToastStore } from '../store/useToastStore';
import { computeChamberMetrics } from '../utils/selectors';
import { dwellDaysFrom, formatINR } from '../utils/format';
import { exportToCSV, exportToExcel } from '../utils/export';
import { PageHeader } from '../components/ui/PageHeader';
import { PrintHeader } from '../components/ui/PrintHeader';

const PIE_COLORS = ['#0284c7', '#0ea5e9', '#38bdf8', '#64748b', '#10b981', '#f59e0b'];

export const ReportsPage: React.FC = () => {
  const store = useColdVaultStore();
  const pushToast = useToastStore((s) => s.push);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const chamberChartData = useMemo(() => {
    return store.chambers
      .filter((c) => store.activeFacilityId === 'all' || c.facilityId === store.activeFacilityId)
      .map((c) => {
        const m = computeChamberMetrics(c, store, store.settings.notifications.capacityThresholdPct);
        return {
          code: c.chamberCode,
          occupancyPct: m.occupancyPct,
          occupied: m.occupiedQty,
          available: m.availableQty,
          unit: c.capacityUnit,
        };
      });
  }, [store]);

  const filteredCharges = useMemo(() => {
    return store.charges.filter((c) => {
      if (c.status === 'voided' || c.status === 'reversed') return false;
      if (dateFrom && c.endDate < dateFrom) return false;
      if (dateTo && c.endDate > dateTo) return false;
      return true;
    });
  }, [store.charges, dateFrom, dateTo]);

  const revenueByClient = useMemo(() => {
    const map = new Map<string, { client: string; billed: number; paid: number; outstanding: number }>();
    for (const c of filteredCharges) {
      const cli = store.clients.find((cl) => cl.id === c.clientId);
      const name = cli?.alias ?? 'Unknown';
      const existing = map.get(name) ?? { client: name, billed: 0, paid: 0, outstanding: 0 };
      existing.billed += c.totalAmount;
      existing.paid += c.paidAmount;
      existing.outstanding += c.outstandingAmount;
      map.set(name, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.billed - a.billed);
  }, [filteredCharges, store.clients]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of store.lots) {
      if (l.status === 'archived') continue;
      map.set(l.commodityCategory, (map.get(l.commodityCategory) ?? 0) + l.remainingQty);
    }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 }));
  }, [store.lots]);

  const totals = useMemo(() => {
    const billed = filteredCharges.reduce((s, c) => s + c.totalAmount, 0);
    const paid = filteredCharges.reduce((s, c) => s + c.paidAmount, 0);
    const outstanding = filteredCharges.reduce((s, c) => s + c.outstandingAmount, 0);
    const exceptions = store.conditionLogs.filter((lg) => lg.exceptionFlag).length;
    const activeLots = store.lots.filter((l) => l.status !== 'released' && l.status !== 'archived');
    const avgDwell =
      activeLots.length > 0
        ? Math.round(activeLots.reduce((s, l) => s + dwellDaysFrom(l.receivedDate), 0) / activeLots.length)
        : 0;
    return { billed, paid, outstanding, exceptions, avgDwell, activeCount: activeLots.length };
  }, [filteredCharges, store.conditionLogs, store.lots]);

  const handleExportSummary = (type: 'csv' | 'xlsx') => {
    const rows = revenueByClient.map((r) => ({
      Client: r.client,
      BilledINR: r.billed,
      CollectedINR: r.paid,
      OutstandingINR: r.outstanding,
    }));
    if (type === 'csv') exportToCSV(rows, 'leo-coldvault-revenue-report.csv');
    else exportToExcel(rows, 'leo-coldvault-revenue-report.xlsx', 'Revenue Summary');
    pushToast('info', 'Exported report summary');
  };

  return (
    <div className="space-y-5">
      <PrintHeader documentTitle="ColdVault Operational & Revenue Report" />

      <div className="no-print">
        <PageHeader
          title="Reports Centre"
          subtitle="Live analytics computed from central persisted records. Demo figures in INR."
          actions={
            <>
              <button type="button" onClick={() => handleExportSummary('csv')} className="cv-btn-secondary">
                <Download className="h-4 w-4" />
                CSV
              </button>
              <button type="button" onClick={() => handleExportSummary('xlsx')} className="cv-btn-secondary">
                <Download className="h-4 w-4" />
                Excel
              </button>
              <button type="button" onClick={() => window.print()} className="cv-btn-primary">
                <Printer className="h-4 w-4" />
                Print Report
              </button>
            </>
          }
        />

        <div className="cv-panel p-3.5 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">Charge Period:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="cv-input w-auto py-1 text-xs"
            />
            <span className="text-slate-400">to</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="cv-input w-auto py-1 text-xs"
            />
          </div>
          {(dateFrom || dateTo) && (
            <button
              type="button"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
              }}
              className="text-xs font-semibold text-ice-600 hover:underline"
            >
              Clear Filter
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="cv-panel p-4">
          <div className="text-xs text-slate-500">Total Billed</div>
          <div className="mt-1 font-mono text-xl font-bold">{formatINR(totals.billed)}</div>
        </div>
        <div className="cv-panel p-4">
          <div className="text-xs text-slate-500">Collected (Demo)</div>
          <div className="mt-1 font-mono text-xl font-bold text-emerald-600">{formatINR(totals.paid)}</div>
        </div>
        <div className="cv-panel p-4">
          <div className="text-xs text-slate-500">Outstanding</div>
          <div className="mt-1 font-mono text-xl font-bold text-rose-600">{formatINR(totals.outstanding)}</div>
        </div>
        <div className="cv-panel p-4">
          <div className="text-xs text-slate-500">Avg Dwell / Exceptions</div>
          <div className="mt-1 font-mono text-xl font-bold">
            {totals.avgDwell}d <span className="text-sm font-normal text-rose-600">({totals.exceptions} alerts)</span>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="cv-panel p-4">
          <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
            Chamber Occupancy (%)
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chamberChartData} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis unit="%" domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="occupancyPct" name="Occupancy %" fill="#0284c7" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="cv-panel p-4">
          <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
            Remaining Stock by Commodity Category
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryBreakdown}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={86}
                  label={({ name, percent }) => `${name.split(' ')[0]} ${(percent * 100).toFixed(0)}%`}
                >
                  {categoryBreakdown.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Revenue by Client Table */}
      <div className="cv-panel overflow-hidden">
        <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Rental Revenue Summary by Client
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className="cv-th">Client</th>
                <th className="cv-th text-right">Billed (INR)</th>
                <th className="cv-th text-right">Collected (INR)</th>
                <th className="cv-th text-right">Outstanding (INR)</th>
              </tr>
            </thead>
            <tbody>
              {revenueByClient.map((r) => (
                <tr key={r.client}>
                  <td className="cv-td font-medium text-slate-900 dark:text-white">{r.client}</td>
                  <td className="cv-td text-right font-mono">{formatINR(r.billed)}</td>
                  <td className="cv-td text-right font-mono text-emerald-600">{formatINR(r.paid)}</td>
                  <td className="cv-td text-right font-mono font-semibold text-rose-600">
                    {formatINR(r.outstanding)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

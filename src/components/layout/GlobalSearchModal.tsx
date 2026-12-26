import React, { useMemo, useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Boxes,
  FileSignature,
  ReceiptIndianRupee,
  Search,
  ThermometerSnowflake,
  Truck,
  Users,
  Warehouse,
} from 'lucide-react';
import { useColdVaultStore } from '../../store/useColdVaultStore';
import { StatusBadge } from '../ui/StatusBadge';

interface SearchResult {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  status?: string;
  route: string;
  icon: React.ReactNode;
}

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({ open, onClose }) => {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');

  const { clients, agreements, chambers, lots, conditionLogs, releases, charges } =
    useColdVaultStore();

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const results = useMemo<SearchResult[]>(() => {
    const q = query.trim().toLowerCase();
    const list: SearchResult[] = [];

    for (const c of clients) {
      if (!q || `${c.alias} ${c.refCode} ${c.city} ${c.legalName}`.toLowerCase().includes(q)) {
        list.push({
          id: `cli-${c.id}`,
          group: 'Clients',
          title: c.alias,
          subtitle: `${c.refCode} • ${c.city}`,
          status: c.status,
          route: `/agreements?tab=clients&highlight=${c.id}`,
          icon: <Users className="h-4 w-4 text-ice-600" />,
        });
      }
    }
    for (const a of agreements) {
      const cli = clients.find((c) => c.id === a.clientId);
      if (
        !q ||
        `${a.refCode} ${a.commodityCategory} ${cli?.alias ?? ''}`.toLowerCase().includes(q)
      ) {
        list.push({
          id: `agr-${a.id}`,
          group: 'Agreements',
          title: `${a.refCode} — ${cli?.alias ?? 'Client'}`,
          subtitle: `${a.commodityCategory} • ₹${a.rateAmount}`,
          status: a.status,
          route: `/agreements?selected=${a.id}`,
          icon: <FileSignature className="h-4 w-4 text-ice-600" />,
        });
      }
    }
    for (const ch of chambers) {
      if (!q || `${ch.chamberCode} ${ch.name} ${ch.storageType}`.toLowerCase().includes(q)) {
        list.push({
          id: `chb-${ch.id}`,
          group: 'Chambers',
          title: `${ch.chamberCode} — ${ch.name}`,
          subtitle: `${ch.storageType} • ${ch.capacityMax} ${ch.capacityUnit}`,
          status: ch.maintenanceHold ? 'maintenance_hold' : 'available',
          route: `/chambers?selected=${ch.id}`,
          icon: <Warehouse className="h-4 w-4 text-ice-600" />,
        });
      }
    }
    for (const l of lots) {
      const cli = clients.find((c) => c.id === l.clientId);
      if (
        !q ||
        `${l.refCode} ${l.lotNumber} ${l.commodity} ${cli?.alias ?? ''}`.toLowerCase().includes(q)
      ) {
        list.push({
          id: `lot-${l.id}`,
          group: 'Inbound Lots',
          title: `${l.refCode} (${l.lotNumber})`,
          subtitle: `${l.commodity} • ${l.remainingQty}/${l.initialQty} ${l.unit}`,
          status: l.status,
          route: `/lots?selected=${l.id}`,
          icon: <Boxes className="h-4 w-4 text-ice-600" />,
        });
      }
    }
    for (const lg of conditionLogs) {
      const ch = chambers.find((c) => c.id === lg.chamberId);
      if (!q || `${lg.refCode} ${ch?.chamberCode ?? ''} ${lg.note}`.toLowerCase().includes(q)) {
        list.push({
          id: `log-${lg.id}`,
          group: 'Condition Logs',
          title: `${lg.refCode} — ${ch?.chamberCode ?? 'Chamber'}`,
          subtitle: `${lg.temperatureC}°C / ${lg.humidityPct}% RH`,
          status: lg.reviewStatus,
          route: `/conditions?selected=${lg.id}`,
          icon: <ThermometerSnowflake className="h-4 w-4 text-ice-600" />,
        });
      }
    }
    for (const r of releases) {
      const lot = lots.find((l) => l.id === r.lotId);
      if (
        !q ||
        `${r.refCode} ${lot?.refCode ?? ''} ${r.destinationLabel}`.toLowerCase().includes(q)
      ) {
        list.push({
          id: `rel-${r.id}`,
          group: 'Releases',
          title: `${r.refCode} — ${lot?.refCode ?? 'Lot'}`,
          subtitle: `${r.requestedQty} ${r.unit} • ${r.destinationLabel}`,
          status: r.status,
          route: `/releases?selected=${r.id}`,
          icon: <Truck className="h-4 w-4 text-ice-600" />,
        });
      }
    }
    for (const c of charges) {
      const cli = clients.find((cl) => cl.id === c.clientId);
      if (!q || `${c.invoiceRef} ${c.refCode} ${cli?.alias ?? ''}`.toLowerCase().includes(q)) {
        list.push({
          id: `chg-${c.id}`,
          group: 'Storage Charges',
          title: `${c.invoiceRef} — ${cli?.alias ?? 'Client'}`,
          subtitle: `₹${c.totalAmount.toLocaleString('en-IN')} • Out: ₹${c.outstandingAmount.toLocaleString('en-IN')}`,
          status: c.status,
          route: `/billing?selected=${c.id}`,
          icon: <ReceiptIndianRupee className="h-4 w-4 text-ice-600" />,
        });
      }
    }

    return q ? list.slice(0, 20) : list.slice(0, 12);
  }, [query, clients, agreements, chambers, lots, conditionLogs, releases, charges]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 px-4 pt-[10vh] backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search clients, agreements, chambers, lots, logs, releases, invoices..."
            className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white"
          />
          <kbd className="hidden rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 sm:inline-block dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
            ESC
          </kbd>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              No matching records found for “{query}”.
            </div>
          ) : (
            <div className="space-y-0.5">
              {results.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    navigate(item.route);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-ice-50 dark:hover:bg-slate-800"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-frost-100 dark:bg-slate-800">
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-slate-900 dark:text-white">
                          {item.title}
                        </span>
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                          {item.group}
                        </span>
                      </div>
                      <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {item.subtitle}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {item.status && <StatusBadge status={item.status} />}
                    <ArrowRight className="h-3.5 w-3.5 text-slate-300" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

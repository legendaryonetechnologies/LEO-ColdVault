import React, { useMemo, useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Ban,
  CheckCircle2,
  Download,
  IndianRupee,
  Plus,
  Printer,
  Search,
} from 'lucide-react';
import { useColdVaultStore } from '../store/useColdVaultStore';
import { useToastStore } from '../store/useToastStore';
import { hasPermission } from '../utils/permissions';
import {
  calculateBaseStorageCharge,
  daysBetweenInclusive,
  formatDate,
  formatINR,
  rateBasisLabel,
  todayISO,
} from '../utils/format';
import { exportToCSV, exportToExcel } from '../utils/export';
import type { PaymentEntry, StorageCharge } from '../types/domain';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { PrintHeader } from '../components/ui/PrintHeader';

export const BillingPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const pushToast = useToastStore((s) => s.push);
  const store = useColdVaultStore();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(
    searchParams.get('status') === 'unpaid' ? 'unpaid' : 'all',
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [detailCharge, setDetailCharge] = useState<StorageCharge | null>(null);
  const [payTarget, setPayTarget] = useState<StorageCharge | null>(null);

  const canCreate = hasPermission(store.activeRole, 'billing:create');
  const canPost = hasPermission(store.activeRole, 'billing:post');
  const canPay = hasPermission(store.activeRole, 'billing:payment');
  const canVoid = hasPermission(store.activeRole, 'billing:void');

  // Create form
  const [lotId, setLotId] = useState(store.lots[0]?.id ?? '');
  const [startDate, setStartDate] = useState(todayISO());
  const [endDate, setEndDate] = useState(todayISO());
  const [qtyBasis, setQtyBasis] = useState('10');
  const [extraLabel, setExtraLabel] = useState('Handling & Dock Fee');
  const [extraAmount, setExtraAmount] = useState('0');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  // Payment form
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState<PaymentEntry['mode']>('Bank Transfer (Demo)');
  const [payRef, setPayRef] = useState('');
  const [payDate, setPayDate] = useState(todayISO());
  const [payError, setPayError] = useState('');

  useEffect(() => {
    const sel = searchParams.get('selected');
    if (sel) {
      const chg = store.charges.find((c) => c.id === sel);
      if (chg) setDetailCharge(chg);
    }
  }, [searchParams, store.charges]);

  function openNewCharge() {
    const l = store.lots[0];
    setLotId(l?.id ?? '');
    setStartDate(l?.receivedDate ?? todayISO());
    setEndDate(todayISO());
    setQtyBasis(String(l?.remainingQty || l?.initialQty || 1));
    setExtraLabel('Handling & Weighbridge');
    setExtraAmount('0');
    setNotes('');
    setFormError('');
    setCreateOpen(true);
  }

  const previewLot = store.lots.find((l) => l.id === lotId);
  const previewAgr = previewLot ? store.agreements.find((a) => a.id === previewLot.agreementId) : undefined;
  const previewDays = daysBetweenInclusive(startDate, endDate);
  const previewBase = previewAgr
    ? calculateBaseStorageCharge(
        previewAgr.rateAmount,
        previewAgr.unitBasis,
        parseFloat(qtyBasis) || 0,
        previewDays,
        previewAgr.minimumCharge,
      )
    : 0;
  const previewTotal = previewBase + (parseFloat(extraAmount) || 0);

  function submitCharge(e: React.FormEvent) {
    e.preventDefault();
    const extraAmt = parseFloat(extraAmount) || 0;
    const res = store.addCharge({
      lotId,
      startDate,
      endDate,
      quantityBasis: parseFloat(qtyBasis) || 0,
      extraCharges: extraAmt > 0 ? [{ label: extraLabel.trim() || 'Extra Charge', amount: extraAmt }] : [],
      notes: notes.trim(),
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Could not create charge.');
      return;
    }
    pushToast('success', 'Storage charge drafted', res.data?.invoiceRef);
    setCreateOpen(false);
  }

  function submitPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payTarget) return;
    const res = store.recordPayment(payTarget.id, {
      date: payDate,
      amount: parseFloat(payAmount) || 0,
      mode: payMode,
      reference: payRef.trim() || `DEMO-${Date.now().toString().slice(-5)}`,
      note: 'Local demonstration payment entry only.',
    });
    if (!res.ok) {
      setPayError(res.error ?? 'Payment failed.');
      return;
    }
    pushToast('success', 'Demo payment recorded', `${payTarget.invoiceRef} balance updated.`);
    setPayTarget(null);
  }

  const filteredCharges = useMemo(() => {
    const q = search.trim().toLowerCase();
    return store.charges.filter((c) => {
      if (statusFilter === 'unpaid') {
        if (c.status !== 'posted' && c.status !== 'partially_paid') return false;
      } else if (statusFilter !== 'all' && c.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const cli = store.clients.find((cl) => cl.id === c.clientId);
      const lot = store.lots.find((l) => l.id === c.lotId);
      return `${c.invoiceRef} ${c.refCode} ${cli?.alias ?? ''} ${lot?.refCode ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [store.charges, store.clients, store.lots, search, statusFilter]);

  const totals = useMemo(() => {
    const active = filteredCharges.filter((c) => c.status !== 'voided' && c.status !== 'reversed');
    return {
      billed: active.reduce((s, c) => s + c.totalAmount, 0),
      paid: active.reduce((s, c) => s + c.paidAmount, 0),
      outstanding: active.reduce((s, c) => s + c.outstandingAmount, 0),
    };
  }, [filteredCharges]);

  const handleExport = (type: 'csv' | 'xlsx') => {
    const rows = filteredCharges.map((c) => ({
      Invoice: c.invoiceRef,
      ChargeRef: c.refCode,
      Client: store.clients.find((cl) => cl.id === c.clientId)?.alias ?? '',
      Lot: store.lots.find((l) => l.id === c.lotId)?.refCode ?? '',
      StartDate: c.startDate,
      EndDate: c.endDate,
      BillableDays: c.billableDays,
      RateSnapshotINR: c.rateSnapshot,
      UnitBasis: rateBasisLabel(c.unitBasisSnapshot),
      QtyBasis: c.quantityBasis,
      BaseChargeINR: c.baseCharge,
      ExtraChargeINR: c.extraChargeTotal,
      TotalINR: c.totalAmount,
      PaidINR: c.paidAmount,
      OutstandingINR: c.outstandingAmount,
      Status: c.status,
    }));
    if (type === 'csv') exportToCSV(rows, 'leo-coldvault-ledger.csv');
    else exportToExcel(rows, 'leo-coldvault-ledger.xlsx', 'Rental Ledger');
    pushToast('info', `Exported ${rows.length} ledger rows`);
  };

  return (
    <div className="space-y-4">
      <div className="no-print space-y-4">
        <PageHeader
          title="Storage Charges & Ledger"
          subtitle="Configured storage fee snapshots, partial-release prorating, and local demo payment entries (INR)."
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
              <button type="button" disabled={!canCreate} onClick={openNewCharge} className="cv-btn-primary">
                <Plus className="h-4 w-4" />
                Calculate Charge
              </button>
            </>
          }
        />

        {/* Ledger Summary Strip */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="cv-panel p-4">
            <div className="text-xs font-medium text-slate-500">Total Billed (Filtered)</div>
            <div className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-white">
              {formatINR(totals.billed)}
            </div>
          </div>
          <div className="cv-panel p-4">
            <div className="text-xs font-medium text-slate-500">Collected (Demo Payments)</div>
            <div className="mt-1 font-mono text-xl font-bold text-emerald-600 dark:text-emerald-400">
              {formatINR(totals.paid)}
            </div>
          </div>
          <div className="cv-panel p-4">
            <div className="text-xs font-medium text-slate-500">Outstanding Balance</div>
            <div className="mt-1 font-mono text-xl font-bold text-rose-600 dark:text-rose-400">
              {formatINR(totals.outstanding)}
            </div>
          </div>
        </div>

        <div className="cv-panel p-3.5 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice, lot, client..."
              className="cv-input pl-8 py-1.5 text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="cv-select w-auto py-1.5 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="unpaid">Open / Unpaid</option>
            <option value="draft">Draft</option>
            <option value="posted">Posted</option>
            <option value="partially_paid">Partially Paid</option>
            <option value="paid">Paid</option>
            <option value="voided">Voided</option>
            <option value="reversed">Reversed</option>
          </select>
        </div>

        <div className="cv-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="cv-th">Invoice / Ref</th>
                  <th className="cv-th">Client / Lot</th>
                  <th className="cv-th">Period</th>
                  <th className="cv-th">Days</th>
                  <th className="cv-th">Rate Snapshot</th>
                  <th className="cv-th">Qty</th>
                  <th className="cv-th">Total</th>
                  <th className="cv-th">Balance</th>
                  <th className="cv-th">Status</th>
                  <th className="cv-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCharges.map((c) => {
                  const cli = store.clients.find((cl) => cl.id === c.clientId);
                  const lot = store.lots.find((l) => l.id === c.lotId);
                  return (
                    <tr key={c.id} className="hover:bg-ice-50/40 dark:hover:bg-slate-800/50">
                      <td className="cv-td">
                        <button
                          type="button"
                          onClick={() => setDetailCharge(c)}
                          className="font-mono text-xs font-bold text-ice-700 hover:underline dark:text-ice-300"
                        >
                          {c.invoiceRef}
                        </button>
                        <div className="font-mono text-[10px] text-slate-400">{c.refCode}</div>
                      </td>
                      <td className="cv-td">
                        <div className="text-xs font-medium text-slate-900 dark:text-white">{cli?.alias}</div>
                        <div className="font-mono text-[11px] text-slate-500">{lot?.refCode}</div>
                      </td>
                      <td className="cv-td text-xs">
                        {formatDate(c.startDate)} → {formatDate(c.endDate)}
                      </td>
                      <td className="cv-td font-mono text-xs font-semibold">{c.billableDays}d</td>
                      <td className="cv-td text-xs">
                        <span className="font-mono">{formatINR(c.rateSnapshot)}</span>
                        <div className="text-[10px] text-slate-400">{rateBasisLabel(c.unitBasisSnapshot)}</div>
                      </td>
                      <td className="cv-td font-mono text-xs">
                        {c.quantityBasis} {c.unitLabel}
                      </td>
                      <td className="cv-td font-mono text-xs font-bold">
                        {formatINR(c.totalAmount)}
                      </td>
                      <td className="cv-td font-mono text-xs font-semibold text-rose-600 dark:text-rose-400">
                        {formatINR(c.outstandingAmount)}
                      </td>
                      <td className="cv-td">
                        <StatusBadge status={c.status} />
                      </td>
                      <td className="cv-td text-right">
                        <div className="inline-flex items-center gap-1">
                          {canPost && c.status === 'draft' && (
                            <button
                              type="button"
                              onClick={() => {
                                store.postCharge(c.id);
                                pushToast('success', 'Invoice posted', c.invoiceRef);
                              }}
                              className="cv-btn-primary py-1 px-2 text-[11px]"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Post
                            </button>
                          )}
                          {canPay && (c.status === 'posted' || c.status === 'partially_paid') && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayTarget(c);
                                setPayAmount(String(c.outstandingAmount));
                                setPayDate(todayISO());
                                setPayRef('');
                                setPayError('');
                              }}
                              className="cv-btn-secondary py-1 px-2 text-[11px]"
                            >
                              <IndianRupee className="h-3 w-3 text-emerald-600" />
                              Pay
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setDetailCharge(c);
                              setTimeout(() => window.print(), 200);
                            }}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
                            title="Print Demo Invoice"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          {canVoid && c.status === 'draft' && (
                            <button
                              type="button"
                              onClick={() => {
                                store.voidCharge(c.id, 'Voided draft charge');
                                pushToast('warning', 'Invoice voided', c.invoiceRef);
                              }}
                              className="rounded p-1.5 text-rose-500 hover:bg-rose-50"
                              title="Void draft"
                            >
                              <Ban className="h-3.5 w-3.5" />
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

      {/* Printable Invoice View */}
      {detailCharge && (
        <div className="print-only">
          <PrintHeader documentTitle="Cold Storage Tax Invoice (Demo)" referenceCode={detailCharge.invoiceRef} />
          <div className="grid grid-cols-2 gap-4 text-xs border border-slate-300 rounded p-3 mb-4">
            <div>
              <strong>Billed To:</strong> {store.clients.find((c) => c.id === detailCharge.clientId)?.legalName}
              <br />
              <strong>Lot Ref:</strong> {store.lots.find((l) => l.id === detailCharge.lotId)?.refCode}
            </div>
            <div>
              <strong>Billing Period:</strong> {formatDate(detailCharge.startDate)} – {formatDate(detailCharge.endDate)} ({detailCharge.billableDays} days)
              <br />
              <strong>Rate Snapshot:</strong> {formatINR(detailCharge.rateSnapshot)} ({rateBasisLabel(detailCharge.unitBasisSnapshot)})
            </div>
          </div>
          <table className="w-full text-xs border-collapse border border-slate-300 mb-4">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-300 p-2 text-left">Description</th>
                <th className="border border-slate-300 p-2 text-right">Amount (INR)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-slate-300 p-2">
                  Cold storage rental ({detailCharge.quantityBasis} {detailCharge.unitLabel} × {detailCharge.billableDays} days)
                </td>
                <td className="border border-slate-300 p-2 text-right font-mono">
                  {formatINR(detailCharge.baseCharge, true)}
                </td>
              </tr>
              {detailCharge.extraCharges.map((ex) => (
                <tr key={ex.id}>
                  <td className="border border-slate-300 p-2">{ex.label}</td>
                  <td className="border border-slate-300 p-2 text-right font-mono">
                    {formatINR(ex.amount, true)}
                  </td>
                </tr>
              ))}
              <tr className="font-bold bg-slate-50">
                <td className="border border-slate-300 p-2">Total Due</td>
                <td className="border border-slate-300 p-2 text-right font-mono">
                  {formatINR(detailCharge.totalAmount, true)}
                </td>
              </tr>
              <tr>
                <td className="border border-slate-300 p-2">Paid (Demo Entries)</td>
                <td className="border border-slate-300 p-2 text-right font-mono">
                  {formatINR(detailCharge.paidAmount, true)}
                </td>
              </tr>
              <tr className="font-bold">
                <td className="border border-slate-300 p-2">Outstanding Balance</td>
                <td className="border border-slate-300 p-2 text-right font-mono">
                  {formatINR(detailCharge.outstandingAmount, true)}
                </td>
              </tr>
            </tbody>
          </table>
          <p className="text-[10px] text-slate-500">{store.settings.invoiceFooterNote}</p>
        </div>
      )}

      {/* Calculate Charge Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Calculate Storage Charge"
        subtitle="Uses linked agreement rate snapshot and minimum charge floor."
        footer={
          <>
            <button type="button" onClick={() => setCreateOpen(false)} className="cv-btn-secondary">Cancel</button>
            <button type="submit" form="chg-form" className="cv-btn-primary">Draft Invoice</button>
          </>
        }
      >
        <form id="chg-form" onSubmit={submitCharge} className="space-y-3">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </div>
          )}
          <div>
            <label className="cv-label">Lot *</label>
            <select
              value={lotId}
              onChange={(e) => {
                setLotId(e.target.value);
                const l = store.lots.find((x) => x.id === e.target.value);
                if (l) {
                  setStartDate(l.receivedDate);
                  setQtyBasis(String(l.remainingQty || l.initialQty));
                }
              }}
              className="cv-select"
            >
              {store.lots.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.refCode} — {l.commodity} ({l.initialQty} {l.unit})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="cv-label">Start Date *</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="cv-input" required />
            </div>
            <div>
              <label className="cv-label">End Date *</label>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="cv-input" required />
            </div>
            <div>
              <label className="cv-label">Quantity Basis ({previewLot?.unit}) *</label>
              <input type="number" step="0.01" min="0.01" value={qtyBasis} onChange={(e) => setQtyBasis(e.target.value)} className="cv-input" required />
            </div>
            <div>
              <label className="cv-label">Extra Charge (INR)</label>
              <input type="number" step="0.01" min="0" value={extraAmount} onChange={(e) => setExtraAmount(e.target.value)} className="cv-input" />
            </div>
          </div>
          <div>
            <label className="cv-label">Extra Charge Label</label>
            <input value={extraLabel} onChange={(e) => setExtraLabel(e.target.value)} className="cv-input" />
          </div>
          <div className="rounded-lg bg-ice-50 p-3 text-xs dark:bg-ice-950/40">
            <div className="flex justify-between">
              <span>Billable Days (inclusive)</span>
              <strong>{previewDays} days</strong>
            </div>
            <div className="flex justify-between mt-1">
              <span>Base Rental ({previewAgr ? rateBasisLabel(previewAgr.unitBasis) : '—'})</span>
              <strong className="font-mono">{formatINR(previewBase)}</strong>
            </div>
            <div className="flex justify-between mt-1 border-t border-ice-200 pt-1 text-sm font-bold dark:border-ice-800">
              <span>Estimated Total</span>
              <span className="font-mono">{formatINR(previewTotal)}</span>
            </div>
          </div>
        </form>
      </Modal>

      {/* Record Demo Payment Modal */}
      {payTarget && (
        <Modal
          open={Boolean(payTarget)}
          onClose={() => setPayTarget(null)}
          title={`Record Demo Payment — ${payTarget.invoiceRef}`}
          subtitle="Local demonstration payment entry only. No real bank transfer or payment gateway."
          size="sm"
          footer={
            <>
              <button type="button" onClick={() => setPayTarget(null)} className="cv-btn-secondary">Cancel</button>
              <button type="submit" form="pay-form" className="cv-btn-primary">Record Payment</button>
            </>
          }
        >
          <form id="pay-form" onSubmit={submitPayment} className="space-y-3">
            {payError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {payError}
              </div>
            )}
            <div className="rounded-lg bg-frost-50 p-2.5 text-xs dark:bg-slate-800">
              Outstanding Balance: <strong className="font-mono">{formatINR(payTarget.outstandingAmount)}</strong>
            </div>
            <div>
              <label className="cv-label">Amount (INR) *</label>
              <input type="number" step="0.01" min="0.01" max={payTarget.outstandingAmount} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="cv-input" required />
            </div>
            <div>
              <label className="cv-label">Payment Mode (Demo)</label>
              <select value={payMode} onChange={(e) => setPayMode(e.target.value as PaymentEntry['mode'])} className="cv-select">
                <option value="Bank Transfer (Demo)">Bank Transfer (Demo)</option>
                <option value="UPI (Demo)">UPI (Demo)</option>
                <option value="Cheque (Demo)">Cheque (Demo)</option>
                <option value="Cash (Demo)">Cash (Demo)</option>
              </select>
            </div>
            <div>
              <label className="cv-label">Date</label>
              <input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} className="cv-input" />
            </div>
            <div>
              <label className="cv-label">Reference #</label>
              <input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="NEFT-DEMO-12345" className="cv-input" />
            </div>
          </form>
        </Modal>
      )}

      {/* Detail Modal */}
      {detailCharge && (
        <Modal
          open={Boolean(detailCharge)}
          onClose={() => setDetailCharge(null)}
          title={`Invoice ${detailCharge.invoiceRef}`}
          subtitle={`${detailCharge.refCode} • ${formatDate(detailCharge.startDate)} → ${formatDate(detailCharge.endDate)}`}
          footer={
            <>
              <button type="button" onClick={() => window.print()} className="cv-btn-primary">
                <Printer className="h-4 w-4" />
                Print Invoice
              </button>
              <button type="button" onClick={() => setDetailCharge(null)} className="cv-btn-secondary">
                Close
              </button>
            </>
          }
        >
          <div className="no-print space-y-3 text-xs">
            <div className="flex justify-between rounded-lg bg-frost-50 p-3 dark:bg-slate-800/60">
              <div>
                <div className="font-bold text-slate-900 dark:text-white">
                  {store.clients.find((c) => c.id === detailCharge.clientId)?.alias}
                </div>
                <div className="text-slate-500">Lot: {store.lots.find((l) => l.id === detailCharge.lotId)?.refCode}</div>
              </div>
              <StatusBadge status={detailCharge.status} />
            </div>
            <div className="space-y-1.5 border-y border-slate-200 py-2 dark:border-slate-800">
              <div className="flex justify-between">
                <span>Base Rental ({detailCharge.billableDays}d × {detailCharge.quantityBasis} {detailCharge.unitLabel})</span>
                <span className="font-mono font-semibold">{formatINR(detailCharge.baseCharge)}</span>
              </div>
              {detailCharge.extraCharges.map((ex) => (
                <div key={ex.id} className="flex justify-between">
                  <span>{ex.label}</span>
                  <span className="font-mono">{formatINR(ex.amount)}</span>
                </div>
              ))}
              <div className="flex justify-between pt-1 text-sm font-bold">
                <span>Total</span>
                <span className="font-mono">{formatINR(detailCharge.totalAmount)}</span>
              </div>
            </div>
            <div>
              <h4 className="mb-1.5 font-bold uppercase tracking-wide text-slate-500">
                Payment History ({detailCharge.payments.length})
              </h4>
              {detailCharge.payments.length === 0 ? (
                <div className="text-slate-500">No demo payments recorded yet.</div>
              ) : (
                <div className="space-y-1">
                  {detailCharge.payments.map((p) => (
                    <div key={p.id} className="flex justify-between rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-800">
                      <span>{p.refCode} • {p.mode} ({formatDate(p.date)})</span>
                      <span className="font-mono font-semibold text-emerald-600">{formatINR(p.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

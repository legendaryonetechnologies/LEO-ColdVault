import React, { useMemo, useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Archive,
  CheckCircle2,
  Copy,
  Download,
  Edit2,
  Eye,
  Plus,
  RotateCcw,
  Search,
  Users,
} from 'lucide-react';
import { useColdVaultStore } from '../store/useColdVaultStore';
import { useToastStore } from '../store/useToastStore';
import { hasPermission } from '../utils/permissions';
import {
  formatDate,
  formatINR,
  rateBasisLabel,
  todayISO,
} from '../utils/format';
import { exportToCSV, exportToExcel } from '../utils/export';
import type {
  CapacityUnit,
  Client,
  CommodityCategory,
  RateBasis,
  StorageAgreement,
  StorageTypeLabel,
} from '../types/domain';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';

export const AgreementsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const pushToast = useToastStore((s) => s.push);
  const store = useColdVaultStore();

  const [tab, setTab] = useState<'agreements' | 'clients'>(
    searchParams.get('tab') === 'clients' ? 'clients' : 'agreements',
  );
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Agreement modal state
  const [agrModalOpen, setAgrModalOpen] = useState(false);
  const [editingAgr, setEditingAgr] = useState<StorageAgreement | null>(null);
  const [detailAgr, setDetailAgr] = useState<StorageAgreement | null>(null);

  // Client modal state
  const [cliModalOpen, setCliModalOpen] = useState(false);
  const [editingCli, setEditingCli] = useState<Client | null>(null);

  const canCreateAgr = hasPermission(store.activeRole, 'agreements:create');
  const canEditAgr = hasPermission(store.activeRole, 'agreements:edit');
  const canApproveAgr = hasPermission(store.activeRole, 'agreements:approve');
  const canArchiveAgr = hasPermission(store.activeRole, 'agreements:archive');
  const canManageCli = hasPermission(store.activeRole, 'clients:manage');

  // Form states for Agreement
  const [formClientId, setFormClientId] = useState(store.clients[0]?.id ?? '');
  const [formCategory, setFormCategory] = useState<CommodityCategory>('Dairy & Frozen Desserts');
  const [formStorageType, setFormStorageType] = useState<StorageTypeLabel>('Chilled');
  const [formLotTerms, setFormLotTerms] = useState('');
  const [formUnitBasis, setFormUnitBasis] = useState<RateBasis>('daily_per_mt');
  const [formUnitLabel, setFormUnitLabel] = useState<CapacityUnit>('MT');
  const [formRate, setFormRate] = useState('45');
  const [formMinCharge, setFormMinCharge] = useState('1200');
  const [formHandling, setFormHandling] = useState('80');
  const [formStart, setFormStart] = useState(todayISO());
  const [formEnd, setFormEnd] = useState(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + 90);
    return dt.toISOString().slice(0, 10);
  });
  const [formPaymentTerms, setFormPaymentTerms] = useState(store.settings.defaultPaymentTerms);
  const [formStatus, setFormStatus] = useState<StorageAgreement['status']>('pending_review');
  const [formError, setFormError] = useState('');

  // Form states for Client
  const [cliAlias, setCliAlias] = useState('');
  const [cliLegal, setCliLegal] = useState('');
  const [cliContact, setCliContact] = useState('');
  const [cliPhone, setCliPhone] = useState('');
  const [cliEmail, setCliEmail] = useState('');
  const [cliCity, setCliCity] = useState('Coimbatore');
  const [cliGst, setCliGst] = useState('');
  const [cliCredit, setCliCredit] = useState('15');
  const [cliNotes, setCliNotes] = useState('');
  const [cliError, setCliError] = useState('');

  useEffect(() => {
    const sel = searchParams.get('selected');
    if (sel) {
      const found = store.agreements.find((a) => a.id === sel);
      if (found) setDetailAgr(found);
    }
    if (searchParams.get('new') === '1' && canCreateAgr) {
      openNewAgreement();
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams]);

  function openNewAgreement() {
    setEditingAgr(null);
    setFormClientId(store.clients[0]?.id ?? '');
    setFormCategory('Dairy & Frozen Desserts');
    setFormStorageType('Chilled');
    setFormLotTerms('Standard sealed cartons / pallets. Demo contract terms only.');
    setFormUnitBasis('daily_per_mt');
    setFormUnitLabel('MT');
    setFormRate('45');
    setFormMinCharge('1200');
    setFormHandling('80');
    setFormStart(todayISO());
    const end = new Date();
    end.setDate(end.getDate() + 90);
    setFormEnd(end.toISOString().slice(0, 10));
    setFormPaymentTerms(store.settings.defaultPaymentTerms);
    setFormStatus('pending_review');
    setFormError('');
    setAgrModalOpen(true);
  }

  function openEditAgreement(agr: StorageAgreement) {
    setEditingAgr(agr);
    setFormClientId(agr.clientId);
    setFormCategory(agr.commodityCategory);
    setFormStorageType(agr.preferredStorageType);
    setFormLotTerms(agr.lotTerms);
    setFormUnitBasis(agr.unitBasis);
    setFormUnitLabel(agr.unitLabel);
    setFormRate(String(agr.rateAmount));
    setFormMinCharge(String(agr.minimumCharge));
    setFormHandling(String(agr.handlingFeePerUnit));
    setFormStart(agr.startDate);
    setFormEnd(agr.endDate);
    setFormPaymentTerms(agr.paymentTerms);
    setFormStatus(agr.status);
    setFormError('');
    setAgrModalOpen(true);
  }

  function submitAgreement(e: React.FormEvent) {
    e.preventDefault();
    const rate = parseFloat(formRate);
    const minC = parseFloat(formMinCharge);
    const hFee = parseFloat(formHandling);
    if (!formLotTerms.trim()) {
      setFormError('Lot terms are required.');
      return;
    }
    if (!Number.isFinite(rate) || rate < 0) {
      setFormError('Enter a valid non-negative rate.');
      return;
    }
    if (!Number.isFinite(minC) || minC < 0) {
      setFormError('Enter a valid non-negative minimum charge.');
      return;
    }
    const payload = {
      clientId: formClientId,
      commodityCategory: formCategory,
      preferredStorageType: formStorageType,
      lotTerms: formLotTerms.trim(),
      unitBasis: formUnitBasis,
      unitLabel: formUnitLabel,
      rateAmount: rate,
      minimumCharge: minC,
      handlingFeePerUnit: Number.isFinite(hFee) && hFee >= 0 ? hFee : 0,
      startDate: formStart,
      endDate: formEnd,
      paymentTerms: formPaymentTerms.trim(),
      status: formStatus,
    };

    const res = editingAgr
      ? store.updateAgreement(editingAgr.id, payload)
      : store.addAgreement(payload);
    if (!res.ok) {
      setFormError(res.error ?? 'Could not save agreement.');
      return;
    }
    pushToast(
      'success',
      editingAgr ? 'Agreement updated' : 'Agreement created',
      editingAgr ? `${editingAgr.refCode} saved (new revision).` : `${res.data?.refCode} added.`,
    );
    setAgrModalOpen(false);
  }

  function openNewClient() {
    setEditingCli(null);
    setCliAlias('');
    setCliLegal('');
    setCliContact('');
    setCliPhone('');
    setCliEmail('');
    setCliCity('Coimbatore');
    setCliGst('');
    setCliCredit('15');
    setCliNotes('');
    setCliError('');
    setCliModalOpen(true);
  }

  function openEditClient(cli: Client) {
    setEditingCli(cli);
    setCliAlias(cli.alias);
    setCliLegal(cli.legalName);
    setCliContact(cli.contactPerson);
    setCliPhone(cli.phone);
    setCliEmail(cli.email);
    setCliCity(cli.city);
    setCliGst(cli.gstDemo);
    setCliCredit(String(cli.creditTermsDays));
    setCliNotes(cli.notes);
    setCliError('');
    setCliModalOpen(true);
  }

  function submitClient(e: React.FormEvent) {
    e.preventDefault();
    if (!cliAlias.trim() || !cliContact.trim()) {
      setCliError('Client alias and contact person are required.');
      return;
    }
    const payload = {
      alias: cliAlias.trim(),
      legalName: cliLegal.trim() || `${cliAlias.trim()} (Demo)`,
      contactPerson: cliContact.trim(),
      phone: cliPhone.trim(),
      email: cliEmail.trim(),
      city: cliCity.trim() || 'Coimbatore',
      gstDemo: cliGst.trim() || 'N/A (Demo)',
      creditTermsDays: Math.max(0, parseInt(cliCredit, 10) || 15),
      notes: cliNotes.trim(),
      status: editingCli?.status ?? ('active' as const),
    };
    const res = editingCli ? store.updateClient(editingCli.id, payload) : store.addClient(payload);
    if (!res.ok) {
      setCliError(res.error ?? 'Failed to save client.');
      return;
    }
    pushToast('success', editingCli ? 'Client updated' : 'Client added', payload.alias);
    setCliModalOpen(false);
  }

  const filteredAgreements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return store.agreements.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && a.commodityCategory !== categoryFilter) return false;
      if (!q) return true;
      const cli = store.clients.find((c) => c.id === a.clientId);
      return `${a.refCode} ${cli?.alias ?? ''} ${a.commodityCategory} ${a.lotTerms} ${a.preferredStorageType}`
        .toLowerCase()
        .includes(q);
    });
  }, [store.agreements, store.clients, search, statusFilter, categoryFilter]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return store.clients.filter((c) => {
      if (!q) return true;
      return `${c.refCode} ${c.alias} ${c.legalName} ${c.city} ${c.contactPerson}`
        .toLowerCase()
        .includes(q);
    });
  }, [store.clients, search]);

  const handleExport = (type: 'csv' | 'xlsx') => {
    const rows = filteredAgreements.map((a) => {
      const cli = store.clients.find((c) => c.id === a.clientId);
      return {
        RefCode: a.refCode,
        Client: cli?.alias ?? '',
        Category: a.commodityCategory,
        StorageType: a.preferredStorageType,
        LotTerms: a.lotTerms,
        UnitBasis: rateBasisLabel(a.unitBasis),
        RateINR: a.rateAmount,
        MinimumChargeINR: a.minimumCharge,
        HandlingFeeINR: a.handlingFeePerUnit,
        StartDate: a.startDate,
        EndDate: a.endDate,
        Status: a.status,
        Revision: a.revision,
      };
    });
    if (type === 'csv') exportToCSV(rows, 'leo-coldvault-agreements.csv');
    else exportToExcel(rows, 'leo-coldvault-agreements.xlsx', 'Agreements');
    pushToast('info', `Exported ${rows.length} agreements`, `Saved as ${type.toUpperCase()}`);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Clients & Storage Agreements"
        subtitle="Manage tenancy contract snapshots, charging bases, and minimum fees (fictional demo terms)."
        actions={
          <>
            <button
              type="button"
              onClick={() => handleExport('csv')}
              className="cv-btn-secondary"
            >
              <Download className="h-4 w-4" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => handleExport('xlsx')}
              className="cv-btn-secondary"
            >
              <Download className="h-4 w-4" />
              Excel
            </button>
            {tab === 'clients' ? (
              <button
                type="button"
                disabled={!canManageCli}
                onClick={openNewClient}
                className="cv-btn-primary"
              >
                <Plus className="h-4 w-4" />
                Add Client
              </button>
            ) : (
              <button
                type="button"
                disabled={!canCreateAgr}
                onClick={openNewAgreement}
                className="cv-btn-primary"
              >
                <Plus className="h-4 w-4" />
                New Agreement
              </button>
            )}
          </>
        }
      />

      {/* Tabs + Filters */}
      <div className="cv-panel p-3.5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setTab('agreements')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'agreements'
                ? 'bg-white text-ice-700 shadow-sm dark:bg-slate-900 dark:text-ice-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            Agreements ({store.agreements.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('clients')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'clients'
                ? 'bg-white text-ice-700 shadow-sm dark:bg-slate-900 dark:text-ice-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Clients ({store.clients.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[210px]">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === 'clients' ? 'Search client alias, city...' : 'Search ref, client, terms...'}
              className="cv-input pl-8 py-1.5 text-xs"
            />
          </div>
          {tab === 'agreements' && (
            <>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="cv-select w-auto py-1.5 text-xs"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="pending_review">Pending Review</option>
                <option value="draft">Draft</option>
                <option value="expired">Expired</option>
                <option value="archived">Archived</option>
              </select>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="cv-select w-auto py-1.5 text-xs"
              >
                <option value="all">All Categories</option>
                {store.settings.commodityCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
      </div>

      {/* Agreements Table */}
      {tab === 'agreements' && (
        <div className="cv-panel overflow-hidden">
          {filteredAgreements.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No matching agreements"
                description="Adjust your filters or create a new storage agreement snapshot."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <th className="cv-th">Ref ID</th>
                    <th className="cv-th">Client Alias</th>
                    <th className="cv-th">Category</th>
                    <th className="cv-th">Unit Basis</th>
                    <th className="cv-th">Rate</th>
                    <th className="cv-th">Min Charge</th>
                    <th className="cv-th">Term</th>
                    <th className="cv-th">Status</th>
                    <th className="cv-th text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAgreements.map((agr) => {
                    const cli = store.clients.find((c) => c.id === agr.clientId);
                    return (
                      <tr key={agr.id} className="hover:bg-ice-50/40 dark:hover:bg-slate-800/50">
                        <td className="cv-td">
                          <button
                            type="button"
                            onClick={() => setDetailAgr(agr)}
                            className="font-mono text-xs font-semibold text-ice-700 hover:underline dark:text-ice-300"
                          >
                            {agr.refCode}
                          </button>
                          <div className="text-[10px] text-slate-400">Rev {agr.revision}</div>
                        </td>
                        <td className="cv-td">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {cli?.alias ?? 'Unknown'}
                          </div>
                          <div className="text-[11px] text-slate-500">{cli?.city}</div>
                        </td>
                        <td className="cv-td">
                          <div className="text-xs font-medium">{agr.commodityCategory}</div>
                          <div className="text-[11px] text-slate-500">
                            {agr.preferredStorageType}
                          </div>
                        </td>
                        <td className="cv-td text-xs">{rateBasisLabel(agr.unitBasis)}</td>
                        <td className="cv-td font-mono text-xs font-semibold">
                          {formatINR(agr.rateAmount)}
                        </td>
                        <td className="cv-td font-mono text-xs">
                          {formatINR(agr.minimumCharge)}
                        </td>
                        <td className="cv-td text-xs">
                          {formatDate(agr.startDate)} → {formatDate(agr.endDate)}
                        </td>
                        <td className="cv-td">
                          <StatusBadge status={agr.status} />
                        </td>
                        <td className="cv-td text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setDetailAgr(agr)}
                              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800"
                              title="View details"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            {canEditAgr && agr.status !== 'archived' && (
                              <button
                                type="button"
                                onClick={() => openEditAgreement(agr)}
                                className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800"
                                title="Edit"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {canApproveAgr &&
                              (agr.status === 'draft' || agr.status === 'pending_review') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    store.approveAgreement(agr.id);
                                    pushToast('success', 'Agreement activated', agr.refCode);
                                  }}
                                  className="rounded p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                                  title="Approve & Activate"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            {canCreateAgr && (
                              <button
                                type="button"
                                onClick={() => {
                                  const res = store.duplicateAgreement(agr.id);
                                  if (res.ok) pushToast('info', 'Duplicated agreement', res.data?.refCode);
                                }}
                                className="rounded p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                                title="Duplicate as Draft"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {canArchiveAgr && agr.status !== 'archived' && (
                              <button
                                type="button"
                                onClick={() => {
                                  store.archiveAgreement(agr.id);
                                  pushToast('warning', 'Archived agreement', agr.refCode);
                                }}
                                className="rounded p-1.5 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/50"
                                title="Archive"
                              >
                                <Archive className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {canArchiveAgr && agr.status === 'archived' && (
                              <button
                                type="button"
                                onClick={() => {
                                  store.restoreAgreement(agr.id);
                                  pushToast('info', 'Restored agreement', agr.refCode);
                                }}
                                className="rounded p-1.5 text-ice-600 hover:bg-ice-50 dark:hover:bg-ice-950/50"
                                title="Restore as Draft"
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
          )}
        </div>
      )}

      {/* Clients Table */}
      {tab === 'clients' && (
        <div className="cv-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="cv-th">Client Ref</th>
                  <th className="cv-th">Alias / Legal Name</th>
                  <th className="cv-th">City</th>
                  <th className="cv-th">Contact</th>
                  <th className="cv-th">Credit Terms</th>
                  <th className="cv-th">Agreements</th>
                  <th className="cv-th">Status</th>
                  <th className="cv-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredClients.map((cli) => {
                  const agrCount = store.agreements.filter((a) => a.clientId === cli.id).length;
                  return (
                    <tr key={cli.id} className="hover:bg-ice-50/40 dark:hover:bg-slate-800/50">
                      <td className="cv-td font-mono text-xs font-semibold text-ice-700 dark:text-ice-300">
                        {cli.refCode}
                      </td>
                      <td className="cv-td">
                        <div className="font-medium text-slate-900 dark:text-white">{cli.alias}</div>
                        <div className="text-[11px] text-slate-500">{cli.legalName}</div>
                      </td>
                      <td className="cv-td text-xs">{cli.city}</td>
                      <td className="cv-td">
                        <div className="text-xs font-medium">{cli.contactPerson}</div>
                        <div className="text-[11px] text-slate-500">{cli.phone}</div>
                      </td>
                      <td className="cv-td text-xs">Net {cli.creditTermsDays} days</td>
                      <td className="cv-td text-xs font-semibold">{agrCount}</td>
                      <td className="cv-td">
                        <StatusBadge status={cli.status} />
                      </td>
                      <td className="cv-td text-right">
                        {canManageCli && (
                          <button
                            type="button"
                            onClick={() => openEditClient(cli)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800"
                            title="Edit client"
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

      {/* Agreement Create / Edit Modal */}
      <Modal
        open={agrModalOpen}
        onClose={() => setAgrModalOpen(false)}
        title={editingAgr ? `Edit Agreement ${editingAgr.refCode}` : 'New Storage Agreement'}
        subtitle="Creates a contract snapshot with rate basis and minimum charge rules."
        size="lg"
        footer={
          <>
            <button type="button" onClick={() => setAgrModalOpen(false)} className="cv-btn-secondary">
              Cancel
            </button>
            <button type="submit" form="agr-form" className="cv-btn-primary">
              {editingAgr ? 'Save Revision' : 'Create Agreement'}
            </button>
          </>
        }
      >
        <form id="agr-form" onSubmit={submitAgreement} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="cv-label">Client *</label>
              <select
                value={formClientId}
                onChange={(e) => setFormClientId(e.target.value)}
                className="cv-select"
                required
              >
                {store.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.alias} ({c.refCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="cv-label">Commodity Category *</label>
              <select
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value as CommodityCategory)}
                className="cv-select"
              >
                {store.settings.commodityCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="cv-label">Preferred Storage Type</label>
              <select
                value={formStorageType}
                onChange={(e) => setFormStorageType(e.target.value as StorageTypeLabel)}
                className="cv-select"
              >
                {store.settings.storageTypes.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="cv-label">Unit Basis *</label>
              <select
                value={formUnitBasis}
                onChange={(e) => {
                  const val = e.target.value as RateBasis;
                  setFormUnitBasis(val);
                  setFormUnitLabel(val.includes('pallet') ? 'Pallets' : 'MT');
                }}
                className="cv-select"
              >
                <option value="daily_per_mt">Daily / MT</option>
                <option value="monthly_per_mt">Monthly / MT</option>
                <option value="daily_per_pallet">Daily / Pallet</option>
                <option value="monthly_per_pallet">Monthly / Pallet</option>
              </select>
            </div>
            <div>
              <label className="cv-label">Rate Amount (INR) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={formRate}
                onChange={(e) => setFormRate(e.target.value)}
                className="cv-input"
                required
              />
            </div>
            <div>
              <label className="cv-label">Minimum Charge (INR) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={formMinCharge}
                onChange={(e) => setFormMinCharge(e.target.value)}
                className="cv-input"
                required
              />
            </div>
            <div>
              <label className="cv-label">Handling Fee / Unit (INR)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={formHandling}
                onChange={(e) => setFormHandling(e.target.value)}
                className="cv-input"
              />
            </div>
            <div>
              <label className="cv-label">Initial Status</label>
              <select
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as StorageAgreement['status'])}
                className="cv-select"
              >
                <option value="draft">Draft</option>
                <option value="pending_review">Pending Review</option>
                {canApproveAgr && <option value="active">Active</option>}
              </select>
            </div>
            <div>
              <label className="cv-label">Start Date *</label>
              <input
                type="date"
                value={formStart}
                onChange={(e) => setFormStart(e.target.value)}
                className="cv-input"
                required
              />
            </div>
            <div>
              <label className="cv-label">End Date *</label>
              <input
                type="date"
                value={formEnd}
                onChange={(e) => setFormEnd(e.target.value)}
                className="cv-input"
                required
              />
            </div>
          </div>
          <div>
            <label className="cv-label">Lot Terms *</label>
            <textarea
              rows={2}
              value={formLotTerms}
              onChange={(e) => setFormLotTerms(e.target.value)}
              className="cv-input"
              required
            />
          </div>
          <div>
            <label className="cv-label">Payment Terms</label>
            <textarea
              rows={2}
              value={formPaymentTerms}
              onChange={(e) => setFormPaymentTerms(e.target.value)}
              className="cv-input"
            />
          </div>
        </form>
      </Modal>

      {/* Client Create / Edit Modal */}
      <Modal
        open={cliModalOpen}
        onClose={() => setCliModalOpen(false)}
        title={editingCli ? `Edit Client ${editingCli.refCode}` : 'Add New Client'}
        subtitle="Fictional demo business contact details only."
        footer={
          <>
            <button type="button" onClick={() => setCliModalOpen(false)} className="cv-btn-secondary">
              Cancel
            </button>
            <button type="submit" form="cli-form" className="cv-btn-primary">
              Save Client
            </button>
          </>
        }
      >
        <form id="cli-form" onSubmit={submitClient} className="space-y-3.5">
          {cliError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {cliError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="cv-label">Client Alias *</label>
              <input value={cliAlias} onChange={(e) => setCliAlias(e.target.value)} className="cv-input" required />
            </div>
            <div>
              <label className="cv-label">Legal Name (Demo)</label>
              <input value={cliLegal} onChange={(e) => setCliLegal(e.target.value)} className="cv-input" />
            </div>
            <div>
              <label className="cv-label">Contact Person *</label>
              <input value={cliContact} onChange={(e) => setCliContact(e.target.value)} className="cv-input" required />
            </div>
            <div>
              <label className="cv-label">City</label>
              <input value={cliCity} onChange={(e) => setCliCity(e.target.value)} className="cv-input" />
            </div>
            <div>
              <label className="cv-label">Phone (Demo)</label>
              <input value={cliPhone} onChange={(e) => setCliPhone(e.target.value)} className="cv-input" />
            </div>
            <div>
              <label className="cv-label">Email (Demo)</label>
              <input type="email" value={cliEmail} onChange={(e) => setCliEmail(e.target.value)} className="cv-input" />
            </div>
            <div>
              <label className="cv-label">GST Ref (Demo)</label>
              <input value={cliGst} onChange={(e) => setCliGst(e.target.value)} className="cv-input" />
            </div>
            <div>
              <label className="cv-label">Credit Days</label>
              <input type="number" min="0" value={cliCredit} onChange={(e) => setCliCredit(e.target.value)} className="cv-input" />
            </div>
          </div>
          <div>
            <label className="cv-label">Notes</label>
            <textarea rows={2} value={cliNotes} onChange={(e) => setCliNotes(e.target.value)} className="cv-input" />
          </div>
        </form>
      </Modal>

      {/* Agreement Detail Modal */}
      {detailAgr && (
        <Modal
          open={Boolean(detailAgr)}
          onClose={() => setDetailAgr(null)}
          title={`Agreement ${detailAgr.refCode}`}
          subtitle={`Revision ${detailAgr.revision} • Last updated ${formatDate(detailAgr.updatedAt)}`}
          size="lg"
          footer={
            <>
              <button
                type="button"
                onClick={() => navigate(`/lots?new=1`)}
                className="cv-btn-primary"
              >
                Receive Lot Against Contract
              </button>
              <button type="button" onClick={() => setDetailAgr(null)} className="cv-btn-secondary">
                Close
              </button>
            </>
          }
        >
          {(() => {
            const cli = store.clients.find((c) => c.id === detailAgr.clientId);
            const linkedLots = store.lots.filter((l) => l.agreementId === detailAgr.id);
            const linkedCharges = store.charges.filter((c) => c.agreementId === detailAgr.id);
            return (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-frost-50 p-3 dark:bg-slate-800/60">
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {cli?.alias}
                    </div>
                    <div className="text-xs text-slate-500">{cli?.legalName} • {cli?.city}</div>
                  </div>
                  <StatusBadge status={detailAgr.status} />
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
                  <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                    <div className="text-slate-500">Rate Basis</div>
                    <div className="mt-0.5 font-semibold">{rateBasisLabel(detailAgr.unitBasis)}</div>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                    <div className="text-slate-500">Contract Rate</div>
                    <div className="mt-0.5 font-mono font-bold text-ice-700 dark:text-ice-300">
                      {formatINR(detailAgr.rateAmount)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                    <div className="text-slate-500">Minimum Charge</div>
                    <div className="mt-0.5 font-mono font-semibold">
                      {formatINR(detailAgr.minimumCharge)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                    <div className="text-slate-500">Handling / Unit</div>
                    <div className="mt-0.5 font-mono font-semibold">
                      {formatINR(detailAgr.handlingFeePerUnit)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                  <div>
                    <div className="font-semibold text-slate-700 dark:text-slate-300">Lot Terms</div>
                    <p className="mt-1 text-slate-600 dark:text-slate-400">{detailAgr.lotTerms}</p>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-700 dark:text-slate-300">Payment Terms</div>
                    <p className="mt-1 text-slate-600 dark:text-slate-400">{detailAgr.paymentTerms}</p>
                  </div>
                </div>

                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Linked Inbound Lots ({linkedLots.length})
                  </h4>
                  {linkedLots.length === 0 ? (
                    <div className="text-xs text-slate-500">No lots received under this agreement yet.</div>
                  ) : (
                    <div className="space-y-1.5">
                      {linkedLots.map((l) => (
                        <div
                          key={l.id}
                          onClick={() => {
                            setDetailAgr(null);
                            navigate(`/lots?selected=${l.id}`);
                          }}
                          className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs hover:bg-ice-50/50 dark:border-slate-800"
                        >
                          <div>
                            <span className="font-mono font-semibold text-ice-700 dark:text-ice-300">
                              {l.refCode}
                            </span>{' '}
                            • {l.commodity}
                          </div>
                          <div className="flex items-center gap-2">
                            <span>
                              {l.remainingQty}/{l.initialQty} {l.unit}
                            </span>
                            <StatusBadge status={l.status} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Linked Invoices ({linkedCharges.length})
                  </h4>
                  {linkedCharges.length === 0 ? (
                    <div className="text-xs text-slate-500">No storage charges posted yet.</div>
                  ) : (
                    <div className="space-y-1.5">
                      {linkedCharges.map((c) => (
                        <div
                          key={c.id}
                          onClick={() => {
                            setDetailAgr(null);
                            navigate(`/billing?selected=${c.id}`);
                          }}
                          className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs hover:bg-ice-50/50 dark:border-slate-800"
                        >
                          <span className="font-mono font-semibold">{c.invoiceRef}</span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold">{formatINR(c.totalAmount)}</span>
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

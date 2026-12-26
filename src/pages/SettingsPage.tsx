import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  RotateCcw,
  Save,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useColdVaultStore } from '../store/useColdVaultStore';
import { useToastStore } from '../store/useToastStore';
import { ROLE_DEFINITIONS, ROLE_ORDER } from '../utils/permissions';
import { exportToJSON } from '../utils/export';
import { PageHeader } from '../components/ui/PageHeader';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

export const SettingsPage: React.FC = () => {
  const store = useColdVaultStore();
  const pushToast = useToastStore((s) => s.push);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<'profile' | 'rules' | 'roles' | 'data'>('profile');
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  // Local editable settings state
  const [form, setForm] = useState(store.settings);

  function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    store.updateSettings(form);
    pushToast('success', 'Settings saved', 'Updates reflect across printable slips, invoices, and alerts.');
  }

  function handleBackup() {
    const snap = store.getSnapshot();
    exportToJSON(snap, `leo-coldvault-backup-${new Date().toISOString().slice(0, 10)}.json`);
    pushToast('success', 'Backup exported', 'Saved validated JSON snapshot locally.');
  }

  async function handleRestoreFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const res = store.restoreBackup(parsed);
      if (!res.ok) {
        pushToast('error', 'Restore rejected', res.error);
      } else {
        setForm(useColdVaultStore.getState().settings);
        pushToast('success', 'Backup restored', 'All local records reloaded from backup.');
      }
    } catch {
      pushToast('error', 'Invalid JSON file', 'Existing data was not modified.');
    }
    e.target.value = '';
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings, Roles & Data"
        subtitle="Configure business profile, numbering prefixes, simulated role permissions, and local browser backups."
      />

      <div className="cv-panel p-1.5 flex flex-wrap gap-1 w-fit">
        {[
          { id: 'profile', label: 'Business Profile' },
          { id: 'rules', label: 'Workflow & Numbering' },
          { id: 'roles', label: 'Simulated Roles Matrix' },
          { id: 'data', label: 'Backup & Reset' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === t.id
                ? 'bg-ice-600 text-white dark:bg-ice-500 dark:text-slate-950'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Business Profile */}
      {tab === 'profile' && (
        <form onSubmit={saveSettings} className="cv-panel p-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="cv-label">Company Name (Printed Documents)</label>
              <input
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                className="cv-input"
              />
            </div>
            <div>
              <label className="cv-label">GST Ref (Demo)</label>
              <input
                value={form.gstDemo}
                onChange={(e) => setForm({ ...form, gstDemo: e.target.value })}
                className="cv-input"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="cv-label">Registered Address</label>
              <input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="cv-input"
              />
            </div>
            <div>
              <label className="cv-label">City</label>
              <input
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="cv-input"
              />
            </div>
            <div>
              <label className="cv-label">State</label>
              <input
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                className="cv-input"
              />
            </div>
            <div>
              <label className="cv-label">Phone (Demo)</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="cv-input"
              />
            </div>
            <div>
              <label className="cv-label">Email (Demo)</label>
              <input
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="cv-input"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="cv-label">Invoice Footer Note</label>
              <textarea
                rows={2}
                value={form.invoiceFooterNote}
                onChange={(e) => setForm({ ...form, invoiceFooterNote: e.target.value })}
                className="cv-input"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="cv-label">Release Slip Footer Note</label>
              <textarea
                rows={2}
                value={form.releaseSlipFooterNote}
                onChange={(e) => setForm({ ...form, releaseSlipFooterNote: e.target.value })}
                className="cv-input"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" className="cv-btn-primary">
              <Save className="h-4 w-4" />
              Save Business Profile
            </button>
          </div>
        </form>
      )}

      {/* Workflow & Numbering */}
      {tab === 'rules' && (
        <form onSubmit={saveSettings} className="cv-panel p-5 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="cv-label">Default Min Billable Days</label>
              <input
                type="number"
                min="1"
                value={form.defaultMinBillableDays}
                onChange={(e) =>
                  setForm({ ...form, defaultMinBillableDays: parseInt(e.target.value, 10) || 1 })
                }
                className="cv-input"
              />
            </div>
            <div>
              <label className="cv-label">Near-Capacity Alert Threshold (%)</label>
              <input
                type="number"
                min="50"
                max="100"
                value={form.notifications.capacityThresholdPct}
                onChange={(e) =>
                  setForm({
                    ...form,
                    notifications: {
                      ...form.notifications,
                      capacityThresholdPct: parseInt(e.target.value, 10) || 85,
                    },
                  })
                }
                className="cv-input"
              />
            </div>
          </div>

          <div className="space-y-2.5 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.allowSplitLocation}
                onChange={(e) => setForm({ ...form, allowSplitLocation: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-ice-600"
              />
              Allow splitting inbound lots across multiple bins / chambers
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.requireReleaseApproval}
                onChange={(e) => setForm({ ...form, requireReleaseApproval: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-ice-600"
              />
              Require supervisor approval before completing releases
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.autoFlagConditionExceptions}
                onChange={(e) => setForm({ ...form, autoFlagConditionExceptions: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-ice-600"
              />
              Auto-flag manual readings outside configured demo thresholds
            </label>
          </div>

          <div>
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
              Document Numbering Prefixes
            </h4>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Object.entries(form.numbering).map(([key, val]) => (
                <div key={key}>
                  <label className="text-[10px] font-semibold uppercase text-slate-500">
                    {key.replace('Prefix', '')}
                  </label>
                  <input
                    value={val}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        numbering: { ...form.numbering, [key]: e.target.value.toUpperCase().slice(0, 5) },
                      })
                    }
                    className="cv-input font-mono text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" className="cv-btn-primary">
              <Save className="h-4 w-4" />
              Save Rules & Prefixes
            </button>
          </div>
        </form>
      )}

      {/* Simulated Roles Matrix */}
      {tab === 'roles' && (
        <div className="cv-panel overflow-hidden">
          <div className="border-b border-slate-200 bg-ice-50/60 px-4 py-3 text-xs text-ice-900 dark:border-slate-800 dark:bg-ice-950/30 dark:text-ice-200">
            <ShieldCheck className="mr-1.5 inline h-4 w-4 text-ice-600" />
            <strong>Frontend Demo Controls Only:</strong> These role permissions are simulated in the browser and are not production authentication or security.
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr>
                  <th className="cv-th">Role</th>
                  <th className="cv-th">Default Demo Actor</th>
                  <th className="cv-th">Description</th>
                  <th className="cv-th">Permitted Actions</th>
                </tr>
              </thead>
              <tbody>
                {ROLE_ORDER.map((rKey) => {
                  const r = ROLE_DEFINITIONS[rKey];
                  const active = store.activeRole === rKey;
                  return (
                    <tr key={rKey} className={active ? 'bg-ice-50/40 dark:bg-ice-950/20' : ''}>
                      <td className="cv-td font-semibold">
                        <div className="flex items-center gap-2">
                          <span>{r.label}</span>
                          {active && (
                            <span className="rounded bg-ice-600 px-1.5 py-0.5 text-[9px] uppercase text-white">
                              Active
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="cv-td">{r.defaultActorName}</td>
                      <td className="cv-td text-slate-500 max-w-xs">{r.description}</td>
                      <td className="cv-td">
                        <div className="flex flex-wrap gap-1">
                          {r.permissions.slice(0, 8).map((p) => (
                            <span
                              key={p}
                              className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            >
                              <CheckCircle2 className="h-2.5 w-2.5 text-emerald-600" />
                              {p}
                            </span>
                          ))}
                          {r.permissions.length > 8 && (
                            <span className="text-[10px] text-slate-400">
                              +{r.permissions.length - 8} more
                            </span>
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
      )}

      {/* Backup & Reset */}
      {tab === 'data' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="cv-panel p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Local JSON Backup & Restore
            </h3>
            <p className="text-xs text-slate-500">
              All records live exclusively in your browser&apos;s LocalStorage. Export a validated snapshot anytime or restore a prior backup.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" onClick={handleBackup} className="cv-btn-primary">
                <Download className="h-4 w-4" />
                Export JSON Backup
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="cv-btn-secondary"
              >
                <Upload className="h-4 w-4" />
                Restore Backup
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleRestoreFile}
                className="hidden"
              />
            </div>
          </div>

          <div className="cv-panel border-rose-200 p-5 space-y-3 dark:border-rose-900/60">
            <h3 className="text-sm font-bold text-rose-700 dark:text-rose-400">
              Reset Demonstration Data
            </h3>
            <p className="text-xs text-slate-500">
              Clears all local changes and restores the original seeded Tamil Nadu cold storage fixtures.
            </p>
            <button
              type="button"
              onClick={() => setResetConfirmOpen(true)}
              className="cv-btn-danger"
            >
              <RotateCcw className="h-4 w-4" />
              Reset Demo Data
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={() => {
          store.resetDemoData();
          setForm(useColdVaultStore.getState().settings);
          pushToast('warning', 'Demo data reset', 'Restored original seeded fixtures.');
        }}
        title="Reset all demo data?"
        message="This will permanently erase your local edits in this browser and reload the default LEO ColdVault demonstration dataset."
        confirmLabel="Reset Everything"
        danger
      />
    </div>
  );
};

import { create } from 'zustand';
import { createSeedData, SCHEMA_VERSION } from '../data/seedData';
import type {
  ActivityEvent,
  BusinessSettings,
  Chamber,
  Client,
  ColdVaultData,
  ConditionLog,
  ConditionReviewStatus,
  ExtraChargeItem,
  InboundLot,
  LotAllocationSplit,
  PaymentEntry,
  ReleaseTransfer,
  StorageAgreement,
  StorageCharge,
  UserRole,
} from '../types/domain';
import {
  calculateBaseStorageCharge,
  daysBetweenInclusive,
  generateId,
  nextRefCode,
  nowISO,
  roundCurrency,
  todayISO,
} from '../utils/format';
import { ROLE_DEFINITIONS } from '../utils/permissions';
import { getChamberOccupiedQty } from '../utils/selectors';

const STORAGE_KEY = 'leo_coldvault_state_v1';

interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

function validateBackupShape(raw: unknown): raw is ColdVaultData {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.schemaVersion !== 'number') return false;
  const requiredArrays = [
    'facilities',
    'staff',
    'clients',
    'agreements',
    'chambers',
    'lots',
    'conditionLogs',
    'releases',
    'charges',
    'activities',
  ];
  for (const key of requiredArrays) {
    if (!Array.isArray(obj[key])) return false;
  }
  if (!obj.settings || typeof obj.settings !== 'object') return false;
  return true;
}

function loadInitialData(): ColdVaultData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (validateBackupShape(parsed)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to seed data if storage is unreadable
  }
  const seed = createSeedData();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
  } catch {
    // Ignore storage quota errors
  }
  return seed;
}

function persistData(data: ColdVaultData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors gracefully
  }
}

function applyThemeClass(theme: 'light' | 'dark'): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

function makeActivity(
  state: ColdVaultData,
  module: ActivityEvent['module'],
  action: string,
  summary: string,
  severity: ActivityEvent['severity'] = 'info',
  recordId?: string,
  recordRef?: string,
): ActivityEvent {
  const roleDef = ROLE_DEFINITIONS[state.activeRole];
  return {
    id: generateId('act'),
    timestamp: nowISO(),
    actorRole: state.activeRole,
    actorName: roleDef.defaultActorName,
    module,
    action,
    recordId,
    recordRef,
    summary,
    severity,
  };
}

interface ColdVaultStore extends ColdVaultData {
  // Global UI / session
  setActiveRole: (role: UserRole) => void;
  setActiveFacilityId: (facilityId: string | 'all') => void;
  toggleTheme: () => void;
  updateSettings: (patch: Partial<BusinessSettings>) => ActionResult;

  // Clients
  addClient: (input: Omit<Client, 'id' | 'refCode' | 'createdAt' | 'updatedAt'>) => ActionResult<Client>;
  updateClient: (id: string, patch: Partial<Client>) => ActionResult;

  // Agreements
  addAgreement: (
    input: Omit<StorageAgreement, 'id' | 'refCode' | 'revision' | 'createdAt' | 'updatedAt'>,
  ) => ActionResult<StorageAgreement>;
  updateAgreement: (id: string, patch: Partial<StorageAgreement>) => ActionResult;
  approveAgreement: (id: string) => ActionResult;
  archiveAgreement: (id: string) => ActionResult;
  restoreAgreement: (id: string) => ActionResult;
  duplicateAgreement: (id: string) => ActionResult<StorageAgreement>;

  // Chambers
  addChamber: (input: Omit<Chamber, 'id' | 'refCode' | 'createdAt' | 'updatedAt'>) => ActionResult<Chamber>;
  updateChamber: (id: string, patch: Partial<Chamber>) => ActionResult;
  toggleChamberMaintenance: (id: string, hold: boolean, reason?: string, until?: string) => ActionResult;

  // Inbound Lots
  addLot: (
    input: Omit<
      InboundLot,
      'id' | 'refCode' | 'remainingQty' | 'allocations' | 'status' | 'createdAt' | 'updatedAt'
    > & { customAllocations?: { chamberId: string; bin: string; qty: number }[] },
  ) => ActionResult<InboundLot>;
  updateLot: (id: string, patch: Partial<InboundLot>) => ActionResult;
  toggleLotQuarantine: (id: string, quarantine: boolean, reason?: string) => ActionResult;
  archiveLot: (id: string) => ActionResult;

  // Condition Logs
  addConditionLog: (input: {
    chamberId: string;
    recordedAt: string;
    temperatureC: number;
    humidityPct: number;
    note: string;
    recordedById?: string;
  }) => ActionResult<ConditionLog>;
  reviewConditionLog: (
    id: string,
    reviewStatus: ConditionReviewStatus,
    reviewNote: string,
  ) => ActionResult;

  // Releases & Transfers
  addRelease: (input: {
    lotId: string;
    requestedQty: number;
    releaseDate: string;
    destinationLabel: ReleaseTransfer['destinationLabel'];
    destinationNote: string;
    transferChamberId?: string;
    transferBin?: string;
    authorisedStaffId: string;
    vehicleDemoRef?: string;
    sourceBin?: string;
    autoApprove?: boolean;
  }) => ActionResult<ReleaseTransfer>;
  approveRelease: (id: string) => ActionResult;
  completeRelease: (id: string, releasedQtyOverride?: number) => ActionResult;
  cancelRelease: (id: string, reason: string) => ActionResult;
  reverseRelease: (id: string, reason: string) => ActionResult;
  markReleaseSlipPrinted: (id: string) => void;

  // Storage Charges & Ledger
  addCharge: (input: {
    lotId: string;
    releaseId?: string;
    startDate: string;
    endDate: string;
    quantityBasis: number;
    extraCharges: Omit<ExtraChargeItem, 'id'>[];
    notes?: string;
  }) => ActionResult<StorageCharge>;
  postCharge: (id: string) => ActionResult;
  recordPayment: (
    chargeId: string,
    payment: Omit<PaymentEntry, 'id' | 'refCode' | 'recordedById'>,
  ) => ActionResult;
  voidCharge: (id: string, reason: string) => ActionResult;
  reverseCharge: (id: string, reason: string) => ActionResult;

  // Backup / Restore / Reset
  getSnapshot: () => ColdVaultData;
  restoreBackup: (raw: unknown) => ActionResult;
  resetDemoData: () => void;
}

const initial = loadInitialData();
applyThemeClass(initial.settings.theme);

function commit(
  get: () => ColdVaultStore,
  set: (partial: Partial<ColdVaultData>) => void,
  patch: Partial<ColdVaultData>,
  activity?: ActivityEvent,
) {
  const current = get();
  const nextActivities = activity
    ? [activity, ...current.activities].slice(0, 250)
    : current.activities;
  const next: ColdVaultData = {
    schemaVersion: SCHEMA_VERSION,
    activeRole: current.activeRole,
    activeFacilityId: current.activeFacilityId,
    facilities: current.facilities,
    staff: current.staff,
    clients: current.clients,
    agreements: current.agreements,
    chambers: current.chambers,
    lots: current.lots,
    conditionLogs: current.conditionLogs,
    releases: current.releases,
    charges: current.charges,
    settings: current.settings,
    ...patch,
    activities: nextActivities,
    lastUpdatedAt: nowISO(),
  };
  persistData(next);
  set(next);
}

export const useColdVaultStore = create<ColdVaultStore>((set, get) => ({
  ...initial,

  setActiveRole: (role) => {
    const s = get();
    const roleDef = ROLE_DEFINITIONS[role];
    commit(
      get,
      set,
      { activeRole: role },
      makeActivity(
        { ...s, activeRole: role },
        'settings',
        'Role switched',
        `Switched simulated demo session to ${roleDef.label} (${roleDef.defaultActorName})`,
        'info',
      ),
    );
  },

  setActiveFacilityId: (facilityId) => {
    commit(get, set, { activeFacilityId: facilityId });
  },

  toggleTheme: () => {
    const s = get();
    const nextTheme = s.settings.theme === 'dark' ? 'light' : 'dark';
    applyThemeClass(nextTheme);
    commit(get, set, {
      settings: { ...s.settings, theme: nextTheme },
    });
  },

  updateSettings: (patch) => {
    const s = get();
    const nextSettings = { ...s.settings, ...patch };
    if (patch.theme) applyThemeClass(patch.theme);
    commit(
      get,
      set,
      { settings: nextSettings },
      makeActivity(s, 'settings', 'Updated settings', 'Saved business profile & operational preferences', 'info'),
    );
    return { ok: true };
  },

  // --- Clients ---
  addClient: (input) => {
    const s = get();
    const aliasTrim = input.alias.trim();
    if (!aliasTrim) return { ok: false, error: 'Client alias is required.' };
    if (s.clients.some((c) => c.alias.toLowerCase() === aliasTrim.toLowerCase() && c.status !== 'archived')) {
      return { ok: false, error: 'An active client with this alias already exists.' };
    }
    const now = nowISO();
    const client: Client = {
      ...input,
      alias: aliasTrim,
      id: generateId('cli'),
      refCode: nextRefCode(s.settings.numbering.clientPrefix, s.clients.map((c) => c.refCode)),
      createdAt: now,
      updatedAt: now,
    };
    commit(
      get,
      set,
      { clients: [client, ...s.clients] },
      makeActivity(s, 'clients', 'Added client', `Registered client ${client.alias} (${client.refCode})`, 'success', client.id, client.refCode),
    );
    return { ok: true, data: client };
  },

  updateClient: (id, patch) => {
    const s = get();
    const target = s.clients.find((c) => c.id === id);
    if (!target) return { ok: false, error: 'Client not found.' };
    const updated = { ...target, ...patch, updatedAt: nowISO() };
    commit(
      get,
      set,
      { clients: s.clients.map((c) => (c.id === id ? updated : c)) },
      makeActivity(s, 'clients', 'Updated client', `Updated client ${updated.alias}`, 'info', id, updated.refCode),
    );
    return { ok: true };
  },

  // --- Agreements ---
  addAgreement: (input) => {
    const s = get();
    if (!s.clients.some((c) => c.id === input.clientId)) {
      return { ok: false, error: 'Please select a valid client.' };
    }
    if (input.startDate > input.endDate) {
      return { ok: false, error: 'Agreement end date must be on or after start date.' };
    }
    if (input.rateAmount < 0 || input.minimumCharge < 0) {
      return { ok: false, error: 'Rates and minimum charge must be non-negative.' };
    }
    const now = nowISO();
    const agr: StorageAgreement = {
      ...input,
      id: generateId('agr'),
      refCode: nextRefCode(s.settings.numbering.agreementPrefix, s.agreements.map((a) => a.refCode)),
      revision: 1,
      createdAt: now,
      updatedAt: now,
    };
    const client = s.clients.find((c) => c.id === agr.clientId);
    commit(
      get,
      set,
      { agreements: [agr, ...s.agreements] },
      makeActivity(
        s,
        'agreements',
        'Created agreement',
        `Created ${agr.refCode} for ${client?.alias ?? 'client'} (${agr.commodityCategory})`,
        'success',
        agr.id,
        agr.refCode,
      ),
    );
    return { ok: true, data: agr };
  },

  updateAgreement: (id, patch) => {
    const s = get();
    const target = s.agreements.find((a) => a.id === id);
    if (!target) return { ok: false, error: 'Agreement not found.' };
    const start = patch.startDate ?? target.startDate;
    const end = patch.endDate ?? target.endDate;
    if (start > end) return { ok: false, error: 'End date cannot precede start date.' };
    const updated: StorageAgreement = {
      ...target,
      ...patch,
      revision: target.revision + 1,
      updatedAt: nowISO(),
    };
    commit(
      get,
      set,
      { agreements: s.agreements.map((a) => (a.id === id ? updated : a)) },
      makeActivity(s, 'agreements', 'Updated agreement', `Updated ${updated.refCode} (Rev ${updated.revision})`, 'info', id, updated.refCode),
    );
    return { ok: true };
  },

  approveAgreement: (id) => {
    const s = get();
    const target = s.agreements.find((a) => a.id === id);
    if (!target) return { ok: false, error: 'Agreement not found.' };
    const approver = s.staff.find((st) => st.role === s.activeRole)?.id ?? s.staff[0]?.id;
    const updated: StorageAgreement = {
      ...target,
      status: 'active',
      approvedById: approver,
      approvedAt: nowISO(),
      updatedAt: nowISO(),
    };
    commit(
      get,
      set,
      { agreements: s.agreements.map((a) => (a.id === id ? updated : a)) },
      makeActivity(s, 'agreements', 'Approved agreement', `${updated.refCode} activated for lot intake`, 'success', id, updated.refCode),
    );
    return { ok: true };
  },

  archiveAgreement: (id) => {
    const s = get();
    const target = s.agreements.find((a) => a.id === id);
    if (!target) return { ok: false, error: 'Agreement not found.' };
    const updated: StorageAgreement = { ...target, status: 'archived', updatedAt: nowISO() };
    commit(
      get,
      set,
      { agreements: s.agreements.map((a) => (a.id === id ? updated : a)) },
      makeActivity(s, 'agreements', 'Archived agreement', `${updated.refCode} moved to archive`, 'warning', id, updated.refCode),
    );
    return { ok: true };
  },

  restoreAgreement: (id) => {
    const s = get();
    const target = s.agreements.find((a) => a.id === id);
    if (!target) return { ok: false, error: 'Agreement not found.' };
    const updated: StorageAgreement = { ...target, status: 'draft', updatedAt: nowISO() };
    commit(
      get,
      set,
      { agreements: s.agreements.map((a) => (a.id === id ? updated : a)) },
      makeActivity(s, 'agreements', 'Restored agreement', `${updated.refCode} restored as Draft`, 'info', id, updated.refCode),
    );
    return { ok: true };
  },

  duplicateAgreement: (id) => {
    const s = get();
    const target = s.agreements.find((a) => a.id === id);
    if (!target) return { ok: false, error: 'Agreement not found.' };
    const now = nowISO();
    const copy: StorageAgreement = {
      ...target,
      id: generateId('agr'),
      refCode: nextRefCode(s.settings.numbering.agreementPrefix, s.agreements.map((a) => a.refCode)),
      status: 'draft',
      revision: 1,
      approvedById: undefined,
      approvedAt: undefined,
      createdAt: now,
      updatedAt: now,
    };
    commit(
      get,
      set,
      { agreements: [copy, ...s.agreements] },
      makeActivity(s, 'agreements', 'Duplicated agreement', `Duplicated ${target.refCode} → ${copy.refCode}`, 'info', copy.id, copy.refCode),
    );
    return { ok: true, data: copy };
  },

  // --- Chambers ---
  addChamber: (input) => {
    const s = get();
    const code = input.chamberCode.trim().toUpperCase();
    if (!code) return { ok: false, error: 'Chamber code is required.' };
    if (s.chambers.some((c) => c.chamberCode.toUpperCase() === code && c.facilityId === input.facilityId)) {
      return { ok: false, error: `Chamber ${code} already exists in this facility.` };
    }
    if (input.capacityMax <= 0) return { ok: false, error: 'Capacity must be greater than zero.' };
    if (input.allowedTempMinC > input.allowedTempMaxC) {
      return { ok: false, error: 'Configured min temperature cannot exceed max temperature.' };
    }
    const now = nowISO();
    const chamber: Chamber = {
      ...input,
      chamberCode: code,
      id: generateId('chb'),
      refCode: nextRefCode(s.settings.numbering.chamberPrefix, s.chambers.map((c) => c.refCode)),
      createdAt: now,
      updatedAt: now,
    };
    commit(
      get,
      set,
      { chambers: [...s.chambers, chamber] },
      makeActivity(s, 'chambers', 'Added chamber', `Configured ${chamber.chamberCode} (${chamber.capacityMax} ${chamber.capacityUnit})`, 'success', chamber.id, chamber.refCode),
    );
    return { ok: true, data: chamber };
  },

  updateChamber: (id, patch) => {
    const s = get();
    const target = s.chambers.find((c) => c.id === id);
    if (!target) return { ok: false, error: 'Chamber not found.' };
    const occupied = getChamberOccupiedQty(id, s.lots);
    const nextCap = patch.capacityMax ?? target.capacityMax;
    if (nextCap < occupied) {
      return {
        ok: false,
        error: `Cannot reduce capacity below currently occupied stock (${occupied} ${target.capacityUnit}).`,
      };
    }
    const updated: Chamber = { ...target, ...patch, updatedAt: nowISO() };
    commit(
      get,
      set,
      { chambers: s.chambers.map((c) => (c.id === id ? updated : c)) },
      makeActivity(s, 'chambers', 'Updated chamber', `Updated ${updated.chamberCode} configuration`, 'info', id, updated.refCode),
    );
    return { ok: true };
  },

  toggleChamberMaintenance: (id, hold, reason, until) => {
    const s = get();
    const target = s.chambers.find((c) => c.id === id);
    if (!target) return { ok: false, error: 'Chamber not found.' };
    const updated: Chamber = {
      ...target,
      maintenanceHold: hold,
      maintenanceReason: hold ? reason || 'Scheduled maintenance hold' : undefined,
      maintenanceUntil: hold ? until : undefined,
      updatedAt: nowISO(),
    };
    commit(
      get,
      set,
      { chambers: s.chambers.map((c) => (c.id === id ? updated : c)) },
      makeActivity(
        s,
        'chambers',
        hold ? 'Maintenance hold set' : 'Maintenance hold cleared',
        `${updated.chamberCode}: ${hold ? updated.maintenanceReason : 'Returned to active capacity'}`,
        hold ? 'warning' : 'success',
        id,
        updated.refCode,
      ),
    );
    return { ok: true };
  },

  // --- Inbound Lots ---
  addLot: (input) => {
    const s = get();
    const lotNo = input.lotNumber.trim().toUpperCase();
    if (!lotNo) return { ok: false, error: 'Lot number is required.' };
    if (s.lots.some((l) => l.lotNumber.toUpperCase() === lotNo && l.status !== 'archived')) {
      return { ok: false, error: `Lot number ${lotNo} already exists.` };
    }
    if (input.initialQty <= 0) return { ok: false, error: 'Quantity must be greater than zero.' };

    const agreement = s.agreements.find((a) => a.id === input.agreementId);
    if (!agreement) return { ok: false, error: 'Select a valid storage agreement.' };
    if (agreement.status !== 'active') {
      return { ok: false, error: `Agreement ${agreement.refCode} must be Active before receiving lots.` };
    }

    const splitsInput =
      input.customAllocations && input.customAllocations.length > 0
        ? input.customAllocations
        : [{ chamberId: input.chamberId, bin: input.bin, qty: input.initialQty }];

    const splitSum = roundCurrency(splitsInput.reduce((sum, x) => sum + x.qty, 0));
    if (Math.abs(splitSum - input.initialQty) > 0.01) {
      return { ok: false, error: `Allocated split total (${splitSum}) must equal initial quantity (${input.initialQty}).` };
    }

    // Validate capacity & maintenance hold per chamber
    for (const sp of splitsInput) {
      const ch = s.chambers.find((c) => c.id === sp.chamberId);
      if (!ch) return { ok: false, error: 'Invalid chamber selected.' };
      if (ch.maintenanceHold) {
        return { ok: false, error: `${ch.chamberCode} is on maintenance hold and cannot accept new stock.` };
      }
      if (ch.capacityUnit !== input.unit) {
        return {
          ok: false,
          error: `Unit mismatch: ${ch.chamberCode} tracks ${ch.capacityUnit}, but lot uses ${input.unit}.`,
        };
      }
      const occupied = getChamberOccupiedQty(ch.id, s.lots);
      if (occupied + sp.qty > ch.capacityMax) {
        return {
          ok: false,
          error: `Insufficient capacity in ${ch.chamberCode}. Available: ${roundCurrency(ch.capacityMax - occupied)} ${ch.capacityUnit}.`,
        };
      }
    }

    const now = nowISO();
    const allocations: LotAllocationSplit[] = splitsInput.map((sp) => ({
      id: generateId('alc'),
      chamberId: sp.chamberId,
      bin: sp.bin,
      qty: sp.qty,
      releasedQty: 0,
    }));

    const lot: InboundLot = {
      id: generateId('lot'),
      refCode: nextRefCode(s.settings.numbering.lotPrefix, s.lots.map((l) => l.refCode)),
      lotNumber: lotNo,
      clientId: input.clientId,
      agreementId: input.agreementId,
      commodity: input.commodity,
      commodityCategory: input.commodityCategory,
      receivedDate: input.receivedDate,
      initialQty: input.initialQty,
      remainingQty: input.initialQty,
      damagedQty: input.damagedQty ?? 0,
      unit: input.unit,
      chamberId: allocations[0].chamberId,
      bin: allocations[0].bin,
      allocations,
      plannedReleaseDate: input.plannedReleaseDate,
      conditionNote: input.conditionNote,
      quarantineFlag: input.quarantineFlag,
      quarantineReason: input.quarantineReason,
      status: input.quarantineFlag ? 'quarantined' : 'allocated',
      receivedById: input.receivedById ?? s.staff.find((st) => st.role === s.activeRole)?.id,
      createdAt: now,
      updatedAt: now,
    };

    const primaryCh = s.chambers.find((c) => c.id === lot.chamberId);
    commit(
      get,
      set,
      { lots: [lot, ...s.lots] },
      makeActivity(
        s,
        'lots',
        'Received lot',
        `Received ${lot.refCode} (${lot.initialQty} ${lot.unit}) into ${primaryCh?.chamberCode ?? 'chamber'} / ${lot.bin}`,
        lot.quarantineFlag ? 'warning' : 'success',
        lot.id,
        lot.refCode,
      ),
    );
    return { ok: true, data: lot };
  },

  updateLot: (id, patch) => {
    const s = get();
    const target = s.lots.find((l) => l.id === id);
    if (!target) return { ok: false, error: 'Lot not found.' };
    const updated: InboundLot = { ...target, ...patch, updatedAt: nowISO() };
    commit(
      get,
      set,
      { lots: s.lots.map((l) => (l.id === id ? updated : l)) },
      makeActivity(s, 'lots', 'Updated lot', `Updated ${updated.refCode}`, 'info', id, updated.refCode),
    );
    return { ok: true };
  },

  toggleLotQuarantine: (id, quarantine, reason) => {
    const s = get();
    const target = s.lots.find((l) => l.id === id);
    if (!target) return { ok: false, error: 'Lot not found.' };
    if (target.status === 'released') {
      return { ok: false, error: 'Released lots cannot be quarantined.' };
    }
    const nextStatus: InboundLot['status'] = quarantine
      ? 'quarantined'
      : target.remainingQty < target.initialQty
      ? 'partial_release'
      : 'allocated';
    const updated: InboundLot = {
      ...target,
      quarantineFlag: quarantine,
      quarantineReason: quarantine ? reason || 'Manual quarantine hold' : undefined,
      status: nextStatus,
      updatedAt: nowISO(),
    };
    commit(
      get,
      set,
      { lots: s.lots.map((l) => (l.id === id ? updated : l)) },
      makeActivity(
        s,
        'lots',
        quarantine ? 'Quarantined lot' : 'Cleared quarantine',
        `${updated.refCode}: ${quarantine ? updated.quarantineReason : 'Returned to active allocation'}`,
        quarantine ? 'warning' : 'success',
        id,
        updated.refCode,
      ),
    );
    return { ok: true };
  },

  archiveLot: (id) => {
    const s = get();
    const target = s.lots.find((l) => l.id === id);
    if (!target) return { ok: false, error: 'Lot not found.' };
    if (target.remainingQty > 0) {
      return { ok: false, error: 'Only fully released lots (0 remaining qty) can be archived.' };
    }
    commit(
      get,
      set,
      { lots: s.lots.map((l) => (l.id === id ? { ...l, status: 'archived', updatedAt: nowISO() } : l)) },
      makeActivity(s, 'lots', 'Archived lot', `Archived ${target.refCode}`, 'info', id, target.refCode),
    );
    return { ok: true };
  },

  // --- Condition Logs ---
  addConditionLog: (input) => {
    const s = get();
    const ch = s.chambers.find((c) => c.id === input.chamberId);
    if (!ch) return { ok: false, error: 'Select a valid chamber.' };
    if (!Number.isFinite(input.temperatureC)) return { ok: false, error: 'Enter a valid temperature reading.' };
    if (!Number.isFinite(input.humidityPct) || input.humidityPct < 0 || input.humidityPct > 100) {
      return { ok: false, error: 'Humidity must be between 0% and 100%.' };
    }

    const reasons: string[] = [];
    if (input.temperatureC < ch.allowedTempMinC) {
      reasons.push(`Temperature ${input.temperatureC}°C below min ${ch.allowedTempMinC}°C`);
    } else if (input.temperatureC > ch.allowedTempMaxC) {
      reasons.push(`Temperature ${input.temperatureC}°C above max ${ch.allowedTempMaxC}°C`);
    }
    if (input.humidityPct < ch.allowedHumidityMinPct) {
      reasons.push(`Humidity ${input.humidityPct}% below min ${ch.allowedHumidityMinPct}%`);
    } else if (input.humidityPct > ch.allowedHumidityMaxPct) {
      reasons.push(`Humidity ${input.humidityPct}% above max ${ch.allowedHumidityMaxPct}%`);
    }
    const isException = s.settings.autoFlagConditionExceptions && reasons.length > 0;
    const now = nowISO();
    const log: ConditionLog = {
      id: generateId('log'),
      refCode: nextRefCode(s.settings.numbering.conditionPrefix, s.conditionLogs.map((l) => l.refCode)),
      chamberId: ch.id,
      recordedAt: input.recordedAt || now,
      temperatureC: input.temperatureC,
      humidityPct: input.humidityPct,
      configuredTempMinC: ch.allowedTempMinC,
      configuredTempMaxC: ch.allowedTempMaxC,
      configuredHumidityMinPct: ch.allowedHumidityMinPct,
      configuredHumidityMaxPct: ch.allowedHumidityMaxPct,
      exceptionFlag: isException,
      exceptionReason: reasons.length > 0 ? reasons.join('; ') : undefined,
      note: input.note,
      recordedById: input.recordedById ?? s.staff.find((st) => st.role === s.activeRole)?.id ?? s.staff[0].id,
      reviewStatus: isException ? 'pending_review' : 'ok',
      createdAt: now,
      updatedAt: now,
    };

    commit(
      get,
      set,
      { conditionLogs: [log, ...s.conditionLogs] },
      makeActivity(
        s,
        'conditions',
        isException ? 'Exception flagged' : 'Logged reading',
        `${ch.chamberCode}: ${log.temperatureC}°C / ${log.humidityPct}% RH${isException ? ' (out of configured range)' : ''}`,
        isException ? 'danger' : 'info',
        log.id,
        log.refCode,
      ),
    );
    return { ok: true, data: log };
  },

  reviewConditionLog: (id, reviewStatus, reviewNote) => {
    const s = get();
    const target = s.conditionLogs.find((l) => l.id === id);
    if (!target) return { ok: false, error: 'Condition log not found.' };
    const reviewerId = s.staff.find((st) => st.role === s.activeRole)?.id ?? s.staff[0].id;
    const updated: ConditionLog = {
      ...target,
      reviewStatus,
      reviewNote,
      reviewerId,
      reviewedAt: nowISO(),
      updatedAt: nowISO(),
    };
    commit(
      get,
      set,
      { conditionLogs: s.conditionLogs.map((l) => (l.id === id ? updated : l)) },
      makeActivity(
        s,
        'conditions',
        'Reviewed exception',
        `${updated.refCode} marked ${reviewStatus.replace('_', ' ')}`,
        reviewStatus === 'resolved' ? 'success' : 'warning',
        id,
        updated.refCode,
      ),
    );
    return { ok: true };
  },

  // --- Releases & Transfers ---
  addRelease: (input) => {
    const s = get();
    const lot = s.lots.find((l) => l.id === input.lotId);
    if (!lot) return { ok: false, error: 'Select a valid inbound lot.' };
    if (lot.quarantineFlag || lot.status === 'quarantined') {
      return { ok: false, error: `${lot.refCode} is quarantined. Clear quarantine before requesting release.` };
    }
    if (lot.remainingQty <= 0) {
      return { ok: false, error: `${lot.refCode} has no remaining balance to release.` };
    }
    if (input.requestedQty <= 0 || input.requestedQty > lot.remainingQty) {
      return {
        ok: false,
        error: `Requested qty must be between 0.01 and ${lot.remainingQty} ${lot.unit}.`,
      };
    }

    if (input.destinationLabel === 'Cold Transfer' && input.transferChamberId) {
      const destCh = s.chambers.find((c) => c.id === input.transferChamberId);
      if (!destCh) return { ok: false, error: 'Invalid destination chamber.' };
      if (destCh.maintenanceHold) return { ok: false, error: `${destCh.chamberCode} is on maintenance hold.` };
      if (destCh.capacityUnit !== lot.unit) {
        return { ok: false, error: `Unit mismatch: ${destCh.chamberCode} tracks ${destCh.capacityUnit}.` };
      }
      const occ = getChamberOccupiedQty(destCh.id, s.lots);
      if (occ + input.requestedQty > destCh.capacityMax) {
        return { ok: false, error: `Destination ${destCh.chamberCode} lacks capacity for ${input.requestedQty} ${lot.unit}.` };
      }
    }

    const now = nowISO();
    const status = s.settings.requireReleaseApproval && !input.autoApprove ? 'pending_approval' : 'approved';
    const rel: ReleaseTransfer = {
      id: generateId('rel'),
      refCode: nextRefCode(s.settings.numbering.releasePrefix, s.releases.map((r) => r.refCode)),
      lotId: lot.id,
      clientId: lot.clientId,
      sourceChamberId: lot.chamberId,
      sourceBin: input.sourceBin || lot.bin,
      requestedQty: input.requestedQty,
      releasedQty: 0,
      unit: lot.unit,
      releaseDate: input.releaseDate || todayISO(),
      destinationLabel: input.destinationLabel,
      destinationNote: input.destinationNote,
      transferChamberId: input.transferChamberId,
      transferBin: input.transferBin,
      authorisedStaffId: input.authorisedStaffId,
      status,
      vehicleDemoRef: input.vehicleDemoRef,
      createdAt: now,
      updatedAt: now,
    };

    commit(
      get,
      set,
      { releases: [rel, ...s.releases] },
      makeActivity(
        s,
        'releases',
        'Created release',
        `${rel.refCode} requested ${rel.requestedQty} ${rel.unit} from ${lot.refCode} (${rel.destinationLabel})`,
        'info',
        rel.id,
        rel.refCode,
      ),
    );
    return { ok: true, data: rel };
  },

  approveRelease: (id) => {
    const s = get();
    const rel = s.releases.find((r) => r.id === id);
    if (!rel) return { ok: false, error: 'Release record not found.' };
    if (rel.status !== 'draft' && rel.status !== 'pending_approval') {
      return { ok: false, error: 'Only draft or pending requests can be approved.' };
    }
    const updated: ReleaseTransfer = { ...rel, status: 'approved', updatedAt: nowISO() };
    commit(
      get,
      set,
      { releases: s.releases.map((r) => (r.id === id ? updated : r)) },
      makeActivity(s, 'releases', 'Approved release', `${rel.refCode} approved for dock dispatch`, 'success', id, rel.refCode),
    );
    return { ok: true };
  },

  completeRelease: (id, releasedQtyOverride) => {
    const s = get();
    const rel = s.releases.find((r) => r.id === id);
    if (!rel) return { ok: false, error: 'Release record not found.' };
    if (rel.status !== 'approved') {
      return { ok: false, error: 'Release must be Approved before completing dispatch.' };
    }
    const lot = s.lots.find((l) => l.id === rel.lotId);
    if (!lot) return { ok: false, error: 'Linked lot not found.' };
    if (lot.quarantineFlag) {
      return { ok: false, error: 'Cannot complete release while linked lot is quarantined.' };
    }

    const qtyToRelease = releasedQtyOverride ?? rel.requestedQty;
    if (qtyToRelease <= 0 || qtyToRelease > lot.remainingQty) {
      return { ok: false, error: `Released quantity exceeds remaining lot balance (${lot.remainingQty} ${lot.unit}).` };
    }

    // Reconcile lot allocations atomically
    let rem = qtyToRelease;
    const nextAllocations = lot.allocations.map((alc) => {
      if (rem <= 0) return alc;
      const avail = Math.max(0, alc.qty - alc.releasedQty);
      if (avail <= 0) return alc;
      const take = Math.min(avail, rem);
      rem = roundCurrency(rem - take);
      return { ...alc, releasedQty: roundCurrency(alc.releasedQty + take) };
    });

    // If internal Cold Transfer, add allocation to target chamber
    let finalChamberId = lot.chamberId;
    let finalBin = lot.bin;
    let nextRemaining = roundCurrency(Math.max(0, lot.remainingQty - qtyToRelease));
    let nextStatus: InboundLot['status'] = nextRemaining <= 0 ? 'released' : 'partial_release';

    if (rel.destinationLabel === 'Cold Transfer' && rel.transferChamberId) {
      nextAllocations.push({
        id: generateId('alc'),
        chamberId: rel.transferChamberId,
        bin: rel.transferBin || 'T1',
        qty: qtyToRelease,
        releasedQty: 0,
      });
      // Internal transfer keeps total lot balance inside cold storage
      nextRemaining = lot.remainingQty;
      nextStatus = 'allocated';
      finalChamberId = rel.transferChamberId;
      finalBin = rel.transferBin || lot.bin;
    }

    const updatedLot: InboundLot = {
      ...lot,
      allocations: nextAllocations,
      remainingQty: nextRemaining,
      chamberId: finalChamberId,
      bin: finalBin,
      status: nextStatus,
      updatedAt: nowISO(),
    };

    const updatedRel: ReleaseTransfer = {
      ...rel,
      releasedQty: qtyToRelease,
      status: 'completed',
      completedAt: nowISO(),
      updatedAt: nowISO(),
    };

    // Auto-create a draft Storage Charge record if outbound release & no charge linked yet
    let nextCharges = s.charges;
    let chargeMsg = '';
    if (rel.destinationLabel !== 'Cold Transfer') {
      const agr = s.agreements.find((a) => a.id === lot.agreementId);
      if (agr) {
        const billDays = Math.max(
          s.settings.defaultMinBillableDays,
          daysBetweenInclusive(lot.receivedDate, rel.releaseDate),
        );
        const baseCharge = calculateBaseStorageCharge(
          agr.rateAmount,
          agr.unitBasis,
          qtyToRelease,
          billDays,
          agr.minimumCharge,
        );
        const handlingAmt = roundCurrency(qtyToRelease * agr.handlingFeePerUnit);
        const extraCharges: ExtraChargeItem[] =
          handlingAmt > 0
            ? [
                {
                  id: generateId('exc'),
                  label: `Handling Fee (${qtyToRelease} ${lot.unit} × ₹${agr.handlingFeePerUnit})`,
                  amount: handlingAmt,
                },
              ]
            : [];
        const total = roundCurrency(baseCharge + handlingAmt);
        const newCharge: StorageCharge = {
          id: generateId('chg'),
          refCode: nextRefCode(s.settings.numbering.chargePrefix, s.charges.map((c) => c.refCode)),
          invoiceRef: nextRefCode(s.settings.numbering.invoicePrefix, s.charges.map((c) => c.invoiceRef)),
          lotId: lot.id,
          clientId: lot.clientId,
          agreementId: agr.id,
          releaseId: rel.id,
          startDate: lot.receivedDate,
          endDate: rel.releaseDate,
          billableDays: billDays,
          rateSnapshot: agr.rateAmount,
          unitBasisSnapshot: agr.unitBasis,
          minimumChargeSnapshot: agr.minimumCharge,
          quantityBasis: qtyToRelease,
          unitLabel: lot.unit,
          baseCharge,
          extraCharges,
          extraChargeTotal: handlingAmt,
          totalAmount: total,
          paidAmount: 0,
          outstandingAmount: total,
          payments: [],
          status: 'draft',
          notes: `Auto-generated draft charge from ${rel.refCode}. Review and post.`,
          createdAt: nowISO(),
          updatedAt: nowISO(),
        };
        nextCharges = [newCharge, ...s.charges];
        chargeMsg = ` Draft charge ${newCharge.invoiceRef} created.`;
      }
    }

    commit(
      get,
      set,
      {
        lots: s.lots.map((l) => (l.id === lot.id ? updatedLot : l)),
        releases: s.releases.map((r) => (r.id === rel.id ? updatedRel : r)),
        charges: nextCharges,
      },
      makeActivity(
        s,
        'releases',
        'Completed release',
        `${rel.refCode} released ${qtyToRelease} ${rel.unit} from ${lot.refCode}. Remaining: ${nextRemaining} ${lot.unit}.${chargeMsg}`,
        'success',
        rel.id,
        rel.refCode,
      ),
    );
    return { ok: true };
  },

  cancelRelease: (id, reason) => {
    const s = get();
    const rel = s.releases.find((r) => r.id === id);
    if (!rel) return { ok: false, error: 'Release not found.' };
    if (rel.status === 'completed' || rel.status === 'reversed') {
      return { ok: false, error: 'Completed releases must be reversed, not cancelled.' };
    }
    const updated: ReleaseTransfer = {
      ...rel,
      status: 'cancelled',
      reversalReason: reason || 'Cancelled by operator',
      updatedAt: nowISO(),
    };
    commit(
      get,
      set,
      { releases: s.releases.map((r) => (r.id === id ? updated : r)) },
      makeActivity(s, 'releases', 'Cancelled release', `${rel.refCode} cancelled: ${updated.reversalReason}`, 'warning', id, rel.refCode),
    );
    return { ok: true };
  },

  reverseRelease: (id, reason) => {
    const s = get();
    const rel = s.releases.find((r) => r.id === id);
    if (!rel) return { ok: false, error: 'Release not found.' };
    if (rel.status !== 'completed') {
      return { ok: false, error: 'Only completed releases can be reversed.' };
    }
    const lot = s.lots.find((l) => l.id === rel.lotId);
    if (!lot) return { ok: false, error: 'Linked lot not found.' };

    // Restore released qty to lot balance
    let restore = rel.releasedQty;
    const nextAllocations = lot.allocations.map((alc) => {
      if (restore <= 0 || alc.releasedQty <= 0) return alc;
      const takeBack = Math.min(alc.releasedQty, restore);
      restore = roundCurrency(restore - takeBack);
      return { ...alc, releasedQty: roundCurrency(alc.releasedQty - takeBack) };
    });

    const restoredRemaining =
      rel.destinationLabel === 'Cold Transfer'
        ? lot.remainingQty
        : roundCurrency(Math.min(lot.initialQty, lot.remainingQty + rel.releasedQty));

    const updatedLot: InboundLot = {
      ...lot,
      allocations: nextAllocations,
      remainingQty: restoredRemaining,
      status: restoredRemaining >= lot.initialQty ? 'allocated' : 'partial_release',
      updatedAt: nowISO(),
    };

    const updatedRel: ReleaseTransfer = {
      ...rel,
      status: 'reversed',
      reversalReason: reason || 'Manual reversal',
      updatedAt: nowISO(),
    };

    commit(
      get,
      set,
      {
        lots: s.lots.map((l) => (l.id === lot.id ? updatedLot : l)),
        releases: s.releases.map((r) => (r.id === id ? updatedRel : r)),
      },
      makeActivity(
        s,
        'releases',
        'Reversed release',
        `${rel.refCode} reversed (${rel.releasedQty} ${rel.unit} restored to ${lot.refCode}): ${updatedRel.reversalReason}`,
        'danger',
        id,
        rel.refCode,
      ),
    );
    return { ok: true };
  },

  markReleaseSlipPrinted: (id) => {
    const s = get();
    commit(get, set, {
      releases: s.releases.map((r) => (r.id === id ? { ...r, slipPrintedAt: nowISO() } : r)),
    });
  },

  // --- Storage Charges & Ledger ---
  addCharge: (input) => {
    const s = get();
    const lot = s.lots.find((l) => l.id === input.lotId);
    if (!lot) return { ok: false, error: 'Select a valid lot.' };
    const agr = s.agreements.find((a) => a.id === lot.agreementId);
    if (!agr) return { ok: false, error: 'Linked agreement missing.' };
    if (input.startDate > input.endDate) return { ok: false, error: 'End date cannot precede start date.' };
    if (input.quantityBasis <= 0) return { ok: false, error: 'Quantity basis must be positive.' };

    const billableDays = daysBetweenInclusive(input.startDate, input.endDate);
    const baseCharge = calculateBaseStorageCharge(
      agr.rateAmount,
      agr.unitBasis,
      input.quantityBasis,
      billableDays,
      agr.minimumCharge,
    );
    const extraCharges: ExtraChargeItem[] = input.extraCharges.map((ex) => ({
      id: generateId('exc'),
      label: ex.label,
      amount: roundCurrency(ex.amount),
    }));
    const extraTotal = roundCurrency(extraCharges.reduce((sum, ex) => sum + ex.amount, 0));
    const total = roundCurrency(baseCharge + extraTotal);
    const now = nowISO();

    const charge: StorageCharge = {
      id: generateId('chg'),
      refCode: nextRefCode(s.settings.numbering.chargePrefix, s.charges.map((c) => c.refCode)),
      invoiceRef: nextRefCode(s.settings.numbering.invoicePrefix, s.charges.map((c) => c.invoiceRef)),
      lotId: lot.id,
      clientId: lot.clientId,
      agreementId: agr.id,
      releaseId: input.releaseId,
      startDate: input.startDate,
      endDate: input.endDate,
      billableDays,
      rateSnapshot: agr.rateAmount,
      unitBasisSnapshot: agr.unitBasis,
      minimumChargeSnapshot: agr.minimumCharge,
      quantityBasis: input.quantityBasis,
      unitLabel: lot.unit,
      baseCharge,
      extraCharges,
      extraChargeTotal: extraTotal,
      totalAmount: total,
      paidAmount: 0,
      outstandingAmount: total,
      payments: [],
      status: 'draft',
      notes: input.notes,
      createdAt: now,
      updatedAt: now,
    };

    commit(
      get,
      set,
      { charges: [charge, ...s.charges] },
      makeActivity(
        s,
        'billing',
        'Created charge',
        `Drafted ${charge.invoiceRef} for ${lot.refCode} (₹${total.toLocaleString('en-IN')})`,
        'success',
        charge.id,
        charge.invoiceRef,
      ),
    );
    return { ok: true, data: charge };
  },

  postCharge: (id) => {
    const s = get();
    const chg = s.charges.find((c) => c.id === id);
    if (!chg) return { ok: false, error: 'Charge record not found.' };
    if (chg.status !== 'draft') return { ok: false, error: 'Only draft charges can be posted.' };
    const updated: StorageCharge = {
      ...chg,
      status: 'posted',
      postedAt: nowISO(),
      updatedAt: nowISO(),
    };
    commit(
      get,
      set,
      { charges: s.charges.map((c) => (c.id === id ? updated : c)) },
      makeActivity(s, 'billing', 'Posted invoice', `${chg.invoiceRef} posted to rental ledger`, 'success', id, chg.invoiceRef),
    );
    return { ok: true };
  },

  recordPayment: (chargeId, payment) => {
    const s = get();
    const chg = s.charges.find((c) => c.id === chargeId);
    if (!chg) return { ok: false, error: 'Invoice not found.' };
    if (chg.status === 'draft') return { ok: false, error: 'Post the invoice before recording a payment.' };
    if (chg.status === 'voided' || chg.status === 'reversed') {
      return { ok: false, error: 'Cannot record payments against voided or reversed invoices.' };
    }
    if (payment.amount <= 0) return { ok: false, error: 'Payment amount must be positive.' };
    if (payment.amount > chg.outstandingAmount + 0.01) {
      return { ok: false, error: `Amount exceeds outstanding balance (₹${chg.outstandingAmount}).` };
    }

    const existingPayCodes = s.charges.flatMap((c) => c.payments.map((p) => p.refCode));
    const entry: PaymentEntry = {
      ...payment,
      id: generateId('pay'),
      refCode: nextRefCode('PAY', existingPayCodes),
      amount: roundCurrency(payment.amount),
      recordedById: s.staff.find((st) => st.role === s.activeRole)?.id ?? s.staff[0].id,
    };

    const nextPaid = roundCurrency(chg.paidAmount + entry.amount);
    const nextOutstanding = roundCurrency(Math.max(0, chg.totalAmount - nextPaid));
    const nextStatus: StorageCharge['status'] = nextOutstanding <= 0.01 ? 'paid' : 'partially_paid';

    const updated: StorageCharge = {
      ...chg,
      payments: [...chg.payments, entry],
      paidAmount: nextPaid,
      outstandingAmount: nextOutstanding,
      status: nextStatus,
      updatedAt: nowISO(),
    };

    commit(
      get,
      set,
      { charges: s.charges.map((c) => (c.id === chargeId ? updated : c)) },
      makeActivity(
        s,
        'billing',
        'Recorded payment',
        `${entry.refCode} (₹${entry.amount.toLocaleString('en-IN')}, ${entry.mode}) applied to ${chg.invoiceRef}`,
        'success',
        chargeId,
        chg.invoiceRef,
      ),
    );
    return { ok: true };
  },

  voidCharge: (id, reason) => {
    const s = get();
    const chg = s.charges.find((c) => c.id === id);
    if (!chg) return { ok: false, error: 'Charge not found.' };
    if (chg.paidAmount > 0) return { ok: false, error: 'Cannot void an invoice with recorded payments. Reverse instead.' };
    const updated: StorageCharge = {
      ...chg,
      status: 'voided',
      voidReason: reason || 'Voided by operator',
      updatedAt: nowISO(),
    };
    commit(
      get,
      set,
      { charges: s.charges.map((c) => (c.id === id ? updated : c)) },
      makeActivity(s, 'billing', 'Voided invoice', `${chg.invoiceRef} voided: ${updated.voidReason}`, 'warning', id, chg.invoiceRef),
    );
    return { ok: true };
  },

  reverseCharge: (id, reason) => {
    const s = get();
    const chg = s.charges.find((c) => c.id === id);
    if (!chg) return { ok: false, error: 'Charge not found.' };
    const updated: StorageCharge = {
      ...chg,
      status: 'reversed',
      outstandingAmount: 0,
      voidReason: reason || 'Reversed by accountant',
      updatedAt: nowISO(),
    };
    commit(
      get,
      set,
      { charges: s.charges.map((c) => (c.id === id ? updated : c)) },
      makeActivity(s, 'billing', 'Reversed invoice', `${chg.invoiceRef} reversed: ${updated.voidReason}`, 'danger', id, chg.invoiceRef),
    );
    return { ok: true };
  },

  // --- Backup / Restore / Reset ---
  getSnapshot: () => {
    const s = get();
    return {
      schemaVersion: s.schemaVersion,
      activeRole: s.activeRole,
      activeFacilityId: s.activeFacilityId,
      facilities: s.facilities,
      staff: s.staff,
      clients: s.clients,
      agreements: s.agreements,
      chambers: s.chambers,
      lots: s.lots,
      conditionLogs: s.conditionLogs,
      releases: s.releases,
      charges: s.charges,
      activities: s.activities,
      settings: s.settings,
      lastUpdatedAt: s.lastUpdatedAt,
    };
  },

  restoreBackup: (raw) => {
    if (!validateBackupShape(raw)) {
      return { ok: false, error: 'Invalid backup schema. Existing data was not modified.' };
    }
    // Basic integrity check on client references
    const clientIds = new Set(raw.clients.map((c) => c.id));
    for (const agr of raw.agreements) {
      if (!clientIds.has(agr.clientId)) {
        return { ok: false, error: `Integrity error: agreement ${agr.refCode} references missing client.` };
      }
    }
    applyThemeClass(raw.settings.theme);
    persistData(raw);
    set(raw);
    return { ok: true };
  },

  resetDemoData: () => {
    const fresh = createSeedData();
    applyThemeClass(fresh.settings.theme);
    persistData(fresh);
    set(fresh);
  },
}));

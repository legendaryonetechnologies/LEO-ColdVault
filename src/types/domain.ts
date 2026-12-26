export type UserRole =
  | 'facility_manager'
  | 'inbound_clerk'
  | 'chamber_supervisor'
  | 'monitoring_recorder'
  | 'accountant';

export type RateBasis = 'daily_per_mt' | 'monthly_per_mt' | 'daily_per_pallet' | 'monthly_per_pallet';

export type StorageTypeLabel =
  | 'Deep Freeze'
  | 'Chilled'
  | 'Controlled Atmosphere'
  | 'Blast Chill'
  | 'Dry Buffer';

export type CommodityCategory =
  | 'Dairy & Frozen Desserts'
  | 'Seafood & Marine'
  | 'Fruits & Horticulture'
  | 'Vegetables & Greens'
  | 'Poultry & Meat'
  | 'Pharmaceuticals (Demo)'
  | 'Beverages & Concentrates';

export type AgreementStatus = 'draft' | 'pending_review' | 'active' | 'expired' | 'archived';

export type ChamberAvailability = 'available' | 'near_capacity' | 'full' | 'maintenance_hold';

export type LotStatus =
  | 'received'
  | 'allocated'
  | 'held'
  | 'quarantined'
  | 'partial_release'
  | 'released'
  | 'archived';

export type ConditionReviewStatus = 'ok' | 'pending_review' | 'acknowledged' | 'resolved' | 'escalated';

export type ReleaseStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'completed'
  | 'cancelled'
  | 'reversed';

export type DestinationLabel =
  | 'Client Dispatch'
  | 'Retail Hub'
  | 'Cold Transfer'
  | 'Quality Inspection'
  | 'Return to Client';

export type ChargeStatus =
  | 'draft'
  | 'posted'
  | 'partially_paid'
  | 'paid'
  | 'voided'
  | 'reversed';

export type CapacityUnit = 'MT' | 'Pallets' | 'Crates';

export interface Facility {
  id: string;
  code: string;
  name: string;
  city: string;
  state: string;
  address: string;
  managerName: string;
  phone: string;
  active: boolean;
}

export interface StaffMember {
  id: string;
  name: string;
  role: UserRole;
  designation: string;
  facilityId: string;
  email: string;
  phone: string;
  active: boolean;
}

export interface Client {
  id: string;
  refCode: string;
  alias: string;
  legalName: string;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  gstDemo: string;
  creditTermsDays: number;
  notes: string;
  status: 'active' | 'on_hold' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export interface StorageAgreement {
  id: string;
  refCode: string;
  clientId: string;
  commodityCategory: CommodityCategory;
  preferredStorageType: StorageTypeLabel;
  lotTerms: string;
  unitBasis: RateBasis;
  unitLabel: CapacityUnit;
  rateAmount: number;
  minimumCharge: number;
  handlingFeePerUnit: number;
  startDate: string;
  endDate: string;
  paymentTerms: string;
  status: AgreementStatus;
  revision: number;
  approvedById?: string;
  approvedAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Chamber {
  id: string;
  refCode: string;
  facilityId: string;
  chamberCode: string;
  name: string;
  storageType: StorageTypeLabel;
  capacityMax: number;
  capacityUnit: CapacityUnit;
  bins: string[];
  allowedTempMinC: number;
  allowedTempMaxC: number;
  allowedHumidityMinPct: number;
  allowedHumidityMaxPct: number;
  availabilityOverride?: ChamberAvailability;
  maintenanceHold: boolean;
  maintenanceReason?: string;
  maintenanceUntil?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LotAllocationSplit {
  id: string;
  chamberId: string;
  bin: string;
  qty: number;
  releasedQty: number;
}

export interface InboundLot {
  id: string;
  refCode: string;
  lotNumber: string;
  clientId: string;
  agreementId: string;
  commodity: string;
  commodityCategory: CommodityCategory;
  receivedDate: string;
  initialQty: number;
  remainingQty: number;
  damagedQty: number;
  unit: CapacityUnit;
  chamberId: string;
  bin: string;
  allocations: LotAllocationSplit[];
  plannedReleaseDate: string;
  conditionNote: string;
  quarantineFlag: boolean;
  quarantineReason?: string;
  status: LotStatus;
  receivedById?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConditionLog {
  id: string;
  refCode: string;
  chamberId: string;
  recordedAt: string;
  temperatureC: number;
  humidityPct: number;
  configuredTempMinC: number;
  configuredTempMaxC: number;
  configuredHumidityMinPct: number;
  configuredHumidityMaxPct: number;
  exceptionFlag: boolean;
  exceptionReason?: string;
  note: string;
  recordedById: string;
  reviewerId?: string;
  reviewStatus: ConditionReviewStatus;
  reviewedAt?: string;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReleaseTransfer {
  id: string;
  refCode: string;
  lotId: string;
  clientId: string;
  sourceChamberId: string;
  sourceBin: string;
  requestedQty: number;
  releasedQty: number;
  unit: CapacityUnit;
  releaseDate: string;
  destinationLabel: DestinationLabel;
  destinationNote: string;
  transferChamberId?: string;
  transferBin?: string;
  authorisedStaffId: string;
  status: ReleaseStatus;
  vehicleDemoRef?: string;
  slipPrintedAt?: string;
  completedAt?: string;
  reversalReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentEntry {
  id: string;
  refCode: string;
  date: string;
  amount: number;
  mode: 'Bank Transfer (Demo)' | 'UPI (Demo)' | 'Cheque (Demo)' | 'Cash (Demo)';
  reference: string;
  note: string;
  recordedById: string;
}

export interface ExtraChargeItem {
  id: string;
  label: string;
  amount: number;
}

export interface StorageCharge {
  id: string;
  refCode: string;
  invoiceRef: string;
  lotId: string;
  clientId: string;
  agreementId: string;
  releaseId?: string;
  startDate: string;
  endDate: string;
  billableDays: number;
  rateSnapshot: number;
  unitBasisSnapshot: RateBasis;
  minimumChargeSnapshot: number;
  quantityBasis: number;
  unitLabel: CapacityUnit;
  baseCharge: number;
  extraCharges: ExtraChargeItem[];
  extraChargeTotal: number;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  payments: PaymentEntry[];
  status: ChargeStatus;
  postedAt?: string;
  voidReason?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityEvent {
  id: string;
  timestamp: string;
  actorRole: UserRole;
  actorName: string;
  module:
    | 'agreements'
    | 'chambers'
    | 'lots'
    | 'conditions'
    | 'releases'
    | 'billing'
    | 'settings'
    | 'clients';
  action: string;
  recordId?: string;
  recordRef?: string;
  summary: string;
  severity: 'info' | 'success' | 'warning' | 'danger';
}

export interface BusinessSettings {
  companyName: string;
  productDisplayName: string;
  tagline: string;
  website: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  email: string;
  gstDemo: string;
  currency: 'INR';
  currencySymbol: '₹';
  dateFormat: 'dd MMM yyyy' | 'dd/MM/yyyy' | 'yyyy-MM-dd';
  theme: 'light' | 'dark';
  workingHours: string;
  defaultPaymentTerms: string;
  defaultMinBillableDays: number;
  allowSplitLocation: boolean;
  requireReleaseApproval: boolean;
  autoFlagConditionExceptions: boolean;
  invoiceFooterNote: string;
  releaseSlipFooterNote: string;
  numbering: {
    clientPrefix: string;
    agreementPrefix: string;
    chamberPrefix: string;
    lotPrefix: string;
    conditionPrefix: string;
    releasePrefix: string;
    chargePrefix: string;
    invoicePrefix: string;
  };
  notifications: {
    conditionAlerts: boolean;
    releaseDueReminders: boolean;
    overdueInvoiceAlerts: boolean;
    capacityThresholdPct: number;
  };
  commodityCategories: string[];
  storageTypes: string[];
  destinationLabels: string[];
}

export interface ColdVaultData {
  schemaVersion: number;
  activeRole: UserRole;
  activeFacilityId: string | 'all';
  facilities: Facility[];
  staff: StaffMember[];
  clients: Client[];
  agreements: StorageAgreement[];
  chambers: Chamber[];
  lots: InboundLot[];
  conditionLogs: ConditionLog[];
  releases: ReleaseTransfer[];
  charges: StorageCharge[];
  activities: ActivityEvent[];
  settings: BusinessSettings;
  lastUpdatedAt: string;
}

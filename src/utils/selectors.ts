import type {
  Chamber,
  ChamberAvailability,
  ColdVaultData,
  InboundLot,
} from '../types/domain';
import { dwellDaysFrom } from './format';

export interface ChamberMetrics {
  chamber: Chamber;
  occupiedQty: number;
  availableQty: number;
  occupancyPct: number;
  lotCount: number;
  quarantinedCount: number;
  availability: ChamberAvailability;
  lastTempC?: number;
  lastHumidityPct?: number;
  lastLogAt?: string;
  openExceptions: number;
}

export function getChamberOccupiedQty(chamberId: string, lots: InboundLot[]): number {
  let total = 0;
  for (const lot of lots) {
    if (lot.status === 'archived' || lot.status === 'released') continue;
    if (lot.allocations && lot.allocations.length > 0) {
      for (const alloc of lot.allocations) {
        if (alloc.chamberId === chamberId) {
          total += Math.max(0, alloc.qty - alloc.releasedQty);
        }
      }
    } else if (lot.chamberId === chamberId) {
      total += Math.max(0, lot.remainingQty);
    }
  }
  return Math.round(total * 100) / 100;
}

export function computeChamberMetrics(
  chamber: Chamber,
  data: Pick<ColdVaultData, 'lots' | 'conditionLogs'>,
  thresholdPct = 85,
): ChamberMetrics {
  const occupiedQty = getChamberOccupiedQty(chamber.id, data.lots);
  const availableQty = Math.max(0, Math.round((chamber.capacityMax - occupiedQty) * 100) / 100);
  const occupancyPct =
    chamber.capacityMax > 0 ? Math.min(100, Math.round((occupiedQty / chamber.capacityMax) * 100)) : 0;

  const activeLots = data.lots.filter(
    (l) =>
      l.status !== 'archived' &&
      l.status !== 'released' &&
      l.remainingQty > 0 &&
      (l.chamberId === chamber.id || l.allocations.some((a) => a.chamberId === chamber.id && a.qty - a.releasedQty > 0)),
  );

  const quarantinedCount = activeLots.filter((l) => l.quarantineFlag || l.status === 'quarantined').length;

  const logs = data.conditionLogs
    .filter((lg) => lg.chamberId === chamber.id)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));

  const latest = logs[0];
  const openExceptions = logs.filter(
    (lg) => lg.exceptionFlag && (lg.reviewStatus === 'pending_review' || lg.reviewStatus === 'escalated'),
  ).length;

  let availability: ChamberAvailability = 'available';
  if (chamber.maintenanceHold) {
    availability = 'maintenance_hold';
  } else if (occupiedQty >= chamber.capacityMax) {
    availability = 'full';
  } else if (occupancyPct >= thresholdPct) {
    availability = 'near_capacity';
  }

  return {
    chamber,
    occupiedQty,
    availableQty,
    occupancyPct,
    lotCount: activeLots.length,
    quarantinedCount,
    availability,
    lastTempC: latest?.temperatureC,
    lastHumidityPct: latest?.humidityPct,
    lastLogAt: latest?.recordedAt,
    openExceptions,
  };
}

export function computeDashboardKPIs(data: ColdVaultData) {
  const facilityId = data.activeFacilityId;
  const chambers =
    facilityId === 'all' ? data.chambers : data.chambers.filter((c) => c.facilityId === facilityId);
  const chamberIds = new Set(chambers.map((c) => c.id));

  const activeLots = data.lots.filter(
    (l) => l.status !== 'archived' && l.status !== 'released' && chamberIds.has(l.chamberId),
  );

  const mtChambers = chambers.filter((c) => c.capacityUnit === 'MT');
  const mtMax = mtChambers.reduce((s, c) => s + c.capacityMax, 0);
  const mtUsed = mtChambers.reduce((s, c) => s + getChamberOccupiedQty(c.id, data.lots), 0);

  const palletChambers = chambers.filter((c) => c.capacityUnit === 'Pallets');
  const palletMax = palletChambers.reduce((s, c) => s + c.capacityMax, 0);
  const palletUsed = palletChambers.reduce((s, c) => s + getChamberOccupiedQty(c.id, data.lots), 0);

  const overallOccupancyPct =
    mtMax + palletMax > 0
      ? Math.round(((mtUsed + palletUsed) / (mtMax + palletMax)) * 100)
      : 0;

  const avgDwellDays =
    activeLots.length > 0
      ? Math.round(activeLots.reduce((sum, l) => sum + dwellDaysFrom(l.receivedDate), 0) / activeLots.length)
      : 0;

  const conditionLogs = data.conditionLogs.filter((lg) => chamberIds.has(lg.chamberId));
  const openTempExceptions = conditionLogs.filter(
    (lg) => lg.exceptionFlag && (lg.reviewStatus === 'pending_review' || lg.reviewStatus === 'escalated'),
  ).length;
  const totalTempExceptions = conditionLogs.filter((lg) => lg.exceptionFlag).length;

  const today = new Date().toISOString().slice(0, 10);
  const inThreeDays = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const releasesDue = data.releases.filter(
    (r) =>
      chamberIds.has(r.sourceChamberId) &&
      (r.status === 'draft' || r.status === 'pending_approval' || r.status === 'approved') &&
      r.releaseDate <= inThreeDays,
  ).length;

  const lotDueSoon = activeLots.filter((l) => l.plannedReleaseDate <= inThreeDays && l.plannedReleaseDate >= today).length;

  const postedCharges = data.charges.filter(
    (c) => c.status !== 'voided' && c.status !== 'reversed',
  );
  const rentalRevenue = postedCharges
    .filter((c) => c.status !== 'draft')
    .reduce((sum, c) => sum + c.totalAmount, 0);
  const accruedDraftRevenue = postedCharges
    .filter((c) => c.status === 'draft')
    .reduce((sum, c) => sum + c.totalAmount, 0);

  const pendingInvoices = postedCharges.filter(
    (c) => c.status === 'posted' || c.status === 'partially_paid',
  );
  const pendingInvoiceAmount = pendingInvoices.reduce((sum, c) => sum + c.outstandingAmount, 0);

  return {
    chambers,
    activeLots,
    mtMax,
    mtUsed,
    palletMax,
    palletUsed,
    overallOccupancyPct,
    avgDwellDays,
    openTempExceptions,
    totalTempExceptions,
    releasesDue,
    lotDueSoon,
    rentalRevenue,
    accruedDraftRevenue,
    pendingInvoiceCount: pendingInvoices.length,
    pendingInvoiceAmount,
    quarantinedLots: activeLots.filter((l) => l.quarantineFlag || l.status === 'quarantined').length,
    pendingAgreements: data.agreements.filter((a) => a.status === 'pending_review').length,
  };
}

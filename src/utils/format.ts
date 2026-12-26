import { differenceInCalendarDays, format, isValid, parseISO } from 'date-fns';
import type { RateBasis, StorageAgreement } from '../types/domain';

export const LEO_LOGO_URL = 'https://www.legendaryone.in/logo.png';
export const LEO_WEBSITE_URL = 'https://www.legendaryone.in';

export function formatINR(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 2,
  }).format(safe);
}

export function formatNumber(value: number, maxDecimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: maxDecimals,
  }).format(safe);
}

export function formatDate(dateStr?: string, pattern: string = 'dd MMM yyyy'): string {
  if (!dateStr) return '—';
  const parsed = parseISO(dateStr);
  if (!isValid(parsed)) return dateStr;
  return format(parsed, pattern);
}

export function formatDateTime(dateStr?: string): string {
  if (!dateStr) return '—';
  const parsed = parseISO(dateStr);
  if (!isValid(parsed)) return dateStr;
  return format(parsed, 'dd MMM yyyy, HH:mm');
}

export function daysBetweenInclusive(startDate: string, endDate: string): number {
  const s = parseISO(startDate);
  const e = parseISO(endDate);
  if (!isValid(s) || !isValid(e)) return 0;
  const diff = differenceInCalendarDays(e, s) + 1;
  return Math.max(0, diff);
}

export function dwellDaysFrom(receivedDate: string, referenceDate?: string): number {
  const start = parseISO(receivedDate);
  const end = referenceDate ? parseISO(referenceDate) : new Date();
  if (!isValid(start) || !isValid(end)) return 0;
  return Math.max(0, differenceInCalendarDays(end, start));
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function rateBasisLabel(basis: RateBasis): string {
  switch (basis) {
    case 'daily_per_mt':
      return 'Daily / MT';
    case 'monthly_per_mt':
      return 'Monthly / MT';
    case 'daily_per_pallet':
      return 'Daily / Pallet';
    case 'monthly_per_pallet':
      return 'Monthly / Pallet';
    default:
      return basis;
  }
}

export function calculateBaseStorageCharge(
  rate: number,
  basis: RateBasis,
  quantity: number,
  billableDays: number,
  minimumCharge: number,
): number {
  const safeQty = Math.max(0, quantity);
  const safeDays = Math.max(0, billableDays);
  const safeRate = Math.max(0, rate);
  const safeMin = Math.max(0, minimumCharge);

  let raw = 0;
  if (basis === 'daily_per_mt' || basis === 'daily_per_pallet') {
    raw = safeQty * safeDays * safeRate;
  } else {
    // Monthly rate prorated by 30-day billing month
    raw = safeQty * (safeDays / 30) * safeRate;
  }
  return roundCurrency(Math.max(raw, safeQty > 0 && safeDays > 0 ? safeMin : 0));
}

export function nextRefCode(prefix: string, existingCodes: string[], year = new Date().getFullYear()): string {
  const pattern = new RegExp(`^${prefix}-${year}-(\\d+)$`);
  let max = 0;
  for (const code of existingCodes) {
    const match = code.match(pattern);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > max) max = n;
    }
  }
  return `${prefix}-${year}-${String(max + 1).padStart(3, '0')}`;
}

export function todayISO(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function nowISO(): string {
  return new Date().toISOString();
}

export function isDateRangeValid(start: string, end: string): boolean {
  if (!start || !end) return false;
  return start <= end;
}

export function generateId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

export function agreementRateSummary(agreement?: StorageAgreement): string {
  if (!agreement) return '—';
  return `${formatINR(agreement.rateAmount)} (${rateBasisLabel(agreement.unitBasis)})`;
}

import type { UserRole } from '../types/domain';

export type PermissionAction =
  | 'agreements:create'
  | 'agreements:edit'
  | 'agreements:approve'
  | 'agreements:archive'
  | 'clients:manage'
  | 'chambers:manage'
  | 'chambers:maintenance'
  | 'lots:create'
  | 'lots:edit'
  | 'lots:quarantine'
  | 'conditions:log'
  | 'conditions:review'
  | 'releases:create'
  | 'releases:approve'
  | 'releases:complete'
  | 'releases:reverse'
  | 'billing:create'
  | 'billing:post'
  | 'billing:payment'
  | 'billing:void'
  | 'reports:export'
  | 'settings:manage'
  | 'data:backup';

export interface RoleDefinition {
  id: UserRole;
  label: string;
  shortLabel: string;
  description: string;
  defaultActorName: string;
  permissions: PermissionAction[];
}

export const ROLE_DEFINITIONS: Record<UserRole, RoleDefinition> = {
  facility_manager: {
    id: 'facility_manager',
    label: 'Facility Manager',
    shortLabel: 'Manager',
    description: 'Full operational oversight, approvals, configuration, and reporting access.',
    defaultActorName: 'Karthik Sundaram',
    permissions: [
      'agreements:create',
      'agreements:edit',
      'agreements:approve',
      'agreements:archive',
      'clients:manage',
      'chambers:manage',
      'chambers:maintenance',
      'lots:create',
      'lots:edit',
      'lots:quarantine',
      'conditions:log',
      'conditions:review',
      'releases:create',
      'releases:approve',
      'releases:complete',
      'releases:reverse',
      'billing:create',
      'billing:post',
      'billing:payment',
      'billing:void',
      'reports:export',
      'settings:manage',
      'data:backup',
    ],
  },
  inbound_clerk: {
    id: 'inbound_clerk',
    label: 'Inbound Clerk',
    shortLabel: 'Inbound',
    description: 'Receives client lots, drafts storage agreements, and raises release requests.',
    defaultActorName: 'Priya Dharshini',
    permissions: [
      'agreements:create',
      'clients:manage',
      'lots:create',
      'lots:edit',
      'releases:create',
    ],
  },
  chamber_supervisor: {
    id: 'chamber_supervisor',
    label: 'Chamber Supervisor',
    shortLabel: 'Supervisor',
    description: 'Manages chamber capacity, lot allocation, quarantine holds, condition reviews, and release approvals.',
    defaultActorName: 'Muthuvel Rajan',
    permissions: [
      'chambers:manage',
      'chambers:maintenance',
      'lots:edit',
      'lots:quarantine',
      'conditions:log',
      'conditions:review',
      'releases:create',
      'releases:approve',
      'releases:complete',
      'reports:export',
    ],
  },
  monitoring_recorder: {
    id: 'monitoring_recorder',
    label: 'Monitoring Recorder',
    shortLabel: 'Monitoring',
    description: 'Logs manual chamber temperature and humidity readings and notes exception alerts.',
    defaultActorName: 'Ananya Krishnan',
    permissions: ['conditions:log'],
  },
  accountant: {
    id: 'accountant',
    label: 'Accountant',
    shortLabel: 'Accounts',
    description: 'Reviews agreements, calculates storage charges, posts invoices, and records demo payments.',
    defaultActorName: 'Senthil Kumar',
    permissions: [
      'agreements:approve',
      'billing:create',
      'billing:post',
      'billing:payment',
      'billing:void',
      'reports:export',
      'data:backup',
    ],
  },
};

export const ROLE_ORDER: UserRole[] = [
  'facility_manager',
  'inbound_clerk',
  'chamber_supervisor',
  'monitoring_recorder',
  'accountant',
];

export function hasPermission(role: UserRole, action: PermissionAction): boolean {
  return ROLE_DEFINITIONS[role]?.permissions.includes(action) ?? false;
}

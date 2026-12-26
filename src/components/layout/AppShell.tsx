import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Boxes,
  Building2,
  ChevronLeft,
  ChevronRight,
  FileSignature,
  LayoutDashboard,
  Menu,
  Moon,
  ReceiptIndianRupee,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  ThermometerSnowflake,
  Truck,
  Warehouse,
  X,
} from 'lucide-react';
import { useColdVaultStore } from '../../store/useColdVaultStore';
import { useToastStore } from '../../store/useToastStore';
import { ROLE_DEFINITIONS, ROLE_ORDER } from '../../utils/permissions';
import { cn } from '../../utils/cn';
import { BrandLogo } from '../ui/BrandLogo';
import { GlobalSearchModal } from './GlobalSearchModal';
import { ToastContainer } from '../ui/ToastContainer';
import { LEO_WEBSITE_URL } from '../../utils/format';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeKey?: 'agreements' | 'conditions' | 'releases';
}

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Overview',
    items: [{ label: 'Dashboard', to: '/', icon: LayoutDashboard }],
  },
  {
    label: 'Cold Storage Operations',
    items: [
      { label: 'Clients & Agreements', to: '/agreements', icon: FileSignature, badgeKey: 'agreements' },
      { label: 'Chambers & Capacity', to: '/chambers', icon: Warehouse },
      { label: 'Inbound Lots', to: '/lots', icon: Boxes },
      { label: 'Condition Logs', to: '/conditions', icon: ThermometerSnowflake, badgeKey: 'conditions' },
      { label: 'Release & Transfer', to: '/releases', icon: Truck, badgeKey: 'releases' },
      { label: 'Charges & Ledger', to: '/billing', icon: ReceiptIndianRupee },
    ],
  },
  {
    label: 'Insights & Admin',
    items: [
      { label: 'Reports Centre', to: '/reports', icon: BarChart3 },
      { label: 'Settings & Roles', to: '/settings', icon: Settings },
    ],
  },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);

  const pushToast = useToastStore((s) => s.push);
  const {
    activeRole,
    setActiveRole,
    activeFacilityId,
    setActiveFacilityId,
    facilities,
    settings,
    toggleTheme,
    agreements,
    conditionLogs,
    releases,
  } = useColdVaultStore();

  const pendingAgreements = agreements.filter((a) => a.status === 'pending_review').length;
  const openExceptions = conditionLogs.filter(
    (lg) => lg.exceptionFlag && (lg.reviewStatus === 'pending_review' || lg.reviewStatus === 'escalated'),
  ).length;
  const pendingReleases = releases.filter((r) => r.status === 'pending_approval').length;
  const totalNotifs = pendingAgreements + openExceptions + pendingReleases;

  const badgeCounts = {
    agreements: pendingAgreements,
    conditions: openExceptions,
    releases: pendingReleases,
  };

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const currentRole = ROLE_DEFINITIONS[activeRole];

  const renderNav = (isMobile = false) => (
    <div className="flex h-full flex-col">
      <div
        className={cn(
          'flex h-16 items-center border-b border-slate-200 px-3.5 dark:border-slate-800',
          collapsed && !isMobile ? 'justify-center' : 'justify-between',
        )}
      >
        <BrandLogo collapsed={collapsed && !isMobile} />
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {(!collapsed || isMobile) && (
              <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {group.label}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const badge = item.badgeKey ? badgeCounts[item.badgeKey] : 0;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    title={collapsed && !isMobile ? item.label : undefined}
                    className={({ isActive }) =>
                      cn(
                        'group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                        collapsed && !isMobile && 'justify-center px-2',
                        isActive
                          ? 'bg-ice-50 text-ice-700 ring-1 ring-inset ring-ice-200/80 dark:bg-ice-950/60 dark:text-ice-300 dark:ring-ice-800/60'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-white',
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {(!collapsed || isMobile) && (
                      <>
                        <span className="truncate flex-1">{item.label}</span>
                        {badge > 0 && (
                          <span
                            className={cn(
                              'rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                              item.badgeKey === 'conditions'
                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
                            )}
                          >
                            {badge}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="border-t border-slate-200 p-2.5 dark:border-slate-800">
        {!collapsed || isMobile ? (
          <div className="rounded-lg bg-frost-50 px-3 py-2 text-[11px] text-slate-600 dark:bg-slate-800/60 dark:text-slate-400">
            <div className="font-semibold text-slate-800 dark:text-slate-200">
              Demo Mode • Local Browser
            </div>
            <div className="mt-0.5 leading-snug">
              Simulated roles & data.{' '}
              <a
                href={LEO_WEBSITE_URL}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-ice-600 hover:underline dark:text-ice-400"
              >
                Legendary One
              </a>
            </div>
          </div>
        ) : null}

        {!isMobile && (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="mt-2 flex w-full items-center justify-center rounded-lg border border-slate-200 py-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f4f8fb] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'no-print sticky top-0 hidden h-screen shrink-0 border-r border-slate-200 bg-white transition-all duration-200 lg:block dark:border-slate-800 dark:bg-slate-900',
          collapsed ? 'w-[70px]' : 'w-60',
        )}
      >
        {renderNav(false)}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 h-full w-64 bg-white shadow-xl dark:bg-slate-900">
            {renderNav(true)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-white/80 dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex min-w-0 items-center gap-2.5 flex-1">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex w-full max-w-sm items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-500 transition-colors hover:border-ice-300 hover:bg-white dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="truncate">Search lots, chambers, invoices...</span>
              </span>
              <kbd className="hidden rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-400 sm:inline-block dark:border-slate-600 dark:bg-slate-900">
                Ctrl K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Facility Filter */}
            <div className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 md:flex dark:border-slate-700 dark:bg-slate-800">
              <Building2 className="h-3.5 w-3.5 text-ice-600 dark:text-ice-400" />
              <select
                value={activeFacilityId}
                onChange={(e) => setActiveFacilityId(e.target.value)}
                aria-label="Filter active facility"
                className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none dark:text-slate-200"
              >
                <option value="all">All Facilities ({facilities.length})</option>
                {facilities.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.city} — {f.code}
                  </option>
                ))}
              </select>
            </div>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Toggle light/dark mode"
              aria-label="Toggle theme"
            >
              {settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setRoleMenuOpen(false);
                }}
                className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label="Work queue notifications"
              >
                <Bell className="h-4 w-4" />
                {totalNotifs > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                    {totalNotifs}
                  </span>
                )}
              </button>
              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 top-11 z-20 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    <div className="border-b border-slate-200 px-3.5 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800">
                      Attention Queue ({totalNotifs})
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          navigate('/conditions');
                          setNotifOpen(false);
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />
                        <div className="flex-1 text-xs">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {openExceptions} Condition Exception{openExceptions === 1 ? '' : 's'}
                          </div>
                          <div className="text-slate-500">Out-of-range demo readings to review</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          navigate('/releases');
                          setNotifOpen(false);
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Truck className="h-4 w-4 shrink-0 text-amber-500" />
                        <div className="flex-1 text-xs">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {pendingReleases} Pending Release{pendingReleases === 1 ? '' : 's'}
                          </div>
                          <div className="text-slate-500">Awaiting supervisor approval</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          navigate('/agreements');
                          setNotifOpen(false);
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <FileSignature className="h-4 w-4 shrink-0 text-ice-500" />
                        <div className="flex-1 text-xs">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {pendingAgreements} Agreement{pendingAgreements === 1 ? '' : 's'} in Review
                          </div>
                          <div className="text-slate-500">Contract snapshots awaiting activation</div>
                        </div>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Simulated Role Switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setRoleMenuOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-lg border border-ice-200 bg-ice-50/70 px-2.5 py-1.5 text-left transition-colors hover:bg-ice-100/70 dark:border-ice-800/70 dark:bg-ice-950/50"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-ice-600 text-[11px] font-bold text-white dark:bg-ice-500 dark:text-slate-950">
                  {currentRole.defaultActorName.charAt(0)}
                </div>
                <div className="hidden leading-tight sm:block">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    {currentRole.defaultActorName}
                  </div>
                  <div className="text-[10px] font-medium text-ice-700 dark:text-ice-300">
                    {currentRole.label} (Demo)
                  </div>
                </div>
              </button>

              {roleMenuOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setRoleMenuOpen(false)} />
                  <div className="absolute right-0 top-12 z-20 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    <div className="border-b border-slate-200 bg-frost-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/60">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                        <ShieldCheck className="h-3.5 w-3.5 text-ice-600" />
                        Switch Simulated Role
                      </div>
                      <p className="mt-0.5 text-[10px] text-slate-500">
                        Frontend-only demo controls; not production authentication.
                      </p>
                    </div>
                    <div className="p-1.5">
                      {ROLE_ORDER.map((rKey) => {
                        const r = ROLE_DEFINITIONS[rKey];
                        const active = rKey === activeRole;
                        return (
                          <button
                            key={rKey}
                            type="button"
                            onClick={() => {
                              setActiveRole(rKey);
                              setRoleMenuOpen(false);
                              pushToast('info', `Switched to ${r.label}`, r.description);
                            }}
                            className={cn(
                              'flex w-full flex-col rounded-lg px-2.5 py-2 text-left transition-colors',
                              active
                                ? 'bg-ice-50 text-ice-800 dark:bg-ice-950/70 dark:text-ice-200'
                                : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800',
                            )}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold">{r.label}</span>
                              {active && (
                                <span className="rounded bg-ice-600 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                                  Active
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              {r.defaultActorName}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-5 lg:p-6">
          <div className="mx-auto max-w-[1440px]">{children}</div>
        </main>
      </div>

      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      <ToastContainer />
    </div>
  );
};

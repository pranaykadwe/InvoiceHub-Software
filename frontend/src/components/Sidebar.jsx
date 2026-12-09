import { useState, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  FileText,
  Smartphone,
  ClipboardList,
  Wallet,
  Store,
  Package,
  Boxes,
  Truck,
  BarChart3,
  Building2,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';

const SIDEBAR_ITEMS = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    to: '/',
    icon: LayoutDashboard,
    matchExact: ['/', '/dashboard'],
  },
  {
    id: 'invoices',
    label: 'Invoices',
    icon: FileText,
    matchPrefixes: ['/invoices'],
    children: [
      { label: 'New Invoice', to: '/invoices/new', matchExact: ['/invoices/new'] },
      { label: 'All Invoices', to: '/invoices', matchExact: ['/invoices'] },
    ],
  },
  {
    id: 'sales-orders',
    label: 'Sales Orders',
    to: '/orders',
    icon: Smartphone,
    matchExact: ['/orders', '/sales-orders'],
  },
  {
    id: 'daily-reports',
    label: 'Daily Reports',
    icon: ClipboardList,
    matchPrefixes: ['/daily-reports'],
    children: [
      {
        label: 'Daily Sales Bills',
        to: '/daily-reports/sales',
        matchExact: ['/daily-reports/sales', '/daily-reports/sales-bills'],
      },
      {
        label: 'Sale Summary',
        to: '/daily-reports/summary',
        matchExact: ['/daily-reports/summary', '/daily-reports/sale-summary'],
      },
      {
        label: 'Settle Bills',
        to: '/daily-reports/settle',
        matchExact: ['/daily-reports/settle', '/daily-reports/settle-bills'],
      },
    ],
  },
  {
    id: 'credit',
    label: 'Credit',
    to: '/credit',
    icon: Wallet,
    matchExact: ['/credit'],
  },
  {
    id: 'shops',
    label: 'Shops',
    icon: Store,
    matchPrefixes: ['/shops', '/clients'],
    children: [
      { label: 'All Shops', to: '/clients', matchExact: ['/clients', '/shops'] },
      { label: 'Add Shop', to: '/clients/new', matchExact: ['/clients/new', '/shops/new'] },
      { label: 'Shop Ledger', to: '/shops/ledger', matchExact: ['/shops/ledger', '/clients/ledger'] },
    ],
  },
  {
    id: 'masters',
    label: 'Masters',
    icon: Package,
    matchPrefixes: ['/masters', '/products', '/principals', '/salesmen', '/beats', '/vehicles'],
    children: [
      { label: 'Products', to: '/products', matchExact: ['/products', '/products/new', '/masters', '/masters/products'] },
      { label: 'Principals', to: '/principals', matchExact: ['/principals', '/masters/principals'] },
      { label: 'Salesmen', to: '/salesmen', matchExact: ['/salesmen', '/masters/salesmen'] },
      { label: 'Beats', to: '/beats', matchExact: ['/beats', '/masters/beats'] },
      { label: 'Vehicles', to: '/vehicles', matchExact: ['/vehicles', '/masters/vehicles'] },
    ],
  },
  {
    id: 'stock',
    label: 'Stock',
    to: '/stock',
    icon: Boxes,
    matchExact: ['/stock'],
  },
  {
    id: 'stock-inward',
    label: 'Stock Inward',
    icon: Truck,
    matchPrefixes: ['/stock-inward'],
    children: [
      { label: 'New Inward', to: '/stock-inward/new', matchExact: ['/stock-inward/new'] },
      { label: 'Inward History', to: '/stock-inward', matchExact: ['/stock-inward', '/stock-inward/all'] },
      {
        label: 'Received Summary',
        to: '/stock-inward/received-summary',
        matchExact: ['/stock-inward/received-summary'],
      },
    ],
  },
  {
    id: 'analytics',
    label: 'Analytics',
    icon: BarChart3,
    matchPrefixes: ['/analytics', '/gst-summary'],
    children: [
      { label: 'Sales Analytics', to: '/analytics', matchExact: ['/analytics', '/analytics/overview'] },
      { label: 'GST Summary', to: '/analytics/gst', matchExact: ['/analytics/gst', '/analytics/gst-summary', '/gst-summary'] },
    ],
  },
  {
    id: 'company',
    label: 'Company',
    to: '/companies',
    icon: Building2,
    matchExact: ['/companies', '/company'],
  },
];

const matchesPath = (entry, pathname) => {
  if (entry.matchExact?.includes(pathname)) return true;
  if (entry.matchPrefixes?.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return true;
  }
  if (entry.children?.some((child) => matchesPath(child, pathname))) {
    return true;
  }
  return false;
};

export const getCompanyInitials = (name) => {
  if (!name) return 'IH';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
};

export default function Sidebar({ activeCompany, sidebarOpen, collapsed, onToggleCollapse, onClose }) {
  const location = useLocation();

  const [openMenus, setOpenMenus] = useState(() => {
    const initial = {};
    for (const item of SIDEBAR_ITEMS) {
      if (item.children && matchesPath(item, location.pathname)) {
        initial[item.id] = true;
      }
    }
    return initial;
  });

  useEffect(() => {
    for (const item of SIDEBAR_ITEMS) {
      if (item.children && matchesPath(item, location.pathname)) {
        setOpenMenus((prev) => (prev[item.id] ? prev : { ...prev, [item.id]: true }));
      }
    }
  }, [location.pathname]);

  const toggleMenu = (id) => {
    if (collapsed && onToggleCollapse) {
      onToggleCollapse();
      setOpenMenus((prev) => ({ ...prev, [id]: true }));
      return;
    }
    setOpenMenus((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const initials = getCompanyInitials(activeCompany?.name);

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-40 flex flex-col bg-[#12161f] text-slate-300 transition-all duration-200 lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0 shrink-0 overflow-hidden no-print ${
        collapsed ? 'lg:w-[78px]' : 'w-[272px]'
      } ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
    >
      {/* Subtle Ambient Radial Glow */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(80% 35% at 0% 0%, rgba(139, 29, 36, 0.24) 0%, transparent 65%), radial-gradient(70% 35% at 100% 100%, rgba(194, 65, 12, 0.14) 0%, transparent 65%)',
        }}
      />

      {/* Top Brand Header (h-[76px]) */}
      <div className="relative z-10 h-[76px] px-4 flex items-center justify-between border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            alt="InvoiceHub"
            src="/brand/logo-mark.png"
            onError={(e) => {
              e.currentTarget.src = 'https://invoicehub.techluminix.com/brand/logo-mark.png';
            }}
            className="h-9 w-9 shrink-0 object-contain"
          />
          {!collapsed && (
            <div className="min-w-0 leading-none">
              <p className="text-[19px] font-extrabold tracking-tight text-white">
                Invoice<span className="text-[#e15b64]">Hub</span>
              </p>
              <p className="mt-1 truncate text-[7px] font-medium uppercase tracking-[0.06em] text-slate-400">
                MULTI-COMPANY INVOICING PORTAL
              </p>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close sidebar"
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Navigation */}
      <nav
        className="relative z-10 scrollbar-thin flex-1 space-y-1 overflow-y-auto px-3 pb-4 pt-2"
        aria-label="Main"
      >
        {SIDEBAR_ITEMS.map((item) => {
          const Icon = item.icon;

          if (!item.children) {
            const isItemActive = matchesPath(item, location.pathname);
            return (
              <NavLink
                key={item.id}
                to={item.to}
                onClick={onClose}
                title={collapsed ? item.label : undefined}
                className={`flex h-11 w-full items-center ${
                  collapsed ? 'justify-center px-0' : 'gap-3 px-3'
                } rounded-xl text-[15px] font-medium transition-colors ${
                  isItemActive
                    ? 'bg-[#8B1D24] text-white shadow-[0_6px_16px_-6px_rgb(138_31_50/0.8)]'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          }

          const isExpanded = Boolean(openMenus[item.id]) && !collapsed;
          const isGroupActive = matchesPath(item, location.pathname);

          return (
            <div key={item.id}>
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() => toggleMenu(item.id)}
                title={collapsed ? item.label : undefined}
                className={`flex h-11 w-full cursor-pointer items-center ${
                  collapsed ? 'justify-center px-0' : 'justify-between gap-3 px-3'
                } rounded-xl text-[15px] font-medium transition-colors ${
                  isGroupActive
                    ? 'bg-[#8B1D24] text-white shadow-[0_6px_16px_-6px_rgb(138_31_50/0.8)]'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && (
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                      isExpanded ? '' : '-rotate-90'
                    } ${isGroupActive ? 'text-white/90' : 'text-slate-400'}`}
                  />
                )}
              </button>

              {isExpanded && (
                <div className="ml-[22px] mt-1 space-y-0.5 border-l border-white/10 pl-3">
                  {item.children.map((sub) => {
                    const isChildActive = matchesPath(sub, location.pathname);
                    return (
                      <NavLink
                        key={sub.to}
                        to={sub.to}
                        onClick={onClose}
                        className={`block rounded-lg px-3 py-2 text-sm transition-colors ${
                          isChildActive
                            ? 'bg-[#8B1D24]/90 font-medium text-white'
                            : 'text-slate-400 hover:bg-white/5 hover:text-white'
                        }`}
                      >
                        <span className="block truncate">{sub.label}</span>
                      </NavLink>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Bottom Company License Card */}
      <div className="relative z-10 p-3 border-t border-white/10 shrink-0">
        <div className="bg-white/[0.04] border border-white/10 rounded-xl p-3">
          {!collapsed && (
            <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mb-2">
              LICENSED TO
            </p>
          )}
          <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-2.5'}`}>
            <div className="w-9 h-9 rounded-lg bg-[#8B1D24] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-sm">
              {initials}
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-xs font-bold text-white uppercase tracking-wide truncate">
                  {activeCompany?.name || 'No Company Selected'}
                </p>
                <p className="text-[11px] text-slate-400 font-mono truncate mt-0.5">
                  {activeCompany?.gstin ? `GSTIN ${activeCompany.gstin}` : 'GSTIN Not Configured'}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}

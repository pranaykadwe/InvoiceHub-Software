import { useState, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  FileText,
  ClipboardList,
  BarChart3,
  Wallet,
  Store,
  Database,
  Boxes,
  PackagePlus,
  TrendingUp,
  Building2,
  ChevronRight,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';

const SIDEBAR_ITEMS = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    to: '/dashboard',
    icon: LayoutDashboard,
  },
  {
    id: 'invoices',
    label: 'Invoices',
    icon: FileText,
    matchPrefix: '/invoices',
    children: [
      { label: 'New Invoice', to: '/invoices/new' },
      { label: 'All Invoices', to: '/invoices', end: true },
    ],
  },
  {
    id: 'sales-orders',
    label: 'Sales Orders',
    to: '/sales-orders',
    icon: ClipboardList,
  },
  {
    id: 'daily-reports',
    label: 'Daily Reports',
    icon: BarChart3,
    matchPrefix: '/daily-reports',
    children: [
      { label: 'Daily Sales Bills', to: '/daily-reports/sales-bills' },
      { label: 'Sale Summary', to: '/daily-reports/sale-summary' },
      { label: 'Settle Bills', to: '/daily-reports/settle-bills' },
    ],
  },
  {
    id: 'credit',
    label: 'Credit',
    to: '/credit',
    icon: Wallet,
  },
  {
    id: 'shops',
    label: 'Shops',
    icon: Store,
    matchPrefix: '/shops',
    children: [
      { label: 'All Shops', to: '/shops', end: true },
      { label: 'Add Shop', to: '/shops/new' },
      { label: 'Shop Ledger', to: '/shops/ledger' },
    ],
  },
  {
    id: 'masters',
    label: 'Masters',
    icon: Database,
    matchPrefix: '/masters',
    children: [
      { label: 'Products', to: '/masters/products' },
      { label: 'Principals', to: '/masters/principals' },
      { label: 'Salesmen, Beats & Vehicles', to: '/masters/logistics' },
    ],
  },
  {
    id: 'stock',
    label: 'Stock',
    to: '/stock',
    icon: Boxes,
  },
  {
    id: 'stock-inward',
    label: 'Stock Inward',
    icon: PackagePlus,
    matchPrefix: '/stock-inward',
    children: [
      { label: 'New Entry', to: '/stock-inward/new' },
      { label: 'All Entries', to: '/stock-inward/all' },
      { label: 'Received Summary', to: '/stock-inward/received-summary' },
    ],
  },
  {
    id: 'analytics',
    label: 'Analytics',
    icon: TrendingUp,
    matchPrefix: '/analytics',
    defaultOpen: true,
    children: [
      { label: 'Overview', to: '/analytics/overview' },
      { label: 'GST Summary', to: '/analytics/gst-summary' },
    ],
  },
  {
    id: 'company',
    label: 'Company',
    to: '/company',
    icon: Building2,
  },
];

export const getCompanyInitials = (name) => {
  if (!name) return 'IH';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
};

export default function Sidebar({ activeCompany, sidebarOpen, collapsed, onToggleCollapse, onClose }) {
  const location = useLocation();

  const [openMenus, setOpenMenus] = useState(() => {
    const initial = { analytics: true };
    for (const item of SIDEBAR_ITEMS) {
      if (item.children && item.matchPrefix && location.pathname.startsWith(item.matchPrefix)) {
        initial[item.id] = true;
      }
    }
    return initial;
  });

  useEffect(() => {
    for (const item of SIDEBAR_ITEMS) {
      if (item.children && item.matchPrefix && location.pathname.startsWith(item.matchPrefix)) {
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

      {/* Navigation Items (h-11 rounded-xl px-3 text-[15px] font-medium) */}
      <nav className="relative z-10 flex-1 overflow-y-auto px-3 py-3 space-y-1">
        {SIDEBAR_ITEMS.map((item) => {
          const Icon = item.icon;
          if (!item.children) {
            return (
              <NavLink
                key={item.id}
                to={item.to}
                onClick={onClose}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `h-11 flex items-center ${
                    collapsed ? 'justify-center px-0' : 'gap-3 px-3'
                  } rounded-xl text-[15px] font-medium transition-all ${
                    isActive
                      ? 'bg-[#8B1D24] text-white shadow-md'
                      : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                  }`
                }
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          }

          const isExpanded = Boolean(openMenus[item.id]) && !collapsed;
          const isGroupActive = Boolean(item.matchPrefix && location.pathname.startsWith(item.matchPrefix));

          return (
            <div key={item.id} className="space-y-0.5">
              <button
                type="button"
                onClick={() => toggleMenu(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full h-11 flex items-center ${
                  collapsed ? 'justify-center px-0' : 'justify-between px-3'
                } rounded-xl text-[15px] font-medium transition-all ${
                  isGroupActive
                    ? 'bg-white/[0.08] text-white'
                    : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed &&
                  (isExpanded ? (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  ))}
              </button>

              {isExpanded && (
                <div className="ml-4 pl-3 border-l border-white/10 space-y-0.5 py-0.5">
                  {item.children.map((sub) => (
                    <NavLink
                      key={sub.to}
                      to={sub.to}
                      end={Boolean(sub.end)}
                      onClick={onClose}
                      className={({ isActive }) =>
                        `flex items-center px-3 py-2 rounded-lg text-[13px] font-medium transition-all ${
                          isActive
                            ? 'bg-[#8B1D24] text-white shadow-sm'
                            : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                        }`
                      }
                    >
                      <span className="truncate">{sub.label}</span>
                    </NavLink>
                  ))}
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

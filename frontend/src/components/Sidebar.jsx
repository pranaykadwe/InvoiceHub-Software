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

const getCompanyInitials = (name) => {
  if (!name) return 'IH';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
};

export default function Sidebar({ activeCompany, sidebarOpen, onClose }) {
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
    setOpenMenus((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const initials = getCompanyInitials(activeCompany?.name);

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#161920] text-slate-300 flex flex-col transition-transform duration-200 lg:translate-x-0 lg:static lg:inset-auto no-print ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
    >
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#8C1D38] flex items-center justify-center text-white font-bold text-sm shadow-sm">
            IH
          </div>
          <div>
            <span className="text-white font-semibold tracking-tight text-base block leading-none">
              InvoiceHub
            </span>
            <span className="text-[10px] text-slate-400 uppercase tracking-wider font-medium">
              GST Distribution
            </span>
          </div>
        </div>
        <button onClick={onClose} className="lg:hidden p-1 text-slate-400 hover:text-white">
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Hierarchical Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
        {SIDEBAR_ITEMS.map((item) => {
          const Icon = item.icon;
          if (!item.children) {
            return (
              <NavLink
                key={item.id}
                to={item.to}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] font-medium transition-all ${isActive
                    ? 'bg-[#7F1D2E] text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          }

          const isExpanded = Boolean(openMenus[item.id]);
          const isGroupActive = Boolean(item.matchPrefix && location.pathname.startsWith(item.matchPrefix));

          return (
            <div key={item.id} className="space-y-0.5">
              <button
                type="button"
                onClick={() => toggleMenu(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium transition-all ${isGroupActive
                  ? 'bg-white/[0.07] text-white'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {isExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                )}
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
                        `flex items-center px-3 py-1.5 rounded-md text-xs font-medium transition-all ${isActive
                          ? 'bg-[#7F1D2E] text-white shadow-sm'
                          : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                        }`
                      }
                    >
                      <span>{sub.label}</span>
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Sidebar Bottom License Card */}
      <div className="p-3 border-t border-white/10 shrink-0">
        <div className="bg-[#1E222B] border border-white/10 rounded-xl p-3">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mb-2">
            LICENSED TO
          </p>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#7F1D2E] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-sm">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white uppercase tracking-wide truncate">
                {activeCompany?.name || 'NO COMPANY'}
              </p>
              <p className="text-[11px] text-slate-400 font-mono truncate mt-0.5">
                GSTIN {activeCompany?.gstin || 'NOT SET'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}

import { useState, useEffect, useRef, useCallback } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  Search,
  ChevronDown,
  LogOut,
  Menu,
  Check,
  Plus,
  Bell,
  AlertTriangle,
  ClipboardList,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { formatDate, formatINR } from '../utils/formatters';
import Sidebar, { getCompanyInitials } from './Sidebar';

export default function AppLayout() {
  const { user, companies, activeCompany, switchCompany, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [companyDropdownOpen, setCompanyDropdownOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const [notifications, setNotifications] = useState([]);
  const [readIds, setReadIds] = useState(() => new Set());

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);

  const companyRef = useRef(null);
  const profileRef = useRef(null);
  const searchRef = useRef(null);
  const searchInputRef = useRef(null);
  const notifRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (companyRef.current && !companyRef.current.contains(e.target)) setCompanyDropdownOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileMenuOpen(false);
      if (searchRef.current && !searchRef.current.contains(e.target)) setSearchOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
    };
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const readStorageKey = activeCompany?._id ? `invoicehub_read_notifs_${activeCompany._id}` : null;

  useEffect(() => {
    if (!readStorageKey) {
      setReadIds(new Set());
      return;
    }
    try {
      const saved = JSON.parse(localStorage.getItem(readStorageKey) || '[]');
      setReadIds(new Set(Array.isArray(saved) ? saved : []));
    } catch {
      setReadIds(new Set());
    }
  }, [readStorageKey]);

  const fetchNotifications = useCallback(async () => {
    if (!activeCompany?._id) return;
    try {
      const { data } = await api.get('/notifications');
      setNotifications(data.notifications || []);
    } catch {
      // ignore transient errors
    }
  }, [activeCompany?._id]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications, location.pathname]);

  const unreadCount = notifications.filter((n) => !readIds.has(n.id)).length;

  const markAllAsRead = () => {
    const next = new Set(notifications.map((n) => n.id));
    setReadIds(next);
    if (readStorageKey) {
      localStorage.setItem(readStorageKey, JSON.stringify(Array.from(next)));
    }
  };

  const handleNotificationClick = (notif) => {
    const next = new Set(readIds);
    next.add(notif.id);
    setReadIds(next);
    if (readStorageKey) {
      localStorage.setItem(readStorageKey, JSON.stringify(Array.from(next)));
    }
    setNotifOpen(false);
    navigate(notif.route);
  };

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get(`/reports/search?q=${encodeURIComponent(q)}`);
        setSearchResults(data);
        setSearchOpen(true);
      } catch {
        // ignore search errors
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery, activeCompany?._id]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const companyInitials = getCompanyInitials(activeCompany?.name);
  const userInitial = user?.name?.trim()?.charAt(0)?.toUpperCase() || 'A';

  return (
    <div className="min-h-screen flex bg-[#F8F9FA] text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/60 lg:hidden no-print"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Fixed Dark Left Sidebar (#12161f) */}
      <Sidebar
        activeCompany={activeCompany}
        sidebarOpen={sidebarOpen}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Top Header (h-[76px] border-b bg-white/95 backdrop-blur) */}
        <header className="h-[76px] bg-white/95 backdrop-blur border-b border-slate-200/80 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-20 no-print">
          {/* Left: Mobile Menu + Company Switcher Button */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="relative" ref={companyRef}>
              <button
                type="button"
                onClick={() => setCompanyDropdownOpen((o) => !o)}
                className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 transition-colors text-left shadow-[0_1px_2px_rgba(0,0,0,0.02)]"
              >
                <div className="w-8 h-8 rounded-lg bg-[#8B1D24] text-white flex items-center justify-center font-bold text-xs shrink-0">
                  {companyInitials}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate max-w-[140px] sm:max-w-[210px] leading-tight">
                    {activeCompany?.name || 'Select Company'}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono truncate hidden sm:block mt-0.5">
                    GSTIN: {activeCompany?.gstin || 'Not Set'}
                  </p>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 ml-1" />
              </button>

              {companyDropdownOpen && (
                <div className="absolute left-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-xl py-2 z-50">
                  <div className="px-3.5 py-1.5 border-b border-slate-100">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Switch Active Company
                    </p>
                  </div>
                  <div className="max-h-64 overflow-y-auto py-1">
                    {companies.map((comp) => {
                      const isSelected = comp._id === activeCompany?._id;
                      return (
                        <button
                          key={comp._id}
                          onClick={() => {
                            switchCompany(comp._id);
                            setCompanyDropdownOpen(false);
                          }}
                          className={`w-full px-3.5 py-2.5 flex items-start justify-between gap-2 text-left hover:bg-slate-50 transition-colors ${
                            isSelected ? 'bg-[#8B1D24]/5' : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">{comp.name}</p>
                            <p className="text-xs text-slate-500 font-mono mt-0.5">{comp.gstin}</p>
                            <p className="text-[11px] text-slate-400">
                              State {comp.stateCode} · {comp.stateName}
                            </p>
                          </div>
                          {isSelected && <Check className="w-4 h-4 text-[#8B1D24] mt-1 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                  <div className="border-t border-slate-100 pt-1.5 px-2">
                    <button
                      onClick={() => {
                        setCompanyDropdownOpen(false);
                        navigate('/company');
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#8B1D24] hover:bg-[#8B1D24]/5 flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Manage / Add GSTIN Companies
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Center: Global Search Bar (max-w-xl h-11 rounded-xl) with ⌘K badge */}
          <div className="hidden md:block flex-1 max-w-xl relative" ref={searchRef}>
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => searchResults && setSearchOpen(true)}
                placeholder="Search invoices, shops, products…"
                className="w-full h-11 pl-10 pr-14 text-sm bg-slate-50/80 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15 focus:border-[#8B1D24] focus:bg-white transition-all"
              />
              <kbd className="absolute right-3 px-1.5 py-0.5 text-[11px] font-semibold text-slate-400 bg-white border border-slate-200 rounded-md shadow-[0_1px_0_rgba(0,0,0,0.03)]">
                ⌘K
              </kbd>
            </div>

            {searchOpen && searchResults && (
              <div className="absolute left-0 right-0 mt-2 bg-white border border-slate-200 rounded-xl shadow-xl p-2 z-50 max-h-80 overflow-y-auto">
                {searchResults.invoices?.length === 0 &&
                searchResults.shops?.length === 0 &&
                searchResults.products?.length === 0 ? (
                  <p className="text-xs text-slate-500 p-3 text-center">
                    No matching records in {activeCompany?.name}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {searchResults.invoices?.length > 0 && (
                      <div>
                        <p className="text-[10px] font-semibold uppercase text-slate-400 px-2 py-1">Invoices</p>
                        {searchResults.invoices.map((inv) => (
                          <button
                            key={inv._id}
                            onClick={() => {
                              setSearchOpen(false);
                              navigate(`/invoices?search=${encodeURIComponent(inv.invoiceNumber)}`);
                            }}
                            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-slate-50 text-left text-xs"
                          >
                            <div>
                              <span className="font-semibold text-slate-900">{inv.invoiceNumber}</span>
                              <span className="text-slate-500 ml-2">{inv.shopName}</span>
                            </div>
                            <span className="font-medium text-slate-700 tabular-nums">
                              {formatINR(inv.grandTotal)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.shops?.length > 0 && (
                      <div>
                        <p className="text-[10px] font-semibold uppercase text-slate-400 px-2 py-1">Shops</p>
                        {searchResults.shops.map((shop) => (
                          <button
                            key={shop._id}
                            onClick={() => {
                              setSearchOpen(false);
                              navigate('/shops');
                            }}
                            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-slate-50 text-left text-xs"
                          >
                            <span className="font-medium text-slate-900">{shop.name}</span>
                            <span className="text-slate-500 tabular-nums">
                              Bal: {formatINR(shop.currentBalance)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.products?.length > 0 && (
                      <div>
                        <p className="text-[10px] font-semibold uppercase text-slate-400 px-2 py-1">Products</p>
                        {searchResults.products.map((prod) => (
                          <button
                            key={prod._id}
                            onClick={() => {
                              setSearchOpen(false);
                              navigate('/stock');
                            }}
                            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-slate-50 text-left text-xs"
                          >
                            <div>
                              <span className="font-medium text-slate-900">{prod.name}</span>
                              <span className="text-slate-400 ml-1.5 font-mono">{prod.sku}</span>
                            </div>
                            <span className="text-slate-600 tabular-nums">Stock: {prod.stockQty}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Notification Bell + User Account Menu */}
          <div className="flex items-center gap-3">
            {/* Notification Bell Icon & Dropdown */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  fetchNotifications();
                }}
                aria-label="Notifications"
                className="relative p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-slate-700 transition-colors"
              >
                <Bell className="w-[18px] h-[18px]" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#8B1D24] text-white text-[10px] font-bold flex items-center justify-center shadow-sm tabular-nums">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl shadow-xl border border-slate-200 bg-white overflow-hidden z-50">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">Notifications</span>
                      {unreadCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#8B1D24]/10 text-[#8B1D24] text-[10px] font-semibold tabular-nums">
                          {unreadCount} new
                        </span>
                      )}
                    </div>
                    {notifications.length > 0 && (
                      <button
                        type="button"
                        onClick={markAllAsRead}
                        className="text-[11px] font-semibold text-[#8B1D24] hover:underline"
                      >
                        Mark all as read
                      </button>
                    )}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-8 text-center">
                        <Bell className="w-6 h-6 text-slate-300 mx-auto mb-2" />
                        <p className="text-xs font-medium text-slate-500">
                          You&apos;re all caught up — no new alerts
                        </p>
                      </div>
                    ) : (
                      notifications.map((notif) => {
                        const isUnread = !readIds.has(notif.id);
                        const isLowStock = notif.category === 'LOW_STOCK';
                        const isOrder = notif.category === 'PENDING_ORDER';

                        const Icon = isLowStock
                          ? AlertTriangle
                          : isOrder
                          ? ClipboardList
                          : Wallet;

                        const badgeCls = isLowStock
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : isOrder
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-rose-50 text-[#8B1D24] border-rose-200';

                        return (
                          <button
                            key={notif.id}
                            type="button"
                            onClick={() => handleNotificationClick(notif)}
                            className={`w-full px-4 py-3 text-left hover:bg-slate-50 transition-colors flex items-start gap-3 ${
                              isUnread ? 'bg-[#8B1D24]/[0.02]' : ''
                            }`}
                          >
                            <div
                              className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${badgeCls}`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-semibold text-slate-900 truncate">
                                  {notif.title}
                                </p>
                                {isUnread && (
                                  <span className="w-2 h-2 rounded-full bg-[#8B1D24] shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                                {notif.message}
                              </p>
                              <p className="text-[10px] text-slate-400 mt-1">
                                {formatDate(notif.timestamp)}
                              </p>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Account Menu */}
            <div className="relative" ref={profileRef}>
              <button
                onClick={() => setProfileMenuOpen((o) => !o)}
                className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1.5 rounded-xl hover:bg-slate-100 transition-colors"
              >
                <div className="w-9 h-9 rounded-full bg-[#12161f] text-white flex items-center justify-center text-xs font-bold shrink-0">
                  {userInitial}
                </div>
                <div className="hidden sm:block text-left">
                  <p className="text-xs font-semibold text-slate-900 leading-tight">{user?.name || 'Admin User'}</p>
                  <p className="text-[11px] text-slate-500 capitalize">
                    {user?.role === 'admin' ? 'Admin' : user?.role || 'Admin'}
                  </p>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-400" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-50">
                  <div className="px-4 py-2 border-b border-slate-100">
                    <p className="text-sm font-semibold text-slate-900">{user?.name}</p>
                    <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                  </div>
                  <button
                    onClick={handleLogout}
                    className="w-full px-4 py-2 text-left text-sm text-[#8B1D24] hover:bg-rose-50 flex items-center gap-2 font-medium"
                  >
                    <LogOut className="w-4 h-4" />
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-8 py-6 flex flex-col">
          <div className="flex-1">
            <Outlet key={activeCompany?._id || 'none'} />
          </div>

          <footer className="mt-10 pt-5 border-t border-slate-200/80 text-center text-xs text-slate-500 no-print">
            © 2026 TechLuminix Private Limited. All rights reserved. ·{' '}
            <a
              href="https://techluminix.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#8B1D24] hover:underline"
            >
              Made by TechLuminix
            </a>
          </footer>
        </main>
      </div>
    </div>
  );
}

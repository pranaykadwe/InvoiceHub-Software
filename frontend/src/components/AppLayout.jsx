import { useState, useEffect, useRef, useCallback } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  Search,
  ChevronDown,
  LogOut,
  Menu,
  Check,
  Building2,
  Bell,
  AlertTriangle,
  ClipboardList,
  Wallet,
  User,
  Camera,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { formatDate, formatINR } from '../utils/formatters';
import Sidebar, { getCompanyInitials } from './Sidebar';

function compressAvatarImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 256;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round((img.width || maxDim) * scale));
        const height = Math.max(1, Math.round((img.height || maxDim) * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const webpUrl = canvas.toDataURL('image/webp', 0.85);
        const dataUrl = webpUrl.startsWith('data:image/webp')
          ? webpUrl
          : canvas.toDataURL('image/jpeg', 0.85);
        resolve(dataUrl);
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to load selected image'));
    };
    img.src = objectUrl;
  });
}

export default function AppLayout() {
  const { user, companies, activeCompany, switchCompany, logout, updateAvatar } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [companyDropdownOpen, setCompanyDropdownOpen] = useState(false);
  const [companySearch, setCompanySearch] = useState('');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);

  const [notifications, setNotifications] = useState([]);
  const [readIds, setReadIds] = useState(() => new Set());

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);

  const companyRef = useRef(null);
  const profileRef = useRef(null);
  const searchRef = useRef(null);
  const searchInputRef = useRef(null);
  const avatarInputRef = useRef(null);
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

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    setAvatarUploading(true);
    try {
      const compressed = await compressAvatarImage(file);
      await updateAvatar(compressed);
    } catch (err) {
      console.error('Failed to update profile photo:', err);
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setProfileMenuOpen(false);
    setAvatarUploading(true);
    try {
      await updateAvatar('');
    } catch (err) {
      console.error('Failed to remove profile photo:', err);
    } finally {
      setAvatarUploading(false);
    }
  };

  const companyInitials = getCompanyInitials(activeCompany?.name);
  const userInitial = user?.name?.trim()?.charAt(0)?.toUpperCase() || 'A';

  const filteredCompanies = companies.filter((comp) => {
    const q = companySearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (comp.name || '').toLowerCase().includes(q) ||
      (comp.gstin || '').toLowerCase().includes(q)
    );
  });

  const unreadBadgeText = unreadCount > 9 ? '9+' : String(unreadCount);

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
        {/* Sticky Top Header */}
        <header className="no-print sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/80">
          <div className="flex h-16 items-center gap-2 px-3 sm:h-[76px] sm:gap-4 sm:px-6">
            {/* Mobile Sidebar Trigger */}
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="cursor-pointer rounded-xl p-2.5 text-slate-700 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Company Switcher & Popover Dropdown */}
            <div className="relative min-w-0" ref={companyRef}>
              <button
                type="button"
                aria-label="Switch company"
                aria-expanded={companyDropdownOpen}
                onClick={() => setCompanyDropdownOpen((o) => !o)}
                className="flex min-w-0 cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-slate-50"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#8B1D24]/10 text-sm font-bold text-[#8B1D24]">
                  {companyInitials}
                </div>
                <div className="min-w-0">
                  <p className="max-w-[220px] truncate text-sm font-semibold leading-tight text-slate-900 xl:max-w-[280px]">
                    {activeCompany?.name || 'Select Company'}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    GSTIN: {activeCompany?.gstin || 'Not Set'}
                  </p>
                </div>
                <ChevronDown className="ml-0.5 h-4 w-4 shrink-0 text-slate-400" />
              </button>

              {companyDropdownOpen && (
                <div className="absolute left-0 z-40 mt-2 w-[min(92vw,360px)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                  {/* Top Search Box */}
                  <div className="border-b border-slate-100 p-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={companySearch}
                        onChange={(e) => setCompanySearch(e.target.value)}
                        placeholder="Search company…"
                        className="h-9 w-full rounded-lg bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#8B1D24]/40"
                      />
                    </div>
                  </div>

                  {/* Company List */}
                  <div className="max-h-80 overflow-y-auto py-1">
                    {filteredCompanies.length === 0 ? (
                      <p className="px-3 py-4 text-center text-xs text-slate-500">
                        No matching companies
                      </p>
                    ) : (
                      filteredCompanies.map((comp) => {
                        const isSelected = comp._id === activeCompany?._id;
                        return (
                          <button
                            key={comp._id}
                            type="button"
                            onClick={() => {
                              switchCompany(comp._id);
                              setCompanySearch('');
                              setCompanyDropdownOpen(false);
                            }}
                            className={`flex w-full cursor-pointer items-center justify-between gap-2.5 px-3 py-2 text-left transition-colors hover:bg-slate-50 ${
                              isSelected ? 'bg-red-50/40' : ''
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#8B1D24]/10 text-xs font-bold text-[#8B1D24]">
                                {getCompanyInitials(comp.name)}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-slate-800">
                                  {comp.name}
                                </p>
                                <p className="truncate text-xs text-slate-500">
                                  {comp.gstin || 'No GSTIN'}
                                </p>
                              </div>
                            </div>
                            {isSelected && <Check className="h-4 w-4 shrink-0 text-[#8B1D24]" />}
                          </button>
                        );
                      })
                    )}
                  </div>

                  {/* Footer Action */}
                  <div className="border-t border-slate-100 p-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCompanySearch('');
                        setCompanyDropdownOpen(false);
                        navigate('/companies');
                      }}
                      className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-[#8B1D24] transition-colors hover:bg-red-50/70"
                    >
                      <Building2 className="h-4 w-4" />
                      View all companies
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Center: Global Search */}
            <div className="flex flex-1 justify-center" ref={searchRef}>
              <div className="relative hidden w-full max-w-xl md:block">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => searchResults && setSearchOpen(true)}
                  placeholder="Search invoices, shops, products…"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-14 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#8B1D24] focus:outline-none focus:ring-2 focus:ring-[#8B1D24]/15"
                />
                <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-slate-400 lg:block">
                  ⌘K
                </kbd>

                {searchOpen && searchResults && (
                  <div className="absolute left-0 right-0 z-50 mt-2 max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                    {searchResults.invoices?.length === 0 &&
                    searchResults.shops?.length === 0 &&
                    searchResults.products?.length === 0 ? (
                      <p className="p-3 text-center text-xs text-slate-500">
                        No matching records in {activeCompany?.name}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {searchResults.invoices?.length > 0 && (
                          <div>
                            <p className="px-2 py-1 text-[10px] font-semibold uppercase text-slate-400">
                              Invoices
                            </p>
                            {searchResults.invoices.map((inv) => (
                              <button
                                key={inv._id}
                                type="button"
                                onClick={() => {
                                  setSearchOpen(false);
                                  navigate(`/invoices?search=${encodeURIComponent(inv.invoiceNumber)}`);
                                }}
                                className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-slate-50"
                              >
                                <div>
                                  <span className="font-semibold text-slate-900">{inv.invoiceNumber}</span>
                                  <span className="ml-2 text-slate-500">{inv.shopName}</span>
                                </div>
                                <span className="font-medium tabular-nums text-slate-700">
                                  {formatINR(inv.grandTotal)}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                        {searchResults.shops?.length > 0 && (
                          <div>
                            <p className="px-2 py-1 text-[10px] font-semibold uppercase text-slate-400">
                              Shops
                            </p>
                            {searchResults.shops.map((shop) => (
                              <button
                                key={shop._id}
                                type="button"
                                onClick={() => {
                                  setSearchOpen(false);
                                  navigate('/clients');
                                }}
                                className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-slate-50"
                              >
                                <span className="font-medium text-slate-900">{shop.name}</span>
                                <span className="tabular-nums text-slate-500">
                                  Bal: {formatINR(shop.currentBalance)}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                        {searchResults.products?.length > 0 && (
                          <div>
                            <p className="px-2 py-1 text-[10px] font-semibold uppercase text-slate-400">
                              Products
                            </p>
                            {searchResults.products.map((prod) => (
                              <button
                                key={prod._id}
                                type="button"
                                onClick={() => {
                                  setSearchOpen(false);
                                  navigate('/stock');
                                }}
                                className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-slate-50"
                              >
                                <div>
                                  <span className="font-medium text-slate-900">{prod.name}</span>
                                  <span className="ml-1.5 font-mono text-slate-400">{prod.sku}</span>
                                </div>
                                <span className="tabular-nums text-slate-600">
                                  Stock: {prod.stockQty}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Mobile Search Trigger + Notifications + Account Menu */}
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              {/* Mobile Search Trigger */}
              <button
                type="button"
                aria-label="Search"
                onClick={() => {
                  setMobileSearchOpen((prev) => !prev);
                  setTimeout(() => searchInputRef.current?.focus(), 50);
                }}
                className="cursor-pointer rounded-xl p-2.5 text-slate-700 hover:bg-slate-100 md:hidden"
              >
                <Search className="h-[22px] w-[22px]" />
              </button>

              {/* Notifications Button */}
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((o) => !o);
                    fetchNotifications();
                  }}
                  aria-label="Notifications"
                  className="relative cursor-pointer rounded-xl p-2.5 text-slate-700 transition-colors hover:bg-slate-100"
                >
                  <Bell className="h-[22px] w-[22px]" />
                  {unreadCount > 0 && (
                    <span className="absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#8B1D24] px-1 text-[10px] font-bold text-white ring-2 ring-white tabular-nums">
                      {unreadBadgeText}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900">Notifications</span>
                        {unreadCount > 0 && (
                          <span className="rounded-full bg-[#8B1D24]/10 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#8B1D24]">
                            {unreadCount} new
                          </span>
                        )}
                      </div>
                      {notifications.length > 0 && (
                        <button
                          type="button"
                          onClick={markAllAsRead}
                          className="cursor-pointer text-[11px] font-semibold text-[#8B1D24] hover:underline"
                        >
                          Mark all as read
                        </button>
                      )}
                    </div>

                    <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <div className="px-4 py-8 text-center">
                          <Bell className="mx-auto mb-2 h-6 w-6 text-slate-300" />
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
                              className={`flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                                isUnread ? 'bg-[#8B1D24]/[0.02]' : ''
                              }`}
                            >
                              <div
                                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${badgeCls}`}
                              >
                                <Icon className="h-3.5 w-3.5" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="truncate text-xs font-semibold text-slate-900">
                                    {notif.title}
                                  </p>
                                  {isUnread && (
                                    <span className="h-2 w-2 shrink-0 rounded-full bg-[#8B1D24]" />
                                  )}
                                </div>
                                <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
                                  {notif.message}
                                </p>
                                <p className="mt-1 text-[10px] text-slate-400">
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

              {/* Vertical Divider */}
              <div className="hidden h-8 w-px bg-slate-200 sm:block" />

              {/* Account Menu */}
              <div className="relative" ref={profileRef}>
                <div className="flex items-center gap-2.5 rounded-xl py-1.5 pl-1 pr-2 transition-colors hover:bg-slate-100">
                  <div className="relative inline-block shrink-0">
                    <button
                      type="button"
                      aria-label="Account menu"
                      onClick={() => setProfileMenuOpen((o) => !o)}
                      className="flex h-10 w-10 cursor-pointer items-center justify-center overflow-hidden rounded-full bg-slate-800 text-sm font-semibold text-white"
                    >
                      {user?.avatarUrl ? (
                        <img
                          src={user.avatarUrl}
                          alt={user?.name || 'User avatar'}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        userInitial
                      )}
                    </button>
                    <button
                      type="button"
                      title="Change profile photo"
                      aria-label="Change profile photo"
                      disabled={avatarUploading}
                      onClick={(e) => {
                        e.stopPropagation();
                        avatarInputRef.current?.click();
                      }}
                      className="absolute -bottom-1 -right-1 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-white text-slate-800 shadow-md ring-1 ring-slate-200 transition-colors hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60"
                    >
                      <Camera className="h-3 w-3" />
                    </button>
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarChange}
                      className="hidden"
                    />
                  </div>
                  <button
                    type="button"
                    aria-label="Account menu"
                    aria-expanded={profileMenuOpen}
                    onClick={() => setProfileMenuOpen((o) => !o)}
                    className="flex cursor-pointer items-center gap-2 text-left"
                  >
                    <div className="hidden sm:block">
                      <p className="text-sm font-semibold leading-tight text-slate-900">
                        {user?.name || 'Admin User'}
                      </p>
                      <p className="text-xs capitalize text-slate-500">
                        {user?.role === 'admin' ? 'Admin' : user?.role || 'Admin'}
                      </p>
                    </div>
                    <ChevronDown className="h-4 w-4 text-slate-400" />
                  </button>
                </div>

                {profileMenuOpen && (
                  <div className="absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl">
                    <div className="border-b border-slate-100 px-4 py-2.5">
                      <p className="text-sm font-semibold text-slate-900">{user?.name}</p>
                      <p className="truncate text-xs text-slate-500">{user?.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        navigate('/profile');
                      }}
                      className="flex w-full cursor-pointer items-center gap-2.5 px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <User className="h-4 w-4 text-slate-400" />
                      My Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setCompanyDropdownOpen(true);
                      }}
                      className="flex w-full cursor-pointer items-center gap-2.5 px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <Building2 className="h-4 w-4 text-slate-400" />
                      Switch Company
                    </button>
                    {user?.avatarUrl && (
                      <button
                        type="button"
                        disabled={avatarUploading}
                        onClick={handleRemoveAvatar}
                        className="flex w-full cursor-pointer items-center gap-2.5 px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <Trash2 className="h-4 w-4 text-slate-400" />
                        Remove Photo
                      </button>
                    )}
                    <div className="my-1 border-t border-slate-100" />
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full cursor-pointer items-center gap-2.5 px-4 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50/70"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Mobile Search Bar Drawer */}
          {mobileSearchOpen && (
            <div className="border-t border-slate-100 bg-white px-3 py-2.5 md:hidden">
              <div className="relative flex items-center gap-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search invoices, shops, products…"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-9 text-sm text-slate-900 focus:border-[#8B1D24] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setMobileSearchOpen(false);
                    setSearchQuery('');
                  }}
                  aria-label="Close search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </header>

        {/* Page Content */}
        <main className="flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-8 py-6 flex flex-col">
          <div className="flex-1">
            <Outlet key={activeCompany?._id || 'none'} />
          </div>

          <footer className="mt-10 pt-5 border-t border-slate-200/80 text-center text-xs text-slate-500 no-print">
            © 2026 Foremark Technologies. All rights reserved. ·{' '}
            <a
              href="https://foremarktechnologies.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#8B1D24] hover:underline"
            >
              Made by Foremark Technologies
            </a>
          </footer>
        </main>
      </div>
    </div>
  );
}

import ProfileBilling from '../components/ProfileBilling';
import { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, User, Mail, Phone, Shield, Building2, Camera, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { compressAvatarImage } from '../utils/avatar';

export default function ProfilePage() {
  const { user, activeCompany, companies, updateAvatar } = useAuth();
  const avatarInputRef = useRef(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState('');

  const initial = user?.name?.trim()?.charAt(0)?.toUpperCase() || 'A';
  const contactSubtitle = user?.email || (user?.phone ? `+91 ${user.phone}` : '');

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    setAvatarError('');
    setAvatarUploading(true);
    try {
      const compressed = await compressAvatarImage(file);
      await updateAvatar(compressed);
    } catch (err) {
      setAvatarError(err.response?.data?.message || err.message || 'Failed to update profile photo.');
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarError('');
    setAvatarUploading(true);
    try {
      await updateAvatar('');
    } catch (err) {
      setAvatarError(err.response?.data?.message || err.message || 'Failed to remove profile photo.');
    } finally {
      setAvatarUploading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5">
        <nav className="mb-1 flex items-center gap-1.5 text-xs text-slate-500">
          <Link to="/" className="hover:text-slate-800">
            Dashboard
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          <span className="font-medium text-slate-700">My Profile</span>
        </nav>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
          My Profile
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Your account details and active InvoiceHub workspace access.
        </p>
      </div>

      <ProfileBilling company={activeCompany} />
      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-center gap-4">
            <div className="relative inline-block shrink-0">
              {user?.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user?.name || 'User avatar'}
                  className="h-16 w-16 rounded-full object-cover ring-2 ring-slate-200"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-900 text-xl font-bold text-white">
                  {initial}
                </div>
              )}
              <button
                type="button"
                title="Change profile photo"
                aria-label="Change profile photo"
                disabled={avatarUploading}
                onClick={() => avatarInputRef.current?.click()}
                className="absolute -bottom-1 -right-1 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-white text-slate-800 shadow-md ring-1 ring-slate-200 transition-colors hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60"
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarChange}
                className="hidden"
              />
            </div>

            <div>
              <h2 className="text-lg font-bold text-slate-900">{user?.name || 'Admin User'}</h2>
              {contactSubtitle && <p className="text-sm text-slate-500">{contactSubtitle}</p>}
            </div>
          </div>

          {user?.avatarUrl && (
            <button
              type="button"
              disabled={avatarUploading}
              onClick={handleRemoveAvatar}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5 text-slate-400" />
              Remove Photo
            </button>
          )}
        </div>

        {avatarError && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-[#8B1D24]">
            {avatarError}
          </div>
        )}

        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
            <dt className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <User className="h-3.5 w-3.5" />
              Full Name
            </dt>
            <dd className="mt-1 font-semibold text-slate-900">{user?.name || '—'}</dd>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
            <dt className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <Phone className="h-3.5 w-3.5" />
              Phone Number
            </dt>
            <dd className="mt-1 font-semibold text-slate-900">
              {user?.phone ? `+91 ${user.phone}` : '—'}
            </dd>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
            <dt className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <Mail className="h-3.5 w-3.5" />
              Email Address
            </dt>
            <dd className="mt-1 font-semibold text-slate-900">{user?.email || '—'}</dd>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
            <dt className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <Shield className="h-3.5 w-3.5" />
              Role
            </dt>
            <dd className="mt-1 font-semibold capitalize text-slate-900">
              {user?.role === 'admin' ? 'Admin' : user?.role || 'Admin'}
            </dd>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 sm:col-span-2">
            <dt className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <Building2 className="h-3.5 w-3.5" />
              Active Company ({companies?.length || 1} total)
            </dt>
            <dd className="mt-1 font-semibold text-slate-900">
              {activeCompany?.name || 'No company selected'}
            </dd>
            {activeCompany?.gstin && (
              <p className="mt-0.5 font-mono text-xs text-slate-500">
                GSTIN: {activeCompany.gstin}
              </p>
            )}
          </div>
        </dl>

        <div className="mt-5 flex justify-end border-t border-slate-100 pt-4">
          <Link
            to="/companies"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#8B1D24] px-4 text-sm font-medium text-white shadow-sm hover:bg-[#73161C]"
          >
            <Building2 className="h-4 w-4" />
            Manage Companies
          </Link>
        </div>
      </div>
    </div>
  );
}

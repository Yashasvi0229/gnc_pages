import React, { useState, useRef, useEffect } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { Bell, ChevronDown, User, Settings as SettingsIcon, LogOut } from 'lucide-react';
import clsx from 'clsx';
import useAuth from '../../hooks/useAuth';
import { authApi } from '../../services/api';

/**
 * Top Navigation Bar per spec section 2.2:
 * - Fixed, 64px height
 * - Left: GNC Logo + text "GNC Invoice Automation"
 * - Center: Nav links — Dashboard | Invoices | Clients | Rules | Settings
 * - Right: Notifications bell + User avatar dropdown (Profile, Settings, Sign Out)
 * - Active nav link highlighted with bottom border in primary color
 */
export default function TopNav() {
  const { user, isAdmin, clearSession } = useAuth();
  const navigate = useNavigate();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const menuRef = useRef();

  useEffect(() => {
    const onDoc = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const handleSignOut = async () => {
    try {
      await authApi.signOut();
    } catch (e) {
      /* proceed with client-side clear */
    }
    clearSession();
    navigate('/login', { replace: true });
  };

  const navItems = [
    { to: '/dashboard', label: 'Dashboard' },
    { to: '/invoices', label: 'Invoices' },
    // Client Master & Billing Rules are Admin-only per spec 10 & 11 headings
    ...(isAdmin
      ? [
          { to: '/clients', label: 'Clients' },
          { to: '/rules', label: 'Rules' },
        ]
      : []),
    { to: '/settings', label: 'Settings' },
  ];

  return (
    <header className="fixed top-0 left-0 right-0 h-16 bg-white border-b border-slate-200 z-40">
      <div className="h-full max-w-[1440px] mx-auto flex items-center px-6">
        {/* Left: Logo + text */}
        <Link to="/dashboard" className="flex items-center gap-2 min-w-[280px]">
          <div className="h-9 w-9 rounded-md bg-primary flex items-center justify-center text-white font-bold">
            G
          </div>
          <span className="text-body font-semibold text-slate-900">
            GNC Invoice Automation
          </span>
        </Link>

        {/* Center: nav links */}
        <nav className="flex items-center gap-1 flex-1 justify-center">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/dashboard'}
              className={({ isActive }) =>
                clsx(
                  'relative px-4 py-2 text-body font-medium transition-colors',
                  isActive
                    ? 'text-primary'
                    : 'text-slate-600 hover:text-slate-900'
                )
              }
            >
              {({ isActive }) => (
                <>
                  {item.label}
                  {isActive && (
                    <span className="absolute -bottom-3 left-2 right-2 h-0.5 bg-primary rounded" />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Right: Bell + User */}
        <div className="flex items-center gap-2 min-w-[280px] justify-end">
          <button
            className="p-2 rounded-md hover:bg-slate-100 text-slate-600 relative"
            aria-label="Notifications"
          >
            <Bell className="h-5 w-5" />
          </button>

          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setUserMenuOpen(!userMenuOpen)}
              className="flex items-center gap-2 p-1.5 pr-2 rounded-md hover:bg-slate-100"
            >
              {user?.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt=""
                  className="h-7 w-7 rounded-full object-cover"
                />
              ) : (
                <div className="h-7 w-7 rounded-full bg-primary-100 text-primary flex items-center justify-center text-small font-semibold">
                  {(user?.name || 'U').charAt(0)}
                </div>
              )}
              <ChevronDown className="h-4 w-4 text-slate-500" />
            </button>

            {userMenuOpen && (
              <div className="absolute right-0 mt-1 w-56 rounded-md border border-slate-200 bg-white shadow-lg py-1">
                <div className="px-3 py-2 border-b border-slate-100">
                  <p className="text-body font-medium text-slate-900 truncate">
                    {user?.name || 'User'}
                  </p>
                  <p className="text-small text-slate-500 truncate">
                    {user?.email}
                  </p>
                </div>
                <button
                  onClick={() => {
                    setUserMenuOpen(false);
                    navigate('/settings');
                  }}
                  className="w-full text-left px-3 py-2 text-body hover:bg-slate-50 flex items-center gap-2"
                >
                  <User className="h-4 w-4" />
                  Profile
                </button>
                <button
                  onClick={() => {
                    setUserMenuOpen(false);
                    navigate('/settings');
                  }}
                  className="w-full text-left px-3 py-2 text-body hover:bg-slate-50 flex items-center gap-2"
                >
                  <SettingsIcon className="h-4 w-4" />
                  Settings
                </button>
                <button
                  onClick={handleSignOut}
                  className="w-full text-left px-3 py-2 text-body hover:bg-red-50 text-error flex items-center gap-2 border-t border-slate-100"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

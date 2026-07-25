import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  User,
  Mail,
  Bell,
  Settings as SettingsIcon,
  Shield,
  Info,
  Save,
  LogOut,
  AlertTriangle,
  CheckCircle,
  RefreshCw,
} from 'lucide-react';
import Button from '../components/common/Button';
import { Input, Select } from '../components/common/Input';
import Toggle from '../components/common/Toggle';
import ConfirmModal from '../components/common/ConfirmModal';
import useAuth from '../hooks/useAuth';
import { authApi, userApi } from '../services/api';
import { formatDate, formatDateTime } from '../utils/formatters';

/**
 * Screen 10 — Settings / Profile (spec section 12)
 * Route: /settings
 * Two-column layout: left sidebar with sections, right main area with details.
 */
const SECTIONS = [
  { key: 'profile', label: 'Profile', icon: User },
  { key: 'gmail', label: 'Gmail Connection', icon: Mail },
  { key: 'notifications', label: 'Notifications', icon: Bell },
  { key: 'preferences', label: 'Preferences', icon: SettingsIcon },
  { key: 'security', label: 'Security', icon: Shield },
  { key: 'about', label: 'About', icon: Info },
];

export default function Settings() {
  const { user, updateUser, clearSession } = useAuth();
  const [section, setSection] = useState('profile');
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [confirmRevokeAll, setConfirmRevokeAll] = useState(false);

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6">
      <h1 className="text-h1 text-slate-900 mb-6">Settings</h1>

      <div className="flex gap-6">
        {/* Left sidebar */}
        <nav className="w-56 shrink-0">
          <ul className="space-y-1">
            {SECTIONS.map((s) => (
              <li key={s.key}>
                <button
                  onClick={() => setSection(s.key)}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-md text-body text-left transition-colors ${
                    section === s.key
                      ? 'bg-primary text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <s.icon className="h-4 w-4" />
                  {s.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        {/* Right main content */}
        <div className="flex-1 min-w-0">
          {section === 'profile' && (
            <ProfileSection user={user} onUpdate={updateUser} />
          )}
          {section === 'gmail' && (
            <GmailSection
              user={user}
              onDisconnectClick={() => setConfirmDisconnect(true)}
            />
          )}
          {section === 'notifications' && <NotificationsSection />}
          {section === 'preferences' && <PreferencesSection />}
          {section === 'security' && (
            <SecuritySection
              onRevokeAllClick={() => setConfirmRevokeAll(true)}
            />
          )}
          {section === 'about' && <AboutSection />}
        </div>
      </div>

      <ConfirmModal
        open={confirmDisconnect}
        onClose={() => setConfirmDisconnect(false)}
        onConfirm={async () => {
          try {
            await authApi.disconnectGmail();
            toast.success('Gmail disconnected');
            updateUser({ gmail_connected: false });
          } catch {
            toast.error('Failed to disconnect');
          }
          setConfirmDisconnect(false);
        }}
        title="Disconnect Gmail?"
        message="Disconnecting will prevent new invoice generation until reconnected."
        confirmText="Disconnect"
      />

      <ConfirmModal
        open={confirmRevokeAll}
        onClose={() => setConfirmRevokeAll(false)}
        onConfirm={async () => {
          try {
            await userApi.revokeAllSessions();
            toast.success('All other sessions signed out');
          } catch {
            toast.error('Failed to sign out sessions');
          }
          setConfirmRevokeAll(false);
        }}
        title="Sign out all other sessions?"
        message="You will remain signed in on this device, but every other session will be invalidated."
        confirmText="Sign out all"
      />
    </div>
  );
}

// ============================================================================
// Profile Section — spec 12.2
// ============================================================================
function ProfileSection({ user, onUpdate }) {
  const [form, setForm] = useState({
    name: user?.name || '',
  });
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const res = await userApi.updateProfile(form);
      onUpdate(res.data);
      toast.success('Profile updated');
    } catch {
      toast.error('Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard title="Profile">
      <div className="flex items-start gap-6 mb-6">
        {user?.avatar_url ? (
          <img
            src={user.avatar_url}
            alt=""
            className="h-20 w-20 rounded-full object-cover"
          />
        ) : (
          <div className="h-20 w-20 rounded-full bg-primary-100 text-primary flex items-center justify-center text-2xl font-bold">
            {(user?.name || 'U').charAt(0)}
          </div>
        )}
        <div className="flex-1 space-y-4">
          <Input
            label="Full Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <Input
            label="Email"
            value={user?.email || ''}
            disabled
            hint="Managed by Google — cannot be edited here"
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4 mb-6 pt-4 border-t border-slate-200">
        <MetaItem label="Role" value={user?.role || 'User'} />
        <MetaItem
          label="Member Since"
          value={user?.created_at ? formatDate(user.created_at) : '—'}
        />
        <MetaItem
          label="Invoices Approved"
          value={user?.total_invoices_approved ?? 0}
        />
      </div>

      <div className="flex justify-end">
        <Button leftIcon={Save} onClick={save} loading={saving}>
          Save Changes
        </Button>
      </div>
    </SectionCard>
  );
}

// ============================================================================
// Gmail Connection — spec 12.2
// ============================================================================
function GmailSection({ user, onDisconnectClick }) {
  const [reconnecting, setReconnecting] = useState(false);

  const reconnect = async () => {
    setReconnecting(true);
    try {
      const res = await authApi.reconnectGmail();
      if (res.data?.oauth_url) {
        window.location.href = res.data.oauth_url;
      } else {
        toast.success('Gmail reconnected');
      }
    } catch {
      toast.error('Failed to reconnect');
    } finally {
      setReconnecting(false);
    }
  };

  const connected = user?.gmail_connected;

  return (
    <SectionCard title="Gmail Connection">
      <div
        className={`rounded-md border p-4 mb-4 ${
          connected
            ? 'bg-green-50 border-success/30'
            : 'bg-yellow-50 border-warning/30'
        }`}
      >
        <div className="flex items-start gap-3">
          {connected ? (
            <CheckCircle className="h-5 w-5 text-success shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="h-5 w-5 text-yellow-800 shrink-0 mt-0.5" />
          )}
          <div className="flex-1">
            <p className="text-body font-medium text-slate-900">
              {connected
                ? `Connected as ${user?.gmail_email || user?.email}`
                : 'Gmail not connected'}
            </p>
            {connected && user?.gmail_connected_at && (
              <p className="text-small text-slate-600 mt-1">
                Connected on {formatDateTime(user.gmail_connected_at)}
              </p>
            )}
            <p className="text-small text-slate-600 mt-1">
              Permissions granted: Read-only email access
            </p>
          </div>
        </div>
      </div>

      <div className="flex gap-2">
        <Button
          variant="secondary"
          leftIcon={RefreshCw}
          loading={reconnecting}
          onClick={reconnect}
        >
          {connected ? 'Reconnect' : 'Connect'}
        </Button>
        {connected && (
          <Button
            variant="dangerText"
            leftIcon={LogOut}
            onClick={onDisconnectClick}
          >
            Disconnect
          </Button>
        )}
      </div>

      {connected && (
        <p className="text-small text-slate-500 mt-3">
          Disconnecting will prevent new invoice generation until reconnected.
        </p>
      )}
    </SectionCard>
  );
}

// ============================================================================
// Notifications — spec 12.2
// ============================================================================
function NotificationsSection() {
  const qc = useQueryClient();

  const q = useQuery({
    queryKey: ['user-notifications'],
    queryFn: () =>
      userApi
        .updateNotifications({}) // no-op; if backend supports GET use it instead
        .then((r) => r.data)
        .catch(() => ({
          email: true,
          in_app: true,
          types: {
            invoice_complete: true,
            weekly_summary: true,
            flagged_pending: true,
            system_updates: false,
          },
        })),
  });

  const [prefs, setPrefs] = useState(null);
  React.useEffect(() => {
    if (q.data) setPrefs(q.data);
  }, [q.data]);

  const update = async (patch) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    try {
      await userApi.updateNotifications(next);
    } catch {
      toast.error('Failed to update notifications');
    }
  };

  if (!prefs) return <SectionCard title="Notifications">Loading…</SectionCard>;

  return (
    <SectionCard title="Notifications">
      <div className="space-y-4">
        <Toggle
          checked={prefs.email}
          onChange={(v) => update({ email: v })}
          label="Email notifications"
          description="Receive updates by email"
        />
        <Toggle
          checked={prefs.in_app}
          onChange={(v) => update({ in_app: v })}
          label="In-app notifications"
          description="Show notifications in the top bar bell"
        />

        <div className="pt-4 border-t border-slate-200">
          <p className="text-body font-medium text-slate-800 mb-3">
            Notification types
          </p>
          <div className="space-y-3">
            <CheckboxRow
              checked={prefs.types?.invoice_complete}
              onChange={(v) =>
                update({ types: { ...prefs.types, invoice_complete: v } })
              }
              label="Invoice generation complete"
            />
            <CheckboxRow
              checked={prefs.types?.weekly_summary}
              onChange={(v) =>
                update({ types: { ...prefs.types, weekly_summary: v } })
              }
              label="Weekly summary"
            />
            <CheckboxRow
              checked={prefs.types?.flagged_pending}
              onChange={(v) =>
                update({ types: { ...prefs.types, flagged_pending: v } })
              }
              label="Flagged items pending review"
            />
            <CheckboxRow
              checked={prefs.types?.system_updates}
              onChange={(v) =>
                update({ types: { ...prefs.types, system_updates: v } })
              }
              label="System updates"
            />
          </div>
        </div>
      </div>
    </SectionCard>
  );
}

// ============================================================================
// Preferences — spec 12.2
// ============================================================================
function PreferencesSection() {
  const [prefs, setPrefs] = useState({
    default_currency: 'CAD',
    date_format: 'DD/MM/YYYY',
    time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    default_dashboard_filter: 'This Month',
  });
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await userApi.updatePreferences(prefs);
      toast.success('Preferences saved');
    } catch {
      toast.error('Failed to save preferences');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard title="Preferences">
      <div className="grid grid-cols-2 gap-3">
        <Select
          label="Default Currency"
          value={prefs.default_currency}
          onChange={(e) =>
            setPrefs({ ...prefs, default_currency: e.target.value })
          }
        >
          <option>CAD</option>
          <option>USD</option>
          <option>INR</option>
        </Select>
        <Select
          label="Date Format"
          value={prefs.date_format}
          onChange={(e) => setPrefs({ ...prefs, date_format: e.target.value })}
        >
          <option>DD/MM/YYYY</option>
          <option>MM/DD/YYYY</option>
          <option>YYYY-MM-DD</option>
        </Select>
        <Input
          label="Time Zone"
          value={prefs.time_zone}
          onChange={(e) => setPrefs({ ...prefs, time_zone: e.target.value })}
        />
        <Select
          label="Default Dashboard Filter"
          value={prefs.default_dashboard_filter}
          onChange={(e) =>
            setPrefs({ ...prefs, default_dashboard_filter: e.target.value })
          }
        >
          <option>Last 7 days</option>
          <option>Last 30 days</option>
          <option>This Month</option>
          <option>All time</option>
        </Select>
      </div>
      <div className="flex justify-end mt-4">
        <Button leftIcon={Save} onClick={save} loading={saving}>
          Save
        </Button>
      </div>
    </SectionCard>
  );
}

// ============================================================================
// Security — spec 12.2
// ============================================================================
function SecuritySection({ onRevokeAllClick }) {
  const sessionsQ = useQuery({
    queryKey: ['sessions'],
    queryFn: () => userApi.getSessions().then((r) => r.data),
  });

  const sessions = sessionsQ.data?.items || [];

  return (
    <SectionCard title="Security">
      <div className="mb-6">
        <h4 className="text-body font-semibold text-slate-800 mb-3">
          Active sessions
        </h4>
        <div className="border border-slate-200 rounded-md divide-y divide-slate-200">
          {sessionsQ.isLoading ? (
            <div className="p-4 text-body text-slate-500">Loading…</div>
          ) : sessions.length === 0 ? (
            <div className="p-4 text-body text-slate-500">
              No active sessions found.
            </div>
          ) : (
            sessions.map((s) => (
              <div
                key={s.id}
                className="p-4 flex items-center justify-between"
              >
                <div>
                  <p className="text-body font-medium text-slate-900">
                    {s.device || 'Unknown device'}
                    {s.is_current && (
                      <span className="ml-2 text-small text-success">
                        (this device)
                      </span>
                    )}
                  </p>
                  <p className="text-small text-slate-500">
                    {s.location || 'Unknown location'} · Last active{' '}
                    {formatDateTime(s.last_active)}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
        <div className="mt-3">
          <Button
            variant="dangerText"
            leftIcon={LogOut}
            onClick={onRevokeAllClick}
          >
            Sign out all other sessions
          </Button>
        </div>
      </div>

      <div className="pt-4 border-t border-slate-200">
        <h4 className="text-body font-semibold text-slate-800 mb-2">
          Two-factor authentication
        </h4>
        <p className="text-body text-slate-600">
          Two-factor authentication is managed through your Google account.
        </p>
      </div>
    </SectionCard>
  );
}

// ============================================================================
// About — spec 12.2
// ============================================================================
function AboutSection() {
  return (
    <SectionCard title="About">
      <dl className="space-y-3 text-body">
        <MetaItem label="App version" value="1.0.0" />
        <MetaItem label="Last updated" value="25 July 2026" />
        <div className="pt-3 border-t border-slate-200 space-y-2">
          <p>
            <a href="/terms" className="text-primary hover:underline">
              Terms of Service
            </a>
          </p>
          <p>
            <a href="/privacy" className="text-primary hover:underline">
              Privacy Policy
            </a>
          </p>
          <p>
            <a href="mailto:support@gnc.example" className="text-primary hover:underline">
              Support contact
            </a>
          </p>
          <p>
            <a href="/report-bug" className="text-primary hover:underline">
              Report a bug
            </a>
          </p>
        </div>
      </dl>
    </SectionCard>
  );
}

function SectionCard({ title, children }) {
  return (
    <div className="bg-white rounded-lg border border-slate-200 shadow-card p-6">
      <h2 className="text-h2 text-slate-900 mb-4 pb-2 border-b border-slate-200">
        {title}
      </h2>
      {children}
    </div>
  );
}

function MetaItem({ label, value }) {
  return (
    <div>
      <p className="text-small text-slate-500">{label}</p>
      <p className="text-body font-medium text-slate-900 mt-0.5">{value}</p>
    </div>
  );
}

function CheckboxRow({ checked, onChange, label }) {
  return (
    <label className="flex items-center gap-2 text-body text-slate-700">
      <input
        type="checkbox"
        checked={!!checked}
        onChange={(e) => onChange(e.target.checked)}
        className="rounded border-slate-300 text-primary focus:ring-primary"
      />
      {label}
    </label>
  );
}

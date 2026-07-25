import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import Button from '../components/common/Button';
import useAuth from '../hooks/useAuth';
import { authApi } from '../services/api';

/**
 * Screen 1 — Login (spec section 3)
 * Route: /login
 * Access: Public (unauthenticated users only)
 * Purpose: Sign in with Google to access Gmail for invoice processing.
 */
export default function Login() {
  const { isAuthenticated, setSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Spec 3.5: Show session expired toast if user is redirected here from a protected route.
  // (This must run before the early return to satisfy Rules of Hooks.)
  useEffect(() => {
    const from = location.state?.from;
    if (from && from.pathname !== '/login') {
      // Toast is shown by api.js interceptor for 401; here only for navigation guard cases.
    }
  }, [location.state]);

  // Spec 3.4: Already Logged In → Auto-redirect to /dashboard
  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      // Frontend triggers Google OAuth. The actual OAuth flow is expected
      // to be implemented via Google Identity Services (GIS) or a redirect
      // to the backend which handles the callback and returns a JWT.
      //
      // For dev integration, we call a placeholder endpoint. Once the
      // real GIS SDK is loaded, replace this with:
      //   window.google.accounts.oauth2.initTokenClient({...}).requestAccessToken()
      // and forward the resulting id_token to authApi.googleLogin().
      const response = await authApi.googleLogin('DEV_PLACEHOLDER_ID_TOKEN');
      const { user, access_token } = response.data;
      setSession({ user, token: access_token });
      toast.success(`Welcome, ${user.name || 'user'}`);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      const msg =
        err?.response?.data?.detail || 'Login failed. Please try again.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Error banner (spec 3.4 error state) */}
      {error && (
        <div className="bg-red-50 border-b border-error/20 px-6 py-3 flex items-center justify-between">
          <p className="text-body text-error">{error}</p>
          <button
            onClick={handleGoogleLogin}
            className="text-small text-error font-medium hover:underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* Center content */}
      <div className="flex-1 flex flex-col items-center justify-center px-4">
        <div className="w-full max-w-md">
          {/* Top section (center-aligned) — spec 3.2 */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center h-16 w-16 rounded-2xl bg-primary text-white text-3xl font-bold mb-4 shadow-md">
              G
            </div>
            <h1 className="text-h1 text-primary mb-2">
              GNC Invoice Automation System
            </h1>
            <p className="text-body text-slate-600">
              Streamline your invoice preparation with AI-powered automation
            </p>
          </div>

          {/* Login card — spec 3.2 */}
          <div className="bg-white rounded-lg shadow-md border border-slate-200 p-8">
            <h2 className="text-h2 text-slate-900 mb-1">Welcome</h2>
            <p className="text-body text-slate-500 mb-6">Sign in to continue</p>

            <Button
              onClick={handleGoogleLogin}
              loading={loading}
              disabled={loading}
              fullWidth
              size="lg"
              variant="primary"
              leftIcon={loading ? undefined : GoogleIcon}
            >
              {loading ? 'Signing in…' : 'Sign in with Google'}
            </Button>

            <p className="text-small text-slate-500 text-center mt-4">
              By signing in, you agree to our{' '}
              <a href="/terms" className="text-primary hover:underline">
                Terms of Service
              </a>{' '}
              and{' '}
              <a href="/privacy" className="text-primary hover:underline">
                Privacy Policy
              </a>
            </p>
          </div>
        </div>
      </div>

      {/* Footer — spec 3.2 */}
      <footer className="py-4 text-center">
        <p className="text-small text-slate-500">
          © 2026 GNC Group. All rights reserved.
        </p>
        <p className="text-small text-slate-400">v1.0.0</p>
      </footer>
    </div>
  );
}

// Google "G" mark as SVG
function GoogleIcon(props) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

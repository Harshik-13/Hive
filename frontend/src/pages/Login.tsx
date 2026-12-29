import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../store/AuthContext';
import { useNavigate } from 'react-router-dom';
import { env } from '../utils/env';
import type { GoogleCredentialResponse } from '../types/google-accounts';

export default function Login() {
  const googleButtonRef = useRef<HTMLDivElement>(null);
  const signingInRef = useRef(false);
  const { loginWithGoogle, isAuthenticated, tokenScope, registrationStatus } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isAuthenticated && !signingInRef.current) {
      if (tokenScope === 'onboarding') {
        navigate(registrationStatus === 'profile_incomplete' ? '/onboarding' : '/pending-approval', { replace: true });
      } else {
        navigate('/', { replace: true });
      }
    }
  }, [isAuthenticated, tokenScope, registrationStatus, navigate]);

  const handleGoogleCredential = async (response: GoogleCredentialResponse) => {
    signingInRef.current = true;
    setLoading(true);
    setError('');
    try {
      const result = await loginWithGoogle(response.credential);
      if (result.tokenScope === 'onboarding') {
        navigate(result.needsOnboarding || result.registrationStatus === 'profile_incomplete' ? '/onboarding' : '/pending-approval', { replace: true });
      } else {
        navigate('/', { replace: true });
      }
    } catch (err: unknown) {
      signingInRef.current = false;
      const apiErr = err as { message?: string };
      setError(apiErr?.message || 'Sign-in failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!env.googleClientId) return;

    const renderButton = () => {
      const gsi = window.google?.accounts?.id;
      if (!gsi || !googleButtonRef.current) return;
      gsi.initialize({
        client_id: env.googleClientId,
        callback: handleGoogleCredential,
        auto_select: false,
      });
      const width = googleButtonRef.current.clientWidth;
      gsi.renderButton(googleButtonRef.current, {
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        ...(width > 0 ? { width } : {}),
      });
    };

    const loadGoogleScript = () => {
      const existing = document.getElementById('gsi-client-script');
      if (existing) {
        renderButton();
        return;
      }
      const script = document.createElement('script');
      script.id = 'gsi-client-script';
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = renderButton;
      document.head.appendChild(script);
    };

    loadGoogleScript();
  }, []);

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: 'var(--bg)' }}>
      <section
        style={{
          width: '100%',
          maxWidth: 448,
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius-lg)',
          padding: 32,
          display: 'flex',
          flexDirection: 'column',
          gap: 24,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink)' }} aria-hidden="true">
            <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
              <polygon points="14,2 24.39,8 24.39,20 14,26 3.61,20 3.61,8" stroke="#171717" strokeWidth="1.5" strokeLinejoin="round" />
              <polygon points="14,8.5 18.76,11.25 18.76,16.75 14,19.5 9.24,16.75 9.24,11.25" stroke="#171717" strokeWidth="1.5" strokeLinejoin="round" />
            </svg>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h1 style={{ fontSize: 28, fontWeight: 500, letterSpacing: '-0.02em', lineHeight: 1.15, color: 'var(--ink)', margin: 0 }}>
              Hive
            </h1>
            <p style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--ink-soft)', margin: 0 }}>
              Workspace attendance and session logbook for VNR VJIET
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {env.googleClientId ? (
            <div ref={googleButtonRef} style={{ width: '100%', minHeight: 40, display: 'flex', justifyContent: 'center' }} />
          ) : (
            <p style={{ color: 'var(--ink-soft)', fontSize: 14, margin: 0 }}>
              Google Sign-In is not configured.
            </p>
          )}

          <p style={{ fontSize: 12, lineHeight: 1.4, color: 'var(--ink-faint)', fontFamily: 'var(--font-mono)', margin: 0 }}>
            Restricted to @vnrvjiet.in and approved @gmail.com accounts
          </p>

          {error && (
            <div className="hive-alert-error" role="alert" style={{ fontSize: 13 }}>
              {error}
            </div>
          )}
        </div>

        <footer style={{ borderTop: '1px solid var(--line)', paddingTop: 16, display: 'flex', alignItems: 'center', gap: 16 }}>
          <button
            type="button"
            onClick={() => navigate('/terms')}
            style={{ background: 'none', border: 'none', padding: 0, width: 'auto', display: 'inline', whiteSpace: 'nowrap', flexShrink: 0, color: 'var(--ink-soft)', fontFamily: 'var(--font-mono)', fontSize: 12, cursor: 'pointer' }}
          >
            Terms of Service
          </button>
          <span style={{ color: 'var(--ink-faint)' }} aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => navigate('/privacy')}
            style={{ background: 'none', border: 'none', padding: 0, width: 'auto', display: 'inline', whiteSpace: 'nowrap', flexShrink: 0, color: 'var(--ink-soft)', fontFamily: 'var(--font-mono)', fontSize: 12, cursor: 'pointer' }}
          >
            Privacy Policy
          </button>
        </footer>
      </section>

      {loading && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(247,247,245,.92)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
          zIndex: 70,
        }}>
          <div style={{
            width: 28,
            height: 28,
            border: '2px solid var(--line-strong)',
            borderTopColor: 'var(--ink)',
            borderRadius: '50%',
            animation: 'spin .8s linear infinite',
          }} />
          <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>Signing in...</span>
        </div>
      )}
    </div>
  );
}

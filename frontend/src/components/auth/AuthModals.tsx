import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, User as UserIcon } from 'lucide-react';
import { PixelFolderIcon, PixelInfoIcon } from '@/components/retro/PixelIcons';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';
import { useAuth } from '@/context/AuthContext';
import { UserRole } from '@/types/tracex';

interface AuthModalsProps {
  mode: 'login' | 'signup' | null;
  onClose: () => void;
  onSwitchMode: (mode: 'login' | 'signup') => void;
}

export const AuthModals: React.FC<AuthModalsProps> = ({ mode, onClose, onSwitchMode }) => {
  const { login, signup, quickDemoLogin } = useAuth();
  const navigate = useNavigate();

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [forgotNotice, setForgotNotice] = useState(false);

  // Signup form state
  const [fullName, setFullName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [accountRole, setAccountRole] = useState<UserRole>('investigator');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!mode) return null;

  const routeForRole = (role: UserRole) =>
    role === 'investigator' ? '/investigator/dashboard' : '/user/dashboard';

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!loginEmail.trim() || !loginPassword.trim()) {
      setError('Please enter both your email address and password.');
      return;
    }
    setLoading(true);
    try {
      const user = await login({ email: loginEmail, password: loginPassword });
      onClose();
      navigate(routeForRole(user.role));
    } finally {
      setLoading(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!fullName.trim() || !signupEmail.trim() || !signupPassword) {
      setError('All fields are required to create a TraceX account.');
      return;
    }
    if (signupPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (signupPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const user = await signup({
        fullName,
        email: signupEmail,
        password: signupPassword,
        role: accountRole,
      });
      onClose();
      navigate(routeForRole(user.role));
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemo = (role: UserRole) => {
    const user = quickDemoLogin(role);
    onClose();
    navigate(routeForRole(user.role));
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#18254A]/65 flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div className="w-full max-w-md my-auto" onClick={(e) => e.stopPropagation()}>
        {mode === 'login' ? (
          <RetroWindow
            title="TraceX Login — System Access"
            icon={<PixelInfoIcon size={16} />}
            titleBarVariant="navy"
            onClose={onClose}
            statusText="Mock Authentication Mode • Ready for Backend API"
          >
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div className="bg-[#FFFDF5] win95-inset p-3 flex items-start gap-2.5 text-xs">
                <PixelInfoIcon size={20} className="shrink-0 mt-0.5" />
                <div>
                  <p className="font-mono font-bold text-[#18254A]">
                    Select a Quick Demo Session or Sign In
                  </p>
                  <div className="flex flex-wrap gap-2 mt-2">
                    <RetroButton
                      type="button"
                      size="sm"
                      variant="primary"
                      onClick={() => handleQuickDemo('investigator')}
                    >
                      Demo: Investigator
                    </RetroButton>
                    <RetroButton
                      type="button"
                      size="sm"
                      variant="paper"
                      onClick={() => handleQuickDemo('user')}
                    >
                      Demo: General User
                    </RetroButton>
                  </div>
                </div>
              </div>

              {error && (
                <div className="bg-[#FCE8E6] border border-[#C9382B] px-3 py-2 text-xs font-mono text-[#C9382B]">
                  {error}
                </div>
              )}

              {forgotNotice && (
                <div className="bg-[#FFF8C5] border border-[#D4B85A] px-3 py-2 text-xs font-mono text-[#242424]">
                  Password reset requires a connected backend mail service. Use a Quick Demo button
                  above to enter immediately.
                </div>
              )}

              <div className="space-y-1">
                <label className="block font-mono text-xs font-bold text-[#18254A]">
                  Email Address
                </label>
                <input
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="detective@tracex.org"
                  className="w-full win95-inset px-3 py-2 text-sm bg-[#FFFDF5] focus:outline-none focus:ring-2 focus:ring-[#243F88]"
                />
              </div>

              <div className="space-y-1">
                <label className="block font-mono text-xs font-bold text-[#18254A]">
                  Password
                </label>
                <input
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full win95-inset px-3 py-2 text-sm bg-[#FFFDF5] focus:outline-none focus:ring-2 focus:ring-[#243F88]"
                />
              </div>

              <div className="flex items-center justify-between text-xs">
                <label className="inline-flex items-center gap-2 font-mono cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="accent-[#18254A]"
                  />
                  Remember Me
                </label>
                <button
                  type="button"
                  onClick={() => setForgotNotice(true)}
                  className="font-mono text-[#243F88] underline hover:text-[#C9382B]"
                >
                  Forgot Password?
                </button>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row gap-2">
                <RetroButton type="submit" variant="primary" className="flex-1" disabled={loading}>
                  {loading ? 'Authenticating...' : 'Login'}
                </RetroButton>
                <RetroButton
                  type="button"
                  variant="default"
                  onClick={() => {
                    setError(null);
                    onSwitchMode('signup');
                  }}
                >
                  Create an Account
                </RetroButton>
              </div>
            </form>
          </RetroWindow>
        ) : (
          <RetroWindow
            title="Create TraceX Account — Registration"
            icon={<PixelFolderIcon size={16} />}
            titleBarVariant="purple"
            onClose={onClose}
            statusText="Choose Investigator or General User role"
          >
            <form onSubmit={handleSignupSubmit} className="space-y-3.5">
              {error && (
                <div className="bg-[#FCE8E6] border border-[#C9382B] px-3 py-2 text-xs font-mono text-[#C9382B]">
                  {error}
                </div>
              )}

              <div>
                <label className="block font-mono text-xs font-bold text-[#18254A] mb-1.5">
                  Account Type
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setAccountRole('investigator')}
                    className={`p-3 text-left transition-all border-2 ${
                      accountRole === 'investigator'
                        ? 'bg-[#FFFDF5] border-[#C9382B] shadow-[3px_3px_0_#18254A]'
                        : 'bg-[#E2E2DE] border-[#868682] hover:bg-[#FFFDF5]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <ShieldCheck className="w-5 h-5 text-[#C9382B]" />
                      <span className="font-mono text-[10px] font-bold uppercase text-[#18254A]">
                        {accountRole === 'investigator' ? '[SELECTED]' : 'ROLE'}
                      </span>
                    </div>
                    <p className="font-mono text-xs font-bold text-[#18254A]">Investigator</p>
                    <p className="text-[11px] text-[#555551] leading-tight mt-0.5">
                      Full control room, Knowledge Graph &amp; Suspects.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAccountRole('user')}
                    className={`p-3 text-left transition-all border-2 ${
                      accountRole === 'user'
                        ? 'bg-[#FFFDF5] border-[#243F88] shadow-[3px_3px_0_#7136B8]'
                        : 'bg-[#E2E2DE] border-[#868682] hover:bg-[#FFFDF5]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <UserIcon className="w-5 h-5 text-[#243F88]" />
                      <span className="font-mono text-[10px] font-bold uppercase text-[#18254A]">
                        {accountRole === 'user' ? '[SELECTED]' : 'ROLE'}
                      </span>
                    </div>
                    <p className="font-mono text-xs font-bold text-[#18254A]">General User</p>
                    <p className="text-[11px] text-[#555551] leading-tight mt-0.5">
                      Upload files, inspect analysis &amp; track history.
                    </p>
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block font-mono text-xs font-bold text-[#18254A]">Full Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Det. Alex Mercer"
                  className="w-full win95-inset px-3 py-1.5 text-sm bg-[#FFFDF5] focus:outline-none focus:ring-2 focus:ring-[#7136B8]"
                />
              </div>

              <div className="space-y-1">
                <label className="block font-mono text-xs font-bold text-[#18254A]">
                  Email Address
                </label>
                <input
                  type="email"
                  value={signupEmail}
                  onChange={(e) => setSignupEmail(e.target.value)}
                  placeholder="alex@tracex.org"
                  className="w-full win95-inset px-3 py-1.5 text-sm bg-[#FFFDF5] focus:outline-none focus:ring-2 focus:ring-[#7136B8]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="block font-mono text-xs font-bold text-[#18254A]">
                    Password
                  </label>
                  <input
                    type="password"
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                    placeholder="Min 6 chars"
                    className="w-full win95-inset px-3 py-1.5 text-sm bg-[#FFFDF5] focus:outline-none focus:ring-2 focus:ring-[#7136B8]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-mono text-xs font-bold text-[#18254A]">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="w-full win95-inset px-3 py-1.5 text-sm bg-[#FFFDF5] focus:outline-none focus:ring-2 focus:ring-[#7136B8]"
                  />
                </div>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row gap-2">
                <RetroButton type="submit" variant="purple" className="flex-1" disabled={loading}>
                  {loading ? 'Provisioning Workspace...' : 'Create Account'}
                </RetroButton>
                <RetroButton
                  type="button"
                  variant="default"
                  onClick={() => {
                    setError(null);
                    onSwitchMode('login');
                  }}
                >
                  Back to Login
                </RetroButton>
              </div>
            </form>
          </RetroWindow>
        )}
      </div>
    </div>
  );
};

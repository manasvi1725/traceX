import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Navbar } from '@/components/landing/Navbar';
import { CrimeBoard } from '@/components/landing/CrimeBoard';
import { LandingSections } from '@/components/landing/LandingSections';
import { AuthModals } from '@/components/auth/AuthModals';
import { useAuth } from '@/context/AuthContext';

export const LandingPage: React.FC = () => {
  const [authMode, setAuthMode] = useState<'login' | 'signup' | null>(null);
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const requestedMode = new URLSearchParams(location.search).get('auth');
    if (requestedMode === 'login' || requestedMode === 'signup') {
      setAuthMode(requestedMode);
    }
  }, [location.search]);

  // Returning authenticated users can jump directly or stay if exploring;
  // per spec: "Returning authenticated users can be redirected to their respective dashboard."
  useEffect(() => {
    if (user) {
      navigate('/investigator/dashboard', { replace: true });
    }
  }, [user, navigate]);

  const handleExplore = () => {
    const el = document.getElementById('how-it-works');
    el?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen paper-texture flex flex-col">
      <Navbar onOpenAuth={setAuthMode} />

      <main className="flex-1">
        <CrimeBoard
          onStartInvestigating={() => setAuthMode('signup')}
          onExplorePlatform={handleExplore}
        />
        <LandingSections onOpenAuth={setAuthMode} />
      </main>

      <AuthModals
        mode={authMode}
        onClose={() => setAuthMode(null)}
        onSwitchMode={(m) => setAuthMode(m)}
      />
    </div>
  );
};

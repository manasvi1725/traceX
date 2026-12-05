import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { DetectiveMagnifier, PixelFolderIcon } from '@/components/retro/PixelIcons';
import { RetroButton } from '@/components/retro/RetroWindow';
import { useAuth } from '@/context/AuthContext';
import { useNavigate } from 'react-router-dom';

interface NavbarProps {
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onOpenAuth }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();

  const handleGoDashboard = () => {
    if (!user) return;
    navigate(user.role === 'investigator' ? '/investigator/dashboard' : '/user/dashboard');
  };

  return (
    <header className="sticky top-0 z-40 border-b-2 border-[#18254A] bg-[#F3F0E8]/95 backdrop-blur-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Left: Logo + icon + tagline */}
        <a href="#top" className="flex items-center gap-3 group shrink-0">
          <div className="relative w-10 h-10 win95-panel flex items-center justify-center bg-[#FFFDF5] group-hover:bg-[#EAE3D2] transition-colors">
            <DetectiveMagnifier size={24} />
            <span className="absolute -bottom-1 -right-1">
              <PixelFolderIcon size={14} />
            </span>
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <span className="font-serif font-extrabold text-xl tracking-tight text-[#18254A]">
                TRACE<span className="text-[#C9382B]">X</span>
              </span>
              <span className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono bg-[#18254A] text-[#FFFDF5] uppercase tracking-widest">
                v2.4
              </span>
            </div>
            <p className="text-[11px] font-mono text-[#555551] tracking-wide">
              Digital Evidence Intelligence
            </p>
          </div>
        </a>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#242424]">
          <a href="#top" className="hover:text-[#C9382B] transition-colors font-mono text-xs uppercase tracking-wider">
            Home
          </a>
          <a href="#how-it-works" className="hover:text-[#C9382B] transition-colors font-mono text-xs uppercase tracking-wider">
            How It Works
          </a>
          <a href="#features" className="hover:text-[#C9382B] transition-colors font-mono text-xs uppercase tracking-wider">
            Features
          </a>
          <a href="#about" className="hover:text-[#C9382B] transition-colors font-mono text-xs uppercase tracking-wider">
            About
          </a>
        </nav>

        {/* Auth Actions */}
        <div className="hidden md:flex items-center gap-2.5">
          {user ? (
            <RetroButton variant="primary" size="sm" onClick={handleGoDashboard}>
              Open {user.role === 'investigator' ? 'Control Room' : 'User Portal'} →
            </RetroButton>
          ) : (
            <>
              <RetroButton variant="default" size="sm" onClick={() => onOpenAuth('login')}>
                Login
              </RetroButton>
              <RetroButton variant="danger" size="sm" onClick={() => onOpenAuth('signup')}>
                Sign Up
              </RetroButton>
            </>
          )}
        </div>

        {/* Mobile menu toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="md:hidden win95-btn p-2 text-[#18254A]"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#868682] bg-[#EAE3D2] px-4 py-4 space-y-3">
          <div className="flex flex-col gap-2 font-mono text-xs uppercase tracking-wider">
            <a href="#top" onClick={() => setMobileOpen(false)} className="py-1.5 border-b border-[#C6C6C2]">
              Home
            </a>
            <a href="#how-it-works" onClick={() => setMobileOpen(false)} className="py-1.5 border-b border-[#C6C6C2]">
              How It Works
            </a>
            <a href="#features" onClick={() => setMobileOpen(false)} className="py-1.5 border-b border-[#C6C6C2]">
              Features
            </a>
            <a href="#about" onClick={() => setMobileOpen(false)} className="py-1.5 border-b border-[#C6C6C2]">
              About
            </a>
          </div>
          <div className="flex items-center gap-2 pt-1">
            {user ? (
              <RetroButton variant="primary" size="sm" className="w-full" onClick={handleGoDashboard}>
                Open Dashboard
              </RetroButton>
            ) : (
              <>
                <RetroButton
                  variant="default"
                  size="sm"
                  className="flex-1"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenAuth('login');
                  }}
                >
                  Login
                </RetroButton>
                <RetroButton
                  variant="danger"
                  size="sm"
                  className="flex-1"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenAuth('signup');
                  }}
                >
                  Sign Up
                </RetroButton>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

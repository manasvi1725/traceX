import React from 'react';
import { SignIn, SignUp } from '@clerk/react';
import { PixelFolderIcon, PixelInfoIcon } from '@/components/retro/PixelIcons';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';
import { useAuth } from '@/context/AuthContext';

interface AuthModalsProps {
  mode: 'login' | 'signup' | null;
  onClose: () => void;
  onSwitchMode: (mode: 'login' | 'signup') => void;
}

export const AuthModals: React.FC<AuthModalsProps> = ({ mode, onClose, onSwitchMode }) => {
  const { configurationError } = useAuth();

  if (!mode) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#18254A]/65 flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div className="w-full max-w-md my-auto" onClick={(event) => event.stopPropagation()}>
        <RetroWindow
          title={mode === 'login' ? 'TraceX Login — System Access' : 'Create TraceX Account'}
          icon={mode === 'login' ? <PixelInfoIcon size={16} /> : <PixelFolderIcon size={16} />}
          titleBarVariant={mode === 'login' ? 'navy' : 'purple'}
          onClose={onClose}
          statusText="Sign-in secured by Clerk"
        >
          {configurationError ? (
            <div className="bg-[#FCE8E6] border border-[#C9382B] px-3 py-2 text-xs font-mono text-[#C9382B]">
              {configurationError}
            </div>
          ) : (
            <>
              <div className="flex justify-center">
                {mode === 'login' ? (
                  <SignIn
                    routing="hash"
                    fallbackRedirectUrl="/investigator/dashboard"
                    signUpUrl="/?auth=signup"
                  />
                ) : (
                  <SignUp
                    routing="hash"
                    fallbackRedirectUrl="/investigator/dashboard"
                    signInUrl="/?auth=login"
                  />
                )}
              </div>
              <div className="mt-3 text-center">
                <RetroButton
                  type="button"
                  variant="default"
                  size="sm"
                  onClick={() => onSwitchMode(mode === 'login' ? 'signup' : 'login')}
                >
                  {mode === 'login' ? 'Create an Account' : 'Back to Login'}
                </RetroButton>
              </div>
            </>
          )}
        </RetroWindow>
      </div>
    </div>
  );
};

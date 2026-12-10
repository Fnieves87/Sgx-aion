/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Shared Owner Authentication Modal for GalaxyNexusView and ShowcaseGalleryView.
 */

import React, { useState } from 'react';
import { Key, X } from 'lucide-react';
import { storageManager } from '../services/storage-manager';
import { soundEngine } from '../services/sound-effects';

interface OwnerAuthModalProps {
  isOpen: boolean;
  subtitle: string;
  onClose: () => void;
  onAuthenticated: () => void;
}

export const OwnerAuthModal: React.FC<OwnerAuthModalProps> = ({
  isOpen,
  subtitle,
  onClose,
  onAuthenticated
}) => {
  const [passcodeAttempt, setPasscodeAttempt] = useState<string>('');
  const [authError, setAuthError] = useState<string>('');

  if (!isOpen) return null;

  const isFirstSetup = !storageManager.hasConfiguredPasscode();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isFirstSetup) {
      if (storageManager.setupInitialPasscode(passcodeAttempt)) {
        setPasscodeAttempt('');
        setAuthError('');
        soundEngine.playRingCollectSound();
        onAuthenticated();
        onClose();
      } else {
        setAuthError('La clave debe tener al menos 4 caracteres.');
        soundEngine.playPulseSound();
      }
      return;
    }

    if (storageManager.verifyPasscode(passcodeAttempt)) {
      setPasscodeAttempt('');
      setAuthError('');
      soundEngine.playRingCollectSound();
      onAuthenticated();
      onClose();
    } else {
      setAuthError('Código incorrecto. Verifica tu clave de propietario.');
      soundEngine.playPulseSound();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-auth-title"
    >
      <div className="max-w-md w-full bg-[#0a121e] border border-[#32527B] rounded-2xl p-6 shadow-2xl relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar modal de acceso de propietario"
          className="absolute top-3 right-3 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-white rounded-lg"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-4 pr-10">
          <div className="p-3 rounded-xl bg-amber-500/20 border border-amber-500/50 text-[#FDCC0D]">
            <Key className="w-6 h-6" />
          </div>
          <div>
            <h3 id="owner-auth-title" className="text-lg font-heading font-bold text-white">
              {isFirstSetup ? 'Configurar Clave de Propietario' : 'Acceso de Propietario'}
            </h3>
            <p className="text-xs text-slate-400 font-mono-telemetry">{subtitle}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="owner-passcode-input"
              className="block text-xs font-mono-telemetry text-slate-300 mb-1.5"
            >
              {isFirstSetup
                ? 'Crea una clave privada de administrador (mínimo 4 caracteres):'
                : 'Contraseña de Administrador:'}
            </label>
            <input
              id="owner-passcode-input"
              type="password"
              value={passcodeAttempt}
              onChange={(e) => setPasscodeAttempt(e.target.value)}
              placeholder={isFirstSetup ? 'Define tu clave privada...' : 'Introduce tu clave...'}
              className="w-full px-3 py-2.5 min-h-[44px] rounded-lg bg-slate-900 border border-slate-700 text-white font-mono-telemetry text-base focus:outline-none focus:border-[#FDCC0D]"
              autoFocus
            />
          </div>

          {authError && (
            <p className="text-xs text-red-400 font-mono-telemetry" role="alert">
              {authError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 min-h-[44px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-mono-telemetry"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 min-h-[44px] rounded-lg bg-gradient-to-r from-[#FDCC0D] to-amber-500 text-black font-heading font-black text-xs hover:brightness-110"
            >
              {isFirstSetup ? 'Guardar y Desbloquear' : 'Desbloquear'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

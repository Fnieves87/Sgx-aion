/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * SGX Audio Player HUD
 * Provides real-time FFT telemetry bars, Play/Pause, Mute, Volume control,
 * and displays the active Cloudflare R2 zone soundtrack.
 */

import React, { useEffect, useState } from 'react';
import { soundEngine, MusicTrackId } from '../services/sound-effects';
import { CLOUDFLARE_AUDIO_TRACKS } from '../config/cloudflare-assets';
import { Volume2, VolumeX, Play, Pause } from 'lucide-react';

interface AudioPlayerHUDProps {
  isMuted: boolean;
  onToggleMute: () => void;
}

export const AudioPlayerHUD: React.FC<AudioPlayerHUDProps> = ({ isMuted, onToggleMute }) => {
  const [currentTrack, setCurrentTrack] = useState<MusicTrackId>('PartOne');
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [volume, setVolume] = useState<number>(0.7);

  // Audio Telemetry (FFT) bars
  const [telemetry, setTelemetry] = useState({ bass: 0.1, mids: 0.1, highs: 0.1, peak: 0.1 });

  useEffect(() => {
    const interval = setInterval(() => {
      const data = soundEngine.getAudioTelemetry();
      setTelemetry(data);
      const track = soundEngine.getCurrentTrack();
      setCurrentTrack(track);
      setIsPlaying(track !== 'None');
    }, 120);

    return () => clearInterval(interval);
  }, []);

  const handleTogglePlay = () => {
    soundEngine.initContext();
    if (isPlaying) {
      soundEngine.stopMusic();
      setIsPlaying(false);
    } else {
      soundEngine.playMusicTrack(soundEngine.getLastRequestedTrack(), false);
      setIsPlaying(true);
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    soundEngine.setVolume(val);
  };

  const trackLabel =
    currentTrack === 'None'
      ? 'Música en Pausa'
      : CLOUDFLARE_AUDIO_TRACKS[currentTrack].label;

  return (
    <div className="fixed bottom-4 right-6 z-40 bg-[#09111e]/90 border border-[#32527B]/60 p-2.5 px-4 rounded-2xl shadow-2xl flex items-center gap-3 select-none text-xs font-mono-telemetry">
      {/* FFT Dynamic Animated Bars */}
      <div className="flex items-end gap-1 h-5 w-8">
        <div
          className="w-1.5 rounded-t bg-[#00FFFF] transition-all duration-100"
          style={{ height: `${Math.max(15, telemetry.bass * 100)}%` }}
        />
        <div
          className="w-1.5 rounded-t bg-[#FDCC0D] transition-all duration-100"
          style={{ height: `${Math.max(15, telemetry.mids * 100)}%` }}
        />
        <div
          className="w-1.5 rounded-t bg-emerald-400 transition-all duration-100"
          style={{ height: `${Math.max(15, telemetry.highs * 100)}%` }}
        />
        <div
          className="w-1.5 rounded-t bg-purple-400 transition-all duration-100"
          style={{ height: `${Math.max(15, telemetry.peak * 100)}%` }}
        />
      </div>

      {/* Current Track Info */}
      <div className="hidden sm:block">
        <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
          CANAL DE AUDIO
        </div>
        <div className="text-xs text-white font-heading font-semibold max-w-[200px] truncate">
          {trackLabel}
        </div>
      </div>

      {/* Play/Pause Button */}
      <button
        type="button"
        onClick={handleTogglePlay}
        className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-[#FDCC0D] transition-all active:scale-95"
        title={isPlaying ? 'Pausar Música' : 'Reanudar Música'}
      >
        {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-[#FDCC0D]" />}
      </button>

      {/* Mute Button */}
      <button
        type="button"
        onClick={onToggleMute}
        className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all active:scale-95"
        title={isMuted ? 'Activar Sonido' : 'Silenciar'}
      >
        {isMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
      </button>

      {/* Volume Slider */}
      <input
        type="range"
        min="0"
        max="1"
        step="0.05"
        value={volume}
        onChange={handleVolumeChange}
        className="w-16 accent-[#FDCC0D] hidden md:block cursor-pointer"
        title={`Volumen: ${Math.round(volume * 100)}%`}
      />
    </div>
  );
};

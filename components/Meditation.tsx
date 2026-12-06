
import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, Square, Activity, Wind, Zap, Clock, ChevronRight, Gauge, Headphones, Radio, Volume2, VolumeX } from 'lucide-react';

interface BinauralSession {
  name: string;
  freq: number;
  label: string;
  desc: string;
  longDesc: string;
  duration: string;
  durationSec: number;
  carrier: number;
  mode: 'healing' | 'cognitive' | 'cosmic';
}

const Meditation: React.FC = () => {
  const [selectedSession, setSelectedSession] = useState<number>(2); // 10Hz Alpha as default
  const [isPlaying, setIsPlaying] = useState(false);
  const [syncRate, setSyncRate] = useState(99.9);
  const [timeLeft, setTimeLeft] = useState(0);
  const [volume, setVolume] = useState(0.5);
  const [activeMode, setActiveMode] = useState<'all' | 'healing' | 'cognitive' | 'cosmic'>('all');
  
  const audioCtxRef = useRef<AudioContext | null>(null);
  const leftOscRef = useRef<OscillatorNode | null>(null);
  const rightOscRef = useRef<OscillatorNode | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const sessions: BinauralSession[] = [
    { name: 'DELTA', freq: 2, label: '2HZ', desc: 'RESTORATIVE FREQUENCY FOR RECOVERY.', longDesc: 'Induces deep, dreamless sleep and triggers the release of human growth hormones. Ideal for physical healing and cellular regeneration.', duration: '20M', durationSec: 1200, carrier: 150, mode: 'healing' },
    { name: 'THETA', freq: 6, label: '6HZ', desc: 'LUCID AWARENESS & CREATIVITY.', longDesc: 'The gateway to your subconscious. Perfect for deep meditation, vivid visualization, and accessing the flow state of creativity.', duration: '15M', durationSec: 900, carrier: 180, mode: 'cognitive' },
    { name: 'ALPHA', freq: 10, label: '10HZ', desc: 'RELAXED FOCUS & PEAK COGNITION.', longDesc: 'Enhances memory, stabilizes emotions, and promotes a state of light relaxation. The optimal state for learning and high-level problem solving.', duration: '12M', durationSec: 720, carrier: 200, mode: 'cognitive' },
    { name: 'BETA', freq: 15, label: '15HZ', desc: 'ACTIVE PROCESSING & SHARPENING.', longDesc: 'Increases alertness, concentration, and logical thinking. Used for analytical tasks and maintaining high levels of energy and presence.', duration: '10M', durationSec: 600, carrier: 220, mode: 'cognitive' },
    { name: 'GAMMA', freq: 40, label: '40HZ', desc: 'PEAK SPIRITUAL AWARENESS.', longDesc: 'Associated with high-level information processing, cognitive enhancement, and moments of genius or spiritual transcendence.', duration: '8M', durationSec: 480, carrier: 250, mode: 'cosmic' },
    { name: 'SOLFEGGIO 174HZ', freq: 174, label: '174HZ', desc: 'PAIN RELIEF & SECURITY.', longDesc: 'Acts as a natural anesthetic, giving organs a sense of security and safety. Focuses on the physical body to relieve pain and tension.', duration: '11M', durationSec: 660, carrier: 174.5, mode: 'healing' },
    { name: 'SOLFEGGIO 285HZ', freq: 285, label: '285HZ', desc: 'FIELD INFLUENCE & HEALING.', longDesc: 'Helps return tissue to its original form. Influences energy fields to send signals to restructure damaged organs and systems.', duration: '14M', durationSec: 840, carrier: 285.5, mode: 'healing' },
    { name: 'SOLFEGGIO 396HZ', freq: 396, label: '396HZ', desc: 'LIBERATING GUILT & FEAR.', longDesc: 'Turns grief into joy and liberates the mind from guilt and fear. Helps clear subconscious blockages related to self-worth.', duration: '18M', durationSec: 1080, carrier: 396.5, mode: 'cosmic' },
    { name: 'SOLFEGGIO 417HZ', freq: 417, label: '417HZ', desc: 'FACILITATING CHANGE.', longDesc: 'Clears traumatic experiences and facilitates positive changes. Helps in undoing situations that have been negatively programmed.', duration: '15M', durationSec: 900, carrier: 417.5, mode: 'healing' },
    { name: 'SOLFEGGIO 528HZ', freq: 528, label: '528HZ', desc: 'DNA REPAIR & TRANSFORMATION.', longDesc: 'Known as the "Love Frequency". Promotes transformation, DNA repair, and increased clarity of mind and awakening.', duration: '25M', durationSec: 1500, carrier: 528.5, mode: 'healing' },
    { name: 'SOLFEGGIO 639HZ', freq: 639, label: '639HZ', desc: 'HARMONIZING RELATIONSHIPS.', longDesc: 'Enables creation of harmonious interpersonal relationships. Used for dealing with relationship problems in family and society.', duration: '12M', durationSec: 720, carrier: 639.5, mode: 'healing' },
    { name: 'SOLFEGGIO 741HZ', freq: 741, label: '741HZ', desc: 'CLEANSING & DETOX.', longDesc: 'Leads to a healthier, simpler life. Cleanses cells from different kinds of electromagnetic radiations and toxins.', duration: '10M', durationSec: 600, carrier: 741.5, mode: 'healing' },
    { name: 'SOLFEGGIO 852HZ', freq: 852, label: '852HZ', desc: 'RETURNING TO SPIRITUAL ORDER.', longDesc: 'Awakens intuition and allows the self to return to spiritual order. Opens the person up for spiritual experiences.', duration: '16M', durationSec: 960, carrier: 852.5, mode: 'cosmic' },
    { name: 'SOLFEGGIO 963HZ', freq: 963, label: '963HZ', desc: 'DIVINE CONSCIOUSNESS.', longDesc: 'Direct connection to light and all-encompassing spirit. Activates the pineal gland and returns the system to its highest vibration.', duration: '20M', durationSec: 1200, carrier: 963.5, mode: 'cosmic' },
    { name: 'EARTH PULSE', freq: 7.83, label: '7.82-Schumann', desc: 'SCHUMANN RESONANCE.', longDesc: 'The heartbeat of mother Earth. Synchronizes your brain with the planet\'s natural electromagnetic field for deep grounding.', duration: '30M', durationSec: 1800, carrier: 136.1, mode: 'cosmic' },
    { name: 'JOY WAVE', freq: 12, label: '12HZ', desc: 'JOY STIMULANT & FOCUS FLUID.', longDesc: 'A premium frequency engineered to guide brainwaves into low Beta/high Alpha to stimulate positive dopamine release and cognitive focus.', duration: '15M', durationSec: 900, carrier: 288, mode: 'cognitive' },
    { name: 'DEEP ASTRAL TRAVEL', freq: 4, label: '4HZ', desc: 'OUT-OF-BODY EXPERIENCE.', longDesc: 'A deep boundary Theta wave that facilitates heavy dream states, astral projection, and lucid programming environments.', duration: '31M', durationSec: 1860, carrier: 144, mode: 'cosmic' },
    { name: 'COSMIC BREATH', freq: 111, label: '111HZ', desc: 'CELLULAR COHERENCE & HEALING.', longDesc: 'An advanced frequency aligning organs, relaxing bodily tension, and establishing pristine cellular alignment.', duration: '22M', durationSec: 1320, carrier: 222, mode: 'healing' },
  ];

  useEffect(() => {
    setTimeLeft(sessions[selectedSession].durationSec);
  }, [selectedSession]);

  const stopAudio = () => {
    if (leftOscRef.current) {
      leftOscRef.current.stop();
      leftOscRef.current.disconnect();
    }
    if (rightOscRef.current) {
      rightOscRef.current.stop();
      rightOscRef.current.disconnect();
    }
    if (masterGainRef.current) {
      masterGainRef.current.disconnect();
    }
    leftOscRef.current = null;
    rightOscRef.current = null;
    masterGainRef.current = null;
    setIsPlaying(false);
    if (timerRef.current) clearInterval(timerRef.current);
  };

  const startAudio = () => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') ctx.resume();

    const session = sessions[selectedSession];
    const carrier = session.carrier;
    
    const leftOsc = ctx.createOscillator();
    const rightOsc = ctx.createOscillator();
    const merger = ctx.createChannelMerger(2);
    const masterGain = ctx.createGain();
    
    leftOsc.type = 'sine';
    leftOsc.frequency.setValueAtTime(carrier, ctx.currentTime);
    
    rightOsc.type = 'sine';
    rightOsc.frequency.setValueAtTime(carrier + session.freq, ctx.currentTime);
    
    masterGain.gain.setValueAtTime(0, ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(volume, ctx.currentTime + 2);

    leftOsc.connect(merger, 0, 0);
    rightOsc.connect(merger, 0, 1);
    merger.connect(masterGain);
    masterGain.connect(ctx.destination);
    
    leftOsc.start();
    rightOsc.start();
    
    leftOscRef.current = leftOsc;
    rightOscRef.current = rightOsc;
    masterGainRef.current = masterGain;
    setIsPlaying(true);

    timerRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          stopAudio();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const togglePlayback = () => {
    if (isPlaying) stopAudio();
    else startAudio();
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVal = parseFloat(e.target.value);
    setVolume(newVal);
    if (masterGainRef.current && audioCtxRef.current) {
      masterGainRef.current.gain.setTargetAtTime(newVal, audioCtxRef.current.currentTime, 0.1);
    }
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const progress = ((sessions[selectedSession].durationSec - timeLeft) / sessions[selectedSession].durationSec) * 100;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let frameId: number;
    let offset = 0;

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;
      const radius = 110;

      // Outer Glow Pulse
      if (isPlaying) {
        const glowRadius = radius + Math.sin(offset * 2) * 20;
        const grad = ctx.createRadialGradient(centerX, centerY, radius * 0.5, centerX, centerY, glowRadius * 1.5);
        grad.addColorStop(0, 'rgba(239, 68, 68, 0.05)');
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(centerX, centerY, glowRadius * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.beginPath();
      ctx.strokeStyle = isPlaying ? '#ef4444' : '#18181b';
      ctx.lineWidth = 3;
      
      const segments = 200;
      for (let i = 0; i <= segments; i++) {
        const angle = (i / segments) * Math.PI * 2;
        const freqShift = isPlaying ? Math.sin(angle * (isPlaying ? 12 : 0) + offset) * (15 + sessions[selectedSession].freq * 0.1) : 0;
        const r = radius + freqShift;
        const x = centerX + r * Math.cos(angle);
        const y = centerY + r * Math.sin(angle);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      if (isPlaying) {
        ctx.beginPath();
        ctx.strokeStyle = '#ef444422';
        ctx.lineWidth = 1;
        ctx.arc(centerX, centerY, radius * 0.85, 0, Math.PI * 2);
        ctx.stroke();
      }

      offset += isPlaying ? 0.08 : 0.02;
      frameId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(frameId);
  }, [isPlaying, selectedSession]);

  useEffect(() => {
    if (!isPlaying) {
      setSyncRate(99.9);
      return;
    }
    const interval = setInterval(() => {
      setSyncRate(99.7 + Math.random() * 0.3);
    }, 1500);
    return () => clearInterval(interval);
  }, [isPlaying]);

  useEffect(() => {
    return () => stopAudio();
  }, []);

  const filteredSessions = sessions
    .map((s, idx) => ({ ...s, originalIndex: idx }))
    .filter((s) => activeMode === 'all' || s.mode === activeMode);

  return (
    <div className="max-w-7xl mx-auto space-y-12 pb-24 animate-in fade-in duration-1000 selection:bg-red-500/30">
      <header className="text-center relative py-6">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[600px] bg-red-600/5 blur-[120px] rounded-full pointer-events-none"></div>
        <h2 className="text-5xl md:text-8xl font-black mb-4 tracking-tighter uppercase relative z-10 leading-none">
          JOY <span className="red-gradient-text">MEDITATION Room</span>
        </h2>
        <div className="flex items-center justify-center gap-6 relative z-10">
          <div className="h-px w-12 bg-zinc-900"></div>
          <p className="text-zinc-600 text-[10px] md:text-xs uppercase tracking-[0.6em] font-black">
            NEURO-SYNC CONDITIONING PROTOCOL V5.0
          </p>
          <div className="h-px w-12 bg-zinc-900"></div>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 h-full">
        {/* Session List */}
        <div className="lg:col-span-1 flex flex-col h-auto lg:h-[750px] overflow-hidden bg-black/40 p-4 md:p-6 rounded-[2.5rem] border border-white/5">
          <div className="sticky top-0 bg-black/90 backdrop-blur-xl py-3 z-20 border-b border-white/5 mb-4 flex items-center justify-between shrink-0">
            <h3 className="text-[10px] font-black text-zinc-500 uppercase tracking-[0.4em]">
              SESSIONS ({filteredSessions.length})
            </h3>
            <Headphones size={14} className="text-zinc-750" />
          </div>

          {/* Mode Selector */}
          <div className="flex flex-wrap gap-1 mb-4 border border-white/5 bg-zinc-950 p-1 rounded-2xl shrink-0">
            {(['all', 'healing', 'cognitive', 'cosmic'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setActiveMode(m)}
                className={`flex-1 py-2 text-[8.5px] font-black uppercase tracking-wider rounded-xl transition-all cursor-pointer ${
                  activeMode === m
                    ? 'bg-red-600/15 text-primary border border-red-500/25 font-bold shadow-sm'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          {/* Sessions Scrollable Area with support for both touch swipe and cursor scroll */}
          <div className="flex lg:flex-col flex-row overflow-x-auto lg:overflow-x-hidden overflow-y-hidden lg:overflow-y-auto lg:h-full h-auto custom-scrollbar pr-0 lg:pr-3 gap-3 md:gap-4 pb-4 lg:pb-0 scroll-smooth">
            {filteredSessions.map((s) => (
              <button
                key={s.originalIndex}
                onClick={() => {
                  if (isPlaying) stopAudio();
                  setSelectedSession(s.originalIndex);
                }}
                className={`w-72 md:w-80 lg:w-full p-6 rounded-[2rem] text-left transition-all group relative border shrink-0 cursor-pointer ${
                  selectedSession === s.originalIndex 
                    ? 'bg-red-600/5 border-red-500/30' 
                    : 'bg-zinc-950/40 border-white/5 hover:border-white/10'
                }`}
              >
                {selectedSession === s.originalIndex && (
                  <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1.5 h-12 bg-red-600 rounded-r-full shadow-[0_0_15px_#ef4444]"></div>
                )}
                <div className="flex items-center justify-between mb-3">
                   <span className={`text-[10px] font-black uppercase tracking-widest ${selectedSession === s.originalIndex ? 'text-primary' : 'text-zinc-700'}`}>
                      {s.label} ({s.mode})
                   </span>
                   <div className="flex items-center gap-1.5 text-[9px] text-zinc-700 font-black uppercase">
                      <Clock size={10} /> {s.duration}
                    </div>
                </div>
                <h4 className={`text-base font-black uppercase tracking-tight mb-2 ${selectedSession === s.originalIndex ? 'text-white' : 'text-zinc-500 group-hover:text-zinc-300'}`}>
                  {s.name}
                </h4>
                <p className="text-[9px] text-zinc-600 font-bold leading-relaxed uppercase opacity-70">
                  {s.desc}
                </p>
              </button>
            ))}
          </div>
        </div>

        {/* Meditation Core */}
        <div className="lg:col-span-3 flex flex-col gap-8">
          <div className="glass-panel flex-1 rounded-[4.5rem] border-red-900/10 relative overflow-hidden flex flex-col items-center justify-center shadow-2xl bg-[#030303] p-12">
            {/* Progress Bar Top */}
            <div className="absolute top-0 left-0 w-full h-1.5 bg-zinc-950">
               <div 
                className={`h-full bg-red-600 transition-all duration-1000 shadow-[0_0_20px_#ef4444]`} 
                style={{ width: `${progress}%` }}
               ></div>
            </div>
            
            <div className="flex-1 w-full flex flex-col items-center justify-center space-y-16">
               <div className="relative">
                  <div className={`absolute -inset-40 bg-red-600/10 blur-[160px] rounded-full transition-all duration-[3000ms] ${isPlaying ? 'scale-100 opacity-100' : 'scale-50 opacity-0'}`}></div>
                  <canvas ref={canvasRef} width={450} height={450} className="relative z-10 w-[340px] h-[340px]" />
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                     <div className={`transition-all duration-1000 ${isPlaying ? 'scale-110' : 'scale-90 opacity-20'}`}>
                        <Activity size={100} className="text-primary drop-shadow-[0_0_30px_#ef4444]" />
                     </div>
                  </div>
               </div>

               <div className="text-center space-y-10 relative z-10 w-full max-w-2xl">
                  <div className="flex items-center justify-center gap-6">
                     <div className="h-[1px] flex-1 bg-gradient-to-r from-transparent to-zinc-900"></div>
                     <div className="text-zinc-800 uppercase tracking-[0.8em] text-[10px] font-black">QUANTUM NEURAL SYNC STREAM</div>
                     <div className="h-[1px] flex-1 bg-gradient-to-l from-transparent to-zinc-900"></div>
                  </div>
                  
                  <div className="space-y-6">
                    <h3 className="text-5xl font-black uppercase tracking-tighter text-white">
                      {sessions[selectedSession].name} <span className="text-zinc-700">MODULATION</span>
                    </h3>
                    <p className="text-zinc-500 text-xs md:text-sm font-black uppercase tracking-[0.3em] leading-relaxed max-w-xl mx-auto">
                      {sessions[selectedSession].longDesc}
                    </p>
                  </div>

                  {/* Meter / Timer */}
                  <div className="flex flex-col items-center space-y-4">
                     <div className="flex items-center gap-10">
                        <div className="text-left">
                           <div className="text-[9px] text-zinc-700 font-black uppercase tracking-widest mb-1">Elapsed</div>
                           <div className="text-2xl font-black text-zinc-300 tracking-tighter tabular-nums">
                              {formatTime(sessions[selectedSession].durationSec - timeLeft)}
                           </div>
                        </div>
                        <div className="w-[1px] h-10 bg-zinc-900"></div>
                        <div className="text-right">
                           <div className="text-[9px] text-zinc-700 font-black uppercase tracking-widest mb-1">Remaining</div>
                           <div className="text-2xl font-black text-red-500 tracking-tighter tabular-nums drop-shadow-[0_0_8px_rgba(239,68,68,0.3)]">
                              {formatTime(timeLeft)}
                           </div>
                        </div>
                     </div>
                  </div>
               </div>

               {/* Realtime Controls */}
               <div className="flex flex-col items-center space-y-8 relative z-10 w-full">
                  <div className="flex items-center gap-6 w-full max-w-xs group">
                    {volume === 0 ? <VolumeX size={18} className="text-zinc-800" /> : <Volume2 size={18} className={`${isPlaying ? 'text-primary' : 'text-zinc-600'}`} />}
                    <input 
                      type="range" 
                      min="0" 
                      max="1" 
                      step="0.01" 
                      value={volume} 
                      onChange={handleVolumeChange}
                      className="flex-1 h-1 bg-zinc-900 rounded-lg appearance-none cursor-pointer accent-red-600 hover:accent-red-500"
                    />
                    <span className="text-[9px] font-black text-zinc-700 w-8">{Math.round(volume * 100)}%</span>
                  </div>

                  <div className="flex items-center gap-16">
                    <button 
                      onClick={stopAudio} 
                      className="w-20 h-20 bg-zinc-950 text-zinc-800 hover:text-white border border-zinc-900 rounded-[2rem] transition-all active:scale-90 hover:border-red-500/20 flex items-center justify-center group"
                    >
                      <Square size={24} fill="currentColor" className="group-hover:scale-110 transition-transform" />
                    </button>
                    <button 
                      onClick={togglePlayback}
                      className="w-36 h-36 bg-red-600 text-white rounded-full flex items-center justify-center transition-all shadow-[0_0_80px_rgba(239,68,68,0.4)] hover:shadow-[0_0_100px_rgba(239,68,68,0.6)] active:scale-95 border-[10px] border-black/80 group"
                    >
                      {isPlaying ? <Pause size={64} fill="white" /> : <Play size={64} fill="white" className="ml-4" />}
                    </button>
                    <div className="w-20 h-20 flex flex-col items-center justify-center gap-3">
                      <div className={`w-3 h-3 rounded-full transition-all duration-500 ${isPlaying ? 'bg-red-500 shadow-[0_0_20px_#ef4444] animate-pulse' : 'bg-zinc-900 shadow-none'}`}></div>
                      <span className="text-[8px] font-black text-zinc-700 tracking-widest uppercase">{isPlaying ? 'SYNCED' : 'READY'}</span>
                    </div>
                  </div>
               </div>
            </div>
          </div>

          {/* Detailed Status Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'CHANNEL L', value: isPlaying ? `${sessions[selectedSession].carrier}HZ` : '0.0HZ', icon: Radio },
              { label: 'CHANNEL R', value: isPlaying ? `${(sessions[selectedSession].carrier + sessions[selectedSession].freq).toFixed(1)}HZ` : '0.0HZ', icon: Radio },
              { label: 'BINAURAL OFFSET', value: `${sessions[selectedSession].label}`, icon: Gauge },
              { label: 'SYNC RATE', value: isPlaying ? `${syncRate.toFixed(1)}%` : '0.0%', icon: Activity }
            ].map((f, i) => (
              <div key={i} className="p-8 glass-panel rounded-[2.5rem] border-white/5 flex flex-col items-center justify-center gap-4 group hover:border-red-500/30 transition-all shadow-xl bg-black/40">
                <f.icon size={22} className={`${isPlaying ? 'text-primary' : 'text-zinc-800'} transition-all duration-700 group-hover:scale-110`} />
                <div className="space-y-1 text-center">
                  <div className="text-[9px] font-black text-zinc-600 uppercase tracking-[0.2em]">{f.label}</div>
                  <div className={`text-sm font-black uppercase tracking-tighter ${isPlaying ? 'text-white' : 'text-zinc-800'}`}>{f.value}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Meditation;

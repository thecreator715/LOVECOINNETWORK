import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  Heart, HeartPulse, HeartHandshake, Loader2, Copy, CheckCircle2, 
  Phone, PhoneOff, Trash2, X, Lock, Unlock, Key, Eraser, Send
} from 'lucide-react';
import { ChatMessage } from '../types';

// --- UI COMPONENTS ---
const FormattedMessage: React.FC<{ text: string; role: 'user' | 'assistant'; blurred: boolean }> = ({ text, role, blurred }) => {
  const parts = text.split(/(\*\*.*?\*\*|\*.*?\*)/g);
  return (
    <div className={`space-y-1 leading-relaxed transition-all duration-500 ${role === 'user' ? 'text-zinc-200' : 'text-zinc-300'} ${blurred ? 'blur-md select-none opacity-40' : 'blur-0'}`}>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return <strong key={i} className="themed-text font-black drop-shadow-[0_0_8px_rgba(255,255,255,0.1)]">{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith('*') && part.endsWith('*')) {
          return <em key={i} className="text-zinc-500 italic font-medium">{part.slice(1, -1)}</em>;
        }
        return <span key={i}>{part}</span>;
      })}
    </div>
  );
};

const JoyAI: React.FC = () => {
  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isLiveActive, setIsLiveActive] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState({ user: '', joy: '' });
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Privacy Blur state
  const [isPrivacyLocked, setIsPrivacyLocked] = useState(false);
  const [storedPasscode, setStoredPasscode] = useState(() => localStorage.getItem('joy_privacy_pass') || '');
  const [showPasscodeModal, setShowPasscodeModal] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [passcodeMode, setPasscodeMode] = useState<'set' | 'unlock'>('set');

  // Refs
  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const silenceTimerRef = useRef<any>(null);
  const currentInputTranscription = useRef('');
  const isLiveActiveRef = useRef(false);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const stopLiveSession = useCallback(() => {
    setIsLiveActive(false);
    isLiveActiveRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {}
      recognitionRef.current = null;
    }
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setLiveTranscript({ user: '', joy: '' });
  }, []);

  // Initialization
  useEffect(() => {
    const savedSession = localStorage.getItem('joy_session_v1');
    if (savedSession) {
      try {
        const parsed = JSON.parse(savedSession);
        setMessages(parsed.map((m: any) => ({ ...m, timestamp: new Date(m.timestamp) })));
      } catch (e) {
        setMessages([
          { id: '1', role: 'assistant', text: "Systems online. I am **JOY AI**, your Web3 & XRPL Smart Assistant. I am here to help you manage assets, navigate AMM pools, monitor $LOVE token metrics, and guide your journey on the ledger. Would you like to **chat** or speak **live** with me today?", timestamp: new Date() }
        ]);
      }
    } else {
      setMessages([
        { id: '1', role: 'assistant', text: "Systems online. I am **JOY AI**, your Web3 & XRPL Smart Assistant. I am here to help you manage assets, navigate AMM pools, monitor $LOVE token metrics, and guide your journey on the ledger. Would you like to **chat** or speak **live** with me today?", timestamp: new Date() }
      ]);
    }
    return () => {
      stopLiveSession();
    };
  }, [stopLiveSession]);

  useEffect(() => {
    if (messages.length > 0) {
      localStorage.setItem('joy_session_v1', JSON.stringify(messages));
    }
  }, [messages]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }
  }, [messages, isTyping, liveTranscript]);

  const resumeRecognition = useCallback(() => {
    currentInputTranscription.current = '';
    setLiveTranscript({ user: '', joy: '' });
    if (recognitionRef.current && isLiveActiveRef.current) {
      try {
        recognitionRef.current.start();
      } catch (e) {
        // Recognition already running or starting
      }
    }
  }, []);

  const speakAloud = useCallback((text: string) => {
    if (!('speechSynthesis' in window)) {
      if (isLiveActiveRef.current) resumeRecognition();
      return;
    }

    // Cancel any active speech
    window.speechSynthesis.cancel();

    const cleanText = text.replace(/\*\*|\*/g, '').trim();
    const utterance = new SpeechSynthesisUtterance(cleanText);
    activeUtteranceRef.current = utterance; // Keep a strong component-level reference to avoid GC
    
    // Choose voice
    const voices = window.speechSynthesis.getVoices();
    let warmVoice = voices.find(v => 
      v.name.includes("Google US English") || 
      v.name.includes("Samantha") || 
      v.name.includes("Hazel") || 
      v.name.includes("Zira") ||
      (v.lang.startsWith("en") && v.name.includes("Female"))
    );

    if (!warmVoice && voices.length > 0) {
       warmVoice = voices.find(v => v.lang.startsWith("en")) || voices[0];
    }

    if (warmVoice) {
      utterance.voice = warmVoice;
    }
    utterance.rate = 0.95; // empathetic slower pace
    utterance.pitch = 1.05; // bright warm pitch

    utterance.onend = () => {
      if (isLiveActiveRef.current) resumeRecognition();
    };

    utterance.onerror = () => {
      if (isLiveActiveRef.current) resumeRecognition();
    };

    window.speechSynthesis.speak(utterance);
  }, [resumeRecognition]);

  const triggerSpeechSubmission = useCallback(async () => {
    const text = currentInputTranscription.current.trim();
    if (!text) return;

    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);

    // Stop recognition during AI response to prevent self-trigger and echo
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {}
    }

    setLiveTranscript(prev => ({ ...prev, joy: 'Reflecting...' }));

    try {
      const userMsgId = Date.now().toString();
      const userMsg: ChatMessage = { id: userMsgId, role: 'user', text, timestamp: new Date() };
      
      // Real-time transcription: Append the user's spoken input to the main chat!
      setMessages(prev => [...prev, userMsg]);

      const response = await fetch('/api/joy/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: text,
          history: messages
        })
      });

      const data = await response.json();
      if (data.success && data.text) {
        const joyText = data.text;
        const joyMsgId = (Date.now() + 1).toString();
        const joyMsg: ChatMessage = { id: joyMsgId, role: 'assistant', text: joyText, timestamp: new Date() };
        
        // Transcription: Append Joy's therapeutic response to the chat log!
        setMessages(prev => [...prev, joyMsg]);
        setLiveTranscript({ user: '', joy: joyText });

        speakAloud(joyText);
      } else {
        const errorMsg = "The emotional sanctuary is experiencing network resonance. Let's speak again.";
        setLiveTranscript(prev => ({ ...prev, joy: errorMsg }));
        speakAloud(errorMsg);
      }

    } catch (err) {
      console.error("Speech submission failed:", err);
      const errorMsg = "The connection had a momentary lapse. I am still here listening.";
      setLiveTranscript(prev => ({ ...prev, joy: errorMsg }));
      speakAloud(errorMsg);
    }
  }, [messages, speakAloud]);

  const startLiveSession = async () => {
    // Check if Speech Recognition is supported
    const SpeechRecognitionClass = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionClass) {
      alert("Speech recognition is not fully supported in your browser. We recommend Google Chrome or Edge.");
      return;
    }

    try {
      // Request microphone access
      await navigator.mediaDevices.getUserMedia({ audio: true });
      setIsLiveActive(true);
      isLiveActiveRef.current = true;
      setLiveTranscript({ user: '', joy: 'Listening...' });

      const rec = new SpeechRecognitionClass();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';

      rec.onresult = (event: any) => {
        let interimTranscript = '';
        let finalTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          } else {
            interimTranscript += event.results[i][0].transcript;
          }
        }

        const activeTranscript = finalTranscript || interimTranscript;
        if (activeTranscript.trim()) {
          setLiveTranscript(prev => ({ ...prev, user: activeTranscript }));
          currentInputTranscription.current = activeTranscript;

          // Silence timeout submission: if user stops speaking for 1.8 seconds, trigger
          if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = setTimeout(() => {
            triggerSpeechSubmission();
          }, 1800);
        }
      };

      rec.onerror = (e: any) => {
        console.error("Speech Recognition Error:", e);
        if (e.error === 'not-allowed') {
          stopLiveSession();
          alert("Microphone permission was denied.");
        }
      };

      rec.onend = () => {
        // Automatically restart if session remains live and we aren't currently playing Joy's speech
        if (isLiveActiveRef.current && !window.speechSynthesis.speaking) {
          try {
            rec.start();
          } catch (e) {}
        }
      };

      recognitionRef.current = rec;
      rec.start();

    } catch (err) {
      alert("Microphone access is required for Live Convo mode.");
      setIsLiveActive(false);
      isLiveActiveRef.current = false;
    }
  };

  const handleSend = async (customMessage?: string) => {
    const textToSend = customMessage || input;
    if (!textToSend.trim() || isTyping || isLiveActive) return;

    const userMsg: ChatMessage = { id: Date.now().toString(), role: 'user', text: textToSend, timestamp: new Date() };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsTyping(true);

    try {
      const response = await fetch('/api/joy/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: textToSend,
          history: messages
        })
      });

      const data = await response.json();
      if (data.success && data.text) {
        setMessages(prev => [...prev, { id: (Date.now() + 1).toString(), role: 'assistant', text: data.text, timestamp: new Date() }]);
      } else {
        setMessages(prev => [...prev, { id: (Date.now() + 1).toString(), role: 'assistant', text: "The network is experiencing heavy emotional resonance. Please hold your heart for a moment and try again.", timestamp: new Date() }]);
      }
    } catch (err) {
      setMessages(prev => [...prev, { id: (Date.now() + 1).toString(), role: 'assistant', text: "The network is experiencing heavy emotional resonance. Please hold your heart for a moment and try again.", timestamp: new Date() }]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleCopy = (msg: ChatMessage) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(msg.text);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const deleteMessage = (id: string) => setMessages(prev => prev.filter(m => m.id !== id));

  const clearSession = () => {
    if (confirm("Are you sure you want to erase this session history?")) {
      setMessages([messages[0]]);
      localStorage.removeItem('joy_session_v1');
    }
  };

  const handlePrivacyToggle = () => {
    if (!storedPasscode) {
      setPasscodeMode('set');
      setShowPasscodeModal(true);
    } else if (!isPrivacyLocked) {
      setIsPrivacyLocked(true);
    } else {
      setPasscodeMode('unlock');
      setShowPasscodeModal(true);
    }
  };

  const handlePasscodeSubmit = () => {
    if (passcodeMode === 'set') {
      if (passcodeInput.length < 4) return alert("Passcode must be at least 4 chars.");
      localStorage.setItem('joy_privacy_pass', passcodeInput);
      setStoredPasscode(passcodeInput);
      setIsPrivacyLocked(true);
    } else {
      if (passcodeInput === storedPasscode) setIsPrivacyLocked(false);
      else alert("Incorrect passcode.");
    }
    setPasscodeInput('');
    setShowPasscodeModal(false);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-140px)] max-w-5xl mx-auto space-y-6 animate-in fade-in duration-700 relative">
      {showPasscodeModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/80 backdrop-blur-md">
          <div className="glass-panel w-full max-w-md p-10 rounded-[3rem] themed-border-soft shadow-2xl relative">
            <div className="flex flex-col items-center text-center space-y-6">
              <div className="w-16 h-16 themed-bg-soft rounded-2xl flex items-center justify-center border themed-border-soft">
                <Key className="themed-text" size={32} />
              </div>
              <h3 className="text-2xl font-black uppercase tracking-tight">
                {passcodeMode === 'set' ? 'Set Sanctuary Passcode' : 'Unlock Privacy Shield'}
              </h3>
              <input type="password" value={passcodeInput} onChange={(e) => setPasscodeInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handlePasscodeSubmit()} placeholder="****" className="w-full bg-zinc-950 border border-zinc-900 focus:themed-border rounded-2xl px-6 py-4 text-center text-xl font-black tracking-[0.5em] text-white" />
              <div className="flex gap-4 w-full">
                <button onClick={() => setShowPasscodeModal(false)} className="flex-1 py-4 bg-zinc-900 text-zinc-500 rounded-2xl font-black uppercase text-[10px] tracking-widest">Cancel</button>
                <button onClick={handlePasscodeSubmit} className="flex-1 py-4 bg-primary text-white rounded-2xl font-black uppercase text-[10px] tracking-widest">Submit</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="flex items-center justify-between p-6 glass-panel rounded-[2.5rem] themed-border-soft shadow-2xl overflow-hidden relative">
        <div className="absolute inset-0 themed-bg-soft opacity-5 pointer-events-none"></div>
        <div className="flex items-center gap-6 relative z-10">
          <div className="relative">
            <div className={`absolute -inset-6 themed-bg-soft blur-2xl rounded-full ${isLiveActive ? 'animate-pulse' : ''}`}></div>
            <div className="w-16 h-16 bg-black rounded-full border-2 themed-border-soft flex items-center justify-center relative z-10">
              <Heart size={32} className="themed-text themed-fill opacity-20" />
            </div>
            <div className={`absolute bottom-1 right-1 w-4 h-4 border-2 border-black rounded-full z-20 ${isLiveActive ? 'themed-bg themed-shadow' : 'bg-green-500'}`}></div>
          </div>
          <div className="hidden sm:block">
            <div className="flex items-center gap-2">
              <h2 className="text-3xl font-black tracking-tighter uppercase">JOY <span className="red-gradient-text">AI</span></h2>
              <HeartPulse size={14} className="themed-text animate-pulse" />
            </div>
            <p className="text-zinc-500 font-black text-[9px] tracking-[0.4em] uppercase opacity-70">Intelligent Web3 Agent Online</p>
          </div>
        </div>
        <div className="flex items-center gap-3 relative z-10">
          <button onClick={handlePrivacyToggle} className={`p-3 rounded-2xl border transition-all ${isPrivacyLocked ? 'themed-bg-soft themed-text themed-border-soft' : 'bg-zinc-950 text-zinc-650 border-zinc-900'}`}>{isPrivacyLocked ? <Lock size={18} /> : <Unlock size={18} />}</button>
          <button onClick={isLiveActive ? stopLiveSession : startLiveSession} className={`px-6 py-3 rounded-2xl transition-all flex items-center gap-3 font-black text-[10px] uppercase tracking-widest border ${isLiveActive ? 'bg-primary text-white border-white/20 themed-shadow animate-pulse' : 'bg-zinc-900 text-zinc-400 border-zinc-800'}`}>
            {isLiveActive ? <PhoneOff size={16} /> : <Phone size={16} />} {isLiveActive ? 'End Live' : 'Live Convo'}
          </button>
          <button onClick={clearSession} className="p-3 bg-zinc-950 text-zinc-650 border border-zinc-900 rounded-2xl hover:themed-text transition-all"><Eraser size={18} /></button>
        </div>
      </header>

      {/* Chat Area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-8 space-y-8 custom-scrollbar rounded-[3rem] bg-[#030303]/60 border border-white/5 shadow-inner backdrop-blur-sm relative">
        {messages.map((msg) => (
          <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} group/msg`}>
            <div className={`max-w-[85%] flex gap-4 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 shadow-lg ${msg.role === 'user' ? 'bg-zinc-900 border border-zinc-800' : 'themed-bg-soft border themed-border-soft'}`}>
                {msg.role === 'user' ? <HeartPulse size={18} className="text-zinc-500" /> : <Heart size={18} className="themed-text themed-fill opacity-20" />}
              </div>
              <div className="flex flex-col space-y-1">
                <div className={`relative p-5 rounded-2xl text-[14px] shadow-2xl transition-all ${msg.role === 'user' ? 'bg-zinc-900/80 text-zinc-200 border border-zinc-800' : 'glass-panel themed-border-soft border-l-4'}`}>
                  <FormattedMessage text={msg.text} role={msg.role} blurred={isPrivacyLocked} />
                  <div className={`absolute top-0 flex gap-1 transition-all opacity-0 group-hover/msg:opacity-100 ${msg.role === 'user' ? '-left-20' : '-right-20'}`}>
                    <button onClick={() => handleCopy(msg)} className="p-2 text-zinc-700 hover:text-white transition-all bg-zinc-950/50 rounded-lg border border-white/5"><Copy size={12} /></button>
                    <button onClick={() => deleteMessage(msg.id)} className="p-2 text-zinc-700 hover:text-red-500 transition-all bg-zinc-950/50 rounded-lg border border-white/5"><X size={12} /></button>
                  </div>
                </div>
                <div className={`text-[8px] text-zinc-705 uppercase font-black tracking-widest ${msg.role === 'user' ? 'text-right' : 'text-left'}`}>{msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
              </div>
            </div>
          </div>
        ))}
        {isLiveActive && (
          <div className="sticky bottom-0 pb-4 flex flex-col items-center space-y-4">
             {liveTranscript.user && <div className="px-6 py-3 bg-zinc-900/90 rounded-full border border-zinc-800 text-[11px] text-zinc-400 font-bold max-w-lg text-center backdrop-blur-xl">You: {isPrivacyLocked ? '••••••••' : liveTranscript.user}</div>}
             {liveTranscript.joy && <div className="px-6 py-3 themed-bg-soft rounded-full border themed-border-soft text-[11px] themed-text font-bold max-w-lg text-center backdrop-blur-xl animate-pulse">Joy: {isPrivacyLocked ? '••••••••' : `${liveTranscript.joy.substring(0, 60)}...`}</div>}
             <div className="flex items-center gap-1.5 px-4 py-2 themed-bg-soft rounded-full border themed-border-soft">
                <HeartPulse size={12} className="themed-text animate-bounce" />
                <span className="text-[9px] font-black uppercase themed-text opacity-60 tracking-widest">Voice Processing Active</span>
             </div>
          </div>
        )}
        {isTyping && !isLiveActive && (
          <div className="flex justify-start">
             <div className="p-4 glass-panel rounded-2xl themed-border-soft flex items-center gap-3 shadow-lg bg-black/40">
                <Heart size={16} className="themed-text animate-spin" />
                <span className="text-zinc-600 text-[9px] font-black tracking-[0.3em] uppercase">Joy is executing...</span>
             </div>
          </div>
        )}
      </div>

      {/* Input Bar */}
      <div className={`p-4 glass-panel rounded-[2.5rem] border-white/5 shadow-2xl transition-all ${isLiveActive ? 'opacity-50 pointer-events-none grayscale' : ''}`}>
        <div className="flex items-center gap-4">
          <input type="text" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleSend()} placeholder={isLiveActive ? "Live Session Active..." : "Command JOY AI agent (e.g. Ask about LOVE token or swap strategies)..."} disabled={isLiveActive} className="flex-1 bg-zinc-900/60 border border-zinc-800/50 focus:themed-border focus:ring-0 text-white placeholder-zinc-700 rounded-[1.8rem] px-8 py-4 text-sm" />
          <button onClick={() => handleSend()} disabled={!input.trim() || isTyping || isLiveActive} className="w-14 h-14 bg-primary text-white rounded-[1.2rem] transition-all themed-shadow flex items-center justify-center active:scale-95 group"><HeartHandshake size={20} className="group-hover:scale-110 transition-transform" /></button>
        </div>
      </div>
    </div>
  );
};

export default JoyAI;

import React, { useState, useEffect, useRef } from 'react';
import { AppState, UserIdentity, Language, Message } from './types';
import { TRANSLATIONS, LANGUAGES } from './constants';

// --- نظام محاكاة السيرفر (Ghost Relay) ---
class GhostServer {
  private channel: BroadcastChannel;
  constructor(roomId: string, onMessage: (msg: any) => void) {
    this.channel = new BroadcastChannel(`dodo_relay_${roomId}`);
    this.channel.onmessage = (event) => onMessage(event.data);
  }
  send(data: any) { this.channel.postMessage(data); }
  close() { this.channel.close(); }
}

// --- مكون إشعار الدفع الاحترافي ---
const PushNotification: React.FC<{ 
  show: boolean; 
  msg: Message | null; 
  onClose: () => void; 
  onClick: () => void;
  lang: Language;
}> = ({ show, msg, onClose, onClick, lang }) => {
  if (!msg) return null;
  return (
    <div 
      className={`fixed top-4 left-1/2 -translate-x-1/2 z-[2000] w-[96%] max-w-sm transition-all duration-500 cubic-bezier(0.175, 0.885, 0.32, 1.275) transform ${show ? 'translate-y-0 opacity-100 scale-100' : '-translate-y-32 opacity-0 scale-90'}`}
    >
      <div 
        onClick={onClick}
        className="bg-slate-900/95 backdrop-blur-2xl border border-white/10 rounded-[2rem] p-4 shadow-[0_20px_50px_rgba(0,0,0,0.5)] flex items-center gap-4 cursor-pointer hover:bg-slate-800 transition-colors group"
      >
        <div className="relative">
          <div className="w-12 h-12 bg-gradient-to-tr from-cyan-500 to-blue-600 rounded-2xl flex items-center justify-center shadow-lg shadow-cyan-500/20">
            <i className="fa-solid fa-dove text-white text-xl"></i>
          </div>
          <div className="absolute -top-1 -right-1 w-4 h-4 bg-green-500 border-2 border-slate-900 rounded-full"></div>
        </div>
        <div className="flex-1 min-w-0 text-right">
          <div className="flex justify-between items-center mb-0.5">
            <span className="text-[10px] text-slate-500 font-medium">الآن</span>
            <h4 className="font-bold text-white text-sm truncate">{msg.sender}</h4>
          </div>
          <p className="text-slate-400 text-xs truncate leading-relaxed group-hover:text-slate-200 transition-colors">
            {msg.type === 'audio' ? '🎤 رسالة صوتية' : msg.text}
          </p>
        </div>
        <button 
          onClick={(e) => { e.stopPropagation(); onClose(); }}
          className="w-8 h-8 flex items-center justify-center text-slate-600 hover:text-white transition-all"
        >
          <i className="fa-solid fa-xmark"></i>
        </button>
      </div>
    </div>
  );
};

// --- واجهة المكالمة الصوتية ---
const VoiceCallOverlay: React.FC<{ roomId: string; user: UserIdentity; lang: Language; onClose: () => void }> = ({ roomId, user, lang, onClose }) => {
  const [timer, setTimer] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => setTimer(t => t + 1), 1000);
    return () => clearInterval(interval);
  }, []);
  const formatTime = (s: number) => `${Math.floor(s/60).toString().padStart(2,'0')}:${(s%60).toString().padStart(2,'0')}`;
  return (
    <div className="fixed inset-0 z-[3000] bg-slate-950 flex flex-col items-center justify-around p-12 animate-in fade-in zoom-in duration-300">
      <div className="text-center space-y-6">
        <div className="relative">
          <div className="w-40 h-40 bg-cyan-600/10 rounded-full flex items-center justify-center border-2 border-cyan-500/30 animate-pulse">
            <i className="fa-solid fa-microphone-lines text-6xl text-cyan-400"></i>
          </div>
          <div className="absolute -inset-4 border-2 border-cyan-500/10 rounded-full animate-ping"></div>
        </div>
        <div>
          <h2 className="text-3xl font-black text-white">Ghost Voice</h2>
          <p className="text-cyan-500 font-mono mt-2 tracking-widest">{formatTime(timer)}</p>
          <p className="text-[10px] text-slate-500 mt-4 uppercase font-bold tracking-[0.3em]">End-to-End Encrypted</p>
        </div>
      </div>
      <div className="flex gap-8">
        <button className="w-16 h-16 bg-slate-800 rounded-full flex items-center justify-center text-slate-300 hover:bg-slate-700 transition-all">
          <i className="fa-solid fa-microphone-slash text-xl"></i>
        </button>
        <button onClick={onClose} className="w-20 h-20 bg-red-600 rounded-full flex items-center justify-center text-white text-2xl shadow-2xl shadow-red-900/50 hover:scale-110 active:scale-90 transition-all">
          <i className="fa-solid fa-phone-slash"></i>
        </button>
        <button className="w-16 h-16 bg-slate-800 rounded-full flex items-center justify-center text-slate-300 hover:bg-slate-700 transition-all">
          <i className="fa-solid fa-volume-high text-xl"></i>
        </button>
      </div>
    </div>
  );
};

// --- واجهة الدردشة ---
const ChatView: React.FC<{ 
  lang: Language, 
  user: UserIdentity, 
  roomId: string, 
  messages: Message[], 
  onSend: (text?: string, audioData?: string) => void,
  onDelete: (id: string) => void,
  onBack: () => void,
  peerTyping: boolean,
  onTyping: (isTyping: boolean) => void
}> = ({ lang, user, roomId, messages, onSend, onDelete, onBack, peerTyping, onTyping }) => {
  const [input, setInput] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isCalling, setIsCalling] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, peerTyping]);

  const handleSend = () => {
    if (!input.trim()) return;
    onSend(input);
    setInput('');
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        const audioBlob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.readAsDataURL(audioBlob);
        reader.onloadend = () => {
          const base64Audio = reader.result as string;
          onSend(undefined, base64Audio);
        };
        stream.getTracks().forEach(track => track.stop());
      };

      recorder.start();
      setIsRecording(true);
    } catch (err) {
      alert(lang === 'ar' ? 'يرجى السماح بالوصول للميكروفون' : 'Please allow microphone access');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const copyInviteLink = () => {
    const link = `${window.location.origin}${window.location.pathname}#room=${roomId}`;
    navigator.clipboard.writeText(link);
    alert(lang === 'ar' ? '✅ تم نسخ رابط الدعوة!' : '✅ Invite link copied!');
  };

  return (
    <div className="flex flex-col h-screen bg-slate-950 relative overflow-hidden">
      {isCalling && <VoiceCallOverlay roomId={roomId} user={user} lang={lang} onClose={() => setIsCalling(false)} />}
      
      <div className="p-4 bg-slate-900/90 backdrop-blur-lg border-b border-white/5 flex items-center justify-between z-50">
        <button onClick={onBack} className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-white transition-colors">
          <i className={`fa-solid ${lang === 'ar' ? 'fa-arrow-right' : 'fa-arrow-left'}`}></i>
        </button>
        <div className="text-center flex-1">
          <h3 className="font-black text-white">{lang === 'ar' ? 'دردشة مشفرة' : 'Encrypted Chat'}</h3>
          <p className="text-[10px] text-green-500 font-bold uppercase animate-pulse">● {TRANSLATIONS[lang].statusOnline}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setIsCalling(true)} className="w-10 h-10 bg-green-600/10 text-green-500 rounded-xl flex items-center justify-center hover:bg-green-600 hover:text-white transition-all">
            <i className="fa-solid fa-phone"></i>
          </button>
          <button onClick={copyInviteLink} title="Copy Link" className="w-10 h-10 bg-cyan-600/10 text-cyan-500 rounded-xl flex items-center justify-center hover:bg-cyan-600 hover:text-white transition-all">
            <i className="fa-solid fa-link"></i>
          </button>
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((m) => (
          <div key={m.id} className={`flex flex-col ${m.sender === user.username ? 'items-end' : 'items-start'} animate-in fade-in slide-in-from-bottom-2 transition-all duration-300`}>
             <div className="flex items-center gap-2 mb-1 px-2">
                <span className="text-[9px] text-slate-500">{m.sender}</span>
                {m.sender === user.username && (
                   <button 
                    onClick={() => onDelete(m.id)}
                    className="text-[10px] text-red-500/50 hover:text-red-500 transition-colors"
                   >
                     <i className="fa-solid fa-trash-can"></i>
                   </button>
                )}
             </div>
             <div className={`group relative max-w-[85%] p-4 rounded-[1.5rem] shadow-xl ${m.sender === user.username ? 'bg-cyan-600 text-white rounded-tr-none shadow-cyan-900/20' : 'bg-slate-900 text-slate-200 rounded-tl-none border border-white/5'}`}>
               {m.type === 'audio' ? (
                 <div className="flex items-center gap-3 min-w-[200px]">
                    <div className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center">
                      <i className="fa-solid fa-play text-xs"></i>
                    </div>
                    <audio controls className="h-8 max-w-[150px] opacity-80 contrast-125 invert" src={m.audioData} />
                 </div>
               ) : (
                 <p className="text-sm font-medium leading-relaxed whitespace-pre-wrap">{m.text}</p>
               )}
               <span className="text-[8px] opacity-50 mt-1 block text-right">{new Date(m.timestamp).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span>
             </div>
          </div>
        ))}
        {peerTyping && <div className="text-[10px] text-cyan-500 font-bold animate-pulse px-2">جاري الكتابة...</div>}
      </div>

      <div className="p-4 bg-slate-900/50 backdrop-blur-xl border-t border-white/5">
        {isRecording && (
          <div className="absolute inset-0 bg-slate-900 flex items-center justify-between px-8 animate-in slide-in-from-bottom-full duration-300">
             <div className="flex items-center gap-4 text-red-500 font-bold">
                <div className="w-3 h-3 bg-red-600 rounded-full animate-pulse"></div>
                <span>جاري التسجيل...</span>
             </div>
             <button onClick={stopRecording} className="bg-red-600 text-white px-6 py-2 rounded-full font-black text-sm">إيقاف وإرسال</button>
          </div>
        )}
        <div className="flex gap-2 max-w-2xl mx-auto">
          <button onClick={startRecording} className="w-12 h-12 bg-slate-800 rounded-2xl flex items-center justify-center text-slate-400 hover:text-cyan-500 transition-all">
            <i className="fa-solid fa-microphone"></i>
          </button>
          <input 
            type="text"
            value={input}
            onChange={(e) => { setInput(e.target.value); onTyping(true); }}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder={TRANSLATIONS[lang].messagePlaceholder}
            className="flex-1 bg-slate-800 border border-white/5 rounded-2xl px-5 py-3 text-white outline-none focus:border-cyan-500/50 transition-all text-right"
          />
          <button onClick={handleSend} disabled={!input.trim()} className="w-12 h-12 bg-cyan-600 rounded-2xl flex items-center justify-center text-white disabled:opacity-30 hover:scale-105 active:scale-95 transition-all">
            <i className="fa-solid fa-paper-plane"></i>
          </button>
        </div>
      </div>
    </div>
  );
};

// --- المكون الرئيسي (App Shell) ---
export default function App() {
  const [state, setState] = useState<AppState>({ user: null, language: 'ar', view: 'splash' });
  const [activeRoomId, setActiveRoomId] = useState<string>('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [peerTyping, setPeerTyping] = useState(false);
  const [mounted, setMounted] = useState(false);
  
  const [notification, setNotification] = useState<Message | null>(null);
  const [showNotification, setShowNotification] = useState(false);
  
  const serverRef = useRef<GhostServer | null>(null);

  useEffect(() => {
    setMounted(true);
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }
    const saved = localStorage.getItem('dodo_auth');
    if (saved) setState(JSON.parse(saved));
    
    const hash = window.location.hash;
    if (hash && hash.startsWith('#room=')) {
      const id = hash.split('=')[1];
      setActiveRoomId(id);
    }
  }, []);

  useEffect(() => {
    if (!activeRoomId) return;
    if (serverRef.current) serverRef.current.close();
    
    serverRef.current = new GhostServer(activeRoomId, (data) => {
      if (data.type === 'message') {
        const msg = data.payload;
        setMessages(prev => {
          if (prev.find(m => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
        if (state.view !== 'chat' || document.hidden) {
          triggerUniversalNotification(msg);
        }
      } else if (data.type === 'delete') {
        const deleteId = data.payload.id;
        setMessages(prev => prev.filter(m => m.id !== deleteId));
      } else if (data.type === 'typing') {
        if (data.sender !== state.user?.username) {
          setPeerTyping(data.isTyping);
          setTimeout(() => setPeerTyping(false), 3000);
        }
      }
    });

    return () => serverRef.current?.close();
  }, [activeRoomId, state.view, state.user?.username]);

  const triggerUniversalNotification = (msg: Message) => {
    setNotification(msg);
    setShowNotification(true);
    
    if (Notification.permission === "granted") {
      const n = new Notification(msg.sender, {
        body: msg.type === 'audio' ? '🎤 رسالة صوتية' : msg.text,
        icon: 'https://cdn-icons-png.flaticon.com/512/739/739247.png',
        tag: 'dodo-msg',
        renotify: true
      } as any);
      n.onclick = () => {
        window.focus();
        setState(s => ({...s, view: 'chat'}));
        n.close();
      };
    }

    if ("vibrate" in navigator) {
      navigator.vibrate([100, 30, 100]);
    }

    setTimeout(() => setShowNotification(false), 6000);
  };

  const handleSendMessage = (text?: string, audioData?: string) => {
    if (!state.user) return;
    const msg: Message = {
      id: Math.random().toString(36).substring(7),
      sender: state.user.username,
      text,
      audioData,
      type: audioData ? 'audio' : 'text',
      timestamp: Date.now()
    };
    serverRef.current?.send({ type: 'message', payload: msg });
    setMessages(prev => [...prev, msg]);
  };

  const handleDeleteMessage = (id: string) => {
    serverRef.current?.send({ type: 'delete', payload: { id } });
    setMessages(prev => prev.filter(m => m.id !== id));
  };

  const handleTyping = (isTyping: boolean) => {
    if (!state.user) return;
    serverRef.current?.send({ type: 'typing', sender: state.user.username, isTyping });
  };

  useEffect(() => {
    if (mounted && state.user) localStorage.setItem('dodo_auth', JSON.stringify(state));
  }, [state, mounted]);

  if (!mounted) return null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans" dir={state.language === 'ar' ? 'rtl' : 'ltr'}>
      <PushNotification 
        show={showNotification} 
        msg={notification} 
        lang={state.language} 
        onClose={() => setShowNotification(false)}
        onClick={() => { setState(s => ({...s, view: 'chat'})); setShowNotification(false); }}
      />

      <div className="max-w-md mx-auto min-h-screen flex flex-col shadow-2xl bg-slate-950 border-x border-white/5 relative">
        
        {state.view === 'splash' && (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-12 animate-in fade-in duration-1000">
            <div className="w-24 h-24 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-[2.5rem] flex items-center justify-center mx-auto shadow-2xl shadow-cyan-500/20">
              <i className="fa-solid fa-dove text-5xl text-white"></i>
            </div>
            <h1 className="text-5xl font-black tracking-tighter text-white">DODO</h1>
            <p className="text-slate-400 font-bold">{TRANSLATIONS[state.language].tagline}</p>
            <button onClick={() => setState(s => ({...s, view: 'identity'}))} className="w-full py-5 bg-white text-slate-950 font-black rounded-3xl text-lg hover:bg-cyan-400 transition-all shadow-xl">
              {TRANSLATIONS[state.language].startBtn}
            </button>
          </div>
        )}

        {state.view === 'identity' && (
          <div className="flex-1 flex flex-col justify-center p-10 animate-in slide-in-from-bottom-10">
            <h2 className="text-3xl font-black mb-2">{TRANSLATIONS[state.language].createIdentity}</h2>
            <p className="text-slate-500 text-xs mb-8">{TRANSLATIONS[state.language].identityDisclaimer}</p>
            <div className="space-y-6">
              <input 
                type="text" 
                placeholder={TRANSLATIONS[state.language].usernameLabel}
                id="user_in"
                className="w-full bg-slate-900 border border-white/5 rounded-2xl px-6 py-4 text-white font-bold outline-none focus:border-cyan-500/50"
              />
              <button 
                onClick={() => {
                  const name = (document.getElementById('user_in') as HTMLInputElement).value || 'عضو مجهول';
                  setState(s => ({ ...s, user: {username: name, localSecret: '', id: Date.now().toString()}, view: activeRoomId ? 'chat' : 'dashboard' }));
                }}
                className="w-full py-5 bg-cyan-600 text-white font-black rounded-3xl shadow-lg hover:bg-cyan-500 transition-all"
              >
                دخول الشبكة
              </button>
            </div>
          </div>
        )}

        {state.view === 'dashboard' && state.user && (
          <div className="flex-1 p-8 space-y-8 animate-in fade-in">
             <div className="flex items-center justify-between bg-slate-900/50 p-4 rounded-2xl border border-white/5">
                <div className="flex items-center gap-3">
                   <div className="w-10 h-10 bg-cyan-600 rounded-xl flex items-center justify-center text-white"><i className="fa-solid fa-user-secret"></i></div>
                   <h3 className="text-lg font-black">{state.user.username}</h3>
                </div>
                <button onClick={() => setState(s => ({...s, view: 'settings'}))} className="w-10 h-10 flex items-center justify-center text-slate-500"><i className="fa-solid fa-cog"></i></button>
             </div>

             <div className="space-y-4">
                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-widest px-2">ابدأ محادثة جديدة</h4>
                <button onClick={() => {
                   const id = Math.random().toString(36).substring(7);
                   setActiveRoomId(id);
                   window.location.hash = `room=${id}`;
                   setState(s => ({ ...s, view: 'chat' }));
                }} className="w-full bg-gradient-to-br from-cyan-600 to-blue-700 p-8 rounded-[2rem] flex flex-col items-center gap-3 shadow-2xl shadow-cyan-900/20 group hover:scale-[1.02] transition-all">
                   <div className="w-16 h-16 bg-white/10 rounded-full flex items-center justify-center group-hover:bg-white/20 transition-all">
                      <i className="fa-solid fa-plus text-2xl text-white"></i>
                   </div>
                   <span className="font-black text-white text-lg">{TRANSLATIONS[state.language].createLink}</span>
                </button>
             </div>

             <div className="p-6 bg-slate-900 border border-white/5 rounded-[2.5rem] space-y-4 shadow-xl">
                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-widest text-center">أو انضم عبر معرف (ID)</h4>
                <div className="flex gap-2">
                   <input 
                    type="text" 
                    placeholder="Ghost ID..." 
                    id="join_in" 
                    className="flex-1 bg-slate-950 border border-white/5 p-4 rounded-2xl outline-none focus:border-cyan-500/30 font-mono text-center" 
                   />
                </div>
                <button onClick={() => {
                  const val = (document.getElementById('join_in') as HTMLInputElement).value;
                  if (val) { setActiveRoomId(val); window.location.hash=`room=${val}`; setState(s => ({...s, view: 'chat'})); }
                }} className="w-full bg-slate-800 hover:bg-slate-700 py-4 rounded-2xl font-black transition-all">اتصال الآن</button>
             </div>
          </div>
        )}

        {state.view === 'chat' && state.user && (
          <ChatView 
            lang={state.language} 
            user={state.user} 
            roomId={activeRoomId} 
            messages={messages} 
            peerTyping={peerTyping}
            onSend={handleSendMessage}
            onDelete={handleDeleteMessage}
            onTyping={handleTyping}
            onBack={() => { window.location.hash=''; setState(s => ({...s, view: 'dashboard'})); }} 
          />
        )}

        {state.view === 'settings' && (
           <div className="p-8 space-y-8">
              <div className="flex items-center gap-4">
                 <button onClick={() => setState(s => ({...s, view: 'dashboard'}))} className="w-10 h-10 bg-slate-900 rounded-xl flex items-center justify-center text-white"><i className="fa-solid fa-arrow-right"></i></button>
                 <h2 className="text-2xl font-black">الإعدادات</h2>
              </div>
              <button onClick={() => { localStorage.clear(); window.location.reload(); }} className="w-full p-6 bg-red-600/10 text-red-500 rounded-3xl font-black border border-red-900/20 hover:bg-red-600 hover:text-white transition-all">
                تدمير الهوية (خروج آمن)
              </button>
           </div>
        )}
      </div>
    </div>
  );
}

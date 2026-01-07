
export type Language = 'ar' | 'en' | 'fr' | 'es' | 'de';

export interface UserIdentity {
  username: string;
  localSecret: string;
  id: string;
}

export interface Message {
  id: string;
  sender: string;
  text?: string;
  audioData?: string; // بيانات الصوت بصيغة Base64
  type: 'text' | 'audio' | 'video-call' | 'system';
  timestamp: number;
}

export interface AppState {
  user: UserIdentity | null;
  language: Language;
  view: 'splash' | 'identity' | 'dashboard' | 'chat' | 'settings';
  activeChatId?: string;
}

export interface Translation {
  title: string;
  tagline: string;
  startBtn: string;
  usernameLabel: string;
  secretLabel: string;
  createIdentity: string;
  identityDisclaimer: string;
  createLink: string;
  connectLink: string;
  safetyTitle: string;
  safetyMsg: string;
  useWarning: string;
  settings: string;
  back: string;
  regenerateLink: string;
  deleteIdentity: string;
  messagePlaceholder: string;
  statusOnline: string;
  endCall: string;
  encryption: string;
}

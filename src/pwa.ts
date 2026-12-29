interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type Listener = () => void;

export const SHARED_GAME_URL =
  'https://ais-pre-ivlu5rvxthskwiq723rs6l-995924680969.asia-southeast1.run.app';

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installed = false;
let initialized = false;
const listeners = new Set<Listener>();

function emit(): void {
  listeners.forEach((fn) => fn());
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function isAndroid(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android/i.test(navigator.userAgent);
}

export function isInstalled(): boolean {
  return installed || isStandalone();
}

export function canPromptInstall(): boolean {
  return !!deferredPrompt;
}

export function isOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

export function subscribePWA(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getShareableUrl(): string {
  if (typeof window === 'undefined') return SHARED_GAME_URL;
  // Inside AI Studio's preview iframe or dev host, prefer the clean standalone shared URL
  const host = window.location.hostname;
  if (window.self !== window.top || host.startsWith('ais-dev-')) {
    return SHARED_GAME_URL;
  }
  return window.location.origin;
}

export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt) return 'unavailable';
  await deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  if (outcome === 'accepted') {
    installed = true;
    deferredPrompt = null;
  }
  emit();
  return outcome;
}

export function initPWA(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  installed = isStandalone();

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    emit();
  });

  window.addEventListener('appinstalled', () => {
    installed = true;
    deferredPrompt = null;
    emit();
  });

  window.addEventListener('online', emit);
  window.addEventListener('offline', emit);

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch((err) => {
        console.warn('Service worker registration skipped:', err);
      });
    });
  }
}

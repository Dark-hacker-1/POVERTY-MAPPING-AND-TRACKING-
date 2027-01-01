/**
 * Voice preferences (auto-speak replies, hands-free conversation, rate).
 *
 * Kept in localStorage under their own key instead of `UserSettings` so the
 * Settings screen never has to know about them, and so a learner who pauses
 * profile sharing still keeps their voice settings.
 */

export interface VoicePrefs {
  /** Read every new answer aloud. */
  autoSpeak: boolean;
  /** After speaking, reopen the microphone for the next question. */
  handsFree: boolean;
  /** Speech rate, 0.7 (slow) to 1.4 (fast). */
  rate: number;
}

const STORAGE_KEY = 'edupath_voice_v1';

export const DEFAULT_VOICE_PREFS: VoicePrefs = {
  autoSpeak: false,
  handsFree: false,
  rate: 1,
};

function storage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function loadVoicePrefs(): VoicePrefs {
  const store = storage();
  if (!store) return { ...DEFAULT_VOICE_PREFS };
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_VOICE_PREFS };
    const parsed = JSON.parse(raw) as Partial<VoicePrefs>;
    return {
      autoSpeak: Boolean(parsed.autoSpeak),
      handsFree: Boolean(parsed.handsFree),
      rate: clampRate(Number(parsed.rate)),
    };
  } catch {
    return { ...DEFAULT_VOICE_PREFS };
  }
}

export function saveVoicePrefs(next: Partial<VoicePrefs>): VoicePrefs {
  const merged: VoicePrefs = { ...loadVoicePrefs(), ...next };
  merged.rate = clampRate(merged.rate);
  // Hands-free only makes sense together with spoken replies.
  if (merged.handsFree) merged.autoSpeak = true;
  const store = storage();
  if (store) {
    try {
      store.setItem(STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // Quota or private mode: the session still works, it just is not remembered.
    }
  }
  return merged;
}

export function clampRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1;
  return Math.min(1.4, Math.max(0.7, Number(rate.toFixed(2))));
}

import type { Language } from '../../../shared/types.ts';

export function speakVernacular(text: string, lang: Language, onEnd?: () => void): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const langCode =
    lang === 'mr' ? 'mr-IN' : lang === 'hi' ? 'hi-IN' : lang === 'kn' ? 'kn-IN' : 'en-IN';
  utterance.lang = langCode;
  utterance.rate = 0.94;

  const voices = window.speechSynthesis.getVoices();
  const preferred =
    voices.find((v) => v.lang.toLowerCase() === langCode.toLowerCase()) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(lang)) ||
    voices.find((v) => v.lang.toLowerCase().includes('in'));
  if (preferred) {
    utterance.voice = preferred;
  }

  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();
  window.speechSynthesis.speak(utterance);
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export interface RecordedClip {
  dataUrl: string;
  base64: string;
  mimeType: string;
  durationSec: number;
}

/**
 * Cross-browser MediaRecorder helper (works reliably on Chrome, Safari, Firefox, and Android
 * where Web Speech Recognition fails on code-switched Marathi/Hindi).
 */
export class VoiceClipRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private stream: MediaStream | null = null;
  private startedAt = 0;

  async start(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone access is not available in this browser.');
    }
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : 'audio/webm';

    this.chunks = [];
    this.startedAt = Date.now();
    this.recorder = new MediaRecorder(this.stream, { mimeType });
    this.recorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };
    this.recorder.start(250);
  }

  async stop(): Promise<RecordedClip> {
    return new Promise((resolve, reject) => {
      if (!this.recorder) {
        reject(new Error('Recorder not started'));
        return;
      }
      const cleanMime = (this.recorder.mimeType || 'audio/webm').split(';')[0];
      this.recorder.onstop = () => {
        const blob = new Blob(this.chunks, { type: cleanMime });
        const durationSec = Math.max(1, Math.round((Date.now() - this.startedAt) / 1000));
        this.stream?.getTracks().forEach((track) => track.stop());
        this.stream = null;
        this.recorder = null;

        if (blob.size === 0) {
          reject(new Error('No microphone audio was captured. Check mic input and try again.'));
          return;
        }

        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Failed to encode audio clip'));
        reader.onload = () => {
          const dataUrl = String(reader.result);
          const base64 = dataUrl.split(',')[1] || '';
          resolve({ dataUrl, base64, mimeType: cleanMime, durationSec });
        };
        reader.readAsDataURL(blob);
      };
      this.recorder.stop();
    });
  }
}

import { settings } from "@/data/store.ts";

/*
  Small bells and one drum, made on the spot. There are no audio files to load, and the audio
  engine only exists after the first sound is asked for.
*/

export const SOUNDS = [
  { id: "xp", name: "XP" },
  { id: "goal", name: "Goal" },
  { id: "unlock", name: "Achievement" },
  { id: "level", name: "Level-up" },
] as const;
export type SoundId = (typeof SOUNDS)[number]["id"];

let context: AudioContext | null = null;
let output: GainNode;
let rest: ReturnType<typeof setTimeout> | undefined;

function engine(): AudioContext {
  if (!context) {
    context = new AudioContext();
    output = context.createGain();
    output.connect(context.createDynamicsCompressor()).connect(context.destination);
  }
  void context.resume();
  // A sleeping engine costs no battery.
  clearTimeout(rest);
  rest = setTimeout(() => void context?.suspend(), 4000);
  return context;
}

/** The overtones of a struck bell are not in tune with it, which is what makes it sound like metal. */
const OVERTONES = [
  [1, 1],
  [2.01, 0.42],
  [2.98, 0.2],
  [4.17, 0.1],
  [5.43, 0.05],
] as const;

function bell(audio: AudioContext, at: number, pitch: number, seconds: number, loud: number): void {
  for (const [ratio, share] of OVERTONES) {
    const tone = audio.createOscillator();
    const level = audio.createGain();
    const length = seconds / ratio ** 0.7;
    tone.frequency.value = pitch * ratio;
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(loud * share, at + 0.005);
    level.gain.exponentialRampToValueAtTime(0.0001, at + length);
    tone.connect(level).connect(output);
    tone.start(at);
    tone.stop(at + length);
  }
}

function drum(audio: AudioContext, at: number, loud: number): void {
  const tone = audio.createOscillator();
  const level = audio.createGain();
  tone.frequency.setValueAtTime(120, at);
  tone.frequency.exponentialRampToValueAtTime(42, at + 0.22);
  level.gain.setValueAtTime(loud, at);
  level.gain.exponentialRampToValueAtTime(0.0001, at + 0.7);
  tone.connect(level).connect(output);
  tone.start(at);
  tone.stop(at + 0.7);
}

const [D3, D4, F4, A4, C5, D5, F5, A5, D6] = [146.8, 293.7, 349.2, 440, 523.3, 587.3, 698.5, 880, 1174.7];

const SCORES: Record<SoundId, (audio: AudioContext, now: number) => void> = {
  xp: (audio, now) => {
    bell(audio, now, D5, 0.5, 0.16);
    bell(audio, now + 0.09, A5, 0.7, 0.14);
  },
  goal: (audio, now) => {
    [D4, A4, D5].forEach((pitch, i) => bell(audio, now + i * 0.12, pitch, 1.3, 0.2));
    drum(audio, now + 0.24, 0.35);
  },
  unlock: (audio, now) => {
    bell(audio, now, D4, 1.6, 0.18);
    [F5, A5, D6].forEach((pitch, i) => bell(audio, now + 0.16 + i * 0.08, pitch, 1.4, 0.11));
  },
  /* The notes climb with the camera, and the last chord lands when it arrives. */
  level: (audio, now) => {
    [D4, F4, A4, C5].forEach((pitch, i) => bell(audio, now + 0.15 + i * 0.27, pitch, 1.1, 0.12));
    drum(audio, now + 1.3, 0.6);
    [D3, D4, A4, D5, F5].forEach((pitch) => bell(audio, now + 1.3, pitch, 2.6, 0.12));
  },
};

/** Plays one, if the player switched sounds on. */
export function play(id: SoundId): void {
  const { on, volume } = settings.peek().sound;
  if (!on || !("AudioContext" in window)) return;
  try {
    const audio = engine();
    output.gain.value = volume;
    SCORES[id](audio, audio.currentTime + 0.03);
  } catch (error) {
    console.error(error);
  }
}

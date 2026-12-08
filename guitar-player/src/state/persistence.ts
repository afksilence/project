import { clampTranspose } from '../data/chords';
import { BASS_SOUNDS, DRUM_KITS, PIANO_SOUNDS, isSoundOption } from '../audio/sounds';
import type {
  BassSoundName, DrumKitName, InstrumentName, PianoSoundName, SampleSetName,
} from '../audio/engine';
import type { GridStep } from '../components/SequencerGrid';

const STORAGE_KEY = 'guitar-player-state-v1';

export interface AudioSettings {
  tone: number;
  enabled: boolean;
  hardness: number;
  volumes: Record<InstrumentName, number>;
  capo: number;
  drumKit: DrumKitName;
  bassSound: BassSoundName;
  pianoSound: PianoSoundName;
  sampleSet: SampleSetName;
  metronomeEnabled: boolean;
}

export interface PersistedState {
  version: 1;
  progression: string[];
  rowPatterns: string[];
  drumPattern: string;
  bassPattern: string;
  pianoPattern: string;
  grid: GridStep[];
  gridLength: number;
  bpm: number;
  loop: boolean;
  swing: number;
  countIn: boolean;
  transpose: number;
  guitarEnabled: boolean;
  drumsEnabled: boolean;
  bassEnabled: boolean;
  pianoEnabled: boolean;
  audio: AudioSettings;
}

export const EMPTY_STEP: GridStep = {
  chord: 'C', guitar: false, bass: false, piano: false,
  kick: false, snare: false, hihat: false, tom: false, clap: false, crash: false,
};

export function createEmptyGrid(length = 32): GridStep[] {
  return Array.from({ length }, () => ({ ...EMPTY_STEP }));
}

export function defaultState(): PersistedState {
  return {
    version: 1,
    progression: ['C', 'Am', 'F', 'G'],
    rowPatterns: ['Четвёрка+', 'Четвёрка+', 'Четвёрка+', 'Четвёрка+'],
    drumPattern: 'Нет',
    bassPattern: 'Нет',
    pianoPattern: 'Нет',
    grid: createEmptyGrid(),
    gridLength: 8,
    bpm: 90,
    loop: true,
    swing: 0,
    countIn: false,
    transpose: 0,
    guitarEnabled: true,
    drumsEnabled: true,
    bassEnabled: true,
    pianoEnabled: true,
    audio: {
      tone: 35,
      enabled: true,
      hardness: 60,
      volumes: { guitar: 80, drums: 90, bass: 80, piano: 70 },
      capo: 0,
      drumKit: 'classic',
      bassSound: 'analog',
      pianoSound: 'electric',
      sampleSet: 'steel',
      metronomeEnabled: false,
    },
  };
}

function mergeState(raw: unknown): PersistedState {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  const data = raw as Partial<PersistedState>;

  const audio = { ...base.audio, ...(data.audio ?? {}) };
  audio.volumes = { ...base.audio.volumes, ...(data.audio?.volumes ?? {}) };
  audio.drumKit = isSoundOption(DRUM_KITS, audio.drumKit) ? audio.drumKit : base.audio.drumKit;
  audio.bassSound = isSoundOption(BASS_SOUNDS, audio.bassSound) ? audio.bassSound : base.audio.bassSound;
  audio.pianoSound = isSoundOption(PIANO_SOUNDS, audio.pianoSound) ? audio.pianoSound : base.audio.pianoSound;

  return {
    ...base,
    ...data,
    version: 1,
    progression: Array.isArray(data.progression) ? data.progression : base.progression,
    rowPatterns: Array.isArray(data.rowPatterns) ? data.rowPatterns : base.rowPatterns,
    transpose: clampTranspose(data.transpose ?? base.transpose),
    grid: Array.isArray(data.grid) && data.grid.length
      ? [...data.grid, ...createEmptyGrid(Math.max(0, 32 - data.grid.length))]
      : base.grid,
    audio,
  };
}

export function loadPersisted(): PersistedState {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    return text ? mergeState(JSON.parse(text)) : defaultState();
  } catch {
    return defaultState();
  }
}

export function savePersisted(state: PersistedState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Приватный режим или переполнение — просто игнорируем.
  }
}

export function serializeState(state: PersistedState): string {
  return JSON.stringify(state, null, 2);
}

export function deserializeState(text: string): PersistedState {
  return mergeState(JSON.parse(text));
}

export function downloadState(state: PersistedState): void {
  const blob = new Blob([serializeState(state)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `guitar-player-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

import { describe, expect, it } from 'vitest';
import { defaultState, deserializeState, serializeState } from './persistence';

describe('persistence', () => {
  it('сериализует и восстанавливает состояние без потерь', () => {
    const state = defaultState();
    state.progression = ['Am', 'F'];
    state.rowPatterns = ['Шестёрка', 'Галоп'];
    state.bpm = 128;
    state.audio.capo = 2;
    state.transpose = -3;
    state.audio.drumKit = 'lofi';
    state.audio.bassSound = 'punch';
    state.audio.pianoSound = 'bright';
    state.audio.sampleSet = 'nylon';

    const restored = deserializeState(serializeState(state));
    expect(restored.progression).toEqual(['Am', 'F']);
    expect(restored.rowPatterns).toEqual(['Шестёрка', 'Галоп']);
    expect(restored.bpm).toBe(128);
    expect(restored.audio.capo).toBe(2);
    expect(restored.transpose).toBe(-3);
    expect(restored.audio.drumKit).toBe('lofi');
    expect(restored.audio.bassSound).toBe('punch');
    expect(restored.audio.pianoSound).toBe('bright');
    expect(restored.audio.sampleSet).toBe('nylon');
  });

  it('дополняет отсутствующие поля значениями по умолчанию', () => {
    const restored = deserializeState(JSON.stringify({ bpm: 100, progression: ['D'] }));
    expect(restored.bpm).toBe(100);
    expect(restored.progression).toEqual(['D']);
    expect(restored.rowPatterns).toHaveLength(4);
    expect(restored.grid).toHaveLength(32);
    expect(restored.transpose).toBe(0);
    expect(restored.audio.volumes.guitar).toBe(80);
  });

  it('подменяет неизвестные пресеты значениями по умолчанию', () => {
    const restored = deserializeState(JSON.stringify({
      audio: { drumKit: 'bogus', bassSound: 'bogus', pianoSound: 'bogus' },
    }));
    expect(restored.audio.drumKit).toBe('classic');
    expect(restored.audio.bassSound).toBe('analog');
    expect(restored.audio.pianoSound).toBe('electric');
  });
});

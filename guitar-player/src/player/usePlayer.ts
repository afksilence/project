import { useCallback, useEffect, useRef, useState } from 'react';
import { getBassFreq } from '../data/chords';
import { loadToneRuntime } from '../audio/toneRuntime';
import type { useAudio } from '../audio/useAudio';
import type { StepInfo } from './buildSteps';

type AudioApi = ReturnType<typeof useAudio>;
type ToneModule = typeof import('tone');

export function usePlayer(
  steps: StepInfo[],
  audio: AudioApi,
  guitarEnabled: boolean,
  drumsEnabled: boolean,
  bassEnabled: boolean,
  pianoEnabled: boolean,
  initialBpm = 90,
  initialLoop = true,
  initialSwing = 0,
  initialCountIn = false,
) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentGlobalIdx, setCurrentGlobalIdx] = useState(0);
  const [bpm, setBpmState] = useState(initialBpm);
  const [loop, setLoopState] = useState(initialLoop);
  const [swing, setSwingState] = useState(initialSwing);
  const [countIn, setCountInState] = useState(initialCountIn);

  const stepsRef = useRef(steps);
  const bpmRef = useRef(bpm);
  const loopRef = useRef(loop);
  const swingRef = useRef(swing);
  const countInRef = useRef(countIn);
  const audioRef = useRef(audio);
  const guitarEnabledRef = useRef(guitarEnabled);
  const drumsEnabledRef = useRef(drumsEnabled);
  const bassEnabledRef = useRef(bassEnabled);
  const pianoEnabledRef = useRef(pianoEnabled);
  const isPlayingRef = useRef(false);
  const eventRef = useRef<number | null>(null);
  const clickEventRefs = useRef<number[]>([]);
  const tapTimesRef = useRef<number[]>([]);
  const globalIdxRef = useRef(0);
  const toneRef = useRef<ToneModule | null>(null);
  const tonePromiseRef = useRef<Promise<ToneModule> | null>(null);

  useEffect(() => { stepsRef.current = steps; }, [steps]);
  useEffect(() => { bpmRef.current = bpm; }, [bpm]);
  useEffect(() => { loopRef.current = loop; }, [loop]);
  useEffect(() => { swingRef.current = swing; }, [swing]);
  useEffect(() => { countInRef.current = countIn; }, [countIn]);
  useEffect(() => { audioRef.current = audio; }, [audio]);
  useEffect(() => { guitarEnabledRef.current = guitarEnabled; }, [guitarEnabled]);
  useEffect(() => { drumsEnabledRef.current = drumsEnabled; }, [drumsEnabled]);
  useEffect(() => { bassEnabledRef.current = bassEnabled; }, [bassEnabled]);
  useEffect(() => { pianoEnabledRef.current = pianoEnabled; }, [pianoEnabled]);

  const ensureTone = useCallback(() => {
    if (!tonePromiseRef.current) {
      tonePromiseRef.current = loadToneRuntime().then(mod => {
        toneRef.current = mod;
        return mod;
      });
    }
    return tonePromiseRef.current;
  }, []);

  const stop = useCallback(() => {
    isPlayingRef.current = false;
    setIsPlaying(false);
    const transport = toneRef.current?.getTransport();
    if (transport) {
      if (eventRef.current !== null) {
        transport.clear(eventRef.current);
        eventRef.current = null;
      }
      clickEventRefs.current.forEach(id => transport.clear(id));
      clickEventRefs.current = [];
      transport.stop();
    }
  }, []);

  const tick = useCallback((time: number) => {
    if (!isPlayingRef.current) return;

    const allSteps = stepsRef.current;
    if (allSteps.length === 0) { stop(); return; }
    if (globalIdxRef.current >= allSteps.length) globalIdxRef.current = 0;

    const idx = globalIdxRef.current;
    const step = allSteps[idx];
    const frets = step.frets;
    const api = audioRef.current;

    if (guitarEnabledRef.current) {
      if (step.action === 'D' && frets) api.playStrum(frets, 'down', 0.9, time);
      else if (step.action === 'U' && frets) api.playStrum(frets, 'up', 0.5, time);
      else if (step.action === 'M') api.playMute(0.75, time);
    }

    if (drumsEnabledRef.current && step.drumActions) {
      step.drumActions.forEach(action => {
        if (action === 'K') api.playKick(1, time);
        else if (action === 'S') api.playSnare(1, time);
        else if (action === 'H') api.playHihat(1, time);
        else if (action === 'T') api.playTom(1, time);
        else if (action === 'C') api.playClap(1, time);
        else if (action === 'R') api.playCrash(1, time);
      });
    }

    if (bassEnabledRef.current && step.bassAction === 'P') {
      api.playBass(getBassFreq(step.chord), 1, time);
    }

    if (pianoEnabledRef.current && step.pianoAction === 'P') {
      api.playPiano(getBassFreq(step.chord) * 2, 1, time);
    }

    if (api.metronomeEnabled && idx % 2 === 0) {
      api.playClick(idx % 8 === 0, time);
    }

    toneRef.current?.getDraw().schedule(() => setCurrentGlobalIdx(idx), time);

    globalIdxRef.current = idx + 1;
    if (globalIdxRef.current >= allSteps.length) {
      if (loopRef.current) globalIdxRef.current = 0;
      else stop();
    }
  }, [stop]);

  const start = useCallback(async () => {
    if (stepsRef.current.length === 0) return;

    const Tone = await ensureTone();
    await Tone.start();
    if (isPlayingRef.current) return;

    const transport = Tone.getTransport();
    globalIdxRef.current = 0;
    isPlayingRef.current = true;
    setIsPlaying(true);
    setCurrentGlobalIdx(0);

    transport.bpm.value = bpmRef.current;
    transport.swing = swingRef.current / 100;
    transport.swingSubdivision = '8n';

    const quarter = 60 / bpmRef.current;
    const startOffset = countInRef.current ? quarter * 4 : 0;

    // Count-in: четыре четверти на Transport перед первым шагом.
    if (countInRef.current) {
      for (let i = 0; i < 4; i++) {
        const id = transport.scheduleOnce(
          time => audioRef.current.playClick(i === 0, time),
          i * quarter
        );
        clickEventRefs.current.push(id);
      }
    }

    eventRef.current = transport.scheduleRepeat(tick, '8n', startOffset);
    transport.start(Tone.now() + 0.05);
  }, [ensureTone, tick]);

  const toggle = useCallback(() => {
    if (isPlayingRef.current) stop();
    else void start();
  }, [start, stop]);

  const setBpm = useCallback((v: number) => {
    bpmRef.current = v;
    setBpmState(v);
    if (toneRef.current && isPlayingRef.current) toneRef.current.getTransport().bpm.value = v;
  }, []);

  const tapTempo = useCallback(() => {
    const now = performance.now();
    const recent = tapTimesRef.current.filter(t => now - t < 2000);
    recent.push(now);
    tapTimesRef.current = recent.slice(-4);
    if (recent.length < 2) return;
    const intervals = recent.slice(1).map((t, i) => t - recent[i]);
    const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const next = Math.max(50, Math.min(180, Math.round(60000 / avg)));
    setBpm(next);
  }, [setBpm]);

  const setLoop = useCallback((v: boolean) => {
    loopRef.current = v;
    setLoopState(v);
  }, []);

  const setSwing = useCallback((v: number) => {
    swingRef.current = v;
    setSwingState(v);
    if (toneRef.current) toneRef.current.getTransport().swing = v / 100;
  }, []);

  const setCountIn = useCallback((v: boolean) => {
    countInRef.current = v;
    setCountInState(v);
  }, []);

  useEffect(() => () => {
    const transport = toneRef.current?.getTransport();
    if (transport) {
      if (eventRef.current !== null) transport.clear(eventRef.current);
      transport.stop();
    }
  }, []);

  const current = steps[currentGlobalIdx];

  return {
    isPlaying,
    currentGlobalIdx,
    currentLineId: current?.lineId ?? 0,
    currentStepInPattern: current?.stepIdxInPattern ?? 0,
    bpm, setBpm, tapTempo,
    loop, setLoop,
    swing, setSwing,
    countIn, setCountIn,
    toggle,
    stop,
  };
}

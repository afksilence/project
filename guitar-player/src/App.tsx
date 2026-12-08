import { useCallback, useEffect, useMemo, useState } from 'react';
import { chordShape, clampTranspose, transposeChord } from './data/chords';
import { STRUM_PATTERNS } from './data/patterns';
import { ChordDiagram } from './components/ChordDiagram';
import { PatternView } from './components/PatternView';
import { PlayerBar } from './components/PlayerBar';
import { ProgressionTable } from './components/ProgressionTable';
import { GuitarTab } from './components/GuitarTab';
import { DrumsTab } from './components/DrumsTab';
import { BassTab } from './components/BassTab';
import { PianoTab } from './components/PianoTab';
import { SequencerGrid } from './components/SequencerGrid';
import { useAudio } from './audio/useAudio';
import { usePlayer } from './player/usePlayer';
import { buildProgressionSteps, buildGridSteps } from './player/buildSteps';
import { downloadState, deserializeState, loadPersisted, savePersisted, type PersistedState } from './state/persistence';
import type { InstrumentName } from './audio/engine';

type Tab = 'studio' | 'sequencer' | 'guitar' | 'drums' | 'bass' | 'piano';

const TAB_LABELS: Record<Tab, string> = {
  studio: 'Студия',
  sequencer: 'Секвенсор',
  guitar: 'Гитара',
  bass: 'Бас',
  drums: 'Ударные',
  piano: 'Пианино',
};

export function App() {
  const initial = useMemo(() => loadPersisted(), []);

  const [activeTab, setActiveTab] = useState<Tab>('studio');
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [notice, setNotice] = useState('');

  const [progression, setProgression] = useState(initial.progression);
  const [rowPatterns, setRowPatterns] = useState(initial.rowPatterns);
  const [drumPattern, setDrumPattern] = useState(initial.drumPattern);
  const [bassPattern, setBassPattern] = useState(initial.bassPattern);
  const [pianoPattern, setPianoPattern] = useState(initial.pianoPattern);

  const [grid, setGrid] = useState(initial.grid);
  const [gridLength, setGridLength] = useState(initial.gridLength);
  const [transpose, setTransposeState] = useState(initial.transpose);

  const [viewedChord, setViewedChord] = useState(initial.progression[0] ?? 'C');
  const [viewedRowIdx, setViewedRowIdx] = useState(0);

  const [guitarEnabled, setGuitarEnabled] = useState(initial.guitarEnabled);
  const [drumsEnabled, setDrumsEnabled] = useState(initial.drumsEnabled);
  const [bassEnabled, setBassEnabled] = useState(initial.bassEnabled);
  const [pianoEnabled, setPianoEnabled] = useState(initial.pianoEnabled);

  const steps = useMemo(() => {
    if (activeTab === 'sequencer') {
      return buildGridSteps(grid.slice(0, gridLength), transpose);
    }
    return buildProgressionSteps(
      progression, rowPatterns, drumPattern, bassPattern, pianoPattern, transpose
    );
  }, [activeTab, grid, gridLength, progression, rowPatterns, drumPattern, bassPattern, pianoPattern, transpose]);

  const audio = useAudio(initial.audio);
  const player = usePlayer(
    steps,
    audio,
    guitarEnabled, drumsEnabled, bassEnabled, pianoEnabled,
    initial.bpm, initial.loop, initial.swing, initial.countIn,
  );

  const setTranspose = useCallback((value: number) => {
    setTransposeState(clampTranspose(value));
  }, []);

  useEffect(() => {
    if (player.isPlaying) player.stop();
  }, [activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  const currentState = useCallback((): PersistedState => ({
    version: 1,
    progression,
    rowPatterns,
    drumPattern,
    bassPattern,
    pianoPattern,
    grid,
    gridLength,
    bpm: player.bpm,
    loop: player.loop,
    swing: player.swing,
    countIn: player.countIn,
    transpose,
    guitarEnabled,
    drumsEnabled,
    bassEnabled,
    pianoEnabled,
    audio: {
      tone: audio.tone,
      enabled: audio.enabled,
      hardness: audio.hardness,
      volumes: audio.volumes,
      capo: audio.capo,
      drumKit: audio.drumKit,
      bassSound: audio.bassSound,
      pianoSound: audio.pianoSound,
      sampleSet: audio.sampleSet,
      metronomeEnabled: audio.metronomeEnabled,
    },
  }), [
    progression, rowPatterns, drumPattern, bassPattern, pianoPattern,
    grid, gridLength,
    player.bpm, player.loop, player.swing, player.countIn,
    transpose,
    guitarEnabled, drumsEnabled, bassEnabled, pianoEnabled,
    audio.tone, audio.enabled, audio.hardness, audio.volumes,
    audio.capo, audio.drumKit, audio.bassSound, audio.pianoSound,
    audio.sampleSet, audio.metronomeEnabled,
  ]);

  useEffect(() => {
    savePersisted(currentState());
  }, [currentState]);

  const handleImport = useCallback(async (file: File) => {
    try {
      const next = deserializeState(await file.text());
      player.stop();

      setProgression(next.progression);
      setRowPatterns(next.rowPatterns);
      setDrumPattern(next.drumPattern);
      setBassPattern(next.bassPattern);
      setPianoPattern(next.pianoPattern);
      setGrid(next.grid);
      setGridLength(next.gridLength);
      setViewedChord(next.progression[0] ?? 'C');
      setViewedRowIdx(0);
      setGuitarEnabled(next.guitarEnabled);
      setDrumsEnabled(next.drumsEnabled);
      setBassEnabled(next.bassEnabled);
      setPianoEnabled(next.pianoEnabled);

      player.setBpm(next.bpm);
      player.setLoop(next.loop);
      player.setSwing(next.swing);
      player.setCountIn(next.countIn);
      setTranspose(next.transpose);

      audio.setTone(next.audio.tone);
      audio.setEnabled(next.audio.enabled);
      audio.setHardness(next.audio.hardness);
      audio.setCapo(next.audio.capo);
      audio.setDrumKit(next.audio.drumKit);
      audio.setBassSound(next.audio.bassSound);
      audio.setPianoSound(next.audio.pianoSound);
      audio.setSampleSet(next.audio.sampleSet);
      audio.setMetronomeEnabled(next.audio.metronomeEnabled);
      (Object.keys(next.audio.volumes) as InstrumentName[]).forEach(inst =>
        audio.setVolume(inst, next.audio.volumes[inst])
      );

      setNotice('Настройки импортированы');
    } catch (error) {
      console.error('Не удалось импортировать файл:', error);
      setNotice('Не удалось прочитать файл');
    }
  }, [audio, player, setTranspose]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 2500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const handlePlayToggle = () => {
    if (player.isPlaying) player.stop();
    else player.toggle();
  };

  const activeStep = player.isPlaying ? steps[player.currentGlobalIdx] : undefined;
  const displayChord = activeStep?.chord ?? transposeChord(viewedChord, transpose);
  const displayFrets = activeStep?.frets ?? chordShape(viewedChord, transpose);

  const patternName = rowPatterns[player.currentLineId] ?? rowPatterns[0] ?? 'Четвёрка+';

  const handleTabClick = (tab: Tab) => {
    setActiveTab(tab);
    setIsMenuOpen(false);
  };

  const playerBarProps = {
    isPlaying: player.isPlaying,
    onToggle: handlePlayToggle,
    bpm: player.bpm,
    onBpmChange: player.setBpm,
    onTapTempo: player.tapTempo,
    loop: player.loop,
    onLoopChange: player.setLoop,
    hardness: audio.hardness,
    onHardnessChange: audio.setHardness,
    swing: player.swing,
    onSwingChange: player.setSwing,
    countIn: player.countIn,
    onCountInChange: player.setCountIn,
    transpose,
    onTransposeChange: setTranspose,
    metronomeEnabled: audio.metronomeEnabled,
    onMetronomeChange: audio.setMetronomeEnabled,
    drumPattern,
    onDrumPatternChange: setDrumPattern,
    guitarEnabled,
    onGuitarChange: setGuitarEnabled,
    drumsEnabled,
    onDrumsChange: setDrumsEnabled,
    bassPattern,
    onBassPatternChange: setBassPattern,
    bassEnabled,
    onBassChange: setBassEnabled,
    pianoPattern,
    onPianoPatternChange: setPianoPattern,
    pianoEnabled,
    onPianoChange: setPianoEnabled,
    sampleSet: audio.sampleSet,
    onSampleSetChange: audio.setSampleSet,
    drumKit: audio.drumKit,
    onDrumKitChange: audio.setDrumKit,
    bassSound: audio.bassSound,
    onBassSoundChange: audio.setBassSound,
    pianoSound: audio.pianoSound,
    onPianoSoundChange: audio.setPianoSound,
    volumes: audio.volumes,
    onVolumeChange: audio.setVolume,
    onExport: () => downloadState(currentState()),
    onImport: handleImport,
  };

  return (
    <div className="app">
      <div className="header-container">
        <h1>Guitar Player</h1>
        <span className="header-tab-badge">{TAB_LABELS[activeTab]}</span>
        {notice && <span className="notice">{notice}</span>}
        <button className="burger-btn" onClick={() => setIsMenuOpen(!isMenuOpen)}>
          ☰ Меню
        </button>
      </div>

      <div className={`main-tabs ${isMenuOpen ? 'open' : ''}`}>
        <button className={'main-tab' + (activeTab === 'studio' ? ' active' : '')} onClick={() => handleTabClick('studio')}>🎛 Студия</button>
        <button className={'main-tab' + (activeTab === 'sequencer' ? ' active' : '')} onClick={() => handleTabClick('sequencer')}>🎹 Секвенсор</button>
        <button className={'main-tab' + (activeTab === 'guitar' ? ' active' : '')} onClick={() => handleTabClick('guitar')}>🎸 Гитара</button>
        <button className={'main-tab' + (activeTab === 'bass' ? ' active' : '')} onClick={() => handleTabClick('bass')}>🎸 Бас</button>
        <button className={'main-tab' + (activeTab === 'drums' ? ' active' : '')} onClick={() => handleTabClick('drums')}>🥁 Ударные</button>
        <button className={'main-tab' + (activeTab === 'piano' ? ' active' : '')} onClick={() => handleTabClick('piano')}>🎹 Пианино</button>
      </div>

      {activeTab === 'studio' && (
        <>
          <div className="board">
            <ChordDiagram name={displayChord} frets={displayFrets} />
          </div>
          <PlayerBar {...playerBarProps} />
          <PatternView
            pattern={STRUM_PATTERNS[patternName] ?? []}
            currentStep={player.currentStepInPattern}
            isPlaying={player.isPlaying}
          />

          <div className="mobile-scroll-wrapper">
            <ProgressionTable
              progression={progression}
              rowPatterns={rowPatterns}
              transpose={transpose}
              onChange={(chords, patterns) => {
                setProgression(chords);
                setRowPatterns(patterns);
              }}
              highlightRowIdx={player.isPlaying ? player.currentLineId : viewedRowIdx}
              isPlaying={player.isPlaying}
              onRowClick={(idx) => { setViewedRowIdx(idx); setViewedChord(progression[idx]); }}
            />
          </div>
        </>
      )}

      {activeTab === 'sequencer' && (
        <>
          <PlayerBar {...playerBarProps} hidePatterns />
          <SequencerGrid
            grid={grid} onChange={setGrid}
            currentStep={player.currentGlobalIdx} isPlaying={player.isPlaying}
            gridLength={gridLength} onLengthChange={setGridLength}
            transpose={transpose}
          />
        </>
      )}

      {activeTab === 'guitar' && <GuitarTab displayChord={viewedChord} setDisplayChord={setViewedChord} transpose={transpose} audio={audio} />}
      {activeTab === 'drums' && <DrumsTab audio={audio} />}
      {activeTab === 'bass' && <BassTab transpose={transpose} audio={audio} />}
      {activeTab === 'piano' && <PianoTab displayChord={viewedChord} setDisplayChord={setViewedChord} transpose={transpose} audio={audio} />}
    </div>
  );
}

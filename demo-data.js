/* Paths are relative to index.html; keep the supplied media directory names. */
(() => {
  'use strict';
  const data = {
    waveforms: [
      { id: 'jvs001_091', file: 'jvs001_VOICEACTRESS100_091.svg' },
      { id: 'jvs002_095', file: 'jvs002_VOICEACTRESS100_095.svg' },
      { id: 'jvs020_098', file: 'jvs020_VOICEACTRESS100_098.svg' },
      { id: 'jvs022_094', file: 'jvs022_VOICEACTRESS100_094.svg' }
    ],
    speeches: [
      { id: 'jvs001_091', groundTruth: 'jvs001_091/jvs001_VOICEACTRESS100_091.wav' },
      { id: 'jvs004_099', groundTruth: 'jvs004_099/jvs004_VOICEACTRESS100_099.wav' },
      { id: 'jvs008_092', groundTruth: 'jvs008_092/jvs008_VOICEACTRESS100_092.wav' }
    ],
    pitches: [
      { id: 'x0p70710678', exponent: '−0.5', value: '0.7071', label: 'Lower pitch' },
      { id: 'x1', exponent: '0', value: '1.0000', label: 'Original pitch' },
      { id: 'x1p4142136', exponent: '0.5', value: '1.4142', label: 'Higher pitch' }
    ],
    models: [
      { id: 'real', name: 'QHRARMA-GAN', variant: 'Real model' },
      { id: 'complex', name: 'QHRARMA-GAN', variant: 'Complex model' },
      { id: 'original', name: 'QHARMA-GAN', variant: 'Baseline' }
    ],
    syntheses: [
      { id: 'qhm', label: 'QHM SYNTHESIS' },
      { id: 'frequency_domain_impulse', label: 'TVF' },
      { id: 'time_varying_arma', label: 'IR-PSOLA' }
    ]
  };

  function audioPath(speech, pitch, model, synthesis) {
    for (const [key, id] of [['speeches', speech], ['pitches', pitch], ['models', model], ['syntheses', synthesis]]) {
      if (!data[key].some(item => item.id === id)) throw new Error('Unknown ' + key + ': ' + id);
    }
    return [speech, pitch, model, synthesis + '.wav'].join('/');
  }

  function allAssetPaths() {
    const paths = data.waveforms.map(item => item.file).concat(data.speeches.map(item => item.groundTruth));
    for (const speech of data.speeches) for (const pitch of data.pitches) {
      for (const model of data.models) for (const synthesis of data.syntheses) {
        paths.push(audioPath(speech.id, pitch.id, model.id, synthesis.id));
      }
    }
    return paths;
  }

  for (const items of Object.values(data)) {
    items.forEach(Object.freeze);
    Object.freeze(items);
  }
  globalThis.DEMO_DATA = Object.freeze(data);
  globalThis.DEMO_ASSETS = Object.freeze({ audioPath, allAssetPaths });
})();

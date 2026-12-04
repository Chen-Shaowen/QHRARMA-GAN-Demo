/* Sample lists are generated from folders by scripts/scan_assets.py. */
(() => {
  'use strict';
  const manifest = globalThis.DEMO_MANIFEST || {};
  const data = {
    manifestLoaded: manifest.schemaVersion === 1,
    waveforms: (manifest.waveforms || []).map(item => ({ ...item, label: item.id.replace(/_VOICEACTRESS100_/i, '_') })),
    speeches: manifest.speeches || [],
    pitches: manifest.pitches || [],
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
  const speechById = id => data.speeches.find(item => item.id === id);
  const pitchesForSpeech = id => data.pitches.filter(pitch => speechById(id)?.samples.some(sample => sample.pitch === pitch.id));
  const audioPath = (speech, pitch, model, synthesis) => speechById(speech)?.samples.find(item => item.pitch === pitch && item.model === model && item.synthesis === synthesis)?.file || null;
  const allAssetPaths = () => [...new Set([...data.waveforms.map(item => item.file), ...data.speeches.flatMap(item => [item.groundTruth, ...item.samples.map(sample => sample.file)])].filter(Boolean))];
  const assetURL = path => path.split('/').map(encodeURIComponent).join('/');
  globalThis.DEMO_DATA = Object.freeze(data);
  globalThis.DEMO_ASSETS = Object.freeze({ audioPath, allAssetPaths, pitchesForSpeech, speechById, assetURL });
})();

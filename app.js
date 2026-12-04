(() => {
  'use strict';
  const data = globalThis.DEMO_DATA, assets = globalThis.DEMO_ASSETS;
  const $ = id => document.getElementById(id);
  const query = new URLSearchParams(location.search);
  const known = (items, value) => items.some(item => item.id === value) ? value : (items[0]?.id || '');
  const state = {
    view: query.get('view') === 'audio' ? 'audio' : 'waveforms',
    waveform: known(data.waveforms, query.get('waveform')),
    speech: known(data.speeches, query.get('speech')),
    pitch: query.get('pitch') || ''
  };
  if (!data.waveforms.length && data.speeches.length) state.view = 'audio';
  if (!data.speeches.length) state.view = 'waveforms';
  let audioInitialized = false, lastWaveform = '';
  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  function saveSelection() {
    const url = new URL(location.href);
    for (const [key, value] of Object.entries(state)) {
      if (value) url.searchParams.set(key, value); else url.searchParams.delete(key);
    }
    try { history.replaceState(null, '', url); } catch (_) { /* File previews may restrict history. */ }
  }
  function pauseAll(except) {
    document.querySelectorAll('audio').forEach(audio => { if (audio !== except) audio.pause(); });
  }
  function wireAudio(audio, error, description) {
    audio.addEventListener('play', () => {
      pauseAll(audio); error.hidden = true;
      $('audio-status').textContent = 'Playing ' + description + '.';
    });
    audio.addEventListener('error', () => {
      if (!audio.getAttribute('src')) return;
      error.textContent = 'This recording could not be loaded.'; error.hidden = false;
      $('audio-status').textContent = 'Unable to load ' + description + '.';
    });
  }
  function addOptions(select, items) {
    for (const item of items) select.add(new Option(item.label || item.id, item.id));
    select.disabled = !items.length;
  }
  function updateWaveform() {
    const item = data.waveforms.find(item => item.id === state.waveform);
    if (!item || lastWaveform === state.waveform) return;
    lastWaveform = state.waveform;
    const image = $('waveform-image');
    $('waveform-error').hidden = true; image.hidden = false;
    image.alt = 'Speech decomposition waveform for ' + (item.label || item.id);
    image.src = assets.assetURL(item.file);
    $('open-waveform').href = assets.assetURL(item.file);
    $('waveform-caption').textContent = item.file.replace(/\.svg$/i, '');
    $('waveform-index').textContent = (data.waveforms.indexOf(item) + 1) + ' / ' + data.waveforms.length;
    $('waveform-frame').classList.remove('is-zoomed');
    $('zoom-waveform').textContent = 'Zoom in';
    $('zoom-waveform').setAttribute('aria-pressed', 'false');
  }
  function renderGroundTruth() {
    const speech = assets.speechById(state.speech), audio = $('ground-truth-audio');
    audio.pause(); $('ground-truth-error').hidden = true;
    audio.hidden = !speech?.groundTruth;
    if (!speech?.groundTruth) {
      audio.removeAttribute('src'); audio.load();
      $('ground-truth-caption').textContent = (speech?.id ? speech.id + ' · ' : '') + 'Ground truth not available';
      return;
    }
    audio.src = assets.assetURL(speech.groundTruth);
    audio.setAttribute('aria-label', 'Ground truth recording for ' + speech.id);
    $('ground-truth-caption').textContent = speech.id + ' · Original recording · Unmodified pitch';
  }
  const pitchText = pitch => '2^' + pitch.exponent;
  function tableFor(pitch) {
    const speech = assets.speechById(state.speech);
    const models = data.models.filter(model => speech.samples.some(item => item.pitch === pitch.id && item.model === model.id));
    const section = element('section', 'pitch-comparison');
    if (state.pitch === 'all') {
      const heading = element('h3', 'current-context');
      heading.append('Pitch scale: 2', element('sup', '', pitch.exponent), ' · ' + pitch.label);
      section.append(heading);
    }
    const wrap = element('div', 'table-wrap'); wrap.tabIndex = 0;
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', 'Synthesis comparison for ' + state.speech + ', pitch scale ' + pitchText(pitch));
    const table = element('table', 'comparison-table');
    const caption = table.createCaption(); caption.className = 'sr-only';
    caption.textContent = state.speech + ': compare models and synthesis methods, pitch scale ' + pitchText(pitch);
    const header = table.createTHead().insertRow();
    for (const label of ['Model', ...data.syntheses.map(item => item.label)]) {
      const cell = element('th', '', label); cell.scope = 'col'; header.append(cell);
    }
    const body = table.createTBody();
    for (const model of models) {
      const row = body.insertRow(); row.className = 'model-' + model.id;
      const label = element('th'); label.scope = 'row';
      label.append(element('span', 'model-name', model.name), element('span', 'model-variant', model.variant));
      row.append(label);
      for (const synthesis of data.syntheses) {
        const cell = row.insertCell(); cell.className = 'audio-cell';
        const path = assets.audioPath(state.speech, pitch.id, model.id, synthesis.id);
        if (!path) { cell.append(element('span', 'unavailable', 'Not available')); continue; }
        const audio = element('audio', 'audio-player'); audio.controls = true; audio.preload = 'none';
        const description = [state.speech, model.name, model.variant, synthesis.label, 'pitch scale ' + pitchText(pitch)].join(', ');
        audio.setAttribute('aria-label', description); audio.src = assets.assetURL(path);
        const error = element('p', 'audio-error'); error.hidden = true; error.setAttribute('role', 'status');
        wireAudio(audio, error, description); cell.append(audio, error);
      }
    }
    wrap.append(table); section.append(wrap); return section;
  }
  function renderTables() {
    pauseAll();
    const available = assets.pitchesForSpeech(state.speech);
    const pitches = state.pitch === 'all' ? available : available.filter(item => item.id === state.pitch);
    $('audio-tables').replaceChildren(...pitches.map(tableFor));
    const description = state.pitch === 'all' ? 'All ' + pitches.length + ' pitch scales' : pitches.length ? 'Pitch scale: ' + pitchText(pitches[0]) + ' (' + pitches[0].value + '×)' : 'No synthesis samples available';
    $('audio-summary').textContent = state.speech ? state.speech + ' · ' + description : description;
    $('audio-status').textContent = $('audio-summary').textContent;
  }
  function renderPitchOptions() {
    const pitches = assets.pitchesForSpeech(state.speech);
    if (state.pitch !== 'all' && !pitches.some(item => item.id === state.pitch)) state.pitch = (pitches.find(item => item.id === 'x1') || pitches[0])?.id || '';
    $('pitch-options').replaceChildren();
    const choices = pitches.length > 1 ? [...pitches, { id: 'all' }] : pitches;
    if (pitches.length === 1) state.pitch = pitches[0].id;
    for (const pitch of choices) {
      const label = element('label', 'pitch-choice'), input = element('input');
      input.type = 'radio'; input.name = 'pitch'; input.value = pitch.id; input.checked = pitch.id === state.pitch;
      input.setAttribute('aria-label', pitch.id === 'all' ? 'All pitch scales' : 'Pitch scale 2 to the power ' + pitch.exponent + ', ' + pitch.label);
      const text = element('span', 'pitch-value');
      if (pitch.id === 'all') text.textContent = 'All scales'; else text.append('2', element('sup', '', pitch.exponent));
      input.addEventListener('change', () => { state.pitch = pitch.id; renderTables(); saveSelection(); });
      label.append(input, text); $('pitch-options').append(label);
    }
  }
  function renderAudio() {
    if (audioInitialized) return;
    audioInitialized = true; renderGroundTruth(); renderPitchOptions(); renderTables();
  }
  function showView(view, moveFocus = false) {
    if (view === 'audio' && !data.speeches.length) return;
    if (view === 'waveforms' && !data.waveforms.length && data.speeches.length) return;
    pauseAll(); state.view = view;
    for (const value of ['waveforms', 'audio']) {
      const active = value === view, tab = $('tab-' + value);
      tab.setAttribute('aria-selected', String(active)); tab.tabIndex = active ? 0 : -1;
      $('panel-' + value).hidden = !active;
      if (active && moveFocus) tab.focus();
    }
    if (view === 'waveforms') updateWaveform(); else renderAudio();
    saveSelection();
  }
  addOptions($('waveform-select'), data.waveforms); addOptions($('speech-select'), data.speeches);
  $('waveform-select').value = state.waveform; $('speech-select').value = state.speech;
  $('tab-waveforms').disabled = !data.waveforms.length; $('tab-audio').disabled = !data.speeches.length;
  $('zoom-waveform').disabled = !data.waveforms.length;
  if (!data.waveforms.length) {
    $('waveform-image').hidden = true; $('open-waveform').hidden = true; $('waveform-error').hidden = false;
    $('waveform-error').textContent = data.manifestLoaded ? 'No waveform figures available.' : 'The sample list could not be loaded.';
  }
  if (!data.waveforms.length && !data.speeches.length) {
    $('site-status').hidden = false;
    $('site-status').textContent = data.manifestLoaded ? 'No waveform figures or audio samples are available yet.' : 'The sample list could not be loaded.';
  }
  $('hero-detail').textContent = data.waveforms.length + ' waveform figures · ' + data.speeches.length + ' speech samples';
  $('waveform-select').addEventListener('change', event => { state.waveform = event.target.value; updateWaveform(); saveSelection(); });
  $('speech-select').addEventListener('change', event => { state.speech = event.target.value; renderGroundTruth(); renderPitchOptions(); renderTables(); saveSelection(); });
  $('view-tabs').addEventListener('click', event => { const tab = event.target.closest('[data-view]'); if (tab && !tab.disabled) showView(tab.dataset.view); });
  $('view-tabs').addEventListener('keydown', event => {
    const enabled = ['waveforms', 'audio'].filter(view => !$('tab-' + view).disabled);
    if (!enabled.length) return;
    const index = enabled.indexOf(state.view);
    const actions = { ArrowLeft: enabled[(index + enabled.length - 1) % enabled.length], ArrowRight: enabled[(index + 1) % enabled.length], Home: enabled[0], End: enabled.at(-1) };
    if (actions[event.key]) { event.preventDefault(); showView(actions[event.key], true); }
  });
  $('zoom-waveform').addEventListener('click', () => {
    const zoomed = $('waveform-frame').classList.toggle('is-zoomed');
    $('zoom-waveform').textContent = zoomed ? 'Fit to width' : 'Zoom in'; $('zoom-waveform').setAttribute('aria-pressed', String(zoomed));
  });
  $('waveform-image').addEventListener('error', () => { $('waveform-image').hidden = true; $('waveform-error').textContent = 'This waveform could not be loaded.'; $('waveform-error').hidden = false; });
  $('waveform-image').addEventListener('load', () => { $('waveform-image').hidden = false; $('waveform-error').hidden = true; });
  wireAudio($('ground-truth-audio'), $('ground-truth-error'), 'ground truth recording');
  $('stop-audio').addEventListener('click', () => { pauseAll(); $('audio-status').textContent = 'Playback paused.'; });
  showView(state.view);
})();

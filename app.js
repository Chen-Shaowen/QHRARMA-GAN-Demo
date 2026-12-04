(() => {
  'use strict';
  const data = globalThis.DEMO_DATA;
  const $ = id => document.getElementById(id);
  const query = new URLSearchParams(location.search);
  const known = (items, value, fallback) => items.some(item => item.id === value) ? value : fallback;
  const state = {
    view: query.get('view') === 'audio' ? 'audio' : 'waveforms',
    waveform: known(data.waveforms, query.get('waveform'), data.waveforms[0].id),
    speech: known(data.speeches, query.get('speech'), data.speeches[0].id),
    pitch: query.get('pitch') === 'all' ? 'all' : known(data.pitches, query.get('pitch'), 'x1')
  };
  let audioInitialized = false;
  let lastWaveform = '';

  function saveSelection() {
    const url = new URL(location.href);
    url.searchParams.set('view', state.view);
    url.searchParams.set('waveform', state.waveform);
    url.searchParams.set('speech', state.speech);
    url.searchParams.set('pitch', state.pitch);
    try { history.replaceState(null, '', url); } catch (_) { /* file previews can restrict history */ }
  }

  function pauseAll(except) {
    document.querySelectorAll('audio').forEach(audio => {
      if (audio !== except) audio.pause();
    });
  }

  function wireAudio(audio, error, description) {
    audio.addEventListener('play', () => {
      pauseAll(audio);
      error.hidden = true;
      $('audio-status').textContent = 'Playing ' + description + '.';
    });
    audio.addEventListener('error', () => {
      error.textContent = 'This recording could not be loaded.';
      error.hidden = false;
      $('audio-status').textContent = 'Unable to load ' + description + '.';
    });
  }

  function addOptions(select, items) {
    for (const item of items) select.add(new Option(item.id, item.id));
  }

  function updateWaveform() {
    if (lastWaveform === state.waveform) return;
    lastWaveform = state.waveform;
    const item = data.waveforms.find(item => item.id === state.waveform);
    const image = $('waveform-image');
    $('waveform-error').hidden = true;
    image.hidden = false;
    image.alt = 'Speech decomposition waveform for ' + item.id;
    image.src = item.file;
    $('open-waveform').href = item.file;
    $('waveform-caption').textContent = item.file.replace('.svg', '');
    $('waveform-index').textContent = (data.waveforms.indexOf(item) + 1) + ' / ' + data.waveforms.length;
    $('waveform-frame').classList.remove('is-zoomed');
    $('zoom-waveform').textContent = 'Zoom in';
    $('zoom-waveform').setAttribute('aria-pressed', 'false');
  }

  function renderGroundTruth() {
    const speech = data.speeches.find(item => item.id === state.speech);
    const audio = $('ground-truth-audio');
    audio.pause();
    audio.src = speech.groundTruth;
    audio.setAttribute('aria-label', 'Ground truth recording for ' + speech.id);
    $('ground-truth-error').hidden = true;
    $('ground-truth-caption').textContent = speech.id + ' · Original recording · Unmodified pitch';
  }

  function tableFor(pitch) {
    const section = document.createElement('section');
    section.className = 'pitch-comparison';
    const heading = document.createElement('h3');
    heading.className = 'current-context';
    heading.append('Pitch scale: 2');
    const exponent = document.createElement('sup');
    exponent.textContent = pitch.exponent;
    heading.append(exponent, ' · ' + pitch.label);
    if (state.pitch === 'all') section.append(heading);

    const wrap = document.createElement('div');
    wrap.className = 'table-wrap';
    wrap.tabIndex = 0;
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', 'Synthesis comparison for ' + state.speech + ', pitch scale 2 to the power ' + pitch.exponent);
    const table = document.createElement('table');
    table.className = 'comparison-table';
    const caption = table.createCaption();
    caption.className = 'sr-only';
    caption.textContent = state.speech + ': compare models and synthesis methods, pitch scale 2 to the power ' + pitch.exponent;
    const header = table.createTHead().insertRow();
    for (const label of ['Model', ...data.syntheses.map(item => item.label)]) {
      const cell = document.createElement('th');
      cell.scope = 'col';
      cell.textContent = label;
      header.append(cell);
    }
    const body = table.createTBody();
    for (const model of data.models) {
      const row = body.insertRow();
      row.className = 'model-' + model.id;
      const label = document.createElement('th');
      label.scope = 'row';
      const name = document.createElement('span');
      name.className = 'model-name';
      name.textContent = model.name;
      const variant = document.createElement('span');
      variant.className = 'model-variant';
      variant.textContent = model.variant;
      label.append(name, variant);
      row.append(label);
      for (const synthesis of data.syntheses) {
        const cell = row.insertCell();
        cell.className = 'audio-cell';
        const audio = document.createElement('audio');
        audio.controls = true;
        audio.preload = 'none';
        audio.className = 'audio-player';
        const description = [state.speech, model.name, model.variant, synthesis.label, 'pitch scale 2 to the power ' + pitch.exponent].join(', ');
        audio.setAttribute('aria-label', description);
        audio.src = globalThis.DEMO_ASSETS.audioPath(state.speech, pitch.id, model.id, synthesis.id);
        const error = document.createElement('p');
        error.className = 'audio-error';
        error.hidden = true;
        error.setAttribute('role', 'status');
        wireAudio(audio, error, description);
        cell.append(audio, error);
      }
    }
    wrap.append(table);
    section.append(wrap);
    return section;
  }

  function renderTables() {
    pauseAll();
    const pitches = state.pitch === 'all' ? data.pitches : data.pitches.filter(item => item.id === state.pitch);
    $('audio-tables').replaceChildren(...pitches.map(tableFor));
    const pitchText = state.pitch === 'all' ? 'All three pitch scales' : 'Pitch scale: 2^' + pitches[0].exponent + ' (' + pitches[0].value + '×)';
    $('audio-summary').textContent = state.speech + ' · ' + pitchText;
    $('audio-status').textContent = 'Showing ' + state.speech + ', ' + pitchText + '.';
  }

  function renderAudio() {
    if (audioInitialized) return;
    audioInitialized = true;
    renderGroundTruth();
    renderTables();
  }

  function showView(view, moveFocus = false) {
    pauseAll();
    state.view = view;
    for (const value of ['waveforms', 'audio']) {
      const active = value === view;
      const tab = $('tab-' + value);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      $('panel-' + value).hidden = !active;
      if (active && moveFocus) tab.focus();
    }
    if (view === 'waveforms') updateWaveform(); else renderAudio();
    saveSelection();
  }

  addOptions($('waveform-select'), data.waveforms);
  addOptions($('speech-select'), data.speeches);
  $('waveform-select').value = state.waveform;
  $('speech-select').value = state.speech;
  $('waveform-select').addEventListener('change', event => {
    state.waveform = event.target.value;
    updateWaveform();
    saveSelection();
  });
  $('speech-select').addEventListener('change', event => {
    state.speech = event.target.value;
    renderGroundTruth();
    renderTables();
    saveSelection();
  });

  for (const pitch of [...data.pitches, { id: 'all', label: 'All scales' }]) {
    const label = document.createElement('label');
    label.className = 'pitch-choice';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'pitch';
    input.value = pitch.id;
    input.checked = pitch.id === state.pitch;
    input.setAttribute('aria-label', pitch.id === 'all' ? 'All pitch scales' : 'Pitch scale 2 to the power ' + pitch.exponent + ', ' + pitch.label);
    const text = document.createElement('span');
    text.className = 'pitch-value';
    if (pitch.id === 'all') text.textContent = 'All scales';
    else {
      text.append('2');
      const power = document.createElement('sup');
      power.textContent = pitch.exponent;
      text.append(power);
    }
    input.addEventListener('change', () => {
      state.pitch = pitch.id;
      renderTables();
      saveSelection();
    });
    label.append(input, text);
    $('pitch-options').append(label);
  }

  $('view-tabs').addEventListener('click', event => {
    const tab = event.target.closest('[data-view]');
    if (tab) showView(tab.dataset.view);
  });
  $('view-tabs').addEventListener('keydown', event => {
    const actions = { ArrowLeft: state.view === 'audio' ? 'waveforms' : 'audio', ArrowRight: state.view === 'audio' ? 'waveforms' : 'audio', Home: 'waveforms', End: 'audio' };
    if (actions[event.key]) {
      event.preventDefault();
      showView(actions[event.key], true);
    }
  });
  $('zoom-waveform').setAttribute('aria-pressed', 'false');
  $('zoom-waveform').addEventListener('click', () => {
    const zoomed = $('waveform-frame').classList.toggle('is-zoomed');
    $('zoom-waveform').textContent = zoomed ? 'Fit to width' : 'Zoom in';
    $('zoom-waveform').setAttribute('aria-pressed', String(zoomed));
  });
  $('waveform-image').addEventListener('error', () => {
    $('waveform-image').hidden = true;
    $('waveform-error').textContent = 'This waveform could not be loaded.';
    $('waveform-error').hidden = false;
  });
  $('waveform-image').addEventListener('load', () => {
    $('waveform-image').hidden = false;
    $('waveform-error').hidden = true;
  });
  wireAudio($('ground-truth-audio'), $('ground-truth-error'), 'ground truth recording');
  $('stop-audio').addEventListener('click', () => {
    pauseAll();
    $('audio-status').textContent = 'Playback paused.';
  });
  showView(state.view);
})();

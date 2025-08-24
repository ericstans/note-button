// --- URL State Sync Helpers ---
function stateToUrl(state, effects) {
  const params = new URLSearchParams();
  if (state.tuning && state.tuning != '12tet') params.set('tuning', state.tuning);
  if (typeof state.transpose === 'number' && state.transpose !== 0) params.set('transpose', state.transpose);
  if (typeof state.volume === 'number' && state.volume !== 1) params.set('volume', state.volume);
  if (effects) {
    const enabled = Object.keys(effects).filter(k => effects[k]);
    if (enabled.length) params.set('fx', enabled.join(','));
  }
  return params.toString();
}

function urlToState() {
  const params = new URLSearchParams(window.location.search);
  const tuning = params.get('tuning');
  const transpose = params.get('transpose');
  const volume = params.get('volume');
  const fx = params.get('fx');
  const scale = params.get('scale');
  return {
    tuning,
    transpose: transpose !== null ? Number(transpose) : undefined,
    volume: volume !== null ? Number(volume) : undefined,
    effects: fx ? fx.split(',') : undefined,
    scale: scale || undefined
  };
}

function updateUrlFromState() {
  const state = getState();
  const effects = window.shrutiEffects || {};
  const url = stateToUrl(state, effects);
  const newUrl = url ? `${window.location.pathname}?${url}` : window.location.pathname;
  window.history.replaceState(null, '', newUrl);
}

// UI creation and event binding

import { NOTES, getState, setState } from './state.js';
import { startNote, stopNote, setVolume, updateTuning, initAudio, updateTranspose } from './audio.js';

export function createUI() {
  // --- Restore state from URL if present ---
  const urlState = urlToState();
  let initialState = {};
  if (urlState.tuning) initialState.tuning = urlState.tuning;
  if (typeof urlState.transpose === 'number' && !isNaN(urlState.transpose)) initialState.transpose = urlState.transpose;
  if (typeof urlState.volume === 'number' && !isNaN(urlState.volume)) initialState.volume = urlState.volume;
  if (Object.keys(initialState).length) setState(initialState);

  // --- Effects initialization ---
  // List all possible effect keys here
  const effectKeys = [
    'detune',
    'envelope',
    'harmonics',
    'noise',
    'tremolo',
    'stereo',
    'reverb'
  ];
  if (!window.shrutiEffects) window.shrutiEffects = {};
  effectKeys.forEach(k => window.shrutiEffects[k] = false);
  // Apply effects from URL if present
  if (urlState.effects) {
    urlState.effects.forEach(k => { if (effectKeys.includes(k)) window.shrutiEffects[k] = true; });
  }

  // Remove any existing UI
  document.body.innerHTML = '';

  // Create a single large red button
  const button = document.createElement('button');
  button.textContent = 'Play Note';
  button.style.display = 'block';
  button.style.margin = '100px auto';
  button.style.width = '320px';
  button.style.height = '320px';
  button.style.borderRadius = '12px';
  button.style.background = 'linear-gradient(135deg, #e53935 60%, #b71c1c 100%)';
  button.style.color = 'white';
  button.style.fontSize = '2.5em';
  button.style.fontWeight = 'bold';
  button.style.border = 'none';
  button.style.boxShadow = '0 32px 0 #7f1d1d, 0 24px 48px #a00, 0 2px 0 #fff3 inset';
  button.style.cursor = 'pointer';
  button.style.userSelect = 'none';
  button.style.outline = 'none';
  button.style.transition = 'background 0.2s, box-shadow 0.15s, transform 0.15s';
  button.style.transform = 'translateY(0)';
  button.style.perspective = '600px';
  button.style.position = 'relative';
  button.style.overflow = 'hidden';
  // Add a highlight pseudo-element for more 3D effect
  button.innerHTML = '<span style="position:absolute;top:0;left:0;width:100%;height:100%;background:linear-gradient(120deg,rgba(255,255,255,0.25) 40%,rgba(255,255,255,0) 80%);pointer-events:none;border-radius:12px;"></span>';

  // Animate press effect
  function setPressed(pressed) {
    if (pressed) {
  button.style.transform = 'translateY(32px)';
      button.style.boxShadow = '0 4px 0 #7f1d1d, 0 12px 24px #a00, 0 2px 0 #fff3 inset';
    } else {
  button.style.transform = 'translateY(0)';
      button.style.boxShadow = '0 32px 0 #7f1d1d, 0 24px 48px #a00, 0 2px 0 #fff3 inset';
    }
  }
  button.addEventListener('mousedown', () => setPressed(true));
  button.addEventListener('touchstart', () => setPressed(true), { passive: false });
  button.addEventListener('mouseup', () => setPressed(false));
  button.addEventListener('mouseleave', () => setPressed(false));
  button.addEventListener('touchend', () => setPressed(false));
  button.addEventListener('touchcancel', () => setPressed(false));

  // Make the entire page clickable to activate the button
  function pagePlayNote(e) {
    // Only respond to left mouse or primary touch
    if (e.type === 'mousedown' && e.button !== 0) return;
    playNote(e);
    setPressed(true);
  }
  function pageStopNote(e) {
    stopNoteHandler(e);
    setPressed(false);
  }
  document.addEventListener('mousedown', pagePlayNote);
  document.addEventListener('touchstart', pagePlayNote, { passive: false });
  document.addEventListener('mouseup', pageStopNote);
  document.addEventListener('mouseleave', pageStopNote);
  document.addEventListener('touchend', pageStopNote);
  document.addEventListener('touchcancel', pageStopNote);


  document.body.appendChild(button);

  // Add a list of available URL parameters
  const paramList = document.createElement('div');
  paramList.style.maxWidth = '420px';
  paramList.style.margin = '40px auto 0 auto';
  paramList.style.background = '#fff8f0';
  paramList.style.border = '1px solid #e0c0b0';
  paramList.style.borderRadius = '10px';
  paramList.style.padding = '1.5em 2em';
  paramList.style.fontFamily = 'sans-serif';
  paramList.style.fontSize = '1.08em';
  paramList.style.color = '#7a3b1c';
  paramList.innerHTML = `
    <h2 style="margin-top:0;font-size:1.2em;color:#b71c1c;">Available URL Parameters</h2>
    <ul style="padding-left:1.2em;">
      <li><b>tuning</b>: <code>12tet</code> (default), <code>just</code>, <code>pythagorean</code>, <code>meantone</code></li>
      <li><b>transpose</b>: Integer, semitones up/down (e.g. <code>transpose=2</code>)</li>
      <li><b>volume</b>: Float, 0.0–1.0 (e.g. <code>volume=0.5</code>)</li>
      <li><b>fx</b>: Comma-separated list of effects (any of <code>detune</code>, <code>envelope</code>, <code>harmonics</code>, <code>noise</code>, <code>tremolo</code>, <code>stereo</code>, <code>reverb</code>)<br>
        Example: <code>fx=detune,stereo,reverb</code>
      </li>
      <li><b>scale</b>: <code>chromatic</code> (default), <code>diatonic</code>, <code>pentatonic</code>, <code>4 note scale</code>, <code>3 note scale</code>, <code>fifth</code></li>
    </ul>
    <div style="font-size:0.98em;color:#a05a2c;margin-top:0.7em;">Set parameters in the URL, e.g.:<br>
      <code>?tuning=just&amp;transpose=2&amp;volume=0.7&amp;fx=stereo,reverb&amp;scale=pentatonic</code>
    </div>
  `;
  document.body.appendChild(paramList);

  // --- Define note pools for each scale ---
  const scalePools = {
    chromatic: NOTES.map((n, i) => i),
    diatonic: [0,2,4,5,7,9,11], // C D E F G A B
    pentatonic: [0,2,4,7,9],    // C D E G A
    "4-note": [0,2,5,7],  // C D F G
    "3-note": [0,5,10],    // C F A
    fifth: [0,7],               // C G
  };
  // Determine scale from URL or default to chromatic
  let scaleKey = (urlState.scale || '').toLowerCase();
  if (!scalePools.hasOwnProperty(scaleKey)) scaleKey = 'chromatic';
  const pool = scalePools[scaleKey];
  const randomIdx = pool[Math.floor(Math.random() * pool.length)];
  let notePlaying = false;
  function playNote(e) {
    e.preventDefault && e.preventDefault();
    if (notePlaying) return;
    notePlaying = true;
    initAudio();
    const idx = randomIdx;
    const noteName = NOTES[idx].name;
    startNote(noteName, idx, getState().tuning);
  }
  function stopNoteHandler(e) {
    if (!notePlaying) return;
    notePlaying = false;
    const idx = randomIdx;
    const noteName = NOTES[idx].name;
    stopNote(noteName);
  }

  // --- Ensure audio engine is updated to match loaded state ---
  updateTuning(getState().tuning);
  updateTranspose();
  setVolume(getState().volume);
}
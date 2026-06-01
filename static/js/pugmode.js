const PUGMODE_PREF_KEY = 'pugmode_enabled';
const PUGMODE_AVATAR_PREF_KEY = 'pugmode_avatar';
const PUGMODE_EVENT = 'odysseus:pugmode:bounce';
const PUGMODE_AVATAR_EVENT = 'odysseus:pugmode:avatar-changed';
const PUGMODE_CLASS = 'pugmode-widget';
const PUGMODE_DEFAULT_AVATAR = { type: 'preset', id: 'classic' };

const PUGMODE_AVATAR_PRESETS = {
  classic: {
    label: 'Classic',
    note: 'The default pug',
    body: '#d7b08a',
    belly: '#c89a72',
    mask: '#7b5a46',
    ear: '#7b5a46',
    cheeks: '#efb2a2',
    snout: '#ead5bf',
    eyeY: 45,
    eyeH: 9,
    eyeW: 8,
    mouth: 'M59 63 C61 66 67 66 69 63',
    accessory: '',
  },
  blush: {
    label: 'Blush',
    note: 'Softer colors',
    body: '#dfb48f',
    belly: '#c99570',
    mask: '#83604a',
    ear: '#7b5a46',
    cheeks: '#f3a8bc',
    snout: '#efdac7',
    eyeY: 45,
    eyeH: 9,
    eyeW: 8,
    mouth: 'M59 63 C61 66 67 66 69 63',
    accessory: '',
  },
  sleepy: {
    label: 'Sleepy',
    note: 'Half-lidded eyes',
    body: '#d7b08a',
    belly: '#c89a72',
    mask: '#7b5a46',
    ear: '#725240',
    cheeks: '#efb2a2',
    snout: '#ead5bf',
    eyeY: 47,
    eyeH: 5,
    eyeW: 8,
    mouth: 'M59 62 C61 64 67 64 69 62',
    accessory: '',
  },
  party: {
    label: 'Party',
    note: 'Tiny celebration',
    body: '#d8b08a',
    belly: '#c99773',
    mask: '#71503d',
    ear: '#6a4a37',
    cheeks: '#f3a9c0',
    snout: '#ead3bf',
    eyeY: 45,
    eyeH: 9,
    eyeW: 8,
    mouth: 'M59 63 C61 66 67 66 69 63',
    accessory: `
      <path d="M34 23 L47 8 L53 27 Z" fill="#e06c75"/>
      <path d="M46 11 L50 7 L53 12 Z" fill="#fff8cf"/>
      <circle cx="44" cy="16" r="1.6" fill="#fff8cf"/>
    `,
  },
};

const BOUNCE_THROTTLE_MS = 450;
const BLINK_MIN_MS = 2600;
const BLINK_MAX_MS = 6200;

let _enabled = false;
let _avatar = { ...PUGMODE_DEFAULT_AVATAR };
let _initialized = false;
let _mounted = false;
let _widget = null;
let _avatarSlot = null;
let _blinkTimer = null;
let _blinkActiveTimer = null;
let _lastBounceAt = 0;
let _reduceMotionMedia = null;
let _prefsLoadPromise = null;
let _themeCardRefs = null;

function _canUseDom() {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

function _escapeAttr(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function _coerceEnabled(value) {
  return value === true;
}

function _avatarPreset(id) {
  return PUGMODE_AVATAR_PRESETS[id] ? id : PUGMODE_DEFAULT_AVATAR.id;
}

function _normalizeAvatar(value) {
  if (!value) return { ...PUGMODE_DEFAULT_AVATAR };
  if (typeof value === 'string') {
    const raw = value.trim();
    if (!raw) return { ...PUGMODE_DEFAULT_AVATAR };
    if (raw.startsWith('upload:')) {
      const url = raw.slice(7).trim();
      return url ? { type: 'upload', url } : { ...PUGMODE_DEFAULT_AVATAR };
    }
    if (raw.startsWith('preset:')) {
      return { type: 'preset', id: _avatarPreset(raw.slice(7).trim()) };
    }
    if (/^https?:\/\//i.test(raw) || raw.startsWith('/')) {
      return { type: 'upload', url: raw };
    }
    return { type: 'preset', id: _avatarPreset(raw) };
  }
  if (typeof value === 'object') {
    const type = String(value.type || '').trim().toLowerCase();
    if (type === 'upload') {
      const url = String(value.url || value.src || '').trim();
      return url ? { type: 'upload', url } : { ...PUGMODE_DEFAULT_AVATAR };
    }
    const id = _avatarPreset(String(value.id || value.preset || '').trim());
    return { type: 'preset', id };
  }
  return { ...PUGMODE_DEFAULT_AVATAR };
}

function _randomBlinkDelay() {
  return BLINK_MIN_MS + Math.floor(Math.random() * (BLINK_MAX_MS - BLINK_MIN_MS));
}

function _prefersReducedMotion() {
  if (!_canUseDom()) return false;
  if (!_reduceMotionMedia && typeof window.matchMedia === 'function') {
    _reduceMotionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
  }
  return !!_reduceMotionMedia?.matches;
}

function _clearBlinkTimers() {
  if (_blinkTimer) {
    clearTimeout(_blinkTimer);
    _blinkTimer = null;
  }
  if (_blinkActiveTimer) {
    clearTimeout(_blinkActiveTimer);
    _blinkActiveTimer = null;
  }
}

function _avatarMarkup(avatar = _avatar, opts = {}) {
  const current = _normalizeAvatar(avatar);
  if (current.type === 'upload' && current.url) {
    return `
      <img
        class="pugmode-avatar-image${opts.preview ? ' pugmode-avatar-image-preview' : ''}"
        src="${_escapeAttr(current.url)}"
        alt=""
        draggable="false"
      >
    `;
  }
  return buildPugSvg(current.id);
}

function _renderAvatarInto(host, avatar = _avatar, opts = {}) {
  if (!host) return;
  host.innerHTML = _avatarMarkup(avatar, opts);
}

function _ensureMounted() {
  if (!_canUseDom() || _mounted) return;
  if (!document.body) return;

  const shell = document.createElement('div');
  shell.className = `${PUGMODE_CLASS} hidden`;
  shell.setAttribute('aria-hidden', 'true');
  shell.innerHTML = `
    <div class="pugmode-shadow"></div>
    <div class="pugmode-stage"></div>
  `;

  document.body.appendChild(shell);
  _widget = shell;
  _avatarSlot = shell.querySelector('.pugmode-stage');
  _mounted = true;
  _bindWidgetHover();
}

function _bindWidgetHover() {
  if (!_widget || _widget.dataset.hoverBound === '1') return;
  _widget.dataset.hoverBound = '1';
  const setHoverFromPointer = (e) => {
    if (!_widget || !_enabled) {
      _widget?.classList.remove('is-hovered');
      return;
    }
    const rect = _widget.getBoundingClientRect();
    const pad = 8;
    const inside = e.clientX >= rect.left - pad
      && e.clientX <= rect.right + pad
      && e.clientY >= rect.top - pad
      && e.clientY <= rect.bottom + pad;
    _widget.classList.toggle('is-hovered', inside);
  };
  document.addEventListener('mousemove', setHoverFromPointer, { passive: true });
  document.addEventListener('mouseleave', () => _widget?.classList.remove('is-hovered'));
}

function _scheduleBlink() {
  _clearBlinkTimers();
  if (!_enabled || !_widget || _prefersReducedMotion()) return;
  _blinkTimer = setTimeout(() => {
    if (!_widget || !_enabled) return;
    _widget.classList.add('is-blinking');
    _blinkActiveTimer = setTimeout(() => {
      _widget?.classList.remove('is-blinking');
      _scheduleBlink();
    }, 180);
  }, _randomBlinkDelay());
}

function _setMotionState() {
  if (!_widget) return;
  _widget.classList.toggle('reduced-motion', _prefersReducedMotion());
  if (_enabled) _scheduleBlink();
  else _clearBlinkTimers();
}

function _renderWidget() {
  if (!_widget || !_avatarSlot) return;
  _renderAvatarInto(_avatarSlot, _avatar);
}

function _syncThemeCard() {
  const refs = _themeCardRefs;
  if (!refs) return;
  refs.root?.classList.toggle('is-pugmode-off', !_enabled);
  if (refs.toggle) refs.toggle.checked = _enabled;
  if (refs.preview) _renderAvatarInto(refs.preview, _avatar, { preview: true });
  if (refs.previewLabel) {
    if (_avatar.type === 'upload') {
      refs.previewLabel.textContent = _enabled ? 'Custom upload' : 'Custom upload - off';
    } else {
      const preset = PUGMODE_AVATAR_PRESETS[_avatar.id] || PUGMODE_AVATAR_PRESETS.classic;
      refs.previewLabel.textContent = _enabled ? preset.label : `${preset.label} - off`;
    }
  }
  if (refs.presets) {
    refs.presets.querySelectorAll('[data-pugmode-avatar]').forEach(btn => {
      btn.classList.toggle('active', _avatar.type === 'preset' && btn.dataset.pugmodeAvatar === _avatar.id);
    });
  }
}

async function _fetchPref(key, fallback) {
  if (!_canUseDom()) return fallback;
  try {
    const res = await fetch(`/api/prefs/${key}`, { credentials: 'same-origin' });
    if (!res.ok) return fallback;
    const data = await res.json();
    return data?.value === undefined ? fallback : data.value;
  } catch (_) {
    return fallback;
  }
}

async function _savePref(key, value) {
  if (!_canUseDom()) return false;
  const res = await fetch(`/api/prefs/${key}`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ value }),
  });
  return res.ok;
}

async function _loadPrefs() {
  if (_prefsLoadPromise) return _prefsLoadPromise;
  _prefsLoadPromise = (async () => {
    const [enabledValue, avatarValue] = await Promise.all([
      _fetchPref(PUGMODE_PREF_KEY, false),
      _fetchPref(PUGMODE_AVATAR_PREF_KEY, PUGMODE_DEFAULT_AVATAR),
    ]);
    _enabled = _coerceEnabled(enabledValue);
    _avatar = _normalizeAvatar(avatarValue);
    return { enabled: _enabled, avatar: _avatar };
  })().finally(() => {
    _prefsLoadPromise = null;
  });
  return _prefsLoadPromise;
}

async function _uploadAvatarFile(file) {
  if (!_canUseDom() || !file) return null;
  const fd = new FormData();
  fd.append('files', file);
  const res = await fetch(`${window.location.origin}/api/upload`, {
    method: 'POST',
    body: fd,
    credentials: 'same-origin',
  });
  if (!res.ok) throw new Error('Upload failed');
  const data = await res.json();
  const fileId = data.files?.[0]?.id;
  if (!fileId) throw new Error('Upload failed');
  return `${window.location.origin}/api/upload/${fileId}`;
}

function _setStatus(text, tone) {
  const status = _themeCardRefs?.status;
  if (!status) return;
  status.textContent = text || '';
  status.style.color = tone || '';
  status.classList.toggle('visible', !!text);
}

function _renderPresetButtons() {
  const refs = _themeCardRefs;
  if (!refs?.presets) return;
  refs.presets.innerHTML = Object.entries(PUGMODE_AVATAR_PRESETS).map(([id, preset]) => `
    <button
      type="button"
      class="pugmode-preset-btn${_avatar.type === 'preset' && _avatar.id === id ? ' active' : ''}"
      data-pugmode-avatar="${id}"
      title="${_escapeAttr(preset.note)}"
    >
      <span class="pugmode-preset-thumb">${buildPugSvg(id)}</span>
      <span class="pugmode-preset-name">${preset.label}</span>
    </button>
  `).join('');
}

function _wireThemeCard() {
  if (!_canUseDom()) return;
  const root = document.getElementById('pugmode-card');
  if (!root || root.dataset.bound === '1') return;
  root.dataset.bound = '1';

  _themeCardRefs = {
    root,
    toggle: root.querySelector('#pugmode-toggle'),
    preview: root.querySelector('#pugmode-preview'),
    previewLabel: root.querySelector('#pugmode-preview-label'),
    presets: root.querySelector('#pugmode-presets'),
    upload: root.querySelector('#pugmode-upload-input'),
    uploadBtn: root.querySelector('#pugmode-upload-btn'),
    resetBtn: root.querySelector('#pugmode-reset-btn'),
    status: root.querySelector('#pugmode-status'),
  };

  _renderPresetButtons();
  _syncThemeCard();

  const refs = _themeCardRefs;
  if (refs.toggle && refs.toggle.dataset.bound !== '1') {
    refs.toggle.dataset.bound = '1';
    refs.toggle.addEventListener('change', async () => {
      const next = !!refs.toggle.checked;
      const prev = !next;
      setEnabled(next);
      const ok = await _savePref(PUGMODE_PREF_KEY, next);
      if (!ok) {
        setEnabled(prev);
        refs.toggle.checked = prev;
        _setStatus('Failed to save toggle.', 'var(--red)');
        return;
      }
      _setStatus(next ? 'Pugmode is on.' : 'Pugmode is off.', 'var(--fg)');
      _syncThemeCard();
      setTimeout(() => {
        if (_themeCardRefs?.status?.textContent === 'Pugmode is on.' || _themeCardRefs?.status?.textContent === 'Pugmode is off.') {
          _setStatus('');
        }
      }, 1400);
    });
  }

  if (refs.presets && refs.presets.dataset.bound !== '1') {
    refs.presets.dataset.bound = '1';
    refs.presets.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-pugmode-avatar]');
      if (!btn) return;
      const prev = { ..._avatar };
      const next = { type: 'preset', id: _avatarPreset(btn.dataset.pugmodeAvatar) };
      setAvatar(next);
      const ok = await _savePref(PUGMODE_AVATAR_PREF_KEY, next);
      if (!ok) {
        setAvatar(prev);
        _setStatus('Failed to save avatar.', 'var(--red)');
        return;
      }
      _setStatus(`Using ${PUGMODE_AVATAR_PRESETS[next.id].label}.`, 'var(--fg)');
      setTimeout(() => {
        if (_themeCardRefs?.status?.textContent?.startsWith('Using ')) _setStatus('');
      }, 1600);
    });
  }

  if (refs.uploadBtn && refs.uploadBtn.dataset.bound !== '1') {
    refs.uploadBtn.dataset.bound = '1';
    refs.uploadBtn.addEventListener('click', () => refs.upload?.click());
  }

  if (refs.upload && refs.upload.dataset.bound !== '1') {
    refs.upload.dataset.bound = '1';
    refs.upload.addEventListener('change', async () => {
      const file = refs.upload.files?.[0];
      refs.upload.value = '';
      if (!file) return;
      const prev = { ..._avatar };
      _setStatus('Uploading...', 'var(--fg)');
      try {
        const url = await _uploadAvatarFile(file);
        const next = { type: 'upload', url };
        setAvatar(next);
        const ok = await _savePref(PUGMODE_AVATAR_PREF_KEY, next);
        if (!ok) throw new Error('save failed');
        _setStatus('Custom pet saved.', 'var(--fg)');
        setTimeout(() => {
          if (_themeCardRefs?.status?.textContent === 'Custom pet saved.') _setStatus('');
        }, 1600);
      } catch (err) {
        setAvatar(prev);
        _setStatus('Upload failed. Try a PNG, JPG, GIF, or WebP.', 'var(--red)');
      }
    });
  }

  if (refs.resetBtn && refs.resetBtn.dataset.bound !== '1') {
    refs.resetBtn.dataset.bound = '1';
    refs.resetBtn.addEventListener('click', async () => {
      const prev = { ..._avatar };
      const next = { ...PUGMODE_DEFAULT_AVATAR };
      setAvatar(next);
      const ok = await _savePref(PUGMODE_AVATAR_PREF_KEY, next);
      if (!ok) {
        setAvatar(prev);
        _setStatus('Failed to save avatar.', 'var(--red)');
        return;
      }
      _setStatus('Reset to the default pug.', 'var(--fg)');
      setTimeout(() => {
        if (_themeCardRefs?.status?.textContent === 'Reset to the default pug.') _setStatus('');
      }, 1600);
    });
  }
}

function _dispatch(reason) {
  if (!_canUseDom()) return;
  try {
    window.dispatchEvent(new CustomEvent(PUGMODE_EVENT, {
      detail: { reason: reason || 'generic' },
    }));
  } catch (_) {}
}

function _handleBounceEvent() {
  triggerReaction();
}

function _handleModalOpened() {
  _dispatch('panel-open');
}

function _handleModalDismissed() {
  _dispatch('panel-close');
}

function _bindGlobalListeners() {
  if (!_canUseDom()) return;
  window.addEventListener(PUGMODE_EVENT, _handleBounceEvent);
  window.addEventListener('odysseus:modal-opened', _handleModalOpened);
  window.addEventListener('modal-dismissed', _handleModalDismissed);
  if (!_reduceMotionMedia && typeof window.matchMedia === 'function') {
    _reduceMotionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
  }
  if (_reduceMotionMedia) {
    const cb = () => _setMotionState();
    if (typeof _reduceMotionMedia.addEventListener === 'function') {
      _reduceMotionMedia.addEventListener('change', cb);
    } else if (typeof _reduceMotionMedia.addListener === 'function') {
      _reduceMotionMedia.addListener(cb);
    }
  }
}

export function buildPugSvg(variant = 'classic') {
  const preset = PUGMODE_AVATAR_PRESETS[_avatarPreset(variant)] || PUGMODE_AVATAR_PRESETS.classic;
  return `
    <svg class="pugmode-svg" viewBox="0 0 128 112" role="presentation" focusable="false">
      <g class="pugmode-tail" transform="translate(95 72)">
        <path d="M0 0 C14 -8 22 -2 18 10 C14 21 4 20 -4 13" fill="none" stroke="${preset.ear}" stroke-width="8" stroke-linecap="round"/>
      </g>
      <g class="pugmode-body-wrap">
        <ellipse class="pugmode-body" cx="66" cy="74" rx="34" ry="24" fill="${preset.body}"/>
        <ellipse class="pugmode-shadow-belly" cx="68" cy="83" rx="18" ry="10" fill="${preset.belly}"/>
        <g class="pugmode-legs">
          <rect x="46" y="84" width="12" height="18" rx="5" fill="${preset.ear}"/>
          <rect x="61" y="85" width="12" height="17" rx="5" fill="${preset.ear}"/>
          <rect x="78" y="83" width="12" height="19" rx="5" fill="${preset.ear}"/>
        </g>
      </g>
      <g class="pugmode-head-wrap">
        <g class="pugmode-ears">
          <path d="M38 39 L26 25 L24 48 Z" fill="${preset.ear}"/>
          <path d="M89 39 L103 26 L102 49 Z" fill="${preset.ear}"/>
        </g>
        <rect class="pugmode-head" x="31" y="28" width="64" height="48" rx="20" fill="${preset.body}"/>
        ${preset.accessory || ''}
        <rect class="pugmode-mask" x="41" y="36" width="44" height="28" rx="13" fill="${preset.mask}"/>
        <g class="pugmode-eyes">
          <rect class="pugmode-eye" x="49" y="${preset.eyeY}" width="${preset.eyeW}" height="${preset.eyeH}" rx="3" fill="#111111"/>
          <rect class="pugmode-eye" x="69" y="${preset.eyeY}" width="${preset.eyeW}" height="${preset.eyeH}" rx="3" fill="#111111"/>
          <rect class="pugmode-eye-shine" x="52" y="${preset.eyeY + 2}" width="2" height="2" rx="1" fill="#f6f2ea"/>
          <rect class="pugmode-eye-shine" x="72" y="${preset.eyeY + 2}" width="2" height="2" rx="1" fill="#f6f2ea"/>
        </g>
        <g class="pugmode-snout">
          <ellipse cx="63.5" cy="58" rx="15" ry="10" fill="${preset.snout}"/>
          <path d="M58 56 L64 61 L70 56" fill="#2d211a"/>
          <path d="${preset.mouth}" fill="none" stroke="#2d211a" stroke-width="2.5" stroke-linecap="round"/>
        </g>
        <circle class="pugmode-cheek" cx="45" cy="60" r="4" fill="${preset.cheeks}" opacity="0.7"/>
        <circle class="pugmode-cheek" cx="82" cy="60" r="4" fill="${preset.cheeks}" opacity="0.7"/>
      </g>
    </svg>
  `;
}

export async function initPugmodeThemeCard() {
  if (!_canUseDom()) return;
  _wireThemeCard();
  await _loadPrefs();
  _renderWidget();
  _syncThemeCard();
}

export async function initPugmode() {
  if (_initialized || !_canUseDom()) return;
  _initialized = true;
  _ensureMounted();
  _bindGlobalListeners();
  _wireThemeCard();
  await _loadPrefs();
  setEnabled(_enabled);
  setAvatar(_avatar);
  _setMotionState();
  _syncThemeCard();
}

export function isEnabled() {
  return _enabled;
}

export function getAvatar() {
  return { ..._avatar };
}

export function setEnabled(next) {
  _enabled = _coerceEnabled(next);
  _ensureMounted();
  if (!_widget) return;

  _widget.classList.toggle('hidden', !_enabled);
  _widget.setAttribute('aria-hidden', 'true');
  _widget.classList.toggle('is-enabled', _enabled);
  _widget.classList.remove('is-bouncing', 'is-blinking');

  if (_enabled) _setMotionState();
  else _clearBlinkTimers();
}

export function setAvatar(next) {
  _avatar = _normalizeAvatar(next);
  _ensureMounted();
  _renderWidget();
  _syncThemeCard();
}

export async function saveEnabled(next) {
  return _savePref(PUGMODE_PREF_KEY, _coerceEnabled(next));
}

export async function saveAvatar(next) {
  return _savePref(PUGMODE_AVATAR_PREF_KEY, _normalizeAvatar(next));
}

export function triggerReaction() {
  if (!_enabled || !_widget) return;
  if (_prefersReducedMotion()) return;
  const now = Date.now();
  if (now - _lastBounceAt < BOUNCE_THROTTLE_MS) return;
  _lastBounceAt = now;
  _widget.classList.remove('is-bouncing');
  void _widget.offsetWidth;
  _widget.classList.add('is-bouncing');
  setTimeout(() => _widget?.classList.remove('is-bouncing'), 380);
}

const pugmodeModule = {
  PUGMODE_EVENT,
  PUGMODE_PREF_KEY,
  PUGMODE_AVATAR_PREF_KEY,
  PUGMODE_AVATAR_PRESETS,
  initPugmode,
  initPugmodeThemeCard,
  isEnabled,
  getAvatar,
  setEnabled,
  setAvatar,
  saveEnabled,
  saveAvatar,
  triggerReaction,
  buildPugSvg,
};

export default pugmodeModule;

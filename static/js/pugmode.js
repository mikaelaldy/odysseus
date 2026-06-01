const PUGMODE_PREF_KEY = 'pugmode_enabled';
const PUGMODE_EVENT = 'odysseus:pugmode:bounce';
const PUGMODE_CLASS = 'pugmode-widget';
const BOUNCE_THROTTLE_MS = 450;
const BLINK_MIN_MS = 2600;
const BLINK_MAX_MS = 6200;

let _enabled = false;
let _initialized = false;
let _mounted = false;
let _widget = null;
let _blinkTimer = null;
let _blinkActiveTimer = null;
let _lastBounceAt = 0;
let _reduceMotionMedia = null;

function _canUseDom() {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

function _dispatch(reason) {
  if (!_canUseDom()) return;
  try {
    window.dispatchEvent(new CustomEvent(PUGMODE_EVENT, {
      detail: { reason: reason || 'generic' },
    }));
  } catch (_) {}
}

function _coerceEnabled(value) {
  return value === true;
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

function _ensureMounted() {
  if (!_canUseDom() || _mounted) return;
  if (!document.body) return;

  const shell = document.createElement('div');
  shell.className = `${PUGMODE_CLASS} hidden`;
  shell.setAttribute('aria-hidden', 'true');
  shell.innerHTML = `
    <div class="pugmode-shadow"></div>
    ${buildPugSvg()}
  `;

  document.body.appendChild(shell);
  _widget = shell;
  _mounted = true;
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

async function _loadInitialPref() {
  if (!_canUseDom()) return false;
  try {
    const res = await fetch(`/api/prefs/${PUGMODE_PREF_KEY}`, { credentials: 'same-origin' });
    if (!res.ok) return false;
    const data = await res.json();
    return _coerceEnabled(data?.value);
  } catch (_) {
    return false;
  }
}

export function buildPugSvg() {
  return `
    <svg class="pugmode-svg" viewBox="0 0 128 112" role="presentation" focusable="false">
      <g class="pugmode-tail" transform="translate(95 72)">
        <path d="M0 0 C14 -8 22 -2 18 10 C14 21 4 20 -4 13" fill="none" stroke="#7b5a46" stroke-width="8" stroke-linecap="round"/>
      </g>
      <g class="pugmode-body-wrap">
        <ellipse class="pugmode-body" cx="66" cy="74" rx="34" ry="24" fill="#d7b08a"/>
        <ellipse class="pugmode-shadow-belly" cx="68" cy="83" rx="18" ry="10" fill="#c89a72"/>
        <g class="pugmode-legs">
          <rect x="46" y="84" width="12" height="18" rx="5" fill="#7b5a46"/>
          <rect x="61" y="85" width="12" height="17" rx="5" fill="#7b5a46"/>
          <rect x="78" y="83" width="12" height="19" rx="5" fill="#7b5a46"/>
        </g>
      </g>
      <g class="pugmode-head-wrap">
        <g class="pugmode-ears">
          <path d="M38 39 L26 25 L24 48 Z" fill="#7b5a46"/>
          <path d="M89 39 L103 26 L102 49 Z" fill="#7b5a46"/>
        </g>
        <rect class="pugmode-head" x="31" y="28" width="64" height="48" rx="20" fill="#d7b08a"/>
        <rect class="pugmode-mask" x="41" y="36" width="44" height="28" rx="13" fill="#7b5a46"/>
        <g class="pugmode-eyes">
          <rect class="pugmode-eye" x="49" y="45" width="8" height="9" rx="3" fill="#111111"/>
          <rect class="pugmode-eye" x="69" y="45" width="8" height="9" rx="3" fill="#111111"/>
          <rect class="pugmode-eye-shine" x="52" y="47" width="2" height="2" rx="1" fill="#f6f2ea"/>
          <rect class="pugmode-eye-shine" x="72" y="47" width="2" height="2" rx="1" fill="#f6f2ea"/>
        </g>
        <g class="pugmode-snout">
          <ellipse cx="63.5" cy="58" rx="15" ry="10" fill="#ead5bf"/>
          <path d="M58 56 L64 61 L70 56" fill="#2d211a"/>
          <path d="M59 63 C61 66 67 66 69 63" fill="none" stroke="#2d211a" stroke-width="2.5" stroke-linecap="round"/>
        </g>
        <circle class="pugmode-cheek" cx="45" cy="60" r="4" fill="#efb2a2" opacity="0.7"/>
        <circle class="pugmode-cheek" cx="82" cy="60" r="4" fill="#efb2a2" opacity="0.7"/>
      </g>
    </svg>
  `;
}

export async function initPugmode() {
  if (_initialized || !_canUseDom()) return;
  _initialized = true;
  _ensureMounted();
  _bindGlobalListeners();
  _enabled = await _loadInitialPref();
  setEnabled(_enabled);
}

export function isEnabled() {
  return _enabled;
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
  initPugmode,
  isEnabled,
  setEnabled,
  triggerReaction,
  buildPugSvg,
};

export default pugmodeModule;

// Little UI sounds: a soft rising tick when you point at a button or link, and a short
// falling tock when you click one. Ported from Hayden's portfolio (ui-sounds.js), with the
// same tones. Nothing is downloaded: each sound is a tiny sine wave made with the Web Audio
// API on the spot.
//
// Browsers only allow audio after the visitor has clicked or pressed a key, so the audio
// context is started ("unlocked") on the first click or key press. Until then hovering is
// silent. The mute switch in the top bar (SoundToggle) is remembered in localStorage.

const MUTED_KEY = 'sounds-muted';

/** What counts as a control: anything you can press. */
const CONTROLS =
  'button, a[href], [role="button"], input[type="submit"], input[type="button"], select, .code-slots';

let context: AudioContext | null = null;
let muted = localStorage.getItem(MUTED_KEY) === '1';
let lastHover = 0;
let lastClick = 0;
const listeners = new Set<() => void>();

export function soundsMuted(): boolean {
  return muted;
}

export function setSoundsMuted(next: boolean) {
  muted = next;
  localStorage.setItem(MUTED_KEY, next ? '1' : '0');
  listeners.forEach((listener) => listener());
}

/** For useSyncExternalStore: re-render when the mute switch changes. */
export function subscribeToSounds(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function unlock() {
  if (muted) return;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume().catch(() => {});
  } catch {
    // No Web Audio in this browser: stay silent.
  }
}

/** The pressable element under `node`, unless it's disabled. */
function controlFrom(node: EventTarget | null): Element | null {
  if (!(node instanceof Element)) return null;
  const control = node.closest(CONTROLS);
  if (!control) return null;
  if ((control as HTMLButtonElement).disabled) return null;
  if (control.getAttribute('aria-disabled') === 'true') return null;
  return control;
}

function tone(kind: 'hover' | 'click') {
  if (muted || !context || context.state !== 'running' || document.hidden) return;
  const now = context.currentTime;
  const click = kind === 'click';
  const duration = click ? 0.09 : 0.055;

  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = 'sine';
  // Hover rises (1150 -> 1450 Hz), click falls (620 -> 330 Hz).
  oscillator.frequency.setValueAtTime(click ? 620 : 1150, now);
  oscillator.frequency.exponentialRampToValueAtTime(click ? 330 : 1450, now + duration);
  // Quick fade in, then fade out, so there's no pop. Clicks are a little louder.
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(click ? 0.075 : 0.032, now + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + duration + 0.01);
  oscillator.onended = () => {
    oscillator.disconnect();
    gain.disconnect();
  };
}

let installed = false;

/** Listen once, on the whole page, so every button and link gets sounds automatically. */
export function installUiSounds() {
  if (installed) return;
  installed = true;

  document.addEventListener('pointerdown', unlock, { capture: true, passive: true });
  document.addEventListener(
    'keydown',
    (event) => {
      if (!event.repeat) unlock();
    },
    { capture: true },
  );

  // Hover: mouse and pen only (a tap on a phone shouldn't tick), at most one every 100 ms,
  // and only when the pointer comes onto a control (not when it moves inside one).
  document.addEventListener('pointerover', (event) => {
    if (event.pointerType === 'touch') return;
    const control = controlFrom(event.target);
    if (!control || control.contains(event.relatedTarget as Node | null)) return;
    const now = performance.now();
    if (now - lastHover < 100) return;
    lastHover = now;
    unlock();
    tone('hover');
  });

  // Tabbing onto a control with the keyboard sounds like hovering it.
  document.addEventListener('focusin', (event) => {
    const target = event.target as Element | null;
    if (controlFrom(target) && target?.matches(':focus-visible')) tone('hover');
  });

  document.addEventListener('click', (event) => {
    if (!controlFrom(event.target)) return;
    unlock();
    const now = performance.now();
    if (now - lastClick < 65) return;
    lastClick = now;
    tone('click');
  });
}

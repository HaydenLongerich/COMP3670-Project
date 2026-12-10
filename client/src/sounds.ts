const MUTED_KEY = 'sounds-muted';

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
    return;
  }
}

function controlFrom(node: EventTarget | null): Element | null {
  if (!(node instanceof Element)) return null;
  const control = node.closest(CONTROLS);
  if (!control) return null;
  if ((control as HTMLButtonElement).disabled) return null;
  if (control.getAttribute('aria-disabled') === 'true') return null;
  return control;
}

//Play a tone
function tone(kind: 'hover' | 'click') {
  if (muted || !context || context.state !== 'running' || document.hidden) return;
  const now = context.currentTime;
  const click = kind === 'click';
  const duration = click ? 0.09 : 0.055;

  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(click ? 620 : 1150, now);
  oscillator.frequency.exponentialRampToValueAtTime(click ? 330 : 1450, now + duration);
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

//UI sounds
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

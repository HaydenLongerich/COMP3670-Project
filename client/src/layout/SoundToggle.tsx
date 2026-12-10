import { useSyncExternalStore } from 'react';
import { setSoundsMuted, soundsMuted, subscribeToSounds } from '../sounds';

export default function SoundToggle() {
  const muted = useSyncExternalStore(subscribeToSounds, soundsMuted);
  const label = muted ? 'Turn sounds on' : 'Turn sounds off';

  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={() => setSoundsMuted(!muted)}
      aria-label={label}
      aria-pressed={!muted}
      title={label}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M11 5 6 9H3v6h3l5 4V5z" />
        {muted ? (
          <path d="M16 9l5 6M21 9l-5 6" />
        ) : (
          <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
        )}
      </svg>
    </button>
  );
}

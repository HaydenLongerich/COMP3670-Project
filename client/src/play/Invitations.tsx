import { useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router';
import type { TableInvite } from '@group22/shared';
import { socket } from '../socket';

let invites: TableInvite[] = [];
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

socket.on('table:invited', (invite) => {
  invites = [invite, ...invites.filter((i) => i.code !== invite.code)].slice(0, 3);
  changed();
});

function dismiss(code: string) {
  invites = invites.filter((i) => i.code !== code);
  changed();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

//Invite popups
export function Invitations({ hideCode }: { hideCode?: string }) {
  const navigate = useNavigate();
  const all = useSyncExternalStore(subscribe, () => invites);
  const shown = all.filter((invite) => invite.code !== hideCode);
  if (shown.length === 0) return null;
  return (
    <div className="invitations" aria-live="polite">
      {shown.map((invite) => (
        <div key={invite.code} className="banner invited">
          <strong>{invite.from.username}</strong> invited you to play in room{' '}
          <strong>{invite.code}</strong>.
          <span className="actions">
            <button
              type="button"
              onClick={() => {
                dismiss(invite.code);
                navigate(`/play/${invite.code}`);
              }}
            >
              Join
            </button>
            <button type="button" onClick={() => dismiss(invite.code)}>
              Not now
            </button>
          </span>
        </div>
      ))}
    </div>
  );
}

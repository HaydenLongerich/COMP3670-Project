import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { TABLE_GAMES, type FriendPresence } from '@group22/shared';
import { socket } from '../socket';
import { api, toastError } from '../play/api';

type MyTable = NonNullable<FriendPresence['table']>;

export default function TableReminder({ signedIn }: { signedIn: boolean }) {
  const { pathname } = useLocation();
  const [mine, setMine] = useState<MyTable | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!socket.connected) return;
    const reply = await api.mine();
    if (reply.ok) setMine(reply.data);
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    const timer = setTimeout(() => void refresh(), 0);
    return () => clearTimeout(timer);
  }, [signedIn, pathname, refresh]);

  useEffect(() => {
    if (!signedIn) return;
    const onChange = () => void refresh();
    socket.on('table:state', onChange);
    socket.on('connect', onChange);
    return () => {
      socket.off('table:state', onChange);
      socket.off('connect', onChange);
    };
  }, [signedIn, refresh]);

  useEffect(() => {
    if (!confirming) return;
    const timer = setTimeout(() => setConfirming(false), 4000);
    return () => clearTimeout(timer);
  }, [confirming]);

  if (!signedIn || !mine || pathname === `/play/${mine.code}`) return null;

  const playing = mine.game !== null;
  const what = playing
    ? `${TABLE_GAMES[mine.game!].name} is still going`
    : 'your room is waiting for you';

  async function leave() {
    if (playing && !confirming) {
      setConfirming(true);
      return;
    }
    setBusy(true);
    const reply = await api.leave();
    setBusy(false);
    setConfirming(false);
    toastError(reply);
    if (reply.ok) setMine(null);
  }

  return (
    <div className={`table-reminder${playing ? ' urgent' : ''}`} role="status">
      <span className="reminder-dot" aria-hidden="true" />
      <span className="reminder-text">
        You're still in room <strong>{mine.code}</strong>: {what}.
      </span>
      <Link to={`/play/${mine.code}`} className="pill dark">
        Back to room
      </Link>
      <button type="button" className="pill dark reminder-leave" disabled={busy} onClick={leave}>
        {confirming ? 'Leave and forfeit?' : 'Leave room'}
      </button>
    </div>
  );
}

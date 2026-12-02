import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import RoomHistory from '../RoomHistory';
import { socket } from '../socket';
import { api, toastError } from '../play/api';
import { Toasts, toast } from '../play/toasts';

type RoomSummary = { id: string; name: string | null };

// One chat room, which doubles as a game lobby: "Start a game" opens a live table and
// posts its join code in the room, so everyone here can take the free seat.
export default function ChatRoomPage() {
  const { roomId = '' } = useParams();
  const navigate = useNavigate();
  const [name, setName] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/rooms', { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : []))
      .then((rooms: RoomSummary[]) => setName(rooms.find((r) => r.id === roomId)?.name ?? null))
      .catch(() => {});
    return () => controller.abort();
  }, [roomId]);

  async function startGame() {
    setStarting(true);
    const reply = await api.host();
    if (!reply.ok) {
      setStarting(false);
      toastError(reply);
      return;
    }
    const { code } = reply.data;
    try {
      await socket.timeout(5000).emitWithAck('chat:send', {
        roomId,
        body: `🎮 I opened a game table. Join with code ${code} on the Play page (or go to /play/${code}).`,
      });
    } catch {
      toast('Table opened, but the code could not be posted in the chat.', 'bad');
    }
    navigate(`/play/${code}`);
  }

  return (
    <div className="page">
      <div className="room-page-head">
        <div>
          <Link to="/chats" className="chat-back">
            ← All rooms
          </Link>
          <h1>{name ?? `Room #${roomId}`}</h1>
        </div>
        <button type="button" className="pill dark" disabled={starting} onClick={startGame}>
          {starting ? 'Opening a table...' : 'Start a game'}
        </button>
      </div>

      <RoomHistory key={roomId} roomId={roomId} />
      <Toasts />
    </div>
  );
}

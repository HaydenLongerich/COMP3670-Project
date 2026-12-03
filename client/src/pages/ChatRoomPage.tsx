import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { ChatRoomSummary } from '@group22/shared';
import RoomHistory from '../RoomHistory';
import GroupInfo from '../GroupInfo';
import { socket } from '../socket';
import { api, toastError } from '../play/api';
import { Toasts, toast } from '../play/toasts';
import { initials } from '../initials';

export function roomTitle(room: ChatRoomSummary) {
  return room.peer?.username ?? room.name ?? 'Direct message';
}

export function ChatAvatar({ room }: { room: ChatRoomSummary }) {
  return (
    <span className="inbox-avatar" data-group={room.type === 'group'} aria-hidden="true">
      {initials(roomTitle(room))}
    </span>
  );
}

export default function ChatRoomPage({
  room,
  username,
  onGroupChanged,
}: {
  room: ChatRoomSummary;
  username: string | null;
  onGroupChanged: (leftGroup: boolean) => void;
}) {
  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);
  const [showInfo, setShowInfo] = useState(false);

  async function startGame() {
    setStarting(true);
    const reply = await api.host();
    if (!reply.ok) {
      setStarting(false);
      toastError(reply);
      return;
    }

    const { code } = reply.data;
    // Everyone in the chat gets the invite pop-up and may sit, even when they aren't friends.
    const invited = await api.inviteChat(room.id);
    if (!invited.ok) toastError(invited);
    try {
      const posted = await socket.timeout(5000).emitWithAck('chat:send', {
        roomId: room.id,
        body: `I opened a game room. Join with code ${code}.`,
      });
      if (!posted.ok) throw new Error(posted.error);
    } catch {
      toast('Room opened, but the code could not be posted in the chat.', 'bad');
    }
    navigate(`/play/${code}`);
  }

  return (
    <div className="inbox-thread">
      <header className="inbox-thread-head">
        <Link to="/chats" className="inbox-back" aria-label="Back to messages">
          ←
        </Link>
        <ChatAvatar room={room} />
        <div className="inbox-thread-title">
          <h2>{roomTitle(room)}</h2>
          <p>{room.type === 'dm' ? 'Direct message' : 'Group chat'}</p>
        </div>
        <div className="inbox-thread-actions">
          {room.type === 'group' && (
            <button
              type="button"
              className="pill outline inbox-game"
              onClick={() => setShowInfo(true)}
            >
              Group info
            </button>
          )}
          <button
            type="button"
            className="pill outline inbox-game"
            disabled={starting}
            onClick={startGame}
          >
            {starting ? 'Opening…' : 'Start a game'}
          </button>
        </div>
      </header>
      <RoomHistory roomId={room.id} username={username} />
      {showInfo && (
        <GroupInfo roomId={room.id} onClose={() => setShowInfo(false)} onChanged={onGroupChanged} />
      )}
      <Toasts />
    </div>
  );
}

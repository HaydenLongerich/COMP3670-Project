import { useEffect, useState } from 'react';
import { socket } from './socket';
import type { ChatMessage } from '@group22/shared';

type Message = {
  id: string;
  body: string;
  sender: { username: string };
};

export default function RoomHistory({ roomId }: { roomId: string }) {
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    fetch(`/api/rooms/${roomId}/messages`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Could not load messages');
        return response.json() as Promise<Message[]>;
      })
      .then(setMessages)
      .catch(() => {
        if (!controller.signal.aborted) setError('Could not load messages');
      });

    return () => controller.abort();
  }, [roomId]);

  async function handleSend(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const body = draft.trim();
    if (body === '' || sending) return;

    if (!socket.connected) {
      setSendError('Connecting to chat. Your draft is still here.');
      socket.connect();
      return;
    }

    setSending(true);
    setSendError('');

    try {
      const reply = await socket.timeout(5000).emitWithAck('chat:send', { roomId, body });

      if (!reply.ok) {
        setSendError(reply.error);
        return;
      }

      setDraft('');
    } catch {
      setSendError('No reply from the server. Check the room history before retrying.');
    } finally {
      setSending(false);
    }
  }

  useEffect(() => {
    function onMessage(message: ChatMessage) {
      if (message.roomId !== roomId) return;

      setMessages((current) => {
        const messages = current ?? [];
        if (messages.some((item) => item.id === message.id)) return messages;
        return [...messages, message];
      });
    }

    function joinRoom() {
      setSendError('');
      socket.emit('room:join', roomId, (reply) => {
        if (!reply.ok) console.error(reply.error);
      });
    }

    socket.on('chat:message', onMessage);
    socket.on('connect', joinRoom);
    if (socket.connected) joinRoom();

    return () => {
      socket.off('chat:message', onMessage);
      socket.off('connect', joinRoom);
      if (socket.connected) socket.emit('room:leave', roomId);
    };
  }, [roomId]);

  if (error) return <p>{error}</p>;
  if (messages === null) return <p>Loading messages…</p>;
  return (
    <>
      {messages.length === 0 ? (
        <p>No messages yet.</p>
      ) : (
        <ul>
          {messages.map((message) => (
            <li key={message.id}>
              <strong>{message.sender.username}</strong> {message.body}
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={handleSend}>
        <label>
          Message
          <input value={draft} onChange={(event) => setDraft(event.target.value)} disabled={sending} />
        </label>
        <button type="submit" disabled={sending || draft.trim() === ''}>
          {sending ? 'Sending…' : 'Send'}
        </button>
        {sendError && <p role="alert">{sendError}</p>}
      </form>
    </>
  );

}

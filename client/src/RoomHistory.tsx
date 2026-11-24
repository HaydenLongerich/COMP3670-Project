import { useEffect, useState } from 'react';
import { socket } from './socket';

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
      setSendError('Chat is disconnected. Try again once it reconnects.');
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

      setMessages((current) => [...(current ?? []), reply.data]);
      setDraft('');
    } catch {
      setSendError('No reply from the server. Check the room history before retrying.');
    } finally {
      setSending(false);
    }
  }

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

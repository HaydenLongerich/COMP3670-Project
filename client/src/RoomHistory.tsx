import { useEffect, useState, useRef } from 'react';
import { socket } from './socket';
import type { ChatMessage } from '@group22/shared';

function mergeMessages(current: ChatMessage[] | null, incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map((current ?? []).map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((left, right) => Number(left.id) - Number(right.id));
}

export default function RoomHistory({ roomId }: { roomId: string }) {
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const historyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const history = historyRef.current;

    if (history) {
      history.scrollTop = history.scrollHeight;
    }
  }, [messages]);

  async function handleSend(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const body = draft.trim();
    if (body === '' || sending) return;

    if (!socket.connected) {
      setSendError('Connecting to chat. Your draft is still here.');
      socket.connect();
      return;
    }

    inputRef.current?.focus();
    setSending(true);
    setSendError('');

    try {
      const reply = await socket.timeout(5000).emitWithAck('chat:send', { roomId, body });

      if (!reply.ok) {
        setSendError(reply.error);
        return;
      }

      setMessages((current) => mergeMessages(current, [reply.data]));
      setDraft('');
    } catch {
      setSendError('No reply from the server. Check the room history before retrying.');
    } finally {
      setSending(false);
    }
  }

  useEffect(() => {
    let active = true;
    let historyRequest: AbortController | undefined;

    async function loadHistory() {
      historyRequest?.abort();
      const controller = new AbortController();
      historyRequest = controller;

      try {
        const response = await fetch(`/api/rooms/${roomId}/messages`, { signal: controller.signal });
        if (!response.ok) throw new Error('Could not load messages');
        const history: ChatMessage[] = await response.json();
        if (controller.signal.aborted) return;
        setMessages((current) => mergeMessages(current, history));
        setError('');
      } catch {
        if (!controller.signal.aborted) setError('Could not load messages');
      }
    }

    function onMessage(message: ChatMessage) {
      if (message.roomId !== roomId) return;

      setMessages((current) => mergeMessages(current, [message]));
    }

    function joinRoom() {
      setSendError('');
      socket.emit('room:join', roomId, (reply) => {
        if (!active) return;
        if (reply.ok) void loadHistory();
        else console.error(reply.error);
      });
    }

    socket.on('chat:message', onMessage);
    socket.on('connect', joinRoom);
    void loadHistory();
    if (socket.connected) joinRoom();

    return () => {
      active = false;
      historyRequest?.abort();
      socket.off('chat:message', onMessage);
      socket.off('connect', joinRoom);
      if (socket.connected) socket.emit('room:leave', roomId);
    };
  }, [roomId]);

  if (error) return <p>{error}</p>;
  if (messages === null) return <p>Loading messages…</p>;
  return (
    <section className="chat-panel" aria-label="Room chat">
      <div className="chat-history" ref={historyRef}>
        {messages.length === 0 ? (
          <p>No messages yet.</p>
        ) : (
          <ul>
            {messages.map((message) => (
              <li key={message.id}>
                <strong>{message.sender.username}</strong> {message.body}
                <time className="chat-timestamp" dateTime={message.sentAt}>{new Date(message.sentAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</time>
              </li>
            ))}
          </ul>
        )}
      </div>
      <form onSubmit={handleSend} className="chat-composer">
        <label>
          Message
          <input value={draft} onChange={(event) => setDraft(event.target.value)} readOnly={sending} ref={inputRef} />
        </label>
        <button type="submit" disabled={sending || draft.trim() === ''}>
          {sending ? 'Sending…' : 'Send'}
        </button>
        {sendError && <p role="alert">{sendError}</p>}
      </form>
    </section>
  );

}

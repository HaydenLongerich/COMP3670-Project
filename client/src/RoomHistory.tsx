import { useEffect, useRef, useState } from 'react';
import { socket } from './socket';
import type { ChatMessage } from '@group22/shared';

function mergeMessages(current: ChatMessage[] | null, incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map((current ?? []).map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((left, right) => Number(left.id) - Number(right.id));
}

const messageTime = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export default function RoomHistory({
  roomId,
  username,
}: {
  roomId: string;
  username: string | null;
}) {
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const historyRef = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);

  useEffect(() => {
    const history = historyRef.current;
    if (history && followLatest.current) history.scrollTop = history.scrollHeight;
  }, [messages]);

  async function handleSend(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;

    if (!socket.connected) {
      setSendError('Connecting to chat. Your draft is still here.');
      socket.connect();
      return;
    }

    event.currentTarget.querySelector('input')?.focus();
    setSending(true);
    setSendError('');
    try {
      const reply = await socket.timeout(5000).emitWithAck('chat:send', { roomId, body });
      if (!reply.ok) {
        setSendError(reply.error);
        return;
      }
      followLatest.current = true;
      setMessages((current) => mergeMessages(current, [reply.data]));
      setDraft('');
    } catch {
      setSendError('No reply from the server. Check the messages before retrying.');
    } finally {
      setSending(false);
    }
  }

  useEffect(() => {
    let pending: AbortController | undefined;

    async function loadHistory() {
      pending?.abort();
      const request = new AbortController();
      pending = request;

      try {
        const response = await fetch('/api/rooms/' + roomId + '/messages', {
          signal: request.signal,
        });
        if (!response.ok) throw new Error('Could not load messages');
        const history: ChatMessage[] = await response.json();
        if (request.signal.aborted) return;
        setMessages((current) => mergeMessages(current, history));
        setError(false);
      } catch {
        if (!request.signal.aborted) setError(true);
      }
    }

    function onMessage(message: ChatMessage) {
      if (message.roomId === roomId) {
        setMessages((current) => mergeMessages(current, [message]));
      }
    }

    socket.on('chat:message', onMessage);
    socket.on('connect', loadHistory);
    void loadHistory();
    return () => {
      pending?.abort();
      socket.off('chat:message', onMessage);
      socket.off('connect', loadHistory);
    };
  }, [roomId, refresh]);

  return (
    <section className="chat-panel" aria-label="Chat thread">
      <div
        className="chat-history"
        ref={historyRef}
        onScroll={(event) => {
          const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
          followLatest.current = scrollHeight - scrollTop - clientHeight < 80;
        }}
      >
        {error && (
          <p className="inbox-note" role="alert">
            Could not load messages.{' '}
            <button type="button" onClick={() => setRefresh((current) => current + 1)}>
              Retry
            </button>
          </p>
        )}
        {!error && !messages && (
          <p className="inbox-note" role="status">
            Loading messages…
          </p>
        )}
        {!error && messages?.length === 0 && (
          <p className="inbox-note">No messages yet. Say hello!</p>
        )}
        {messages && (
          <ul aria-label="Messages">
            {messages.map((message) => {
              const mine = message.sender.username === username;
              return (
                <li key={message.id} data-mine={mine}>
                  <div className="chat-message-meta">
                    <strong>{mine ? 'You' : message.sender.username}</strong>
                    <time dateTime={message.sentAt}>
                      {messageTime.format(new Date(message.sentAt))}
                    </time>
                  </div>
                  <p className="chat-bubble">{message.body}</p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <form onSubmit={handleSend} className="chat-composer">
        <input
          aria-label="Message"
          placeholder="Write a message…"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          readOnly={sending}
        />
        <button
          className="pill dark"
          type="submit"
          disabled={sending || !draft.trim() || !messages}
        >
          {sending ? 'Sending…' : 'Send'}
        </button>
        {sendError && (
          <p className="inbox-error" role="alert">
            {sendError}
          </p>
        )}
      </form>
    </section>
  );
}

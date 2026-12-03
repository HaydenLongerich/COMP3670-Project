import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate, useParams } from 'react-router';
import type { ChatRoomSummary } from '@group22/shared';
import { useFriends } from './friends/useFriends';
import ChatRoomPage, { ChatAvatar, roomTitle } from './pages/ChatRoomPage';
import { socket } from './socket';
import './chat.css';

const filters = [
  ['all', 'All'],
  ['dm', 'Direct'],
  ['group', 'Groups'],
] as const;

type Filter = (typeof filters)[number][0];

function NewChat({ onClose, onOpen }: { onClose: () => void; onOpen: (id: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { view } = useFriends();
  const [group, setGroup] = useState(false);
  const [name, setName] = useState('');
  const [search, setSearch] = useState('');
  const [members, setMembers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function openChat(peerId?: string) {
    if (busy) return;
    setBusy(true);
    setError('');

    try {
      const response = await fetch(peerId ? '/api/rooms/dm' : '/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(peerId ? { peerId } : { name: name.trim(), memberIds: members }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.message ?? 'Could not open the conversation.');
        return;
      }
      onOpen(data.id);
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const friends = view?.friends ?? [];
  const matches = friends.filter(({ user }) =>
    user.username.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <dialog
      ref={dialog}
      className="inbox-dialog"
      aria-labelledby="new-chat-title"
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
      onClose={onClose}
    >
      <div className="inbox-dialog-head">
        <h2 id="new-chat-title">New chat</h2>
        <button
          type="button"
          className="inbox-close"
          aria-label="Close"
          disabled={busy}
          onClick={() => dialog.current?.close()}
        >
          ×
        </button>
      </div>
      <div className="inbox-filters" aria-label="Conversation type" role="group">
        <button
          type="button"
          aria-pressed={!group}
          disabled={busy}
          onClick={() => {
            setGroup(false);
            setError('');
          }}
        >
          Direct message
        </button>
        <button
          type="button"
          aria-pressed={group}
          disabled={busy}
          onClick={() => {
            setGroup(true);
            setError('');
          }}
        >
          Group chat
        </button>
      </div>
      <form
        className="inbox-new-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (group && name.trim()) void openChat();
        }}
      >
        {group && (
          <label>
            Group name
            <input required value={name} onChange={(event) => setName(event.target.value)} />
          </label>
        )}
        <label>
          {group ? 'Add friends (optional)' : 'Choose a friend'}
          <input
            type="search"
            placeholder="Find a friend"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        {view === null ? (
          <p className="inbox-note" role="status">
            Loading friends…
          </p>
        ) : friends.length === 0 ? (
          <p className="inbox-note">
            <Link to="/friends">Add a friend</Link> to start chatting.
          </p>
        ) : matches.length === 0 ? (
          <p className="inbox-note">No friends match your search.</p>
        ) : (
          <ul className="inbox-friends">
            {matches.map(({ user }) => (
              <li key={user.id}>
                {group ? (
                  <label className="inbox-friend">
                    <span>{user.username}</span>
                    <input
                      type="checkbox"
                      checked={members.includes(user.id)}
                      disabled={busy || (members.length >= 9 && !members.includes(user.id))}
                      onChange={(event) =>
                        setMembers(
                          event.target.checked
                            ? [...members, user.id]
                            : members.filter((id) => id !== user.id),
                        )
                      }
                    />
                  </label>
                ) : (
                  <button
                    className="inbox-friend"
                    type="button"
                    disabled={busy}
                    onClick={() => void openChat(user.id)}
                  >
                    {user.username}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {group && (
          <div className="inbox-dialog-foot">
            <small>{members.length} of 9 friends selected</small>
            <button className="pill dark" type="submit" disabled={busy || !name.trim()}>
              {busy ? 'Creating…' : 'Create group'}
            </button>
          </div>
        )}
        {error && (
          <p className="inbox-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </dialog>
  );
}

export default function Rooms({ username }: { username: string | null }) {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const [rooms, setRooms] = useState<ChatRoomSummary[] | null>(null);
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [composing, setComposing] = useState(false);
  const [openingRoom, setOpeningRoom] = useState<string>();

  useEffect(() => {
    let pending: AbortController | undefined;
    async function load() {
      pending?.abort();
      const request = new AbortController();
      pending = request;

      try {
        const response = await fetch('/api/rooms', { signal: request.signal });
        if (!response.ok) throw new Error('Could not load conversations');
        const data: ChatRoomSummary[] = await response.json();
        if (request.signal.aborted) return;
        setRooms(data);
        setError(false);
        setOpeningRoom(undefined);
      } catch {
        if (!request.signal.aborted) {
          setError(true);
          setOpeningRoom(undefined);
        }
      }
    }

    socket.on('connect', load);
    socket.on('chat:message', load);
    socket.on('chat:rooms-changed', load);
    void load();

    return () => {
      pending?.abort();
      socket.off('connect', load);
      socket.off('chat:message', load);
      socket.off('chat:rooms-changed', load);
    };
  }, [refresh]);

  const activeRoom = rooms?.find((room) => room.id === roomId);
  const opening = Boolean(roomId && (openingRoom === roomId || (!rooms && !error)));
  const visibleRooms = (rooms ?? [])
    .filter((room) => filter === 'all' || room.type === filter)
    .filter((room) => roomTitle(room).toLowerCase().includes(search.trim().toLowerCase()))
    .sort(
      (a, b) =>
        Number(b.latestMessage?.id ?? 0) - Number(a.latestMessage?.id ?? 0) ||
        Number(b.id) - Number(a.id),
    );

  function openRoom(id: string) {
    setComposing(false);
    setFilter('all');
    setSearch('');
    setOpeningRoom(id);
    setRefresh((current) => current + 1);
    navigate('/chats/' + id);
  }

  return (
    <section className="inbox" aria-label="Messages" data-thread={Boolean(roomId)}>
      <aside className="inbox-sidebar" aria-label="Conversations">
        <header className="inbox-side-head">
          <div className="inbox-title">
            <h1>Messages</h1>
            <button
              type="button"
              className="pill dark inbox-new"
              onClick={() => setComposing(true)}
            >
              <span aria-hidden="true">+</span> New chat
            </button>
          </div>
          <input
            className="inbox-search"
            type="search"
            aria-label="Search conversations"
            placeholder="Search conversations"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <div className="inbox-filters" role="group" aria-label="Filter conversations">
            {filters.map(([value, label]) => (
              <button
                type="button"
                key={value}
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </header>
        <nav className="inbox-list" aria-label="Conversation list">
          {error && (
            <p className="inbox-note" role="alert">
              Could not load conversations.{' '}
              <button type="button" onClick={() => setRefresh((current) => current + 1)}>
                Retry
              </button>
            </p>
          )}
          {!error && rooms === null && (
            <p className="inbox-note" role="status">
              Loading conversations…
            </p>
          )}
          {rooms && visibleRooms.length === 0 && (
            <p className="inbox-note">
              {search.trim()
                ? 'No conversations match your search.'
                : filter === 'dm'
                  ? 'No direct messages yet.'
                  : filter === 'group'
                    ? 'No group chats yet.'
                    : 'No conversations yet. Start a new chat to say hello.'}
            </p>
          )}
          <ul>
            {visibleRooms.map((room) => {
              const latest = room.latestMessage;
              // The chat you have open counts as read (the server hears so a moment later).
              const unread = room.unread > 0 && room.id !== roomId;
              return (
                <li key={room.id}>
                  <NavLink className="inbox-row" to={'/chats/' + room.id} end data-unread={unread}>
                    <ChatAvatar room={room} />
                    <span className="inbox-row-body">
                      <strong>{roomTitle(room)}</strong>
                      <span>
                        {latest
                          ? `${latest.sender.username === username ? 'You' : latest.sender.username}: ${latest.body}`
                          : 'No messages yet'}
                      </span>
                    </span>
                    {unread && <span className="unread-dot" aria-label="Unread" />}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>
      {activeRoom ? (
        <ChatRoomPage
          key={activeRoom.id}
          room={activeRoom}
          username={username}
          onGroupChanged={(leftGroup) => {
            if (leftGroup) {
              setRooms((current) => current?.filter((room) => room.id !== activeRoom.id) ?? null);
              navigate('/chats', { replace: true });
            }
            setRefresh((current) => current + 1);
          }}
        />
      ) : (
        <div className="inbox-empty">
          <div>
            <div className="inbox-empty-icon" aria-hidden="true">
              •••
            </div>
            <h2>
              {roomId
                ? opening
                  ? 'Opening conversation…'
                  : error
                    ? 'Conversation unavailable'
                    : 'Conversation not found'
                : 'Your conversations'}
            </h2>
            {!roomId && <p>Choose a conversation to pick up where you left off.</p>}
            {roomId && <Link to="/chats">Back to messages</Link>}
          </div>
        </div>
      )}
      {composing && <NewChat onOpen={openRoom} onClose={() => setComposing(false)} />}
    </section>
  );
}

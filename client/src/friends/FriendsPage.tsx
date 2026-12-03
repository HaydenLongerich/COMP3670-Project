import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  TABLE_GAMES,
  USERNAME_MAX,
  type Friend,
  type FriendsView,
  type TableReply,
  type UserId,
} from '@group22/shared';
import { api } from '../play/api';
import { Invitations } from '../play/Invitations';
import { Toasts, toast } from '../play/toasts';
import { friendsApi, useFriends } from './useFriends';
import '../play/play.css';
import './friends.css';
import { initials } from '../initials';

/** What a friend is doing right now, in a few words. */
function activity(friend: Friend): string {
  if (!friend.online) return 'Offline';
  if (!friend.table) return 'Online';
  if (friend.table.game) return TABLE_GAMES[friend.table.game].name;
  return friend.table.open ? 'In a room, seat free' : 'Picking a game';
}

/**
 * /friends, laid out like Home (no boxes): add a friend in the header, requests as one strip,
 * then friends grouped by what they're doing: playing now and online as ringed bubbles, offline
 * as a quiet list. Sent requests are one line at the end.
 */
export default function FriendsPage() {
  const navigate = useNavigate();
  const { view, setView } = useFriends();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<UserId | null>(null);

  /** Send one request; show the list it returns, or the error as a toast. */
  async function run(request: () => Promise<TableReply<FriendsView>>) {
    setBusy(true);
    try {
      const reply = await request();
      if (reply.ok) setView(reply.data);
      else toast(`${reply.status} · ${reply.error}`, 'bad');
      return reply;
    } finally {
      setBusy(false);
    }
  }

  async function add(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const wanted = name.trim();
    if (!wanted) return;
    setError(null);
    setBusy(true);
    const reply = await friendsApi.request(wanted);
    setBusy(false);
    if (!reply.ok) {
      setError(`${reply.status} · ${reply.error}`);
      return;
    }
    setView(reply.data);
    setName('');
    // If they had already asked you, this made you friends straight away.
    const same = (username: string) => username.toLowerCase() === wanted.toLowerCase();
    const friend = reply.data.friends.find((f) => same(f.user.username));
    const sentTo = reply.data.outgoing.find((r) => same(r.user.username));
    if (friend) toast(`You and ${friend.user.username} are friends now.`, 'good');
    else if (sentTo) toast(`Request sent to ${sentTo.user.username}.`, 'good');
  }

  /** Invite a friend to your table (one is opened if you have none), then go and wait there. */
  async function invite(friend: Friend) {
    setBusy(true);
    const reply = await api.invite(friend.user.id);
    setBusy(false);
    if (!reply.ok) {
      toast(`${reply.status} · ${reply.error}`, 'bad');
      return;
    }
    toast(`Invited ${friend.user.username}.`, 'good');
    navigate(`/play/${reply.data.code}`);
  }

  /** Two clicks, like Forfeit: removing a friend can't be undone. */
  function remove(friend: Friend) {
    const id = friend.user.id;
    if (confirming !== id) {
      setConfirming(id);
      setTimeout(() => setConfirming((current) => (current === id ? null : current)), 3000);
      return;
    }
    setConfirming(null);
    void run(() => friendsApi.remove(id));
  }

  const friends = view?.friends ?? [];
  const playing = friends.filter((f) => f.online && f.table);
  const online = friends.filter((f) => f.online && !f.table);
  const offline = friends.filter((f) => !f.online);

  /** A ringed bubble for an online friend, with its one action and a quiet Remove. */
  const bubble = (friend: Friend) => (
    <li key={friend.user.id} className="bubble">
      <span className="ring">
        {initials(friend.user.username)}
        <span className="online" aria-label="online" />
      </span>
      <span className="bubble-name">{friend.user.username}</span>
      <small>{activity(friend)}</small>
      {friend.table?.open ? (
        <Link className="bubble-action" to={`/play/${friend.table.code}`}>
          Join
        </Link>
      ) : !friend.table ? (
        <button
          type="button"
          className="bubble-action"
          disabled={busy}
          onClick={() => void invite(friend)}
        >
          Invite
        </button>
      ) : (
        <span className="bubble-action muted">Room full</span>
      )}
      <button type="button" className="quiet-remove" disabled={busy} onClick={() => remove(friend)}>
        {confirming === friend.user.id ? 'Click again to remove' : 'Remove'}
      </button>
    </li>
  );

  return (
    <div className="page friends-b">
      <header className="friends-head">
        <div>
          <h1>
            Your <span>friends</span>
          </h1>
          {view && (
            <p className="muted">
              {friends.length === 0
                ? 'Add someone by their username to get started.'
                : `${playing.length + online.length} of ${friends.length} online`}
            </p>
          )}
        </div>
        <form className="add-line" onSubmit={add}>
          <input
            aria-label="Friend's username"
            placeholder="Add by username"
            value={name}
            maxLength={USERNAME_MAX}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
          />
          <button type="submit" disabled={busy || name.trim() === ''}>
            Send request
          </button>
          {error && <p className="add-error">{error}</p>}
        </form>
      </header>

      <div className="play">
        <Invitations />
      </div>

      {view === null ? (
        <p className="muted">Loading...</p>
      ) : (
        <>
          {view.incoming.length > 0 && (
            <ul className="request-strip">
              {view.incoming.map((request) => (
                <li key={request.user.id}>
                  <span className="strip-label">Request</span>
                  <span className="grow">
                    <strong>{request.user.username}</strong> wants to be your friend
                  </span>
                  <button
                    type="button"
                    className="text-action"
                    disabled={busy}
                    onClick={() => void run(() => friendsApi.respond(request.user.id, true))}
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    className="text-action quiet"
                    disabled={busy}
                    onClick={() => void run(() => friendsApi.respond(request.user.id, false))}
                  >
                    Decline
                  </button>
                </li>
              ))}
            </ul>
          )}

          {friends.length === 0 && view.incoming.length === 0 && (
            <p className="friends-empty">
              No friends yet. Type a username above and send a request; once they accept, you'll see
              when they're online and can invite them to play.
            </p>
          )}

          {playing.length > 0 && (
            <section className="friend-group">
              <h2 className="group-title">Playing now</h2>
              <ul className="bubble-row">{playing.map(bubble)}</ul>
            </section>
          )}

          {online.length > 0 && (
            <section className="friend-group">
              <h2 className="group-title">Online</h2>
              <ul className="bubble-row">{online.map(bubble)}</ul>
            </section>
          )}

          {offline.length > 0 && (
            <section className="friend-group">
              <h2 className="group-title">Offline</h2>
              <ul className="offline-list">
                {offline.map((friend) => (
                  <li key={friend.user.id}>
                    <span className="ring small">{initials(friend.user.username)}</span>
                    <span className="grow">{friend.user.username}</span>
                    <button
                      type="button"
                      className="text-action quiet"
                      disabled={busy}
                      onClick={() => remove(friend)}
                    >
                      {confirming === friend.user.id ? 'Click again to remove' : 'Remove'}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {view.outgoing.length > 0 && (
            <p className="sent-line">
              Waiting on{' '}
              {view.outgoing.map((request, i) => (
                <span key={request.user.id}>
                  {i > 0 && ', '}
                  <strong>{request.user.username}</strong>{' '}
                  <button
                    type="button"
                    className="text-action quiet"
                    disabled={busy}
                    onClick={() => void run(() => friendsApi.cancel(request.user.id))}
                  >
                    (cancel)
                  </button>
                </span>
              ))}
            </p>
          )}
        </>
      )}

      <Toasts />
    </div>
  );
}

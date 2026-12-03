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

/** What a friend is doing right now, in a few words. */
function activity(friend: Friend): string {
  if (!friend.online) return 'Offline';
  if (!friend.table) return 'Online';
  if (friend.table.game) return TABLE_GAMES[friend.table.game].name;
  return friend.table.open ? 'In a room, seat free' : 'Picking a game';
}

/**
 * /friends: add a friend in the header, then one white box with everything else. Requests
 * (received and sent) sit at the top and only show up when there are some; under them, online
 * friends and offline friends side by side, so it all fits on one screen.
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
  const online = friends.filter((f) => f.online);
  const offline = friends.filter((f) => !f.online);
  const incoming = view?.incoming ?? [];
  const outgoing = view?.outgoing ?? [];
  const hasRequests = incoming.length + outgoing.length > 0;

  const initial = (username: string) => username[0].toUpperCase();

  /** Two-click Remove, shown when you point at a friend's row. */
  const removeButton = (friend: Friend) => (
    <button type="button" className="quiet-remove" disabled={busy} onClick={() => remove(friend)}>
      {confirming === friend.user.id ? 'Click again to remove' : 'Remove'}
    </button>
  );

  /** One online friend: ring, name, what they're doing, then Join / Invite. */
  const onlineRow = (friend: Friend) => (
    <li key={friend.user.id} className="friend-row">
      <span className="ring">
        {initial(friend.user.username)}
        <span className="online" aria-label="online" />
      </span>
      <span className="who">
        <strong>{friend.user.username}</strong>
        <small>{activity(friend)}</small>
      </span>
      {removeButton(friend)}
      {friend.table?.open ? (
        <Link className="row-action" to={`/play/${friend.table.code}`}>
          Join
        </Link>
      ) : !friend.table ? (
        <button
          type="button"
          className="row-action"
          disabled={busy}
          onClick={() => void invite(friend)}
        >
          Invite
        </button>
      ) : (
        <span className="row-note">Room full</span>
      )}
    </li>
  );

  /** One offline friend: a grey ring and their name. */
  const offlineRow = (friend: Friend) => (
    <li key={friend.user.id} className="friend-row away">
      <span className="ring small">{initial(friend.user.username)}</span>
      <span className="who">
        <strong>{friend.user.username}</strong>
        <small>Offline</small>
      </span>
      {removeButton(friend)}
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
                : `${online.length} of ${friends.length} online`}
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
        <div className="card friends-card">
          {hasRequests && (
            <section className="requests">
              <h2 className="group-title">Requests</h2>
              <ul>
                {incoming.map((request) => (
                  <li key={request.user.id} className="request-row">
                    <span className="ring small">{initial(request.user.username)}</span>
                    <span className="who">
                      <strong>{request.user.username}</strong>
                      <small>wants to be your friend</small>
                    </span>
                    <button
                      type="button"
                      className="row-action"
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
                {outgoing.map((request) => (
                  <li key={request.user.id} className="request-row sent">
                    <span className="ring small">{initial(request.user.username)}</span>
                    <span className="who">
                      <strong>{request.user.username}</strong>
                      <small>Request sent, waiting for them</small>
                    </span>
                    <button
                      type="button"
                      className="text-action quiet"
                      disabled={busy}
                      onClick={() => void run(() => friendsApi.cancel(request.user.id))}
                    >
                      Cancel
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {friends.length === 0 ? (
            <p className="friends-empty">
              No friends yet. Type a username above and send a request; once they accept, you'll see
              when they're online and can invite them to play.
            </p>
          ) : (
            <div className="friend-columns">
              <section>
                <h2 className="group-title">
                  Online <span className="count">{online.length}</span>
                </h2>
                {online.length === 0 ? (
                  <p className="column-empty">Nobody's online right now.</p>
                ) : (
                  <ul className="friend-list">{online.map(onlineRow)}</ul>
                )}
              </section>
              <section>
                <h2 className="group-title">
                  Offline <span className="count">{offline.length}</span>
                </h2>
                {offline.length === 0 ? (
                  <p className="column-empty">Everyone's online.</p>
                ) : (
                  <ul className="friend-list">{offline.map(offlineRow)}</ul>
                )}
              </section>
            </div>
          )}
        </div>
      )}

      <Toasts />
    </div>
  );
}

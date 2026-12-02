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
  if (friend.table.game) {
    return `Playing ${TABLE_GAMES[friend.table.game].name} at table ${friend.table.code}`;
  }
  return `At table ${friend.table.code}, picking a game`;
}

/** /friends: add friends by username, answer requests, and see what your friends are doing. */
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

  return (
    <div className="page play friends-page">
      <h1>
        Your <span>friends</span>
      </h1>
      <p className="muted">
        Add friends by their username. Once they accept, you can see when they're online and what
        they're playing.
      </p>

      <Invitations />

      <form className="card add-friend" onSubmit={add}>
        <h2>Add a friend</h2>
        <div className="row">
          <input
            aria-label="Friend's username"
            placeholder="Their username"
            value={name}
            maxLength={USERNAME_MAX}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
          />
          <button type="submit" className="gold" disabled={busy || name.trim() === ''}>
            Send request
          </button>
        </div>
        {error && <p className="error">{error}</p>}
      </form>

      {view === null ? (
        <p className="muted">Loading...</p>
      ) : (
        <>
          {view.incoming.length > 0 && (
            <section className="card list requests">
              <h2>Friend requests ({view.incoming.length})</h2>
              <ul>
                {view.incoming.map((request) => (
                  <li key={request.user.id}>
                    <span className="who">
                      <span className="name">{request.user.username}</span>
                      <span className="activity">wants to be your friend</span>
                    </span>
                    <span className="actions">
                      <button
                        type="button"
                        className="green"
                        disabled={busy}
                        onClick={() => void run(() => friendsApi.respond(request.user.id, true))}
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        className="red"
                        disabled={busy}
                        onClick={() => void run(() => friendsApi.respond(request.user.id, false))}
                      >
                        Decline
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="card list friends">
            <h2>Friends ({view.friends.length})</h2>
            {view.friends.length === 0 ? (
              <p className="muted">No friends yet. Add someone by their username above.</p>
            ) : (
              <ul>
                {view.friends.map((friend) => (
                  <li key={friend.user.id} className={friend.online ? 'online' : 'offline'}>
                    <span className="dot" aria-hidden="true" />
                    <span className="who">
                      <span className="name">{friend.user.username}</span>
                      <span className={`activity ${friend.table?.game ? 'playing' : ''}`}>
                        {activity(friend)}
                      </span>
                    </span>
                    <span className="actions">
                      {friend.online && friend.table?.open && (
                        <Link className="button-link" to={`/play/${friend.table.code}`}>
                          Join
                        </Link>
                      )}
                      {friend.online && (
                        <button
                          type="button"
                          className="green"
                          disabled={busy}
                          onClick={() => void invite(friend)}
                        >
                          Invite
                        </button>
                      )}
                      <button
                        type="button"
                        className="red"
                        disabled={busy}
                        onClick={() => remove(friend)}
                      >
                        {confirming === friend.user.id ? 'Click again to remove' : 'Remove'}
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {view.outgoing.length > 0 && (
            <section className="card list sent">
              <h2>Waiting for an answer</h2>
              <ul>
                {view.outgoing.map((request) => (
                  <li key={request.user.id}>
                    <span className="who">
                      <span className="name">{request.user.username}</span>
                      <span className="activity">request sent</span>
                    </span>
                    <span className="actions">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void run(() => friendsApi.cancel(request.user.id))}
                      >
                        Cancel
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      <Toasts />
    </div>
  );
}

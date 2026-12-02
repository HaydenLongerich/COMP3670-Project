import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router';
import { TABLE_GAMES, type Friend, type FriendsView } from '@group22/shared';
import { socket } from '../socket';
import { friendsApi } from '../friends/useFriends';

/** A few words for the sidebar: what this friend is doing. */
function status(friend: Friend): string {
  if (!friend.online) return 'Offline';
  if (friend.table?.game) return `Playing ${TABLE_GAMES[friend.table.game].name}`;
  if (friend.table) return `At table ${friend.table.code}`;
  return 'Online';
}

/**
 * The friends list, live. The server pushes a fresh list (friends:update) whenever a friend
 * comes online, goes offline or sits down at a table. Unlike useFriends(), this doesn't show
 * the friend notices as toasts, so they don't appear twice on the Friends page.
 */
function useFriendsList() {
  const [view, setView] = useState<FriendsView | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const reply = await friendsApi.list();
      if (active && reply.ok) setView(reply.data);
    };
    socket.on('friends:update', setView);
    socket.on('connect', load);
    if (socket.connected) void load();
    return () => {
      active = false;
      socket.off('friends:update', setView);
      socket.off('connect', load);
    };
  }, []);

  return view;
}

function FriendRow({ friend }: { friend: Friend }) {
  return (
    <li className={friend.online ? 'online' : 'offline'}>
      <span className="dot" aria-hidden="true" />
      <span className="who">
        <span className="name">{friend.user.username}</span>
        <span className="status">{status(friend)}</span>
      </span>
    </li>
  );
}

function FriendsList() {
  const view = useFriendsList();
  if (!view) return <p className="socials-note">Loading...</p>;

  const online = view.friends.filter((f) => f.online);
  const offline = view.friends.filter((f) => !f.online);
  const requests = view.incoming.length;

  return (
    <>
      {requests > 0 && (
        <NavLink to="/friends" className="socials-requests">
          {requests === 1 ? '1 friend request' : `${requests} friend requests`}
        </NavLink>
      )}

      {view.friends.length === 0 ? (
        <p className="socials-note">
          No friends yet. <Link to="/friends">Add some</Link>
        </p>
      ) : (
        <>
          <h4>Online · {online.length}</h4>
          <ul className="socials-list">
            {online.map((friend) => (
              <FriendRow key={friend.user.id} friend={friend} />
            ))}
          </ul>

          <h4>Offline · {offline.length}</h4>
          <ul className="socials-list">
            {offline.map((friend) => (
              <FriendRow key={friend.user.id} friend={friend} />
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** Left sidebar: your friends, online first, updated live. */
export default function SocialsSidebar({ signedIn }: { signedIn: boolean }) {
  return (
    <div className="socials">
      <h3>Socials</h3>
      {signedIn ? (
        <FriendsList />
      ) : (
        <p className="socials-note">
          <Link to="/profile">Log in</Link> to see which friends are online.
        </p>
      )}
    </div>
  );
}

import { useEffect, useState, type ReactNode } from 'react';
import { SOCKET_NOT_LOGGED_IN } from '@group22/shared';
import { socket } from './socket';
import Rooms from './Rooms';
import { Link, Route, Routes, useParams } from 'react-router';
import RoomHistory from './RoomHistory';

// Asks the server who is logged in (based on the session cookie).
// Returns the username, or null if not logged in.
async function fetchCurrentUser(): Promise<string | null> {
  const response = await fetch('/api/me');

  if (!response.ok) {
    return null;
  }

  const data = await response.json();
  return data.username;
}

export default function Login({ home }: { home: ReactNode }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [loggedInUsername, setLoggedInUsername] = useState<string | null>(null);

  async function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const response = await fetch('/api/' + mode, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ username, password }),
    });

    const data = await response.json();
    alert(data.message);

    // After a successful login the server has set the session cookie,
    // so ask who we are now and switch to the "Welcome" view.
    if (mode === 'login' && response.ok) {
      setPassword('');
      setLoggedInUsername(await fetchCurrentUser());
    }
  }

  // On page load, check whether a session cookie already logs us in.
  useEffect(() => {
    let cancelled = false;

    fetchCurrentUser()
      .then((name) => {
        if (!cancelled) setLoggedInUsername(name);
      })
      .catch(() => {
        if (!cancelled) setLoggedInUsername(null);
      });

    // Ignore a late response if the component is removed before it arrives.
    return () => {
      cancelled = true;
    };
  }, []);

  // The live connection (chat, games) only works when logged in: the server checks
  // the session cookie when the socket connects. Connect on login, disconnect on logout.
  useEffect(() => {
    if (loggedInUsername !== null) {
      socket.connect();
    } else {
      socket.disconnect();
    }
  }, [loggedInUsername]);

  // If the server says our login is no longer valid (expired, or logged out in
  // another tab), go back to the login form.
  useEffect(() => {
    const onConnectError = (err: Error) => {
      if (err.message === SOCKET_NOT_LOGGED_IN) setLoggedInUsername(null);
    };
    const onServerError = (message: string) => {
      alert(message);
      setLoggedInUsername(null);
    };
    const onDisconnect = (reason: string) => {
      if (reason === 'io server disconnect') setLoggedInUsername(null);
    };

    socket.on('connect_error', onConnectError);
    socket.on('system:error', onServerError);
    socket.on('disconnect', onDisconnect);
    return () => {
      socket.off('connect_error', onConnectError);
      socket.off('system:error', onServerError);
      socket.off('disconnect', onDisconnect);
    };
  }, []);

  if (loggedInUsername !== null) {
    return (
      <>
        <h1>Welcome, {loggedInUsername}!</h1>
        <button type="button" onClick={handleLogout}>
          Log out
        </button>
        <nav>
          <Link to="/">Home</Link>{' | '}
          <Link to="/chats">Chats</Link>
        </nav>

        <Routes>
          <Route path="/" element={home} />
          <Route path="/chats" element={<Rooms />} />
          <Route path="/chats/:roomId" element={<ChatPage />} />
        </Routes>
      </>
    );
  }



  async function handleLogout() {
    try {
      const response = await fetch('/api/logout', { method: 'POST' });

      if (!response.ok) {
        alert('Could not log out. Try again.');
        return;
      }

      setPassword('');
      setLoggedInUsername(null);
    } catch {
      alert('Could not reach the server. Try again.');
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <h1>{mode === 'login' ? 'Log in' : 'Create account'}</h1>

      <input
        type="text"
        placeholder="Username"
        value={username}
        onChange={(event) => setUsername(event.target.value)}
      />

      <input
        type="password"
        placeholder="Password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />

      <button type="submit">{mode === 'login' ? 'Log in' : 'Create account'}</button>

      <button
        type="button"

        onClick={() => {
          if (mode === 'login') {
            setMode('register');
          } else {
            setMode('login');
          }
        }}
      >
        {mode === 'login' ? 'Create account instead' : 'Log in instead'}
      </button>
    </form>
  );
}

function ChatPage() {
  const { roomId } = useParams();

  if (!roomId) return <p>Room ID is missing.</p>;

  return (
    <section>
      <Link to="/chats">Back to chats</Link>
      <h2>Room #{roomId}</h2>
      <RoomHistory key={roomId} roomId={roomId} />
    </section>
  );
} 

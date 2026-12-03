import { createContext, useEffect, useId, useState, type ReactNode } from 'react';
import { SOCKET_NOT_LOGGED_IN } from '@group22/shared';
import { socket } from './socket';
import './auth.css';

// Everything about logging in happens inside the page: errors, success and "you were logged
// out" messages show up in the form itself. No browser alert() pop-ups.

const MAX_USERNAME = 30;

type Mode = 'login' | 'register';

/** The login form (logged out) or the Log out button (logged in), for any page that wants it. */
export const LoginPanelContext = createContext<ReactNode>(null);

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

/** POST a username and password to /api/login or /api/register. Returns the server's reply. */
async function sendCredentials(
  mode: Mode,
  username: string,
  password: string,
): Promise<{ ok: boolean; message: string }> {
  const response = await fetch('/api/' + mode, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = (await response.json().catch(() => ({}))) as { message?: string };
  return { ok: response.ok, message: data.message ?? 'Something went wrong. Try again.' };
}

function AuthForm({
  notice,
  onLoggedIn,
}: {
  /** Why the user is seeing the form again (session expired, logged out elsewhere). */
  notice: string | null;
  onLoggedIn: (username: string | null) => void;
}) {
  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ids = useId();

  const registering = mode === 'register';
  const trimmed = username.trim();

  function switchMode(next: Mode) {
    if (next === mode) return;
    setMode(next);
    setError(null);
    setConfirm('');
  }

  async function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    // Catch the easy mistakes before asking the server.
    if (!trimmed || !password) {
      setError('Enter a username and password.');
      return;
    }
    if (registering && trimmed.length > MAX_USERNAME) {
      setError(`Usernames can be at most ${MAX_USERNAME} characters.`);
      return;
    }
    if (registering && password !== confirm) {
      setError("The passwords don't match.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      if (registering) {
        const created = await sendCredentials('register', trimmed, password);
        if (!created.ok) {
          setError(created.message);
          return;
        }
      }

      // Creating an account logs you straight in, so there's no second step.
      const login = await sendCredentials('login', trimmed, password);
      if (!login.ok) {
        setError(login.message);
        return;
      }

      setPassword('');
      setConfirm('');
      onLoggedIn(await fetchCurrentUser());
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const submitLabel = busy
    ? registering
      ? 'Creating account…'
      : 'Logging in…'
    : registering
      ? 'Create account'
      : 'Log in';

  return (
    <form className="auth" onSubmit={handleSubmit} noValidate>
      <div className="auth-head">
        <h2>{registering ? 'Create your account' : 'Welcome back'}</h2>
        <p className="muted">
          {registering
            ? 'Pick a username your friends will find you by.'
            : 'Log in to play and chat with your friends.'}
        </p>
      </div>

      <div className="auth-tabs" role="tablist" aria-label="Log in or create an account">
        <button
          type="button"
          role="tab"
          aria-selected={!registering}
          className={!registering ? 'active' : ''}
          onClick={() => switchMode('login')}
        >
          Log in
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={registering}
          className={registering ? 'active' : ''}
          onClick={() => switchMode('register')}
        >
          Create account
        </button>
      </div>

      {notice && !error && (
        <p className="auth-msg info" role="status">
          {notice}
        </p>
      )}

      <label className="auth-field" htmlFor={ids + 'user'}>
        <span>Username</span>
        <input
          id={ids + 'user'}
          type="text"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus
          value={username}
          onChange={(event) => setUsername(event.target.value)}
        />
        {registering && (
          <small className={trimmed.length > MAX_USERNAME ? 'over' : ''}>
            {trimmed.length}/{MAX_USERNAME}
          </small>
        )}
      </label>

      <label className="auth-field" htmlFor={ids + 'pass'}>
        <span>Password</span>
        <div className="auth-password">
          <input
            id={ids + 'pass'}
            type={showPassword ? 'text' : 'password'}
            name="password"
            autoComplete={registering ? 'new-password' : 'current-password'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <button
            type="button"
            className="auth-reveal"
            aria-pressed={showPassword}
            onClick={() => setShowPassword((shown) => !shown)}
          >
            {showPassword ? 'Hide' : 'Show'}
          </button>
        </div>
      </label>

      {registering && (
        <label className="auth-field" htmlFor={ids + 'confirm'}>
          <span>Confirm password</span>
          <input
            id={ids + 'confirm'}
            type={showPassword ? 'text' : 'password'}
            name="confirm-password"
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        </label>
      )}

      {error && (
        <p className="auth-msg bad" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="auth-submit" disabled={busy}>
        {submitLabel}
      </button>

      <p className="auth-switch muted">
        {registering ? 'Already have an account? ' : 'New here? '}
        <button
          type="button"
          className="auth-link"
          onClick={() => switchMode(registering ? 'login' : 'register')}
        >
          {registering ? 'Log in' : 'Create an account'}
        </button>
      </p>
    </form>
  );
}

function LogoutButton({ onLoggedOut }: { onLoggedOut: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogout() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/logout', { method: 'POST' });
      if (!response.ok) {
        setError("Couldn't log out. Try again.");
        return;
      }
      onLoggedOut();
    } catch {
      setError("Couldn't reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-logout">
      <button type="button" className="logout-btn" onClick={handleLogout} disabled={busy}>
        {busy ? 'Logging out…' : 'Log out'}
      </button>
      {error && (
        <span className="auth-msg bad" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

export default function Login({
  children,
}: {
  children: (signedIn: boolean, loginPanel: ReactNode, username: string | null) => ReactNode;
}) {
  const [loggedInUsername, setLoggedInUsername] = useState<string | null>(null);
  /** Shown on the form after the server ended the session (instead of an alert). */
  const [notice, setNotice] = useState<string | null>(null);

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
  // another tab), go back to the login form and say why.
  useEffect(() => {
    const endSession = (message: string) => {
      setLoggedInUsername((current) => {
        if (current !== null) setNotice(message);
        return null;
      });
    };
    const onConnectError = (err: Error) => {
      if (err.message === SOCKET_NOT_LOGGED_IN) {
        endSession('Your session ended. Log in again to keep going.');
      }
    };
    const onServerError = (message: string) => endSession(message);
    const onDisconnect = (reason: string) => {
      if (reason === 'io server disconnect') endSession('You were logged out.');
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

  const signedIn = loggedInUsername !== null;
  const panel = signedIn ? (
    // Once logged in, the panel is just the Log out button (Profile shows the name).
    <LogoutButton
      onLoggedOut={() => {
        setNotice(null);
        setLoggedInUsername(null);
      }}
    />
  ) : (
    <AuthForm
      notice={notice}
      onLoggedIn={(name) => {
        setNotice(null);
        setLoggedInUsername(name);
      }}
    />
  );

  return (
    <LoginPanelContext value={panel}>
      {children(signedIn, panel, loggedInUsername)}
    </LoginPanelContext>
  );
}

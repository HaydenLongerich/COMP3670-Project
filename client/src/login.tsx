import { useEffect, useState } from 'react';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [loggedInUsername, setLoggedInUsername] = useState<string | null>(null);

  async function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const response = await fetch('/api/' + mode, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ username, password })
    });

    const data = await response.json();
    alert(data.message);
  }

  async function loadCurrentUser() {
    const response = await fetch('/api/me');

    if (!response.ok) {
      setLoggedInUsername(null);
      return;
    }

    const data = await response.json();
    setLoggedInUsername(data.username);
  }

  useEffect(() => {
    loadCurrentUser().catch(() => setLoggedInUsername(null));
  }, []);

  if (loggedInUsername !== null) {
    return (
      <>
        <h1>Welcome, {loggedInUsername}!</h1>
        <button type="button" onClick={handleLogout}>Log out</button>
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
    } 
    catch {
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

      <button type="button" 

        onClick={() => {
          if (mode === 'login') {
            setMode('register');
          } 
          else {
            setMode('login');
          }
        }}>

        {mode === 'login' ? 'Create account instead' : 'Log in instead'}
        
      </button>
    </form>
  );
}
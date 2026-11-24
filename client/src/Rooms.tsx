import { useEffect, useState } from 'react';
import { Link } from 'react-router';

type Room = {
  id: string;
  name: string | null;
};

export default function Rooms() {
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [error, setError] = useState('');
  const [roomName, setRoomName] = useState('');
  const [memberInput, setMemberInput] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    async function loadRooms() {
      try {
        const response = await fetch('/api/rooms', { signal: controller.signal });

        if (!response.ok) {
          throw new Error('Could not load rooms');
        }

        const data: Room[] = await response.json();
        setRooms(data);
      } catch {
        if (!controller.signal.aborted) {
          setError('Could not load rooms');
        }
      }
    }

    void loadRooms();
    return () => controller.abort();
  }, []);

  async function handleCreateRoom(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const name = roomName.trim();
    if (name === '' || creating || rooms === null) return;

    const memberIds = memberInput.split(',').map((id) => id.trim()).filter(Boolean);
    setCreating(true);
    setCreateError('');

    try {
      const response = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, memberIds }),
      });
      const data = await response.json();

      if (!response.ok) {
        setCreateError(data.message ?? 'Could not create the room');
        return;
      }

      setRooms((current) => [...(current ?? []), { id: data.id, name }]);
      setRoomName('');
      setMemberInput('');
    } catch {
      setCreateError('Could not reach the server');
    } finally {
      setCreating(false);
    }
  }

  return (
    <section>
      <h2>Your rooms</h2>
      <form onSubmit={handleCreateRoom}>
        <label>
          Room name
          <input value={roomName} onChange={(event) => setRoomName(event.target.value)} />
        </label>
        <label>
          Member IDs (optional, comma-separated)
          <input
            value={memberInput}
            onChange={(event) => setMemberInput(event.target.value)}
            placeholder="e.g. 2, 3"
          />
        </label>
        <button type="submit" disabled={creating || rooms === null || roomName.trim() === ''}>
          {creating ? 'Creating…' : 'Create room'}
        </button>
        {createError && <p role="alert">{createError}</p>}
      </form>
      {error ? (
        <p>{error}</p>
      ) : rooms === null ? (
        <p>Loading rooms…</p>
      ) : rooms.length === 0 ? (
        <p>You haven’t joined a room yet.</p>
      ) : (
        <ul>
          {rooms.map((room) => (
            <li key={room.id}>
              <Link to={`/chats/${room.id}`}>
                {room.name ?? 'Unnamed room'} (#{room.id})
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router';

type Room = {
  id: string;
  name: string | null;
};

export default function Rooms() {
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [error, setError] = useState('');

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

  return (
    <section>
      <h2>Your rooms</h2>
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

import { useEffect, useRef, useState } from 'react';
import type { ChatGroupInfo, ChatGroupUpdate } from '@group22/shared';
import { useFriends } from './friends/useFriends';
import { socket } from './socket';

const roleNames = { owner: 'Owner', admin: 'Admin', member: 'Member' };
const groupDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

//group chat settings
export default function GroupInfo({
  roomId,
  onClose,
  onChanged,
}: {
  roomId: string;
  onClose: () => void;
  onChanged: (leftGroup: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { view: friendsView } = useFriends();
  const [info, setInfo] = useState<ChatGroupInfo>();
  const [draft, setDraft] = useState<string>();
  const [addId, setAddId] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<'delete' | 'leave'>();
  const [refresh, setRefresh] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const url = '/api/rooms/' + roomId + '/group';

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    let pending: AbortController | undefined;

    async function load() {
      pending?.abort();
      const request = new AbortController();
      pending = request;
      try {
        const response = await fetch(url, { signal: request.signal });
        const data = await response.json();
        if (request.signal.aborted) return;
        if (!response.ok) {
          setInfo(undefined);
          setLoadError(data.message ?? 'Could not load group info.');
          return;
        }
        setInfo(data);
        setLoadError('');
      } catch {
        if (!request.signal.aborted) setLoadError('Could not load group info.');
      }
    }

    socket.on('chat:rooms-changed', load);
    socket.on('connect', load);
    void load();
    return () => {
      pending?.abort();
      socket.off('chat:rooms-changed', load);
      socket.off('connect', load);
    };
  }, [url, refresh]);

  async function change(update: ChatGroupUpdate | { action: 'delete' }) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(
        url,
        update.action === 'delete'
          ? { method: 'DELETE' }
          : {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(update),
            },
      );
      if (!response.ok) {
        const data = await response.json();
        setError(data.message ?? 'Could not update the group.');
        return;
      }
      if (update.action === 'rename') setDraft(undefined);
      if (update.action === 'add') setAddId('');
      if (
        update.action === 'delete' ||
        (update.action === 'remove' && update.userId === info?.viewerId)
      ) {
        onChanged(true);
      } else {
        setRefresh((current) => current + 1);
        onChanged(false);
      }
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const myRole = info?.members.find((member) => member.id === info.viewerId)?.role;
  const canManage = myRole === 'owner' || myRole === 'admin';
  const name = draft ?? info?.name ?? '';
  const availableFriends = friendsView?.friends.filter(
    ({ user }) => !info?.members.some((member) => member.id === user.id),
  );

  return (
    <dialog
      className="inbox-dialog group-info"
      ref={dialog}
      aria-labelledby="group-info-title"
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
      onClose={onClose}
    >
      <div className="inbox-dialog-head">
        <h2 id="group-info-title">Group info</h2>
        <button
          type="button"
          className="inbox-close"
          aria-label="Close"
          disabled={busy}
          onClick={() => dialog.current?.close()}
        >
          &times;
        </button>
      </div>
      {loadError ? (
        <p className="inbox-note" role="alert">
          {loadError}{' '}
          <button type="button" onClick={() => setRefresh((current) => current + 1)}>
            Retry
          </button>
        </p>
      ) : !info ? (
        <p className="inbox-note" role="status">
          Loading group info&hellip;
        </p>
      ) : (
        <>
          <section className="group-info-section" aria-label="Group details">
            {canManage ? (
              <form
                className="group-info-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (name.trim() && name.trim() !== info.name)
                    void change({ action: 'rename', name });
                }}
              >
                <label>
                  Group name
                  <input value={name} onChange={(event) => setDraft(event.target.value)} required />
                </label>
                <button
                  className="pill outline"
                  type="submit"
                  disabled={busy || !name.trim() || name.trim() === info.name}
                >
                  Save name
                </button>
              </form>
            ) : (
              <h3>{info.name}</h3>
            )}
            <p className="group-info-note">Created {groupDate.format(new Date(info.createdAt))}</p>
          </section>
          <section className="group-info-section" aria-labelledby="group-members-title">
            <h3 id="group-members-title">Members ({info.members.length}/10)</h3>
            <ul className="inbox-friends group-member-list">
              {info.members.map((member) => (
                <li className="group-member" key={member.id}>
                  <div className="group-member-name">
                    <strong>
                      {member.username}
                      {member.id === info.viewerId && ' (you)'}
                    </strong>
                    <small>{roleNames[member.role]}</small>
                  </div>
                  <div className="group-member-actions">
                    {myRole === 'owner' && member.role !== 'owner' && (
                      <button
                        className="pill outline"
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void change({
                            action: 'role',
                            userId: member.id,
                            role: member.role === 'admin' ? 'member' : 'admin',
                          })
                        }
                      >
                        {member.role === 'admin' ? 'Revoke admin' : 'Make admin'}
                      </button>
                    )}
                    {((myRole === 'owner' && member.role !== 'owner') ||
                      (myRole === 'admin' && member.role === 'member')) && (
                      <button
                        className="pill outline"
                        type="button"
                        disabled={busy}
                        aria-label={'Remove ' + member.username}
                        onClick={() => void change({ action: 'remove', userId: member.id })}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {canManage && info.members.length < 10 && (
              <form
                className="group-info-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (addId) void change({ action: 'add', userId: addId });
                }}
              >
                <label>
                  Add a friend
                  <select
                    value={availableFriends?.some(({ user }) => user.id === addId) ? addId : ''}
                    disabled={busy || !availableFriends?.length}
                    onChange={(event) => setAddId(event.target.value)}
                  >
                    <option value="">
                      {availableFriends?.length ? 'Choose a friend' : 'No friends to add'}
                    </option>
                    {availableFriends?.map(({ user }) => (
                      <option key={user.id} value={user.id}>
                        {user.username}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="pill outline"
                  type="submit"
                  disabled={busy || !availableFriends?.some(({ user }) => user.id === addId)}
                >
                  Add
                </button>
              </form>
            )}
          </section>
          <section className="group-info-section group-info-danger" aria-label="Group actions">
            {confirm ? (
              <>
                <p>
                  {confirm === 'delete'
                    ? 'Delete this group and its message history for everyone?'
                    : 'Leave this group chat?'}
                </p>
                <div className="group-member-actions">
                  <button
                    type="button"
                    className="pill outline"
                    disabled={busy}
                    onClick={() => setConfirm(undefined)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="pill outline group-danger-button"
                    disabled={busy}
                    onClick={() =>
                      void change(
                        confirm === 'delete'
                          ? { action: 'delete' }
                          : { action: 'remove', userId: info.viewerId },
                      )
                    }
                  >
                    {confirm === 'delete' ? 'Delete permanently' : 'Confirm leave'}
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                className="pill outline group-danger-button"
                disabled={busy}
                onClick={() => setConfirm(myRole === 'owner' ? 'delete' : 'leave')}
              >
                {myRole === 'owner' ? 'Delete group' : 'Leave group'}
              </button>
            )}
          </section>
        </>
      )}
      {error && (
        <p className="inbox-error" role="alert">
          {error}
        </p>
      )}
    </dialog>
  );
}

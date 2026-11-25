// Profile page from the neon "Main menu" design. Visual only for now:
// stats, friends, partners and history aren't loaded from the server yet,
// and the Save / Add buttons don't do anything.
export default function ProfilePage() {
  return (
    <>
      <h1>
        YOUR <span>PROFILE</span>
      </h1>
      <p className="subtitle">Your scores, friends and game history.</p>

      <div className="profile-card">
        <div className="avatar">👤</div>
        <h2>Player 1</h2>

        <div className="name-edit">
          <input placeholder="Enter new username" aria-label="New username" />
          <button type="button">Save Name</button>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card cyan">
          <p>All-Time Score</p>
          <h2>0</h2>
        </div>

        <div className="stat-card pink">
          <p>Total Wins</p>
          <h2>0</h2>
        </div>

        <div className="stat-card purple">
          <p>Games Played</p>
          <h2>0</h2>
        </div>
      </div>

      <div className="profile-details">
        <div className="detail-card">
          <h2>Friends</h2>
          <div className="input-row">
            <input placeholder="Friend's username" aria-label="Friend's username" />
            <button type="button">Add</button>
          </div>
          <p className="muted">No friends added yet.</p>
        </div>

        <div className="detail-card">
          <h2>Best Partners</h2>
          <p className="muted">No partners yet.</p>
        </div>

        <div className="detail-card">
          <h2>Game History</h2>
          <p className="muted">No games played yet.</p>
        </div>
      </div>
    </>
  );
}

// Stand-in for sections that don't have a design yet (Chat, Friends, Profile),
// so every link in the header goes somewhere.
export default function PlaceholderPage({ title, accent }: { title: string; accent: string }) {
  return (
    <>
      <h1>
        {title} <span>{accent}</span>
      </h1>
      <div className="card home">
        <p className="muted">This page is coming soon.</p>
      </div>
    </>
  );
}

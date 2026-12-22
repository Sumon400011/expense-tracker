export default function Loading() {
  return (
    <main className="container py-5" aria-busy="true" aria-label="Loading">
      <div className="spinner-border text-primary" role="status">
        <span className="visually-hidden">Loading...</span>
      </div>
    </main>
  );
}

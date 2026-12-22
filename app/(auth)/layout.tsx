export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="auth-main">
      <section className="auth-card">
        <div className="card-body">
          <div className="auth-brand">
            <span className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 7.5h16M7 4.5v6M17 4.5v6M6.5 11.5h11v7h-11z"/>
                <path d="M9.5 15h5"/>
              </svg>
            </span>
            Expense Tracker
          </div>
          {children}
        </div>
      </section>
    </main>
  );
}

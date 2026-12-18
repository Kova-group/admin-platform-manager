import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="login-page">
      <div className="empty-state" style={{ maxWidth: 420 }}>
        <h3>Page not found</h3>
        <p>The page you are looking for does not exist in the admin portal.</p>
        <Link href="/dashboard" className="btn btn-primary">
          Back to Dashboard
        </Link>
      </div>
    </main>
  );
}

import Link from 'next/link';
import styles from './page.module.css';

export default function Home() {
  return (
    <main className={styles.shell}>
      <section className={styles.panel}>
        <p className={styles.eyebrow}>PulseOps</p>
        <h1>Workspace authentication</h1>
        <p>
          Create a workspace, invite teammates, accept invitations, and sign in
          with cookie-based sessions.
        </p>
        <div className={styles.actions}>
          <Link href="/signup">Create workspace</Link>
          <Link href="/login">Sign in</Link>
        </div>
      </section>
    </main>
  );
}

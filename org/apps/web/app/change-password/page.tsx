import Link from 'next/link';
import styles from '../page.module.css';

export default function ChangePasswordPage() {
  return (
    <main className={styles.shell}>
      <section className={styles.panel}>
        <h1>Change password</h1>
        <p>
          Invited users change their temporary password directly from the invite
          acceptance page.
        </p>
        <div className={styles.actions}>
          <Link href="/login">Sign in</Link>
        </div>
      </section>
    </main>
  );
}

import Link from "next/link";
import Image from "next/image";

export default function NotFound() {
  return (
    <main className="app-shell not-found-shell">
      <Link className="brand" href="/" aria-label="NoGuess home">
        <span className="brand-mark brand-mark-image">
          <Image src="/noguess-icon.png" alt="" width={36} height={36} />
        </span>
        <span>NoGuess</span>
      </Link>
      <section className="not-found-card" aria-labelledby="not-found-title">
        <span className="section-kicker">404 · NOT FOUND</span>
        <h1 id="not-found-title">This page wandered off.</h1>
        <p>The link may be outdated, or the page may have moved.</p>
        <Link className="primary-button" href="/">Back to NoGuess</Link>
      </section>
    </main>
  );
}

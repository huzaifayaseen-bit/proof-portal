"use client";
import { startTransition } from "react";
export default function RouteError({ retry }: { retry: () => void }) {
  return (
    <main className="portal">
      <section className="sheet" role="alert">
        <h1>This page couldn’t load</h1>
        <p>Check your connection and try again.</p>
        <button
          className="btn mt-5"
          onClick={() => startTransition(() => retry())}
        >
          Try again
        </button>
      </section>
    </main>
  );
}

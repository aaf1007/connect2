"use client";

import { checkHealth } from "@connect2/api-client";
import { AccountPanel } from "./account";
import { useEffect, useState } from "react";
import "./dashboard.css";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const messages = {
  pending: "Checking API…",
  retrying: "Checking API…",
  connected: "API connected",
  unavailable: "API unavailable",
};

export default function Dashboard() {
  const [status, setStatus] = useState<keyof typeof messages>("pending");

  useEffect(() => {
    if (status !== "pending" && status !== "retrying") return;
    const controller = new AbortController();
    let finished = false;
    const timeout = setTimeout(() => {
      controller.abort();
      setStatus("unavailable");
    }, 4000);

    // Let Strict Mode dispose its first effect before starting a network request.
    queueMicrotask(async () => {
      if (controller.signal.aborted) return;
      const healthy = await checkHealth(apiUrl, controller.signal).catch(() => false);
      finished = true;
      clearTimeout(timeout);
      if (!controller.signal.aborted) setStatus(healthy ? "connected" : "unavailable");
    });

    return () => {
      clearTimeout(timeout);
      if (!finished) controller.abort();
    };
  }, [status]);

  return (
    <main data-state={status}>
      <h1>
        <svg
          aria-hidden="true"
          viewBox="0 0 36 36"
          width="34"
          height="34"
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
        >
          <path d="M14 15l7-7a7 7 0 0 1 10 10l-6 6a7 7 0 0 1-10 0" />
          <path d="M22 21l-7 7a7 7 0 0 1-10-10l6-6a7 7 0 0 1 10 0" />
        </svg>
        Connect2
      </h1>
      <section className="account" aria-label="Account">
        <AccountPanel apiUrl={apiUrl} />
      </section>
      <footer>
        <p role="status">{messages[status]}</p>
        {(status === "unavailable" || status === "retrying") && (
          <button
            type="button"
            disabled={status === "retrying"}
            onClick={() => setStatus("retrying")}
          >
            Retry
          </button>
        )}
      </footer>
    </main>
  );
}

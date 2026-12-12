"use client";

import { checkHealth } from "@connect2/api-client";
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
        Connect<span>2</span>
      </h1>
      <div className="connection" aria-hidden="true">
        <svg aria-hidden="true" viewBox="0 0 32 32">
          <rect x="3" y="5" width="26" height="22" rx="4" />
          <path d="M3 12h26M8 8.5h.2m3 0h.2" />
        </svg>
        <div className="signal" />
        <svg aria-hidden="true" viewBox="0 0 32 32">
          <rect x="4" y="4" width="24" height="10" rx="3" />
          <rect x="4" y="18" width="24" height="10" rx="3" />
          <path d="M9 9h.2M9 23h.2M19 9h4M19 23h4" />
        </svg>
      </div>
      <p role="status">{messages[status]}</p>
      <code>GET /health</code>
      {(status === "unavailable" || status === "retrying") && (
        <button
          type="button"
          disabled={status === "retrying"}
          onClick={() => setStatus("retrying")}
        >
          Retry
        </button>
      )}
    </main>
  );
}

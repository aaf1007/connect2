"use client";

import { checkHealth } from "@connect2/api-client";
import { AccountPanel } from "./account";
import { useEffect, useState } from "react";
import "./dashboard.css";
import "./profile.css";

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
      <AccountPanel apiUrl={apiUrl} />
      <footer className="connection">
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

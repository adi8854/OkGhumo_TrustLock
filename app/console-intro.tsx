"use client";

import { useLayoutEffect, useRef } from "react";
import { ArrowRight } from "lucide-react";

const SEEN_KEY = "vantiq.trustlock.intro";

function enterConsole(dialog: HTMLDialogElement | null) {
  if (!dialog?.open) return;
  dialog.close();
  try {
    sessionStorage.setItem(SEEN_KEY, "1");
  } catch {
    // Private browsing can disable storage. The console still opens normally.
  }
}

export function ConsoleIntro() {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    try {
      if (sessionStorage.getItem(SEEN_KEY)) return;
    } catch {
      // Show the intro once for this mount when storage is unavailable.
    }

    if (!dialog.open) dialog.showModal();
    const timer = window.setTimeout(() => enterConsole(dialog), 2200);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <dialog
      ref={ref}
      className="console-intro"
      aria-labelledby="intro-title"
      aria-describedby="intro-line"
      onCancel={(event) => {
        event.preventDefault();
        enterConsole(ref.current);
      }}
    >
      <button className="intro-skip" onClick={() => enterConsole(ref.current)}>
        Skip
      </button>
      <div className="intro-content">
        <div className="intro-beam" aria-hidden="true" />
        <h2 id="intro-title">
          Vanti<i>Q</i> <span>TrustLock</span>
        </h2>
        <p id="intro-line">AI reads. Hard rules protect.</p>
        <button
          className="intro-enter"
          onClick={() => enterConsole(ref.current)}
        >
          Enter Console <ArrowRight size={15} aria-hidden="true" />
        </button>
      </div>
    </dialog>
  );
}

import React, { useEffect, useRef, useState } from "react";

const HOLD_SECONDS = 5;

/**
 * Runs `onHold` only after the button is held for five seconds, by pointer or by Space/Enter.
 * Letting go early cancels. A click with no press behind it comes from assistive technology,
 * which cannot hold, so it calls `onAssist` (a confirm dialog) instead.
 */
export default function HoldButton({ label, className = "", disabled, onHold, onAssist, ...rest }) {
  const [left, setLeft] = useState(0);
  const [hint, setHint] = useState(false);
  const timer = useRef(null);
  const hintTimer = useRef(null);
  const action = useRef(onHold);
  action.current = onHold;

  function stop(early) {
    if (!timer.current) return;
    clearInterval(timer.current);
    timer.current = null;
    setLeft(0);
    if (early) {
      setHint(true);
      clearTimeout(hintTimer.current);
      hintTimer.current = setTimeout(() => setHint(false), 2000);
    }
  }

  function start() {
    if (disabled || timer.current) return;
    const began = performance.now();
    setHint(false);
    setLeft(HOLD_SECONDS);
    timer.current = setInterval(() => {
      const remaining = Math.ceil(HOLD_SECONDS - (performance.now() - began) / 1000);
      if (remaining > 0) return setLeft(remaining);
      stop(false);
      action.current();
    }, 50);
  }

  useEffect(() => { if (disabled) stop(false); }, [disabled]);
  useEffect(() => () => { clearInterval(timer.current); clearTimeout(hintTimer.current); }, []);

  const isHoldKey = (event) => event.key === " " || event.key === "Enter";
  const text = left ? `Hold for ${left}s` : hint ? `Hold for ${HOLD_SECONDS}s` : label;
  return <button
    {...rest}
    type="button"
    className={"ovw-button ovw-hold " + className + (left ? " is-holding" : "")}
    disabled={disabled}
    onPointerDown={(event) => { if (event.button === 0) start(); }}
    onPointerUp={() => stop(true)}
    onPointerLeave={() => stop(true)}
    onPointerCancel={() => stop(false)}
    onBlur={() => stop(false)}
    onContextMenu={(event) => { if (timer.current) event.preventDefault(); }}
    onKeyDown={(event) => {
      if (isHoldKey(event)) { event.preventDefault(); if (!event.repeat) start(); }
      else if (event.key === "Escape") stop(false);
    }}
    onKeyUp={(event) => { if (isHoldKey(event)) { event.preventDefault(); stop(true); } }}
    onClick={(event) => { if (event.detail === 0) onAssist(); }}
  >
    <span className="ovw-hold-size">{label}</span>
    <span className="ovw-hold-text">{text}</span>
    <span className="ovw-hold-fill" aria-hidden="true">{text}</span>
    <span className="ovw-sr" role="status">{hint ? `Hold for ${HOLD_SECONDS} seconds.` : ""}</span>
  </button>;
}

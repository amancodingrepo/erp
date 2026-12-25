"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/provider";

type FenceState = { enabled: boolean; configured: boolean; radiusMeters: number };

export function GeofenceCheckIn() {
  const { t } = useI18n();
  const [fence, setFence] = useState<FenceState | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/v1/attendance/geofence")
      .then(async (response) => (response.ok ? response.json() : null))
      .then((body: FenceState | null) => {
        if (!cancelled) setFence(body);
      })
      .catch(() => {
        if (!cancelled) setFence(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!fence?.enabled) return null;

  async function checkIn() {
    setMessage(null);
    if (!fence?.configured) {
      setMessage(t("The campus location is not set yet."));
      return;
    }
    if (!navigator.geolocation) {
      setMessage(t("This browser cannot read your location."));
      return;
    }
    setPending(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const response = await fetch("/api/v1/attendance/geofence", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
            }),
          });
          const body = await response.json().catch(() => ({}));
          if (!response.ok) {
            const field = body.fields && typeof body.fields === "object"
              ? Object.values(body.fields)[0]
              : null;
            setMessage(typeof field === "string" ? field : body.message || t("Could not check in."));
            return;
          }
          if (body.action === "out") setMessage(t("Checked out."));
          else if (body.action === "already" || body.action === "replay") setMessage(t("Already checked in."));
          else setMessage(t("Checked in."));
        } catch {
          setMessage(t("Could not check in."));
        } finally {
          setPending(false);
        }
      },
      () => {
        setPending(false);
        setMessage(t("Allow location access to check in."));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  return (
    <div className="em-card p-5">
      <p className="text-sm font-semibold">{t("Location check-in")}</p>
      <p className="mt-1 text-sm text-[var(--muted)]">
        {fence.configured
          ? t("Use your phone location. You must be within the campus radius.")
          : t("The campus location is not set yet.")}
      </p>
      <Button className="mt-3" type="button" disabled={pending || !fence.configured} onClick={checkIn}>
        {pending ? t("Checking location…") : t("Check in with my location")}
      </Button>
      {message ? <p className="mt-2 text-sm">{message}</p> : null}
    </div>
  );
}

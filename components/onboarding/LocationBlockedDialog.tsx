
"use client";

import { MapPin } from "lucide-react";
import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/Button";

interface LocationBlockedDialogProps {
  onClose: () => void;
  onRetry: () => void;
}

function getSteps() {
  const ua = navigator.userAgent;

  if (/iPhone|iPad|iPod/i.test(ua)) {
    return [
      "Open your phone's Settings, then Privacy & Security, then Location Services, and turn it on.",
      "In the same list, open your browser (e.g. Safari Websites) and choose While Using the App.",
      "Back in the browser, open the page menu beside the address bar and allow Location for this site.",
    ];
  }
  if (/Android/i.test(ua)) {
    return [
      "Turn on Location from your phone's quick settings.",
      "Tap the icon at the left of the address bar, then Permissions.",
      "Set Location to Allow.",
    ];
  }
  return [
    "Click the icon at the left of the address bar.",
    "Find Location and change it to Allow.",
    "Check that location is also turned on in your computer's settings.",
  ];
}

export function LocationBlockedDialog({
  onClose,
  onRetry,
}: LocationBlockedDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const retryRef = useRef(onRetry);

  useEffect(() => {
    retryRef.current = onRetry;
  }, [onRetry]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  // Continue automatically as soon as the vendor allows access.
  useEffect(() => {
    let status: PermissionStatus | undefined;
    let cancelled = false;

    navigator.permissions
      ?.query({ name: "geolocation" })
      .then((result) => {
        if (cancelled) return;
        status = result;
        status.onchange = () => {
          if (result.state === "granted") retryRef.current();
        };
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (status) status.onchange = null;
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="location-blocked-title"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded bg-white p-6 lg:p-8 backdrop:bg-black/60"
    >
      <div className="w-12 h-12 rounded bg-black text-gold flex items-center justify-center mb-5">
        <MapPin size={22} />
      </div>
      <h2
        id="location-blocked-title"
        className="text-xl font-black text-black tracking-tight mb-2"
      >
        Allow location access
      </h2>
      <p className="text-sm font-medium text-gray-500 mb-5">
        We need your location to pin your store so pick-ups reach you. To turn
        it on:
      </p>
      <ol className="list-decimal pl-5 space-y-2 text-sm font-medium text-black mb-6">
        {getSteps().map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ol>
      <div className="flex justify-end gap-3">
        <Button type="button" size="sm" variant="outline" onClick={onClose}>
          Not Now
        </Button>
        <Button type="button" size="sm" variant="primary" onClick={onRetry}>
          Try Again
        </Button>
      </div>
    </dialog>
  );
}
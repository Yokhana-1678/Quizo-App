"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import QRCode from "qrcode";
import { copyToClipboard, shareSession, triggerHaptic } from "@/lib/device";
import { useToast } from "@/components/ToastProvider";
import { Button } from "@/components/Button";

const PUBLIC_APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://quizo-app-live.netlify.app"
).replace(/\/+$/, "");

function buildJoinUrl(code, path = "/home/") {
  const cleanCode = String(code || "").trim();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const cleanPath = normalizedPath.endsWith("/") ? normalizedPath : `${normalizedPath}/`;
  let baseUrl = PUBLIC_APP_URL;

  if (typeof window !== "undefined") {
    const origin = window.location.origin || "";
    const isLocalOrNative =
      !origin ||
      origin.startsWith("capacitor://") ||
      origin.startsWith("ionic://") ||
      origin.startsWith("file://") ||
      /^https?:\/\/(localhost|127\.0\.0\.1|10\.|192\.168\.|0\.0\.0\.0)(:\d+)?$/i.test(origin);
    if (!isLocalOrNative) {
      baseUrl = origin.replace(/\/+$/, "");
    }
  }

  return `${baseUrl}${cleanPath}?code=${encodeURIComponent(cleanCode)}`;
}

/**
 * QrCodeCard
 * Renders a real ISO-18004 scannable SVG QR code (with Reed-Solomon error correction
 * and 4-module white quiet zone) encoding the live session join URL.
 * Scanning opens the Active Session Join screen directly with the code pre-filled.
 */
export function QrCodeCard({ code = "", title = "Quizo Session", path = "/home/" }) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const formattedCode = `${String(code).slice(0, 3)} ${String(code).slice(3, 6)}`;
  const joinPayload = useMemo(() => buildJoinUrl(code, path), [code, path]);

  const qrData = useMemo(() => {
    try {
      const qr = QRCode.create(joinPayload, { errorCorrectionLevel: "M" });
      const modules = qr.modules;
      const count = modules.size;
      const margin = 4; // ISO standard 4-module quiet zone for instant phone camera scanning
      const pathParts = [];

      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (modules.get(r, c)) {
            pathParts.push(`M${c + margin},${r + margin}h1v1h-1z`);
          }
        }
      }

      return {
        viewBoxSize: count + margin * 2,
        svgPath: pathParts.join(""),
      };
    } catch {
      return { viewBoxSize: 29, svgPath: "" };
    }
  }, [joinPayload]);

  const handleCopy = async () => {
    triggerHaptic("light");
    const ok = await copyToClipboard(code);
    if (ok) {
      setCopied(true);
      toast({
        title: "Code copied!",
        description: `Room ${formattedCode} copied to clipboard.`,
        variant: "success",
      });
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleShare = async () => {
    triggerHaptic("medium");
    const res = await shareSession({
      title: `Join ${title} on Quizo`,
      text: `Join my Quizo session "${title}" using code ${formattedCode}.`,
      url: joinPayload,
    });
    if (res.method === "copied") {
      toast({
        title: "Invite link copied",
        description: "Share it in your team chat.",
        variant: "info",
      });
    }
  };

  return (
    <div className="rounded-3xl border border-border-subtle bg-surface p-5 text-center shadow-card">
      <p className="text-[11px] font-bold uppercase tracking-widest text-ink-muted">
        Session Join Code
      </p>

      <p className="num-tabular mt-1 text-[34px] font-extrabold tracking-[0.14em] text-ink">
        {formattedCode}
      </p>

      {/* Pure white high-contrast QR container so every phone camera / Google Lens scans reliably */}
      <div className="mx-auto mt-4 inline-flex rounded-2xl border border-[#DCE8FB] bg-white p-2.5 shadow-sm">
        <svg
          width="192"
          height="192"
          viewBox={`0 0 ${qrData.viewBoxSize} ${qrData.viewBoxSize}`}
          role="img"
          aria-label={`Scannable QR code to join room ${code}`}
          shapeRendering="crispEdges"
        >
          <rect width={qrData.viewBoxSize} height={qrData.viewBoxSize} fill="#FFFFFF" />
          <path d={qrData.svgPath} fill="#000000" />
        </svg>
      </div>

      <p className="mt-2.5 text-[12px] text-ink-secondary">
        Scan with Google Lens or any camera to jump straight to Join Session
      </p>

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <Button
          variant="outline"
          size="sm"
          onClick={handleCopy}
          iconLeft={
            copied ? <Check className="h-4 w-4 text-state-success" /> : <Copy className="h-4 w-4" />
          }
        >
          {copied ? "Copied" : "Copy Code"}
        </Button>
        <Button
          variant="orange"
          size="sm"
          onClick={handleShare}
          iconLeft={<Share2 className="h-4 w-4" />}
        >
          Share
        </Button>
      </div>
    </div>
  );
}

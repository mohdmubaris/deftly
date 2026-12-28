"use client";
import { Camera, CameraOff, Flashlight, FlashlightOff, ImageUp, SwitchCamera } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dropzone } from "@/components/ui/dropzone";
import { LensLoader } from "@/components/ui/lens-loader";
import { loadImage } from "@/lib/client/files";
import { haptic } from "@/lib/client/haptics";
import { saveCode } from "@/lib/client/local-store";
import { decodeFrom, type Detected } from "./decode";
import { ResultSheet } from "./result-sheet";

type CamState = "idle" | "starting" | "live" | "denied" | "unavailable";

export function ScanTab() {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const scanning = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [cam, setCam] = useState<CamState>("idle");
  const [result, setResult] = useState<Detected | null>(null);
  const [torch, setTorch] = useState<boolean | null>(null); // null = not supported
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [camIndex, setCamIndex] = useState(-1); // -1 = default back camera
  const [busyImage, setBusyImage] = useState(false);

  const stopCamera = useCallback(() => {
    scanning.current = false;
    if (timer.current) clearTimeout(timer.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }, []);

  const found = useCallback(async (d: Detected) => {
    haptic("heavy");
    setResult(d);
    try {
      await saveCode(d.text, d.format, "scanned");
    } catch {
      /* history is best-effort */
    }
  }, []);

  const loop = useCallback(() => {
    if (!scanning.current) return;
    const v = video.current;
    const tick = async () => {
      if (!scanning.current || !v) return;
      if (v.readyState >= 2) {
        const d = await decodeFrom(v).catch(() => null);
        if (d && scanning.current) {
          scanning.current = false;
          void found(d);
          return;
        }
      }
      timer.current = setTimeout(tick, 220);
    };
    void tick();
  }, [found]);

  const startCamera = useCallback(
    async (index = camIndex) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCam("unavailable");
        return;
      }
      stopCamera();
      setCam("starting");
      try {
        const deviceId = index >= 0 ? cameras[index]?.deviceId : undefined;
        const s = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        stream.current = s;
        const v = video.current!;
        v.srcObject = s;
        await v.play().catch(() => undefined);
        const track = s.getVideoTracks()[0];
        const caps = (track.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean };
        setTorch(caps.torch ? false : null);
        const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
        setCameras(devices);
        setCam("live");
        scanning.current = true;
        loop();
      } catch (e) {
        const name = (e as Error).name;
        setCam(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "unavailable");
      }
    },
    [cameras, camIndex, loop, stopCamera],
  );

  useEffect(() => stopCamera, [stopCamera]);

  const toggleTorch = async () => {
    const track = stream.current?.getVideoTracks()[0];
    if (!track || torch === null) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] });
      setTorch(!torch);
      haptic("tick");
    } catch {
      toast.error("This camera's light can't be switched from the browser.");
    }
  };

  const switchCamera = () => {
    if (cameras.length < 2) return;
    const next = (camIndex + 1) % cameras.length;
    setCamIndex(next);
    void startCamera(next);
  };

  const closeResult = () => {
    setResult(null);
    if (stream.current) {
      scanning.current = true;
      loop();
    }
  };

  const fromImage = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setBusyImage(true);
    let url: string | null = null;
    try {
      url = URL.createObjectURL(file);
      const img = await loadImage(url);
      const d = await decodeFrom(img);
      if (d) {
        scanning.current = false;
        await found(d);
      } else {
        haptic("error");
        toast.error("No code found in that image 🔍", { description: "Try a sharper, closer photo with the whole code in view." });
      }
    } catch {
      toast.error("That image couldn't be opened.");
    } finally {
      if (url) URL.revokeObjectURL(url);
      setBusyImage(false);
    }
  };

  const live = cam === "live";
  return (
    <div className="space-y-5">
      <div className="relative mx-auto aspect-[4/3] w-full max-w-2xl overflow-hidden rounded-[16px] border border-line bg-surface-2" data-testid="qr-camera">
        <video ref={video} playsInline muted className={live ? "h-full w-full object-cover" : "hidden"} aria-label="Camera preview" />
        {live && (
          <>
            <div aria-hidden className="pointer-events-none absolute inset-[12%] rounded-[16px] border-2 border-accent-soft/80" />
            <div aria-hidden className="pointer-events-none absolute inset-x-[12%] h-0.5 animate-beam rounded-full bg-danger shadow-[0_0_18px_4px_var(--danger)]" />
            <div className="absolute inset-x-0 bottom-3 flex justify-center gap-2">
              {torch !== null && (
                <Button variant="glass" size="icon" onClick={toggleTorch} aria-label={torch ? "Turn light off" : "Turn light on"} aria-pressed={torch} data-testid="qr-torch">
                  {torch ? <FlashlightOff className="h-5 w-5" /> : <Flashlight className="h-5 w-5" />}
                </Button>
              )}
              {cameras.length > 1 && (
                <Button variant="glass" size="icon" onClick={switchCamera} aria-label="Switch camera" data-testid="qr-switch-camera">
                  <SwitchCamera className="h-5 w-5" />
                </Button>
              )}
              <Button variant="glass" size="icon" onClick={() => (stopCamera(), setCam("idle"))} aria-label="Stop camera" data-testid="qr-stop-camera">
                <CameraOff className="h-5 w-5" />
              </Button>
            </div>
          </>
        )}
        {!live && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-ink">
            {cam === "starting" ? (
              <LensLoader label="Starting camera" />
            ) : (
              <>
                <Camera className="h-10 w-10 text-accent" />
                <p className="max-w-xs text-sm text-ink-2">
                  {cam === "denied"
                    ? "Camera access was blocked. Allow it in your browser's site settings, or scan from an image below."
                    : cam === "unavailable"
                      ? "No camera found here. Scan from an image below instead."
                      : "Point your camera at any QR code or barcode."}
                </p>
                <Button size="lg" onClick={() => startCamera()} data-testid="qr-start-camera">
                  <Camera className="h-5 w-5" /> {cam === "idle" ? "Start scanning" : "Try again"}
                </Button>
              </>
            )}
          </div>
        )}
      </div>

      <div aria-live="polite">{result && <ResultSheet detected={result} onClose={closeResult} />}</div>

      {busyImage ? (
        <div className="flex min-h-32 items-center justify-center">
          <LensLoader label="Reading the code" />
        </div>
      ) : (
        <Dropzone
          accept="image/*"
          onFiles={fromImage}
          title="Scan from an image"
          subtitle="Drop, paste or pick a photo or screenshot of a code."
          icon={<ImageUp className="h-6 w-6" />}
          className="min-h-36"
          testId="qr-image-input"
        />
      )}
    </div>
  );
}

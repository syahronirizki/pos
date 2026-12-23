'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { AlertCircle, Camera, Keyboard, Loader2, ScanBarcode } from 'lucide-react';

interface BarcodeScannerProps {
  onScan: (barcode: string) => void;
  onClose: () => void;
}

type CameraState = 'idle' | 'starting' | 'live' | 'error';

export function BarcodeScanner({ onScan, onClose }: BarcodeScannerProps) {
  const [mode, setMode] = React.useState<'camera' | 'manual'>('camera');
  const [cameraState, setCameraState] = React.useState<CameraState>('idle');
  const [cameraError, setCameraError] = React.useState<string | null>(null);
  const [manualInput, setManualInput] = React.useState('');

  const videoRef = React.useRef<HTMLVideoElement>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const detectorRef = React.useRef<{ detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>> } | null>(null);
  const intervalRef = React.useRef<number | null>(null);

  const stopCamera = React.useCallback(() => {
    if (intervalRef.current) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  React.useEffect(() => stopCamera, [stopCamera]);

  const startDetection = () => {
    const Detector = (window as unknown as { BarcodeDetector?: new () => NonNullable<typeof detectorRef.current> }).BarcodeDetector;
    if (!Detector) {
      setCameraError("Live barcode detection isn't supported in this browser. Use Manual entry instead.");
      setCameraState('error');
      stopCamera();
      return;
    }
    detectorRef.current = new Detector();
    intervalRef.current = window.setInterval(async () => {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || !detectorRef.current) return;
      try {
        const codes = await detectorRef.current.detect(video);
        const rawValue = codes?.[0]?.rawValue;
        if (rawValue) {
          stopCamera();
          onScan(String(rawValue));
        }
      } catch {
        // Skip transient detect failures (e.g. frame not ready yet).
      }
    }, 350);
  };

  const startCamera = async () => {
    setCameraError(null);
    setCameraState('starting');
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera is not available in this browser or context. Use Manual entry instead.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => undefined);
      }
      setCameraState('live');
      startDetection();
    } catch (error) {
      const name = error instanceof DOMException ? error.name : '';
      setCameraError(
        name === 'NotAllowedError'
          ? 'Camera permission was blocked. Allow camera access in your browser settings, or use Manual entry.'
          : name === 'NotFoundError'
            ? 'No camera was found on this device. Use Manual entry instead.'
            : error instanceof Error && error.message
              ? error.message
              : 'Could not start the camera. Use Manual entry instead.'
      );
      setCameraState('error');
    }
  };

  const handleTabChange = (value: string) => {
    const nextMode = value as 'camera' | 'manual';
    setMode(nextMode);
    if (nextMode === 'manual') {
      stopCamera();
      setCameraState('idle');
    }
  };

  const handleManualScan = (e: React.FormEvent) => {
    e.preventDefault();
    const code = manualInput.trim();
    if (!code) return;
    onScan(code);
  };

  return (
    <Sheet open onOpenChange={onClose}>
      <SheetContent side="bottom" className="h-[78vh] max-h-[720px] sm:mx-auto sm:max-w-xl sm:rounded-t-2xl">
        <SheetHeader className="text-left">
          <SheetTitle>Scan barcode</SheetTitle>
          <SheetDescription>Point the camera at a barcode, or type the code manually.</SheetDescription>
        </SheetHeader>

        <Tabs value={mode} onValueChange={handleTabChange} className="flex w-full flex-1 flex-col">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="camera" className="gap-2">
              <Camera className="h-4 w-4" aria-hidden="true" />
              Camera
            </TabsTrigger>
            <TabsTrigger value="manual" className="gap-2">
              <Keyboard className="h-4 w-4" aria-hidden="true" />
              Manual entry
            </TabsTrigger>
          </TabsList>

          <TabsContent value="camera" className="flex flex-1 flex-col items-center justify-center gap-4 py-4">
            <div className="relative aspect-[4/3] w-full max-w-md overflow-hidden rounded-2xl border border-border bg-muted">
              <video ref={videoRef} className="absolute inset-0 h-full w-full object-cover" autoPlay playsInline muted />

              {cameraState === 'live' && (
                <>
                  {/* Corner brackets frame the code to capture */}
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
                    <div className="relative h-40 w-64 max-w-[80%]">
                      <span className="absolute left-0 top-0 h-6 w-6 border-l-[3px] border-t-[3px] border-primary" />
                      <span className="absolute right-0 top-0 h-6 w-6 border-r-[3px] border-t-[3px] border-primary" />
                      <span className="absolute bottom-0 left-0 h-6 w-6 border-b-[3px] border-l-[3px] border-primary" />
                      <span className="absolute bottom-0 right-0 h-6 w-6 border-b-[3px] border-r-[3px] border-primary" />
                      <span className="absolute left-4 right-4 top-1/2 h-0.5 -translate-y-1/2 animate-scan-sweep rounded-full bg-primary/80 motion-reduce:animate-none" />
                    </div>
                  </div>
                  <span className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-background/90 px-3 py-1 text-xs font-medium text-foreground shadow-sm">
                    Scanning… hold the barcode steady
                  </span>
                </>
              )}

              {cameraState === 'starting' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-muted-foreground">
                  <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
                  <p className="text-sm font-medium">Starting camera…</p>
                </div>
              )}

              {cameraState === 'idle' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-muted-foreground">
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-background">
                    <ScanBarcode className="h-7 w-7" aria-hidden="true" />
                  </span>
                  <p className="font-medium text-foreground">Camera is off</p>
                  <p className="max-w-[280px] text-sm">Enable the camera to scan a barcode without typing.</p>
                  <Button type="button" className="mt-2" onClick={() => void startCamera()}>
                    <Camera className="mr-2 h-4 w-4" aria-hidden="true" />
                    Enable camera
                  </Button>
                </div>
              )}

              {cameraState === 'error' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center">
                  <AlertCircle className="h-8 w-8 text-destructive" aria-hidden="true" />
                  <p className="font-medium">Camera unavailable</p>
                  <p className="max-w-[300px] text-sm text-muted-foreground" role="alert">{cameraError}</p>
                  <Button type="button" variant="outline" className="mt-2" onClick={() => void startCamera()}>
                    <Camera className="mr-2 h-4 w-4" aria-hidden="true" />
                    Try again
                  </Button>
                </div>
              )}
            </div>

            <p className="text-center text-sm text-muted-foreground">
              {cameraState === 'live' ? 'Scanning automatically — keep the barcode inside the frame.' : 'No camera handy? Switch to Manual entry.'}
            </p>
          </TabsContent>

          <TabsContent value="manual" className="flex flex-1 flex-col items-center justify-center py-4">
            <form onSubmit={handleManualScan} className="w-full max-w-md space-y-4">
              <div>
                <label htmlFor="manual-barcode" className="pos-label">
                  Barcode
                </label>
                <div className="relative mt-1">
                  <ScanBarcode className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <Input
                    id="manual-barcode"
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                    placeholder="Type or scan, then press Enter"
                    className="h-12 pl-11 text-center text-lg tracking-wider"
                    autoComplete="off"
                    autoFocus
                  />
                </div>
                <p className="mt-2 text-center text-sm text-muted-foreground">
                  Works with keyboard-wedge scanners too — the code is added as soon as you press Enter.
                </p>
              </div>
              <Button type="submit" size="lg" className="w-full transition-transform duration-150 active:scale-[0.99] motion-reduce:transition-none" disabled={!manualInput.trim()}>
                Add product
              </Button>
            </form>
          </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}

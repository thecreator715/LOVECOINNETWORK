import React, { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, X, Loader2, RefreshCw } from "lucide-react";

interface QrScannerModalProps {
  onScan: (data: string) => void;
  onClose: () => void;
  title?: string;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  onScan,
  onClose,
  title = "SCAN QR CODE"
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);

  useEffect(() => {
    let animationFrameId: number;
    let active = true;

    async function startCamera() {
      try {
        setIsInitializing(true);
        setErrorMsg(null);
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" }
        });
        if (!active) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.setAttribute("playsinline", "true");
          videoRef.current.play();
        }
        setIsInitializing(false);
        tick();
      } catch (err: any) {
        console.error("Camera access failed", err);
        setErrorMsg(
          err.message || 
          "Unable to access camera. Please verify camera permissions are allowed in your browser settings."
        );
        setIsInitializing(false);
      }
    }

    function tick() {
      if (!active) return;
      
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas) {
        animationFrameId = requestAnimationFrame(tick);
        return;
      }

      if (video.readyState === video.HAVE_ENOUGH_DATA) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          
          try {
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(imageData.data, imageData.width, imageData.height, {
              inversionAttempts: "dontInvert",
            });

            if (code && code.data) {
              onScan(code.data);
              active = false;
              return;
            }
          } catch (e) {
            // ignore canvas security errors if any
          }
        }
      }
      animationFrameId = requestAnimationFrame(tick);
    }

    startCamera();

    return () => {
      active = false;
      cancelAnimationFrame(animationFrameId);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, [onScan]);

  return (
    <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-[200] flex flex-col items-center justify-center p-4">
      <div className="bg-zinc-950 border border-zinc-800 rounded-[2.5rem] w-full max-w-md p-6 relative overflow-hidden shadow-2xl flex flex-col items-center text-center space-y-6">
        
        {/* Header */}
        <div className="w-full flex items-center justify-between pb-4 border-b border-zinc-900">
          <span className="text-[10px] items-center gap-1.5 font-black text-rose-500 uppercase tracking-widest flex">
            <Camera size={12} className="animate-pulse" />
            {title}
          </span>
          <button 
            type="button"
            onClick={onClose} 
            className="p-2 hover:bg-zinc-900 rounded-xl text-zinc-500 hover:text-white transition-all"
          >
            <X size={16} />
          </button>
        </div>

        {/* Video Screen Container */}
        <div className="relative w-full aspect-square rounded-[2rem] border-2 border-dashed border-zinc-900 bg-black overflow-hidden flex items-center justify-center">
          {isInitializing && (
            <div className="flex flex-col items-center gap-3 text-zinc-550">
              <Loader2 className="animate-spin text-rose-500" size={28} />
              <span className="text-[8.5px] uppercase font-black tracking-widest">Warming Up Camera Feed...</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-6 text-center space-y-3">
              <p className="text-[10px] text-red-450 uppercase font-bold leading-relaxed">{errorMsg}</p>
              <button 
                type="button"
                onClick={() => window.location.reload()}
                className="mx-auto px-4 py-2 bg-zinc-900 hover:bg-zinc-800 rounded-xl border border-white/5 text-[9px] font-black uppercase text-white tracking-widest flex items-center gap-1.5 transition-all"
              >
                <RefreshCw size={11} />
                <span>Reload app</span>
              </button>
            </div>
          )}

          {!errorMsg && (
            <video 
              ref={videoRef} 
              className={`w-full h-full object-cover p-1 ${isInitializing ? 'opacity-0' : 'opacity-100'} transition-opacity`}
              playsInline 
              muted 
            />
          )}
          <canvas ref={canvasRef} className="hidden" />

          {/* Scanner Targeting Frame Reticle Overlay */}
          {!isInitializing && !errorMsg && (
            <div className="absolute inset-10 border-2 border-rose-500/20 pointer-events-none rounded-2xl flex items-center justify-center">
              <div className="absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-rose-500" />
              <div className="absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-rose-500" />
              <div className="absolute bottom-0 left-0 w-6 h-6 border-b-2 border-l-2 border-rose-500" />
              <div className="absolute bottom-0 right-0 w-6 h-6 border-b-2 border-r-2 border-rose-500" />
              <div className="h-0.5 w-full bg-rose-500/30 animate-pulse relative" />
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <p className="text-[9px] uppercase font-black tracking-widest text-zinc-500">
            Center the receiving or trustline QR in the target area.
          </p>
          <p className="text-[7.5px] text-zinc-600 font-bold uppercase tracking-wide">
            Make sure your camera lens is clean & the screen is illuminated.
          </p>
        </div>
      </div>
    </div>
  );
};

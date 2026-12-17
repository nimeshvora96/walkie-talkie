"use client";

import React, { useEffect, useRef, useState } from "react";
import { Camera, RefreshCw, Upload, User, X } from "lucide-react";

interface PhotoCaptureProps {
  /** Current preview image (either existing /api/photos/... URL or newly captured data URL) */
  previewUrl: string;
  /** Called with a base64 JPEG data URL when user captures or uploads a new photo, or "" if cleared */
  onChange: (dataUrl: string) => void;
  compact?: boolean;
}

function compressImageToSquareDataUrl(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  size = 400
): string {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const minSide = Math.min(srcWidth, srcHeight);
  const sx = (srcWidth - minSide) / 2;
  const sy = (srcHeight - minSide) / 2;

  ctx.drawImage(source, sx, sy, minSide, minSide, 0, 0, size, size);
  return canvas.toDataURL("image/jpeg", 0.85);
}

export default function PhotoCapture({
  previewUrl,
  onChange,
  compact = false,
}: PhotoCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const startCamera = async () => {
    setCameraError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera not supported in this browser. Please upload a photo.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError(
        "Unable to access camera. Check permissions or use Upload Photo instead."
      );
    }
  };

  const snapPhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const dataUrl = compressImageToSquareDataUrl(
      video,
      video.videoWidth,
      video.videoHeight
    );
    if (dataUrl) {
      onChange(dataUrl);
    }
    stopCamera();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const dataUrl = compressImageToSquareDataUrl(img, img.width, img.height);
        if (dataUrl) {
          onChange(dataUrl);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  return (
    <div className="space-y-2">
      {cameraActive ? (
        <div className="relative overflow-hidden rounded-xl border-2 border-amber-500 bg-black">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="h-52 w-full object-cover"
          />
          <div className="flex items-center justify-between gap-2 bg-black/75 p-2.5">
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/25"
            >
              <X className="h-3.5 w-3.5" /> Cancel
            </button>
            <button
              type="button"
              onClick={snapPhoto}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-semibold text-white shadow hover:bg-amber-600"
            >
              <Camera className="h-3.5 w-3.5" /> Capture Photo
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3.5">
          <div
            className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-amber-200 bg-amber-50/70 ${
              compact ? "h-16 w-16" : "h-20 w-20"
            }`}
          >
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt="Person preview"
                className="h-full w-full object-cover"
              />
            ) : (
              <User className="h-8 w-8 text-amber-700/40" />
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={startCamera}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
            >
              <Camera className="h-3.5 w-3.5 text-amber-700" />
              {previewUrl ? "Retake Camera" : "Take Photo"}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-50"
            >
              <Upload className="h-3.5 w-3.5 text-stone-500" />
              Upload Photo
            </button>
            {previewUrl && previewUrl.startsWith("data:") && (
              <button
                type="button"
                onClick={() => onChange("")}
                title="Clear new photo"
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-xs text-stone-500 hover:bg-stone-50 hover:text-stone-700"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {cameraError && (
        <p className="text-xs font-medium text-red-600">{cameraError}</p>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="user"
        onChange={handleFileChange}
        className="hidden"
      />
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Maximize2, MessageSquareText, Mic, ScanSearch, ZoomIn } from 'lucide-react';
import type { BoundingBox2D, EvidenceArtifact } from '../../../shared/types.ts';

interface BoundingBoxViewerProps {
  artifact?: EvidenceArtifact;
  box2d?: BoundingBox2D | null;
  excerpt?: string | null;
  /** When true, enables the Line Zoom toggle (defaults to full-page highlight first so context is always clear) */
  zoomToBox?: boolean;
  badgeText?: string;
}

export function BoundingBoxViewer({
  artifact,
  box2d,
  excerpt,
  zoomToBox = false,
  badgeText,
}: BoundingBoxViewerProps) {
  const [viewCropped, setViewCropped] = useState(false);
  const [croppedDataUrl, setCroppedDataUrl] = useState<string | null>(null);

  const isImage =
    artifact?.preview_url &&
    (artifact.source_type === 'KHATA_IMAGE' || artifact.source_type === 'UPI_SCREENSHOT');

  const hasBox = Array.isArray(box2d) && box2d.length === 4;
  const [ymin, xmin, ymax, xmax] = hasBox ? box2d : [0, 0, 1000, 1000];

  // Crop the exact bounding-box region onto an offscreen canvas when the user enables Line Zoom
  useEffect(() => {
    if (!isImage || !hasBox || !viewCropped || !artifact?.preview_url) {
      setCroppedDataUrl(null);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled || !img.naturalWidth || !img.naturalHeight) return;
      const padY = 55;
      const padX = 45;
      const cYmin = Math.max(0, ymin - padY);
      const cXmin = Math.max(0, xmin - padX);
      const cYmax = Math.min(1000, ymax + padY);
      const cXmax = Math.min(1000, xmax + padX);

      const sx = Math.round((cXmin / 1000) * img.naturalWidth);
      const sy = Math.round((cYmin / 1000) * img.naturalHeight);
      const sw = Math.max(20, Math.round(((cXmax - cXmin) / 1000) * img.naturalWidth));
      const sh = Math.max(20, Math.round(((cYmax - cYmin) / 1000) * img.naturalHeight));

      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

      // Draw crisp highlight frame around the actual target box inside the padded crop
      const innerX = Math.round(((xmin - cXmin) / 1000) * img.naturalWidth);
      const innerY = Math.round(((ymin - cYmin) / 1000) * img.naturalHeight);
      const innerW = Math.max(10, Math.round(((xmax - xmin) / 1000) * img.naturalWidth));
      const innerH = Math.max(10, Math.round(((ymax - ymin) / 1000) * img.naturalHeight));
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = Math.max(3, Math.round(img.naturalWidth / 260));
      ctx.strokeRect(innerX, innerY, innerW, innerH);

      try {
        setCroppedDataUrl(canvas.toDataURL('image/jpeg', 0.9));
      } catch {
        setCroppedDataUrl(null);
      }
    };
    img.src = artifact.preview_url;

    return () => {
      cancelled = true;
    };
  }, [isImage, hasBox, viewCropped, artifact?.preview_url, ymin, xmin, ymax, xmax]);

  if (!isImage) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
        <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-teal-900">
          {artifact?.source_type === 'VOICE_NOTE' ? (
            <Mic className="h-4 w-4 text-amber-600" />
          ) : (
            <MessageSquareText className="h-4 w-4 text-emerald-700" />
          )}
          <span>{badgeText || artifact?.label || 'Text / Voice Source'}</span>
        </div>
        <p className="rounded-lg bg-white p-2.5 text-sm leading-relaxed text-slate-800 ring-1 ring-slate-200/80">
          “{excerpt || artifact?.masked_text || artifact?.raw_text || 'Verified evidence snippet'}”
        </p>
      </div>
    );
  }

  const topPct = ymin / 10;
  const leftPct = xmin / 10;
  const heightPct = Math.max(4, (ymax - ymin) / 10);
  const widthPct = Math.max(8, (xmax - xmin) / 10);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-700">
        <span className="inline-flex items-center gap-1.5">
          <ScanSearch className="h-3.5 w-3.5 text-teal-800" />
          {badgeText || artifact.label}
        </span>
        <div className="flex items-center gap-1.5">
          {hasBox && (zoomToBox || viewCropped) && (
            <button
              type="button"
              onClick={() => setViewCropped((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-950 hover:bg-amber-200"
            >
              {viewCropped ? (
                <>
                  <Maximize2 className="h-3 w-3" />
                  <span>Full Page Highlight</span>
                </>
              ) : (
                <>
                  <ZoomIn className="h-3 w-3" />
                  <span>Zoom Into Line</span>
                </>
              )}
            </button>
          )}
          <span className="rounded bg-teal-100 px-1.5 py-0.5 font-mono text-[10px] text-teal-900">
            {artifact.source_id}
          </span>
        </div>
      </div>

      {/* Pixel-exact inline-block wrapper so percentage box_2d aligns cleanly with tall/portrait phone photos */}
      <div className="flex justify-center bg-slate-100 p-2">
        {viewCropped && croppedDataUrl ? (
          <img
            src={croppedDataUrl}
            alt="Zoomed line crop"
            className="block max-h-52 w-auto max-w-full rounded border border-amber-400 bg-white object-contain shadow-xs"
          />
        ) : (
          <div className="relative inline-block max-w-full">
            <img
              src={artifact.preview_url}
              alt={artifact.label}
              className="block max-h-80 w-auto max-w-full select-none rounded"
            />
            {hasBox && (
              <div
                className="pointer-events-none absolute rounded-md border-2 border-amber-500 bg-amber-400/20 shadow-[0_0_0_2px_rgba(255,255,255,0.85)] transition-all"
                style={{
                  top: `${topPct}%`,
                  left: `${leftPct}%`,
                  height: `${heightPct}%`,
                  width: `${widthPct}%`,
                }}
              >
                <span className="absolute -top-5 left-0 whitespace-nowrap rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white shadow-xs">
                  {zoomToBox ? 'Check This Line' : 'Verified Proof Match'}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {excerpt && (
        <div className="border-t border-slate-100 bg-amber-50/70 px-3 py-2 text-xs text-slate-800">
          <span className="font-extrabold text-amber-950">AI read from highlight:</span> “{excerpt}”
        </div>
      )}
    </div>
  );
}

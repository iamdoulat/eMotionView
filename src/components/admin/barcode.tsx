"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";
import {
  formatBarcodeDisplay,
  renderBarcode,
  type BarcodeSymbology,
} from "@/lib/barcode";

export interface BarcodeProps {
  value: string;
  symbology?: BarcodeSymbology;
  /** Rendered width in px. */
  width?: number;
  /** Bar height in px. */
  height?: number;
  /** Show the human-readable value under the bars. */
  showText?: boolean;
  /** Font size of the human-readable text in px. */
  textSize?: number;
  className?: string;
  /** Shown when the value cannot be encoded. */
  emptyLabel?: string;
}

/**
 * Renders a scannable barcode as inline SVG. Works for Code 128, EAN-13 and UPC-A
 * and prints crisply on both laser sheets and 80mm thermal printers.
 */
export function Barcode({
  value,
  symbology = "CODE128",
  width = 220,
  height = 56,
  showText = true,
  textSize = 10,
  className,
  emptyLabel = "No barcode",
}: BarcodeProps) {
  const rendered = useMemo(
    () => renderBarcode(value, symbology, { width, height }),
    [value, symbology, width, height]
  );

  if (rendered.empty) {
    return (
      <div
        className={cn(
          "flex items-center justify-center rounded-md border border-dashed border-border/70 bg-muted/30 text-[10px] font-medium text-muted-foreground",
          className
        )}
        style={{ width, height: height + (showText ? textSize + 6 : 0) }}
      >
        {emptyLabel}
      </div>
    );
  }

  const textHeight = showText ? textSize + 6 : 0;

  return (
    <svg
      role="img"
      aria-label={`Barcode ${rendered.text}`}
      viewBox={`0 0 ${rendered.width} ${rendered.height + textHeight}`}
      width={width}
      height={height + textHeight}
      className={cn("block max-w-full", className)}
      shapeRendering="crispEdges"
      preserveAspectRatio="xMidYMid meet"
    >
      <rect x={0} y={0} width={rendered.width} height={rendered.height + textHeight} fill="#ffffff" />
      <path d={rendered.path} fill="#000000" />
      {showText && (
        <text
          x={rendered.width / 2}
          y={rendered.height + textSize + 1}
          textAnchor="middle"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
          fontSize={textSize}
          letterSpacing={symbology === "CODE128" ? 0.5 : 1.5}
          fill="#000000"
        >
          {formatBarcodeDisplay(rendered.text)}
        </text>
      )}
    </svg>
  );
}

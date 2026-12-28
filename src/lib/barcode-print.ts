"use client";

import {
  getLabelPreset,
  labelsPerSheet,
  renderBarcode,
  sheetCount,
  type BarcodeSymbology,
  type LabelSheetPreset,
} from "@/lib/barcode";

export interface BarcodeLabelItem {
  /** Barcode value to encode. */
  value: string;
  /** Product name printed above the bars. */
  name: string;
  /** Optional SKU / price line printed under the bars. */
  subtitle?: string;
  /** Optional price shown on the right of the label. */
  price?: string;
  symbology?: BarcodeSymbology;
}

export interface BarcodePrintOptions {
  items: BarcodeLabelItem[];
  /** Label sheet preset id (see LABEL_SHEET_PRESETS). */
  presetId: string;
  /** Number of copies per item. */
  copies?: number;
  /** Store name printed in the sheet header (A4 sheets only). */
  storeName?: string;
  /** Print the sheet header line. */
  showHeader?: boolean;
  /** Print the product name on each label. */
  showName?: boolean;
  /** Print the price on each label. */
  showPrice?: boolean;
  /** Print the human-readable barcode value. */
  showCodeText?: boolean;
  /** Bar height in millimetres. */
  barHeight?: number;
  /** Optional document title. */
  title?: string;
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Builds the printable HTML for a barcode label sheet.
 * Pure string generation so it can be unit tested and reused by any caller.
 */
export function buildBarcodeSheetHtml(options: BarcodePrintOptions): string {
  const preset: LabelSheetPreset = getLabelPreset(options.presetId);
  const copies = Math.min(50, Math.max(1, Math.floor(options.copies ?? 1)));
  const perSheet = labelsPerSheet(preset);
  const isThermal = preset.id.startsWith("thermal");
  const barHeight = Math.min(20, Math.max(6, options.barHeight ?? (isThermal ? 9 : 8)));
  const showName = options.showName !== false;
  const showPrice = options.showPrice !== false;
  const showCodeText = options.showCodeText !== false;

  // Expand copies, then chunk into sheets.
  const expanded: BarcodeLabelItem[] = [];
  for (const item of options.items) {
    for (let i = 0; i < copies; i += 1) expanded.push(item);
  }

  const sheets: BarcodeLabelItem[][] = [];
  for (let i = 0; i < expanded.length; i += perSheet) {
    sheets.push(expanded.slice(i, i + perSheet));
  }
  if (sheets.length === 0) sheets.push([]);

  const labelWidth = preset.label.width;
  const labelHeight = preset.label.height;
  // Horizontal breathing room inside a label, in mm.
  const paddingX = isThermal ? 1.5 : 1.5;
  const barcodeWidthMm = Math.max(8, labelWidth - paddingX * 2);

  const renderLabel = (item: BarcodeLabelItem) => {
    // Render at a high module resolution, then scale the whole symbol to the
    // label width. `preserveAspectRatio="none"` is deliberately NOT used: it
    // stretches bars unevenly and makes the symbol unscannable.
    const rendered = renderBarcode(item.value, item.symbology || "CODE128", {
      width: barcodeWidthMm * 10,
      height: barHeight * 10,
    });

    if (rendered.empty) {
      return `<div class="label empty"><span>NO BARCODE</span></div>`;
    }

    // Uniform scale from render units to millimetres.
    const scale = barcodeWidthMm / rendered.width;
    const barsHeightMm = rendered.height * scale;
    const textHeightMm = showCodeText ? 2.8 : 0;
    const svgHeightMm = barsHeightMm + textHeightMm;

    return `
      <div class="label">
        ${showName ? `<div class="name">${escapeHtml(item.name)}</div>` : ""}
        <svg class="bars" viewBox="0 0 ${rendered.width} ${rendered.height + (showCodeText ? 28 : 0)}"
             preserveAspectRatio="xMidYMid meet" shape-rendering="crispEdges"
             style="width:${barcodeWidthMm}mm;height:${svgHeightMm}mm">
          <rect x="0" y="0" width="${rendered.width}" height="${rendered.height + (showCodeText ? 28 : 0)}" fill="#fff" />
          <path d="${rendered.path}" fill="#000" />
          ${
            showCodeText
              ? `<text x="${rendered.width / 2}" y="${rendered.height + 22}" text-anchor="middle"
                   font-family="ui-monospace, Menlo, Consolas, monospace" font-size="20"
                   letter-spacing="1.2" fill="#000">${escapeHtml(rendered.text)}</text>`
              : ""
          }
        </svg>
        ${
          (item.subtitle || (showPrice && item.price))
            ? `<div class="meta">
                 <span class="sku">${escapeHtml(item.subtitle || "")}</span>
                 ${showPrice && item.price ? `<span class="price">${escapeHtml(item.price)}</span>` : ""}
               </div>`
            : ""
        }
      </div>
    `;
  };

  const sheetHtml = sheets
    .map(
      (sheet, sheetIndex) => `
      <section class="sheet ${isThermal ? "thermal" : ""}">
        ${
          !isThermal && options.showHeader !== false
            ? `<div class="sheet-header">
                 <span>${escapeHtml(options.storeName || "Product Barcodes")}</span>
                 <span>Sheet ${sheetIndex + 1} / ${sheets.length}</span>
               </div>`
            : ""
        }
        <div class="grid">
          ${sheet.map(renderLabel).join("")}
          ${Array.from({ length: Math.max(0, perSheet - sheet.length) })
            .map(() => `<div class="label blank"></div>`)
            .join("")}
        </div>
      </section>
    `
    )
    .join("");

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(options.title || "Barcode Labels")}</title>
    <style>
      @page {
        size: ${isThermal ? `${preset.page.width}mm ${preset.page.height}mm` : "A4"};
        margin: ${isThermal ? "0" : `${preset.margin.top}mm ${preset.margin.left}mm`};
      }
      * { box-sizing: border-box; }
      html, body {
        margin: 0;
        padding: 0;
        background: #fff;
        color: #000;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .sheet {
        page-break-after: always;
        break-after: page;
        padding: 0;
      }
      .sheet:last-child { page-break-after: auto; break-after: auto; }
      .sheet-header {
        display: flex;
        justify-content: space-between;
        font-size: 8pt;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: #444;
        padding: 0 0 2mm;
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(${preset.columns}, ${labelWidth}mm);
        grid-auto-rows: ${labelHeight}mm;
        column-gap: ${preset.gap.x}mm;
        row-gap: ${preset.gap.y}mm;
      }
      .label {
        width: ${labelWidth}mm;
        height: ${labelHeight}mm;
        padding: 1mm 1.5mm;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.4mm;
        overflow: hidden;
        border: 0.2mm dashed #d4d4d8;
        border-radius: 0.8mm;
      }
      .label.blank { border-color: transparent; }
      .label.empty {
        font-size: 6pt;
        color: #999;
        border-style: dashed;
      }
      .name {
        font-size: 6.5pt;
        font-weight: 700;
        line-height: 1.15;
        text-align: center;
        max-width: 100%;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        word-break: break-word;
      }
      .bars { display: block; }
      .meta {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1mm;
        width: 100%;
        font-size: 5.8pt;
        line-height: 1;
      }
      .meta .sku {
        font-family: ui-monospace, Menlo, Consolas, monospace;
        color: #333;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .meta .price { font-weight: 800; white-space: nowrap; }
      .thermal .label {
        border: none;
        border-radius: 0;
        width: ${preset.page.width}mm;
        height: ${preset.page.height}mm;
        padding: 1.5mm;
      }
      .thermal .grid {
        grid-template-columns: ${preset.page.width}mm;
        grid-auto-rows: ${preset.page.height}mm;
        column-gap: 0;
        row-gap: 0;
      }
      @media screen {
        body { background: #f4f4f5; padding: 8mm; }
        .sheet {
          background: #fff;
          box-shadow: 0 1px 6px rgba(0,0,0,0.12);
          margin: 0 auto 8mm;
          padding: ${isThermal ? "0" : `${preset.margin.top}mm ${preset.margin.left}mm`};
          width: ${isThermal ? `${preset.page.width}mm` : `${preset.page.width}mm`};
        }
      }
    </style>
  </head>
  <body>
    ${sheetHtml}
    <script>
      window.onload = function () {
        setTimeout(function () { window.print(); }, 300);
      };
    </script>
  </body>
</html>`;
}

/**
 * Opens a print window with the generated label sheet.
 * Returns false when the popup was blocked so callers can show a helpful toast.
 */
export function printBarcodeSheet(options: BarcodePrintOptions): boolean {
  if (typeof window === "undefined") return false;
  const win = window.open("", "_blank", "width=900,height=1000");
  if (!win) return false;
  try { win.opener = null; } catch {}
  win.document.open();
  win.document.write(buildBarcodeSheetHtml(options));
  win.document.close();
  return true;
}

export { sheetCount };

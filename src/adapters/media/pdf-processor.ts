import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { AppError } from "@/domain/errors";
import { PDF_MAX_PAGES } from "@/domain/validation/asset";
import { overlay, type Mark } from "./overlay";

export type PdfPageOutput = {
  pageNumber: number;
  bytes: Buffer;
  width: number;
  height: number;
};

export async function inspectPdf(input: Buffer): Promise<{ pageCount: number }> {
  if (input.length < 5 || input.subarray(0, 5).toString("ascii") !== "%PDF-") {
    throw new AppError(
      400,
      "FORMAT",
      "Choose a valid, unencrypted PDF document.",
    );
  }
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(input, { ignoreEncryption: false });
  } catch {
    throw new AppError(
      400,
      "FORMAT",
      "Encrypted, password-protected, or malformed PDFs are not supported.",
    );
  }
  const pageCount = doc.getPageCount();
  if (pageCount < 1) {
    throw new AppError(400, "FORMAT", "PDF document has no pages.");
  }
  if (pageCount > PDF_MAX_PAGES) {
    throw new AppError(
      400,
      "FORMAT",
      `PDF exceeds the ${PDF_MAX_PAGES}-page maximum.`,
    );
  }
  return { pageCount };
}

export async function pdfPreview(
  input: Buffer,
  label: Mark,
): Promise<PdfPageOutput[]> {
  const { pageCount } = await inspectPdf(input);
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const { createCanvas } = await import("@napi-rs/canvas");
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(input),
    disableWorker: true,
    isEvalSupported: false,
    useSystemFonts: true,
  } as Parameters<typeof pdfjs.getDocument>[0]);
  const pdf = await loadingTask.promise;
  try {
    const outputs: PdfPageOutput[] = [];
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const baseViewport = page.getViewport({ scale: 1 });
      const longest = Math.max(baseViewport.width, baseViewport.height, 1);
      const scale = Math.min(2, Math.max(0.75, 1600 / longest));
      const viewport = page.getViewport({ scale });
      const width = Math.max(1, Math.round(viewport.width));
      const height = Math.max(1, Math.round(viewport.height));
      const canvas = createCanvas(width, height);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      await page.render({
        canvasContext: ctx as unknown as CanvasRenderingContext2D,
        canvas: canvas as unknown as HTMLCanvasElement,
        viewport,
      }).promise;
      const pngBuffer = canvas.toBuffer("image/png");
      const bytes = await sharp(pngBuffer)
        .composite([{ input: await overlay(width, height, label) }])
        .webp({ quality: 82 })
        .toBuffer();
      outputs.push({ pageNumber, bytes, width, height });
    }
    return outputs;
  } finally {
    await loadingTask.destroy();
  }
}

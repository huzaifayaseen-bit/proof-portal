import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export type CertificateItem = {
  sortOrder: number;
  title: string;
  fileName: string;
  versionNumber: number;
  mediaType: string;
  sha256: string;
  sizeBytes: number;
};

export type CertificateData = {
  workspaceName: string;
  projectTitle: string;
  clientName: string;
  clientEmail: string | null;
  agreedDeliverables: string | null;
  approvedByName: string;
  approvedAt: Date;
  reviewerIpHash: string | null;
  reviewerUaHash: string | null;
  items: CertificateItem[];
};

const safeAscii = (text: string) =>
  text
    .replaceAll("\u2014", "-")
    .replaceAll("\u2013", "-")
    .replaceAll("\u2018", "'")
    .replaceAll("\u2019", "'")
    .replaceAll("\u201c", '"')
    .replaceAll("\u201d", '"')
    .replace(/[^\x20-\x7E\n]/g, "?");

function wrapLines(text: string, maxChars: number) {
  const result: string[] = [];
  for (const paragraph of safeAscii(text).split(/\r?\n/)) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    let line = "";
    for (const word of words) {
      if ((line + " " + word).trim().length > maxChars) {
        if (line) result.push(line);
        line = word.slice(0, maxChars);
      } else {
        line = line ? line + " " + word : word;
      }
    }
    if (line) result.push(line);
  }
  return result;
}

export async function renderApprovalCertificatePdf(data: CertificateData) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4 portrait
  const sans = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);

  const ink = rgb(15 / 255, 17 / 255, 21 / 255);
  const muted = rgb(98 / 255, 101 / 255, 109 / 255);
  const line = rgb(220 / 255, 221 / 255, 225 / 255);
  const surface = rgb(247 / 255, 247 / 255, 248 / 255);

  const margin = 44;
  const width = 595.28 - margin * 2;
  let y = 796;

  // Header
  page.drawText(safeAscii(data.workspaceName).toUpperCase(), {
    x: margin,
    y,
    size: 10,
    font: bold,
    color: muted,
  });
  page.drawText("PROOF PORTAL SIGN-OFF RECEIPT", {
    x: margin + width - 190,
    y,
    size: 9,
    font: mono,
    color: muted,
  });
  y -= 26;

  page.drawText("Approval Certificate", {
    x: margin,
    y,
    size: 22,
    font: bold,
    color: ink,
  });
  y -= 18;
  page.drawText(safeAscii(data.projectTitle), {
    x: margin,
    y,
    size: 13,
    font: sans,
    color: ink,
  });
  y -= 14;
  page.drawLine({
    start: { x: margin, y },
    end: { x: margin + width, y },
    thickness: 1,
    color: line,
  });
  y -= 22;

  // Metadata grid
  const utc = data.approvedAt.toISOString();
  const rows: [string, string][] = [
    ["Approved by", safeAscii(data.approvedByName)],
    ["Client", safeAscii(data.clientName + (data.clientEmail ? ` (${data.clientEmail})` : ""))],
    ["Timestamp (UTC)", utc],
    [
      "Reviewer verification",
      `IP:${(data.reviewerIpHash ?? "n/a").slice(0, 12)}  UA:${(data.reviewerUaHash ?? "n/a").slice(0, 12)}`,
    ],
  ];
  for (const [label, value] of rows) {
    page.drawText(label, { x: margin, y, size: 9, font: bold, color: muted });
    page.drawText(value.slice(0, 74), {
      x: margin + 130,
      y,
      size: 9.5,
      font: label === "Timestamp (UTC)" || label === "Reviewer verification" ? mono : sans,
      color: ink,
    });
    y -= 16;
  }

  // Agreed Scope Box
  y -= 6;
  const scopeLines = wrapLines(
    data.agreedDeliverables || "Approved deliverables listed below.",
    82,
  ).slice(0, 4);
  const scopeHeight = 28 + scopeLines.length * 13;
  page.drawRectangle({
    x: margin,
    y: y - scopeHeight,
    width,
    height: scopeHeight,
    color: surface,
    borderColor: line,
    borderWidth: 1,
  });
  page.drawText("AGREED SCOPE", {
    x: margin + 10,
    y: y - 15,
    size: 8.5,
    font: bold,
    color: muted,
  });
  scopeLines.forEach((txt, idx) => {
    page.drawText(txt, {
      x: margin + 10,
      y: y - 29 - idx * 13,
      size: 9.5,
      font: sans,
      color: ink,
    });
  });
  y -= scopeHeight + 22;

  // Approved Deliverables Table
  page.drawText("APPROVED DELIVERABLES & SHA-256 CHECKSUMS", {
    x: margin,
    y,
    size: 9,
    font: bold,
    color: muted,
  });
  y -= 10;

  const col1 = margin;
  const col2 = margin + 44;
  const col3 = margin + 250;
  const col4 = margin + 305;

  // Table header
  page.drawRectangle({
    x: margin,
    y: y - 20,
    width,
    height: 20,
    color: surface,
    borderColor: line,
    borderWidth: 1,
  });
  page.drawText("#", { x: col1 + 8, y: y - 13, size: 8.5, font: bold, color: ink });
  page.drawText("File", { x: col2, y: y - 13, size: 8.5, font: bold, color: ink });
  page.drawText("Ver", { x: col3, y: y - 13, size: 8.5, font: bold, color: ink });
  page.drawText("SHA-256", { x: col4, y: y - 13, size: 8.5, font: bold, color: ink });
  y -= 20;

  const maxRows = Math.min(data.items.length, 22);
  for (let i = 0; i < maxRows; i++) {
    const item = data.items[i]!;
    const rowH = 19;
    page.drawRectangle({
      x: margin,
      y: y - rowH,
      width,
      height: rowH,
      borderColor: line,
      borderWidth: 0.75,
    });
    page.drawText(String(item.sortOrder), {
      x: col1 + 8,
      y: y - 13,
      size: 8,
      font: mono,
      color: ink,
    });
    page.drawText(safeAscii(item.fileName).slice(0, 34), {
      x: col2,
      y: y - 13,
      size: 8,
      font: mono,
      color: ink,
    });
    page.drawText(`v${item.versionNumber}`, {
      x: col3,
      y: y - 13,
      size: 8,
      font: mono,
      color: ink,
    });
    page.drawText(item.sha256.slice(0, 36) + "...", {
      x: col4,
      y: y - 13,
      size: 7.5,
      font: mono,
      color: muted,
    });
    y -= rowH;
  }

  if (data.items.length > maxRows) {
    y -= 14;
    page.drawText(
      `+ ${data.items.length - maxRows} additional approved file(s) included in this sign-off.`,
      { x: margin, y, size: 8.5, font: sans, color: muted },
    );
  }

  page.drawText(
    "Immutable sign-off record generated by Proof Portal. Original files remain gated by server-side delivery checks.",
    { x: margin, y: 36, size: 8, font: sans, color: muted },
  );

  return Buffer.from(await doc.save());
}

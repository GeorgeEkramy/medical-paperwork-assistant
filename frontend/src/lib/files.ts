/** Read a text, PDF or picture file on this device. Nothing is uploaded. */
import { type Language, msg } from "../i18n";
import { AppError } from "./errors";
import { readImages } from "./ocr";

export const MOST_CHARS = 20_000; // the same as the server accepts
const MOST_BYTES = 5_000_000;
const MOST_PICTURE_BYTES = 15_000_000; // a phone photo is a few megabytes
const SCANNED_PAGES = 5;

export interface Opened {
  text: string;
  /** Read from a picture, so it may hold mistakes. */
  seen: boolean;
}

async function fromPdf(data: ArrayBuffer, language: Language, onShare: (share: number) => void): Promise<Opened> {
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).href;
  const document = await pdf.getDocument({ data }).promise;
  const pages: string[] = [];
  for (let number = 1; number <= Math.min(document.numPages, 20); number++) {
    const content = await (await document.getPage(number)).getTextContent();
    pages.push(content.items.map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : "")).join(""));
  }
  const text = pages.join("\n\n");
  if (text.trim()) return { text, seen: false };
  // A scan: the pages are pictures, so draw them and read the pictures.
  const pictures: HTMLCanvasElement[] = [];
  for (let number = 1; number <= Math.min(document.numPages, SCANNED_PAGES); number++) {
    const page = await document.getPage(number);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = Object.assign(window.document.createElement("canvas"), { width: viewport.width, height: viewport.height });
    await page.render({ canvas, viewport }).promise;
    pictures.push(canvas);
  }
  return { text: await readImages(pictures, language, onShare), seen: true };
}

export async function readDocument(file: File, language: Language = "en", onShare: (share: number) => void = () => {}): Promise<Opened> {
  const picture = file.type.startsWith("image/") || /\.(png|jpe?g|webp|bmp)$/i.test(file.name);
  if (file.size > (picture ? MOST_PICTURE_BYTES : MOST_BYTES)) throw new AppError(msg("The file is too large. Choose a smaller one."), {}, 413);
  const unreadable = () => new AppError(msg("That file could not be read. Try a text file, a PDF or a clear photo."), {}, 415);
  let opened: Opened;
  try {
    if (picture) opened = { text: await readImages([file], language, onShare), seen: true };
    else if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) opened = await fromPdf(await file.arrayBuffer(), language, onShare);
    else opened = { text: await file.text(), seen: false };
  } catch {
    throw unreadable();
  }
  if (!opened.text.trim()) throw new AppError(msg("No text was found in the file. For a photo, take it straight on, in good light."), {}, 415);
  if (opened.text.includes("\u0000")) throw unreadable();
  return opened;
}

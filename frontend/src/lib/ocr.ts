/** Read printed text from a photo or a scanned page, on this device. Handwriting is not read well. */
import type { Language } from "../i18n";

export const OCR_CODES: Record<Language, string> = {
  en: "eng", ar: "ara", de: "deu", es: "spa", fr: "fra", hi: "hin", it: "ita", pt: "por", ru: "rus", zh: "chi_sim",
};

const HAN = "[\\u3000-\\u303f\\u3400-\\u9fff\\uff00-\\uffef]";
/** Chinese comes back with a space between the characters. */
export const joinChinese = (text: string) => text.replace(new RegExp(`(?<=${HAN})[ \\t]+(?=${HAN})`, "g"), "");

export async function readImages(images: (Blob | HTMLCanvasElement)[], language: Language, onShare: (share: number) => void): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  const code = OCR_CODES[language];
  let page = 0;
  // Latin letters and figures turn up on papers in every language, so English is read alongside.
  const worker = await createWorker(code === "eng" ? code : [code, "eng"], 1, {
    workerPath: "/ocr/worker.min.js",
    corePath: "/ocr",
    langPath: "/ocr",
    workerBlobURL: false, // the page policy runs scripts from this site only
    logger: (m) => m.status === "recognizing text" && onShare((page + m.progress) / images.length),
  });
  try {
    const pages: string[] = [];
    for (const image of images) {
      pages.push((await worker.recognize(image)).data.text);
      page += 1;
    }
    return joinChinese(pages.join("\n\n")).trim();
  } finally {
    await worker.terminate();
  }
}

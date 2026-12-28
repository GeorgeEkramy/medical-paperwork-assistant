/** Copy or download a result. */
import { Copy, Download } from "lucide-react";
import type { ReactNode } from "react";
import { t } from "../i18n";
import { saveFile } from "../lib/api";
import { copyText } from "../lib/notify";
import { Button } from "./ui";

export function CopyRow({ text, filename, children }: { text: string; filename: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => void copyText(text)}>
        <Copy aria-hidden className="size-4" /> {t("Copy")}
      </Button>
      <Button onClick={() => saveFile(new Blob([text], { type: "text/plain;charset=utf-8" }), filename)}>
        <Download aria-hidden className="size-4" /> {t("Download")}
      </Button>
      {children}
    </div>
  );
}

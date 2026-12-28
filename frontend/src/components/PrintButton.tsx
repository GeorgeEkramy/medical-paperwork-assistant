/** Prints its content alone, without the rest of the page. */
import { Printer } from "lucide-react";
import { type ReactNode, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { t } from "../i18n";
import { Button } from "./ui";

export function PrintButton({ children }: { children: ReactNode }) {
  const [printing, setPrinting] = useState(false);

  function print() {
    // The content goes straight under <body> while printing, where the print style shows it alone.
    flushSync(() => setPrinting(true));
    window.print();
    setPrinting(false);
  }

  return (
    <>
      <Button onClick={print}>
        <Printer aria-hidden className="size-4" /> {t("Print")}
      </Button>
      {printing && createPortal(<div className="print-only space-y-3 p-6 text-sm">{children}</div>, document.body)}
    </>
  );
}

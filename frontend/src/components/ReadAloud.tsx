/** Says a result out loud, in the voice of the chosen language, for those who find reading hard. */
import { Square, Volume2 } from "lucide-react";
import { type RefObject, useEffect, useState } from "react";
import { t, useLanguage } from "../i18n";
import { Button } from "./ui";

export function ReadAloud({ from }: { from: RefObject<HTMLElement | null> }) {
  const language = useLanguage();
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  if (!window.speechSynthesis) return null;

  function toggle() {
    window.speechSynthesis.cancel();
    if (speaking) return setSpeaking(false);
    // One piece per line: some browsers cut a long one off.
    const lines = (from.current?.innerText ?? from.current?.textContent ?? "").split("\n").filter((line) => line.trim());
    const pieces = lines.map((line) => Object.assign(new SpeechSynthesisUtterance(line), { lang: language }));
    if (!pieces.length) return;
    pieces.at(-1)!.onend = pieces.at(-1)!.onerror = () => setSpeaking(false);
    pieces.forEach((piece) => window.speechSynthesis.speak(piece));
    setSpeaking(true);
  }

  return (
    <Button onClick={toggle} aria-pressed={speaking}>
      {speaking ? <Square aria-hidden className="size-4" /> : <Volume2 aria-hidden className="size-4" />}
      {speaking ? t("Stop reading") : t("Read aloud")}
    </Button>
  );
}

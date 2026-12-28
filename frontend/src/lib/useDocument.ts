/** A page's text box: starts with what another page handed over. */
import { useEffect, useState } from "react";
import { forget, handed } from "./handoff";

export function useDocument() {
  const [input, setInput] = useState(handed);
  const [asked, setAsked] = useState(input); // what was last explained: not every keystroke
  useEffect(forget, []);
  return { input, setInput, asked, ask: () => setAsked(input) };
}

/** Pass a text from one page to another in memory only: medical text is never put in storage. */
let waiting = "";
export const handOver = (text: string) => {
  waiting = text;
};
// Reading and forgetting are apart because React may run an initial-state function twice.
export const handed = () => waiting;
export const forget = () => {
  waiting = "";
};

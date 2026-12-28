/** Questions worth asking, drawn from what the paper does not say. */
import { msg } from "../../i18n";
import type { Explained } from "./document";
import type { Concern } from "./safety";

const MOST_PER_KIND = 3;

export function questions({ medicines, warnings, appointments }: Explained): Concern[] {
  const about = (message: string, which: typeof medicines) => which.slice(0, MOST_PER_KIND).map((m) => ({ message, values: { name: m.name } }));
  const plain = (message: string, wanted: boolean) => (wanted ? [{ message, values: {} }] : []);
  return [
    ...about(msg("What is {name} for?"), medicines.filter((m) => !m.drugs.length)),
    ...about(msg("For how many days should I take {name}?"), medicines.filter((m) => !m.days && !m.asNeeded)),
    ...about(msg("What is the most {name} I may take in one day?"), medicines.filter((m) => m.asNeeded)),
    ...plain(msg("What should I do if I forget a dose?"), medicines.length > 0),
    ...plain(msg("Which side effects should make me call you?"), medicines.length > 0),
    ...plain(msg("Which signs mean I should get help at once?"), medicines.length > 0 && !warnings.length),
    ...plain(msg("When should my next visit be?"), medicines.length > 0 && !appointments.length),
  ];
}

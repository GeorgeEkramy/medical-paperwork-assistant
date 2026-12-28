import { msg } from "../i18n";
import type { Label } from "./deid/decode";

export const LABEL_NAMES: Record<Label, string> = {
  NAME: msg("Name"),
  DATE: msg("Date"),
  AGE: msg("Age"),
  PHONE: msg("Phone"),
  EMAIL: msg("Email"),
  ID: msg("Number or ID"),
  ADDRESS: msg("Address"),
  CITY: msg("Place"),
  ORG: msg("Organisation"),
  WEB: msg("Web address"),
};

export const KIND_NAMES = {
  note: msg("Clinical note"),
  discharge: msg("Discharge paper"),
  prescription: msg("Prescription"),
  bill: msg("Bill"),
  other: msg("Other"),
} as const;
export type Kind = keyof typeof KIND_NAMES;

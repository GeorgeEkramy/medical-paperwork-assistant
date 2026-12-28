/** Shorthand and long words that turn up on discharge papers, in plain words. */
import { msg } from "../../i18n";

// Written in capitals as shown: matched exactly, so that "us" or "on" are not read as terms.
const SHORT: Record<string, string> = {
  HTN: msg("high blood pressure"),
  DM: msg("diabetes"),
  T2DM: msg("type 2 diabetes"),
  T1DM: msg("type 1 diabetes"),
  CAD: msg("narrowed heart arteries"),
  IHD: msg("heart disease from narrowed arteries"),
  MI: msg("heart attack"),
  STEMI: msg("a heart attack that needs urgent opening of the artery"),
  NSTEMI: msg("a heart attack"),
  ACS: msg("a sudden heart problem from a blocked artery"),
  CHF: msg("heart failure: the heart pumps weakly and fluid builds up"),
  HF: msg("heart failure: the heart pumps weakly and fluid builds up"),
  AF: msg("an irregular heartbeat (atrial fibrillation)"),
  CABG: msg("heart bypass surgery"),
  PCI: msg("opening a heart artery with a balloon and stent"),
  CVA: msg("stroke"),
  TIA: msg("a mini-stroke that passed"),
  DVT: msg("a blood clot in a leg vein"),
  PE: msg("a blood clot in the lung"),
  COPD: msg("a long-term lung disease that narrows the airways"),
  URTI: msg("a cold or throat infection"),
  LRTI: msg("a chest infection"),
  UTI: msg("a urine infection"),
  CKD: msg("long-term kidney disease"),
  AKI: msg("sudden kidney injury"),
  GERD: msg("acid coming back up from the stomach"),
  IBS: msg("irritable bowel"),
  BPH: msg("an enlarged prostate"),
  SOB: msg("shortness of breath"),
  CP: msg("chest pain"),
  NPO: msg("nothing to eat or drink"),
  NKDA: msg("no known drug allergies"),
  PMH: msg("past illnesses"),
  Hx: msg("history"),
  Dx: msg("diagnosis"),
  Rx: msg("prescription or treatment"),
  "F/U": msg("follow-up visit"),
  "D/C": msg("discharge, or stop"),
  OPD: msg("outpatient clinic"),
  ER: msg("emergency room"),
  ED: msg("emergency department"),
  ICU: msg("intensive care"),
  IV: msg("into a vein"),
  IM: msg("into a muscle"),
  SC: msg("under the skin"),
  PO: msg("by mouth"),
  BP: msg("blood pressure"),
  HR: msg("heart rate"),
  RR: msg("breathing rate"),
  SpO2: msg("oxygen level in the blood"),
  ECG: msg("heart tracing"),
  EKG: msg("heart tracing"),
  CBC: msg("complete blood count"),
  CT: msg("a detailed X-ray scan"),
  MRI: msg("a scan using a magnet"),
  CXR: msg("chest X-ray"),
  LFT: msg("liver blood tests"),
  KFT: msg("kidney blood tests"),
  RFT: msg("kidney blood tests"),
  HbA1c: msg("average blood sugar over three months"),
  LDL: msg("the harmful kind of cholesterol"),
  INR: msg("how thin the blood is"),
  eGFR: msg("how well the kidneys filter"),
  CRP: msg("a sign of inflammation in the blood"),
  WBC: msg("white blood cells, which fight infection"),
  Hb: msg("haemoglobin: low means anaemia"),
  BMI: msg("weight compared with height"),
};

const LONG: Record<string, string> = {
  hypertension: msg("high blood pressure"),
  hypotension: msg("low blood pressure"),
  tachycardia: msg("a fast heartbeat"),
  bradycardia: msg("a slow heartbeat"),
  dyspnea: msg("shortness of breath"),
  dyspnoea: msg("shortness of breath"),
  edema: msg("swelling from fluid"),
  oedema: msg("swelling from fluid"),
  anemia: msg("too few red blood cells"),
  anaemia: msg("too few red blood cells"),
  hyperglycemia: msg("high blood sugar"),
  hypoglycemia: msg("low blood sugar"),
  pneumonia: msg("a lung infection"),
  bronchitis: msg("inflamed airways"),
  sepsis: msg("the body's dangerous reaction to an infection"),
  fracture: msg("a broken bone"),
  appendectomy: msg("removal of the appendix"),
  cholecystectomy: msg("removal of the gallbladder"),
  biopsy: msg("a small sample taken to be examined"),
  benign: msg("not cancer"),
  malignant: msg("cancer"),
  metastasis: msg("cancer that has spread"),
  acute: msg("sudden or recent"),
  chronic: msg("long-lasting"),
  bilateral: msg("on both sides"),
  prognosis: msg("what is expected to happen"),
  afebrile: msg("no fever"),
  febrile: msg("has a fever"),
  syncope: msg("fainting"),
  vertigo: msg("a spinning feeling"),
  nausea: msg("feeling sick"),
  hematuria: msg("blood in the urine"),
  hemoptysis: msg("coughing up blood"),
  melena: msg("black stools from bleeding"),
  jaundice: msg("yellow skin or eyes"),
  ambulate: msg("walk about"),
  suture: msg("stitches"),
};

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const alone = (body: string) => `(?<![\\p{L}\\p{N}])(?:${body})(?![\\p{L}\\p{N}])`;
const SHORT_PATTERN = new RegExp(alone(Object.keys(SHORT).map(escape).join("|")), "gu");
const LONG_PATTERN = new RegExp(alone(Object.keys(LONG).join("|")), "giu");

/** Every term in the text, once each, in the order first met. */
export function termsIn(text: string): { term: string; meaning: string }[] {
  const found = new Map<string, { term: string; meaning: string; at: number }>();
  for (const match of text.matchAll(SHORT_PATTERN)) {
    if (!found.has(match[0])) found.set(match[0], { term: match[0], meaning: SHORT[match[0]]!, at: match.index });
  }
  for (const match of text.matchAll(LONG_PATTERN)) {
    const key = match[0].toLowerCase();
    if (!found.has(key)) found.set(key, { term: match[0], meaning: LONG[key]!, at: match.index });
  }
  return [...found.values()].sort((a, b) => a.at - b.at).map(({ term, meaning }) => ({ term, meaning }));
}

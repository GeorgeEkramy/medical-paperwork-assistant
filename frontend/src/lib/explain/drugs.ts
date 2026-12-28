/**
 * Common medicines: what group each belongs to and what that group is for, in plain words.
 * A name that is not here is still read for its dose and timing; it just has no description.
 */
import { msg } from "../../i18n";

export const GROUPS = {
  painkiller: msg("A painkiller that also lowers fever."),
  nsaid: msg("An anti-inflammatory painkiller. It can upset the stomach and strain the kidneys."),
  opioid: msg("A strong painkiller. It can cause sleepiness and constipation; do not drive if drowsy."),
  penicillin: msg("An antibiotic for infections. Finish the whole course, even if you feel better."),
  antibiotic: msg("An antibiotic for infections. Finish the whole course, even if you feel better."),
  acid: msg("Lowers stomach acid, to protect the stomach or ease heartburn."),
  antiemetic: msg("Stops nausea and vomiting."),
  laxative: msg("Softens stools and relieves constipation."),
  ace: msg("Lowers blood pressure and protects the heart and kidneys. It may cause a dry cough."),
  arb: msg("Lowers blood pressure and protects the heart and kidneys."),
  beta: msg("Slows the heart and lowers blood pressure. Do not stop it suddenly."),
  calcium: msg("Lowers blood pressure by relaxing blood vessels. It may cause ankle swelling."),
  diuretic: msg("A water tablet: it removes extra fluid and lowers blood pressure."),
  potassium_sparing: msg("A water tablet that keeps potassium in the body."),
  potassium: msg("Tops up potassium, a salt the heart needs."),
  statin: msg("Lowers cholesterol to protect against heart attack and stroke."),
  antiplatelet: msg("A blood thinner that stops clots forming. Watch for bleeding or black stools."),
  anticoagulant: msg("A strong blood thinner. Watch for bleeding and tell every doctor you take it."),
  nitrate: msg("Widens the heart's blood vessels to prevent or ease chest pain."),
  metformin: msg("Lowers blood sugar in type 2 diabetes. Take it with food."),
  sulfonylurea: msg("Lowers blood sugar. It can cause low sugar: do not skip meals."),
  diabetes: msg("Lowers blood sugar in diabetes."),
  insulin: msg("Insulin lowers blood sugar. Check your sugar and keep something sweet with you."),
  inhaler: msg("Opens the airways to make breathing easier."),
  steroid_inhaler: msg("Calms swelling in the airways. Rinse your mouth after using it."),
  steroid: msg("A steroid that calms inflammation. Do not stop it suddenly after long use."),
  antihistamine: msg("Eases allergy symptoms. Some can make you sleepy."),
  thyroid: msg("Replaces thyroid hormone. Take it on an empty stomach."),
  antidepressant: msg("Treats low mood or anxiety. It takes weeks to work; do not stop it suddenly."),
  benzodiazepine: msg("Calms or helps sleep. It causes drowsiness and can be habit forming."),
  anticonvulsant: msg("Prevents seizures or eases nerve pain. Do not stop it suddenly."),
  iron: msg("Iron to treat low blood. It may turn stools dark."),
  vitamin: msg("A vitamin or mineral supplement."),
  gout: msg("Lowers uric acid to prevent gout attacks."),
  erectile: msg("Treats erection problems. Never take it with chest-pain medicines called nitrates."),
} as const;
export type Group = keyof typeof GROUPS;

// ingredient: group | other names, including common brands
const LIST = `
paracetamol:painkiller|acetaminophen,panadol,tylenol,cetal,abimol,doliprane,adol,باراسيتامول,парацетамол,对乙酰氨基酚
ibuprofen:nsaid|brufen,advil,nurofen,motrin,ايبوبروفين,إيبوبروفين,ибупрофен,布洛芬
diclofenac:nsaid|voltaren,cataflam,olfen,ديكلوفيناك,диклофенак,双氯芬酸
naproxen:nsaid|naprosyn,aleve
ketoprofen:nsaid|ketofan
celecoxib:nsaid|celebrex
meloxicam:nsaid|mobic
ketorolac:nsaid|toradol
tramadol:opioid|tramal,ultram,ترامادول,曲马多
morphine:opioid|mst,морфин,吗啡
oxycodone:opioid|oxycontin
codeine:opioid|
amoxicillin:penicillin|amoxil,emox,أموكسيسيلين,амоксициллин,阿莫西林
amoxicillin clavulanate:penicillin|amoxiclav,co-amoxiclav,augmentin,hibiotic,أوجمنتين,амоксиклав
flucloxacillin:penicillin|
ampicillin:penicillin|
azithromycin:antibiotic|zithromax,zithrokan,أزيثروميسين,азитромицин,阿奇霉素
clarithromycin:antibiotic|klacid
cefuroxime:antibiotic|zinnat
cefixime:antibiotic|suprax
ceftriaxone:antibiotic|rocephin,цефтриаксон,头孢曲松
cephalexin:antibiotic|keflex,cefalexin
ciprofloxacin:antibiotic|cipro,ciprobay,سيبروفلوكساسين,ципрофлоксацин,环丙沙星
levofloxacin:antibiotic|tavanic,левофлоксацин,左氧氟沙星
doxycycline:antibiotic|vibramycin
metronidazole:antibiotic|flagyl,فلاجيل,метронидазол,甲硝唑
nitrofurantoin:antibiotic|macrobid
omeprazole:acid|losec,prilosec,gastrazole,أوميبرازول,омепразол,奥美拉唑
pantoprazole:acid|controloc,protonix,pantozol,пантопразол,泮托拉唑
esomeprazole:acid|nexium
lansoprazole:acid|
famotidine:acid|antodine,pepcid
ondansetron:antiemetic|zofran,danset
metoclopramide:antiemetic|primperan,بريمبران
domperidone:antiemetic|motilium,موتيليوم
lactulose:laxative|duphalac
bisacodyl:laxative|dulcolax
lisinopril:ace|zestril
enalapril:ace|ezapril,renitec,эналаприл
ramipril:ace|tritace,altace
perindopril:ace|coversyl
captopril:ace|capoten,каптоприл,卡托普利
losartan:arb|cozaar,losar,лозартан,氯沙坦
valsartan:arb|diovan,tareg,缬沙坦
candesartan:arb|atacand
irbesartan:arb|aprovel
telmisartan:arb|micardis
bisoprolol:beta|concor,كونكور,бисопролол,比索洛尔
metoprolol:beta|betaloc,lopressor,метопролол,美托洛尔
atenolol:beta|tenormin
carvedilol:beta|dilatrend
propranolol:beta|inderal
nebivolol:beta|nevilob
amlodipine:calcium|norvasc,amlor,أملوديبين,амлодипин,氨氯地平
nifedipine:calcium|adalat,硝苯地平
diltiazem:calcium|altiazem
verapamil:calcium|isoptin
furosemide:diuretic|lasix,frusemide,لازكس,фуросемид,呋塞米
hydrochlorothiazide:diuretic|hctz
indapamide:diuretic|natrilix
torsemide:diuretic|examide
spironolactone:potassium_sparing|aldactone,спиронолактон,螺内酯
potassium chloride:potassium|slow-k,kcl
atorvastatin:statin|lipitor,ator,أتورفاستاتين,аторвастатин,阿托伐他汀
rosuvastatin:statin|crestor,瑞舒伐他汀
simvastatin:statin|zocor,симвастатин,辛伐他汀
pravastatin:statin|
aspirin:antiplatelet|acetylsalicylic,asa,aspocid,juspirin,أسبرين,аспирин,阿司匹林
clopidogrel:antiplatelet|plavix,клопидогрел,氯吡格雷
ticagrelor:antiplatelet|brilinta,brilique
warfarin:anticoagulant|marevan,coumadin,وارفارين,варфарин,华法林
apixaban:anticoagulant|eliquis
rivaroxaban:anticoagulant|xarelto,利伐沙班
dabigatran:anticoagulant|pradaxa
enoxaparin:anticoagulant|clexane,lovenox,كليكسان
heparin:anticoagulant|гепарин,肝素
isosorbide:nitrate|isordil,imdur,effox
nitroglycerin:nitrate|glyceryl trinitrate,gtn,nitrostat,硝酸甘油
metformin:metformin|glucophage,cidophage,جلوكوفاج,ميتفورمين,метформин,二甲双胍
gliclazide:sulfonylurea|diamicron,格列齐特
glimepiride:sulfonylurea|amaryl,格列美脲
glibenclamide:sulfonylurea|glyburide,daonil
sitagliptin:diabetes|januvia
empagliflozin:diabetes|jardiance
dapagliflozin:diabetes|forxiga,farxiga
liraglutide:diabetes|victoza
semaglutide:diabetes|ozempic,rybelsus
insulin:insulin|lantus,mixtard,novorapid,humalog,levemir,أنسولين,инсулин,胰岛素
salbutamol:inhaler|albuterol,ventolin,فنتولين,сальбутамол,沙丁胺醇
ipratropium:inhaler|atrovent
tiotropium:inhaler|spiriva
formoterol:inhaler|foradil
budesonide:steroid_inhaler|pulmicort
fluticasone:steroid_inhaler|flixotide
prednisolone:steroid|solupred,преднизолон
prednisone:steroid|泼尼松
dexamethasone:steroid|decadron,дексаметазон,地塞米松
hydrocortisone:steroid|solu-cortef
cetirizine:antihistamine|zyrtec,цетиризин,西替利嗪
loratadine:antihistamine|claritine,lorano,氯雷他定
chlorpheniramine:antihistamine|
levothyroxine:thyroid|eltroxin,synthroid,euthyrox,левотироксин,左甲状腺素
sertraline:antidepressant|zoloft,lustral
fluoxetine:antidepressant|prozac
escitalopram:antidepressant|cipralex,lexapro
amitriptyline:antidepressant|tryptizol
diazepam:benzodiazepine|valium,диазепам,地西泮
alprazolam:benzodiazepine|xanax
lorazepam:benzodiazepine|ativan
gabapentin:anticonvulsant|neurontin,加巴喷丁
pregabalin:anticonvulsant|lyrica,普瑞巴林
levetiracetam:anticonvulsant|keppra,tiratam
carbamazepine:anticonvulsant|tegretol
valproate:anticonvulsant|depakine,valproic
phenytoin:anticonvulsant|epanutin
ferrous sulfate:iron|ferrous,feroglobin
folic acid:vitamin|folate,叶酸
cholecalciferol:vitamin|vitamin d,vitamin d3,devarol,فيتامين د
cyanocobalamin:vitamin|vitamin b12,methylcobalamin
calcium carbonate:vitamin|calcium
magnesium:vitamin|
allopurinol:gout|zyloric,no-uric
colchicine:gout|
sildenafil:erectile|viagra
tadalafil:erectile|cialis
`;

export interface Drug {
  ingredient: string;
  group: Group;
}

const NAMES = new Map<string, Drug>();
for (const line of LIST.trim().split("\n")) {
  const [head, others] = line.split("|") as [string, string];
  const [ingredient, group] = head.split(":") as [string, Group];
  for (const name of [ingredient, ...others.split(",").filter(Boolean)]) NAMES.set(name, { ingredient, group });
}
// Longest first, so that "amoxicillin clavulanate" wins over "amoxicillin".
const ORDERED = [...NAMES.keys()].sort((a, b) => b.length - a.length);
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\-]/g, (c) => (c === "-" ? "-" : `\\${c}`));
// Latin and Cyrillic names must stand alone; Arabic and Chinese attach to their neighbours.
const PATTERN = new RegExp(
  ORDERED.map((n) => (/^[a-z0-9 -]+$|\p{Script=Cyrillic}/u.test(n) ? `(?<![\\p{L}])${escape(n)}(?![\\p{L}])` : escape(n))).join("|"),
  "giu",
);

/** Every medicine named in a line, each once. "+" products name more than one. */
export function drugsIn(line: string): (Drug & { written: string })[] {
  const seen = new Map<string, Drug & { written: string }>();
  for (const match of line.matchAll(PATTERN)) {
    const drug = NAMES.get(match[0].toLowerCase());
    if (drug && !seen.has(drug.ingredient)) seen.set(drug.ingredient, { ...drug, written: match[0] });
  }
  return [...seen.values()];
}

"""Made-up medical paperwork in the ten languages, with every identifying detail marked.

The public datasets are mostly letters and forms, not ward paperwork, and none has Russian. These
documents fill that gap. Each language also has lines full of numbers that are NOT identifying
(doses, blood pressure, prices), so the model learns to leave them alone. The last sentences of
each list are never used in training: they are the test.
"""

import datetime as dt
import random
import re

from babel.dates import format_date
from faker import Faker
from faker.providers.address.it_IT import Provider as ItalianAddress

from .data_types import Doc

# The library builds this list from a set, so the Italian cities drawn changed from one run to the next.
ItalianAddress.cities = sorted(ItalianAddress.cities)

SLOT = re.compile(r"\{(\w+)\}")
KIND = {
    "name": "NAME",
    "doctor": "NAME",
    "date": "DATE",
    "dob": "DATE",
    "age": "AGE",
    "phone": "PHONE",
    "email": "EMAIL",
    "mrn": "ID",
    "nid": "ID",
    "address": "ADDRESS",
    "city": "CITY",
    "hospital": "ORG",
    "web": "WEB",
}
HELD_OUT = 5  # sentences of each list kept for the test

PHONES = {
    "en": ["+1 (###) ###-####", "(###) ###-####", "###-###-####", "+44 7### ######", "07### ######"],
    "ar": [
        "+20 10# ### ####",
        "010########",
        "011########",
        "012########",
        "+966 5# ### ####",
        "+971 50 ### ####",
    ],
    "de": ["+49 30 ########", "0151 ########", "030/#######"],
    "es": ["+34 6## ### ###", "6## ## ## ##", "+52 55 #### ####"],
    "fr": ["+33 6 ## ## ## ##", "06 ## ## ## ##", "01.##.##.##.##"],
    "hi": ["+91 9#### #####", "98########", "011-########"],
    "it": ["+39 3## ### ####", "3## #######", "06 ########"],
    "pt": ["+55 (11) 9####-####", "(21) ####-####", "+351 9## ### ###"],
    "ru": ["+7 (9##) ###-##-##", "8 9## ### ## ##", "8(495)###-##-##"],
    "zh": ["+86 1## #### ####", "13#########", "010-########", "09##-###-###"],
}
IDS = {
    "en": ["###-##-####", "### ### ####", "NHS ### ### ####", "#########"],
    "ar": ["2#############", "3#############", "1#########", "784-####-#######-#"],
    "de": ["## ### ### ###", "###########", "L########"],
    "es": ["########?", "?#######?", "?######"],
    "fr": ["2 ## ## ## ### ### ##", "1############## ", "##?######"],
    "hi": ["#### #### ####", "?????####?", "############"],
    "it": ["??????##?##?###?", "?????????", "##########"],
    "pt": ["###.###.###-##", "##.###.###-#", "###########"],
    "ru": ["###-###-### ##", "#### ######", "################"],
    "zh": ["##################", "#################X", "?#########"],
}
MRNS = ["#######", "MRN-######", "MR######", "??-#####", "########", "P#######"]
LOCALES = {
    "en": ["en_US", "en_GB", "en_IN"],
    "ar": ["ar_SA", "ar_AA"],
    "de": ["de_DE", "de_AT", "de_CH"],
    "es": ["es_ES", "es_MX", "es_AR"],
    "fr": ["fr_FR", "fr_CA"],
    "hi": ["hi_IN"],
    "it": ["it_IT"],
    "pt": ["pt_BR", "pt_PT"],
    "ru": ["ru_RU"],
    "zh": ["zh_CN", "zh_TW"],
}
EGYPTIAN = [
    "أحمد",
    "محمد",
    "محمود",
    "مصطفى",
    "عبدالله",
    "إبراهيم",
    "يوسف",
    "عمر",
    "خالد",
    "حسن",
    "حسين",
    "كريم",
    "طارق",
    "سامح",
    "وائل",
    "فاطمة",
    "مريم",
    "نورا",
    "منى",
    "هدى",
    "إيمان",
    "سارة",
    "آية",
    "ياسمين",
    "دينا",
    "رانيا",
    "شيماء",
    "أسماء",
    "هبة",
]
EGYPTIAN_FAMILY = [
    "السيد",
    "عبدالرحمن",
    "الشافعي",
    "المصري",
    "حجازي",
    "البنا",
    "الجندي",
    "النجار",
    "العطار",
    "فوزي",
    "سليمان",
    "منصور",
    "عثمان",
    "رمضان",
    "عبدالعزيز",
    "الشرقاوي",
]
HOSPITALS = {
    "en": ["{city} General Hospital", "St. {last} Medical Center", "{last} Clinic"],
    "ar": ["مستشفى {city} العام", "مستشفى {last}", "مركز {last} الطبي"],
    "de": ["Klinikum {city}", "{last}-Klinik", "Universitätsklinikum {city}"],
    "es": ["Hospital General de {city}", "Clínica {last}", "Hospital San {first}"],
    "fr": ["Hôpital {last}", "Centre hospitalier de {city}", "Clinique {last}"],
    "hi": ["{city} जिला अस्पताल", "{last} अस्पताल", "{last} क्लिनिक"],
    "it": ["Ospedale {last}", "Policlinico di {city}", "Clinica {last}"],
    "pt": ["Hospital {last}", "Clínica {city}", "Hospital São {first}"],
    "ru": ["Городская больница г. {city}", "Клиника «{last}»", "Поликлиника {city}"],
    "zh": ["{city}市人民医院", "{city}中心医院", "{last}诊所"],
}

# Sentences with identifying details. The last HELD_OUT of each list are test sentences.
WITH = {
    "en": [
        "Patient name: {name}",
        "DOB: {dob}    MRN: {mrn}",
        "Mr. {name}, a {age}-year-old man, was admitted on {date}.",
        "Ms {name} was discharged home on {date} in a stable condition.",
        "Attending physician: Dr. {doctor}",
        "Please call {phone} if you have questions.",
        "Address: {address}",
        "Follow up with Dr. {doctor} at {hospital} on {date}.",
        "Seen at {hospital} by {doctor}.",
        "Email your results to {email}.",
        "National ID {nid}, lives in {city}.",
        "Next of kin: {name}, phone {phone}.",
        "{name} ({age} y/o) presented with chest pain.",
        "Billed to: {name}, {address}",
        "Account holder {name}, policy no. {mrn}.",
        "Your portal: {web}",
        "I saw {name} today in clinic.",
        "Surgery was performed on {date} by Dr. {doctor} at {hospital}.",
        "The patient's daughter, {name}, can be reached on {phone}.",
        "Referral from {hospital} for {name}, born {dob}.",
        "Insurance ID: {nid} | Contact: {email}",
    ],
    "ar": [
        "اسم المريض: {name}",
        "تاريخ الميلاد: {dob}    رقم الملف: {mrn}",
        "دخل السيد {name} البالغ من العمر {age} عاماً المستشفى بتاريخ {date}.",
        "خرجت السيدة {name} من المستشفى يوم {date} بحالة مستقرة.",
        "الطبيب المعالج: د. {doctor}",
        "للاستفسار اتصل على {phone}.",
        "العنوان: {address}",
        "متابعة مع الدكتور {doctor} في {hospital} يوم {date}.",
        "تم الكشف في {hospital} بواسطة {doctor}.",
        "أرسل النتائج إلى {email}.",
        "الرقم القومي {nid}، ويقيم في {city}.",
        "أقرب الأقارب: {name}، هاتف {phone}.",
        "حضر {name} ({age} سنة) يشكو من ألم في الصدر.",
        "الفاتورة باسم: {name}، {address}",
        "صاحب الحساب {name}، رقم الوثيقة {mrn}.",
        "بوابة المريض: {web}",
        "قمت بفحص المريض {name} اليوم في العيادة.",
        "أجريت العملية بتاريخ {date} بواسطة د. {doctor} في {hospital}.",
        "يمكن التواصل مع ابنة المريض {name} على رقم {phone}.",
        "تحويل من {hospital} للمريض {name} المولود في {dob}.",
        "رقم التأمين: {nid} | البريد: {email}",
    ],
    "de": [
        "Patient: {name}",
        "Geburtsdatum: {dob}    Fallnummer: {mrn}",
        "Herr {name}, {age} Jahre alt, wurde am {date} aufgenommen.",
        "Frau {name} wurde am {date} in stabilem Zustand entlassen.",
        "Behandelnder Arzt: Dr. {doctor}",
        "Bei Fragen rufen Sie bitte {phone} an.",
        "Anschrift: {address}",
        "Kontrolle bei Dr. {doctor} im {hospital} am {date}.",
        "Untersucht im {hospital} von {doctor}.",
        "Befunde bitte an {email} senden.",
        "Versichertennummer {nid}, wohnhaft in {city}.",
        "Angehörige: {name}, Telefon {phone}.",
        "{name} ({age} J.) stellte sich mit Brustschmerzen vor.",
        "Rechnung an: {name}, {address}",
        "Kontoinhaber {name}, Policennummer {mrn}.",
        "Patientenportal: {web}",
        "Ich habe {name} heute in der Sprechstunde gesehen.",
        "Die Operation erfolgte am {date} durch Dr. {doctor} im {hospital}.",
        "Die Tochter des Patienten, {name}, ist unter {phone} erreichbar.",
        "Überweisung aus {hospital} für {name}, geboren am {dob}.",
        "Steuer-ID: {nid} | Kontakt: {email}",
    ],
    "es": [
        "Nombre del paciente: {name}",
        "Fecha de nacimiento: {dob}    Historia clínica: {mrn}",
        "El Sr. {name}, de {age} años, ingresó el {date}.",
        "La Sra. {name} fue dada de alta el {date} en estado estable.",
        "Médico responsable: Dr. {doctor}",
        "Si tiene dudas, llame al {phone}.",
        "Dirección: {address}",
        "Revisión con el Dr. {doctor} en {hospital} el {date}.",
        "Atendido en {hospital} por {doctor}.",
        "Envíe los resultados a {email}.",
        "DNI {nid}, residente en {city}.",
        "Familiar de contacto: {name}, teléfono {phone}.",
        "{name} ({age} años) acudió por dolor torácico.",
        "Factura a nombre de: {name}, {address}",
        "Titular {name}, póliza n.º {mrn}.",
        "Portal del paciente: {web}",
        "Hoy he visto a {name} en la consulta.",
        "La cirugía fue realizada el {date} por el Dr. {doctor} en {hospital}.",
        "La hija del paciente, {name}, está disponible en el {phone}.",
        "Derivación desde {hospital} de {name}, nacido el {dob}.",
        "N.º de seguro: {nid} | Contacto: {email}",
    ],
    "fr": [
        "Nom du patient : {name}",
        "Né(e) le {dob}    N° de dossier : {mrn}",
        "M. {name}, {age} ans, a été admis le {date}.",
        "Mme {name} est sortie le {date} dans un état stable.",
        "Médecin traitant : Dr {doctor}",
        "Pour toute question, appelez le {phone}.",
        "Adresse : {address}",
        "Suivi avec le Dr {doctor} à {hospital} le {date}.",
        "Vu à {hospital} par {doctor}.",
        "Envoyez les résultats à {email}.",
        "Numéro de sécurité sociale {nid}, habite à {city}.",
        "Personne à prévenir : {name}, téléphone {phone}.",
        "{name} ({age} ans) consulte pour une douleur thoracique.",
        "Facturé à : {name}, {address}",
        "Titulaire {name}, contrat n° {mrn}.",
        "Espace patient : {web}",
        "J'ai vu {name} aujourd'hui en consultation.",
        "L'intervention a été réalisée le {date} par le Dr {doctor} à {hospital}.",
        "La fille du patient, {name}, est joignable au {phone}.",
        "Adressé par {hospital} : {name}, né le {dob}.",
        "N° d'assuré : {nid} | Contact : {email}",
    ],
    "hi": [
        "मरीज़ का नाम: {name}",
        "जन्म तिथि: {dob}    पंजीकरण संख्या: {mrn}",
        "श्री {name}, उम्र {age} वर्ष, {date} को भर्ती हुए।",
        "श्रीमती {name} को {date} को स्थिर हालत में छुट्टी दी गई।",
        "इलाज करने वाले डॉक्टर: डॉ. {doctor}",
        "कोई सवाल हो तो {phone} पर फ़ोन करें।",
        "पता: {address}",
        "{date} को {hospital} में डॉ. {doctor} को दिखाएँ।",
        "{hospital} में {doctor} ने जाँच की।",
        "रिपोर्ट {email} पर भेजें।",
        "आधार संख्या {nid}, निवासी {city}।",
        "निकटतम रिश्तेदार: {name}, फ़ोन {phone}।",
        "{name} ({age} वर्ष) सीने में दर्द के साथ आए।",
        "बिल प्राप्तकर्ता: {name}, {address}",
        "खाताधारक {name}, पॉलिसी संख्या {mrn}।",
        "मरीज़ पोर्टल: {web}",
        "आज मैंने क्लिनिक में {name} को देखा।",
        "{date} को {hospital} में डॉ. {doctor} ने ऑपरेशन किया।",
        "मरीज़ की बेटी {name} से {phone} पर संपर्क करें।",
        "{hospital} से {name} को रेफ़र किया गया, जन्म {dob}।",
        "बीमा संख्या: {nid} | ईमेल: {email}",
    ],
    "it": [
        "Paziente: {name}",
        "Data di nascita: {dob}    Cartella n. {mrn}",
        "Il sig. {name}, di {age} anni, è stato ricoverato il {date}.",
        "La sig.ra {name} è stata dimessa il {date} in condizioni stabili.",
        "Medico curante: Dott. {doctor}",
        "Per domande chiami il {phone}.",
        "Indirizzo: {address}",
        "Controllo con il Dott. {doctor} presso {hospital} il {date}.",
        "Visitato presso {hospital} da {doctor}.",
        "Invii i referti a {email}.",
        "Codice fiscale {nid}, residente a {city}.",
        "Parente di riferimento: {name}, telefono {phone}.",
        "{name} ({age} anni) si presenta con dolore toracico.",
        "Intestatario fattura: {name}, {address}",
        "Titolare {name}, polizza n. {mrn}.",
        "Portale del paziente: {web}",
        "Oggi ho visitato {name} in ambulatorio.",
        "L'intervento è stato eseguito il {date} dal Dott. {doctor} presso {hospital}.",
        "La figlia del paziente, {name}, è raggiungibile al {phone}.",
        "Invio da {hospital} per {name}, nato il {dob}.",
        "Tessera sanitaria: {nid} | Contatto: {email}",
    ],
    "pt": [
        "Nome do paciente: {name}",
        "Data de nascimento: {dob}    Prontuário: {mrn}",
        "O Sr. {name}, de {age} anos, foi internado em {date}.",
        "A Sra. {name} teve alta em {date} em condição estável.",
        "Médico responsável: Dr. {doctor}",
        "Em caso de dúvidas, ligue para {phone}.",
        "Endereço: {address}",
        "Retorno com o Dr. {doctor} no {hospital} em {date}.",
        "Atendido no {hospital} por {doctor}.",
        "Envie os resultados para {email}.",
        "CPF {nid}, mora em {city}.",
        "Familiar de contato: {name}, telefone {phone}.",
        "{name} ({age} anos) chegou com dor no peito.",
        "Fatura em nome de: {name}, {address}",
        "Titular {name}, apólice n.º {mrn}.",
        "Portal do paciente: {web}",
        "Hoje atendi {name} no consultório.",
        "A cirurgia foi feita em {date} pelo Dr. {doctor} no {hospital}.",
        "A filha do paciente, {name}, atende no {phone}.",
        "Encaminhamento do {hospital}: {name}, nascido em {dob}.",
        "Cartão SUS: {nid} | Contato: {email}",
    ],
    "ru": [
        "Пациент: {name}",
        "Дата рождения: {dob}    Номер карты: {mrn}",
        "Пациент {name}, {age} лет, поступил {date}.",
        "Пациентка {name} выписана {date} в удовлетворительном состоянии.",
        "Лечащий врач: {doctor}",
        "По вопросам звоните {phone}.",
        "Адрес: {address}",
        "Контроль у врача {doctor}, {hospital}, {date}.",
        "Осмотрен в учреждении {hospital}, врач {doctor}.",
        "Результаты отправьте на {email}.",
        "СНИЛС {nid}, проживает в г. {city}.",
        "Контактное лицо: {name}, тел. {phone}.",
        "{name} ({age} лет) обратился с болью в груди.",
        "Счёт выставлен: {name}, {address}",
        "Владелец счёта {name}, полис № {mrn}.",
        "Личный кабинет: {web}",
        "Сегодня я осмотрел пациента {name} на приёме.",
        "Операция выполнена {date}, хирург {doctor}, {hospital}.",
        "С дочерью пациента, {name}, можно связаться по номеру {phone}.",
        "Направление из {hospital}: {name}, дата рождения {dob}.",
        "Паспорт: {nid} | Эл. почта: {email}",
    ],
    "zh": [
        "患者姓名：{name}",
        "出生日期：{dob}    病历号：{mrn}",
        "患者{name}，{age}岁，于{date}入院。",
        "{name}女士于{date}病情稳定出院。",
        "主治医生：{doctor}",
        "如有疑问请致电{phone}。",
        "地址：{address}",
        "请于{date}到{hospital}找{doctor}医生复诊。",
        "在{hospital}由{doctor}接诊。",
        "检查结果请发送至{email}。",
        "身份证号{nid}，现住{city}。",
        "紧急联系人：{name}，电话{phone}。",
        "{name}（{age}岁）因胸痛就诊。",
        "账单抬头：{name}，{address}",
        "投保人{name}，保单号{mrn}。",
        "患者门户：{web}",
        "今天在门诊接诊了{name}。",
        "{doctor}医生于{date}在{hospital}实施了手术。",
        "患者女儿{name}的联系电话是{phone}。",
        "{hospital}转诊患者{name}，出生于{dob}。",
        "医保号：{nid} | 邮箱：{email}",
    ],
}

# Medical lines with numbers that identify nobody.
WITHOUT = {
    "en": [
        "Take Metformin 500 mg twice daily with food.",
        "BP 120/80 mmHg, HR 72 bpm, temperature 37.2 C, SpO2 98%.",
        "Return in 2 weeks or sooner if the fever is above 38.5.",
        "WBC 7.5, haemoglobin 13.5 g/dL, platelets 210.",
        "Amoxicillin 250 mg/5 ml, 5 ml every 8 hours for 7 days.",
        "Diagnosis: type 2 diabetes (E11.9), hypertension.",
        "CBC with differential    1    $45.00",
        "Do not lift more than 5 kg for 6 weeks.",
        "Total amount due: $1,250.00",
        "Chest X-ray showed no acute findings.",
        "Nil by mouth after midnight.",
        "Pain score 3/10 on day 2 after surgery.",
    ],
    "ar": [
        "تناول ميتفورمين 500 مجم مرتين يومياً مع الطعام.",
        "ضغط الدم 120/80، النبض 72، الحرارة 37.2، الأكسجين 98%.",
        "عد بعد أسبوعين أو قبل ذلك إذا زادت الحرارة عن 38.5.",
        "كرات الدم البيضاء 7.5 والهيموجلوبين 13.5.",
        "أموكسيسيلين 250 مجم كل 8 ساعات لمدة 7 أيام.",
        "التشخيص: السكري من النوع الثاني وارتفاع ضغط الدم.",
        "صورة دم كاملة    1    250 جنيه",
        "لا ترفع أكثر من 5 كجم لمدة 6 أسابيع.",
        "المبلغ المستحق: 1250 جنيه",
        "أشعة الصدر لا تظهر أي مشاكل حادة.",
        "الصيام بعد منتصف الليل.",
        "درجة الألم 3 من 10 في اليوم الثاني بعد العملية.",
    ],
    "de": [
        "Metformin 500 mg zweimal täglich zum Essen einnehmen.",
        "RR 120/80 mmHg, Puls 72, Temperatur 37,2 °C, SpO2 98 %.",
        "Wiedervorstellung in 2 Wochen oder bei Fieber über 38,5.",
        "Leukozyten 7,5, Hämoglobin 13,5 g/dl, Thrombozyten 210.",
        "Amoxicillin 250 mg alle 8 Stunden für 7 Tage.",
        "Diagnose: Diabetes mellitus Typ 2, Hypertonie.",
        "Blutbild    1    45,00 €",
        "Nicht mehr als 5 kg für 6 Wochen heben.",
        "Gesamtbetrag: 1.250,00 €",
        "Röntgen-Thorax ohne akuten Befund.",
        "Ab Mitternacht nüchtern bleiben.",
        "Schmerzskala 3/10 am 2. Tag nach der Operation.",
    ],
    "es": [
        "Tome metformina 500 mg dos veces al día con comida.",
        "TA 120/80 mmHg, FC 72, temperatura 37,2, SatO2 98 %.",
        "Vuelva en 2 semanas o antes si la fiebre supera 38,5.",
        "Leucocitos 7,5, hemoglobina 13,5 g/dl, plaquetas 210.",
        "Amoxicilina 250 mg cada 8 horas durante 7 días.",
        "Diagnóstico: diabetes tipo 2, hipertensión.",
        "Hemograma completo    1    45,00 €",
        "No levante más de 5 kg durante 6 semanas.",
        "Importe total: 1.250,00 €",
        "La radiografía de tórax no muestra alteraciones agudas.",
        "Ayuno a partir de medianoche.",
        "Dolor 3/10 el segundo día tras la cirugía.",
    ],
    "fr": [
        "Prendre metformine 500 mg deux fois par jour au repas.",
        "TA 120/80 mmHg, FC 72, température 37,2, SpO2 98 %.",
        "Revenir dans 2 semaines ou avant si la fièvre dépasse 38,5.",
        "Leucocytes 7,5, hémoglobine 13,5 g/dl, plaquettes 210.",
        "Amoxicilline 250 mg toutes les 8 heures pendant 7 jours.",
        "Diagnostic : diabète de type 2, hypertension.",
        "Numération formule sanguine    1    45,00 €",
        "Ne pas porter plus de 5 kg pendant 6 semaines.",
        "Montant total : 1 250,00 €",
        "La radio du thorax ne montre rien d'aigu.",
        "À jeun à partir de minuit.",
        "Douleur 3/10 au 2e jour après l'opération.",
    ],
    "hi": [
        "मेटफ़ॉर्मिन 500 mg दिन में दो बार खाने के साथ लें।",
        "रक्तचाप 120/80, नाड़ी 72, तापमान 37.2, ऑक्सीजन 98%।",
        "2 हफ़्ते बाद या बुखार 38.5 से ज़्यादा हो तो पहले आएँ।",
        "श्वेत कोशिकाएँ 7.5, हीमोग्लोबिन 13.5, प्लेटलेट 210।",
        "एमोक्सिसिलिन 250 mg हर 8 घंटे पर 7 दिन तक।",
        "निदान: टाइप 2 मधुमेह, उच्च रक्तचाप।",
        "सीबीसी जाँच    1    ₹450",
        "6 हफ़्ते तक 5 किलो से ज़्यादा न उठाएँ।",
        "कुल देय राशि: ₹12,500",
        "छाती के एक्स-रे में कोई गंभीर बात नहीं।",
        "आधी रात के बाद कुछ न खाएँ।",
        "ऑपरेशन के दूसरे दिन दर्द 10 में से 3।",
    ],
    "it": [
        "Assumere metformina 500 mg due volte al giorno ai pasti.",
        "PA 120/80 mmHg, FC 72, temperatura 37,2, SpO2 98%.",
        "Tornare tra 2 settimane o prima se la febbre supera 38,5.",
        "Leucociti 7,5, emoglobina 13,5 g/dl, piastrine 210.",
        "Amoxicillina 250 mg ogni 8 ore per 7 giorni.",
        "Diagnosi: diabete di tipo 2, ipertensione.",
        "Emocromo completo    1    45,00 €",
        "Non sollevare più di 5 kg per 6 settimane.",
        "Importo totale: 1.250,00 €",
        "La radiografia del torace non mostra lesioni acute.",
        "Digiuno dalla mezzanotte.",
        "Dolore 3/10 in seconda giornata dopo l'intervento.",
    ],
    "pt": [
        "Tomar metformina 500 mg duas vezes ao dia com a refeição.",
        "PA 120/80 mmHg, FC 72, temperatura 37,2, SpO2 98%.",
        "Retorne em 2 semanas ou antes se a febre passar de 38,5.",
        "Leucócitos 7,5, hemoglobina 13,5 g/dl, plaquetas 210.",
        "Amoxicilina 250 mg de 8 em 8 horas por 7 dias.",
        "Diagnóstico: diabetes tipo 2, hipertensão.",
        "Hemograma completo    1    R$ 45,00",
        "Não levante mais de 5 kg por 6 semanas.",
        "Valor total: R$ 1.250,00",
        "Radiografia de tórax sem alterações agudas.",
        "Jejum a partir da meia-noite.",
        "Dor 3/10 no 2º dia após a cirurgia.",
    ],
    "ru": [
        "Принимать метформин 500 мг два раза в день во время еды.",
        "АД 120/80 мм рт. ст., пульс 72, температура 37,2, SpO2 98%.",
        "Повторный приём через 2 недели или раньше при температуре выше 38,5.",
        "Лейкоциты 7,5, гемоглобин 135 г/л, тромбоциты 210.",
        "Амоксициллин 250 мг каждые 8 часов 7 дней.",
        "Диагноз: сахарный диабет 2 типа, гипертония.",
        "Общий анализ крови    1    450 руб.",
        "Не поднимать более 5 кг в течение 6 недель.",
        "Итого к оплате: 12 500 руб.",
        "На рентгенограмме грудной клетки острой патологии нет.",
        "Не есть после полуночи.",
        "Боль 3 из 10 на 2-й день после операции.",
    ],
    "zh": [
        "二甲双胍500毫克，每日两次，随餐服用。",
        "血压120/80 mmHg，心率72次/分，体温37.2℃，血氧98%。",
        "两周后复诊，若体温超过38.5℃请提前就诊。",
        "白细胞7.5，血红蛋白135 g/L，血小板210。",
        "阿莫西林250毫克，每8小时一次，共7天。",
        "诊断：2型糖尿病，高血压。",
        "血常规检查    1    ¥45.00",
        "6周内不要提超过5公斤的重物。",
        "应付总额：¥1,250.00",
        "胸部X光未见急性异常。",
        "午夜后禁食。",
        "术后第2天疼痛评分3/10。",
    ],
}


class Maker:
    """Values for the slots, one language at a time."""

    def __init__(self, language: str, rng: random.Random, locale: str):
        self.language, self.rng = language, rng
        self.fake = Faker(locale)
        self.fake.seed_instance(rng.getrandbits(32))

    def fill(self, pattern: str) -> str:
        rng = self.rng
        return "".join(
            str(rng.randrange(10)) if c == "#" else rng.choice("ABCDEFGHJKLMNPRSTUVWXYZ") if c == "?" else c
            for c in pattern
        ).strip()

    def first(self) -> str:
        if self.language == "ar" and self.rng.random() < 0.6:
            return self.rng.choice(EGYPTIAN)
        return self.fake.first_name()

    def last(self) -> str:
        if self.language == "ar" and self.rng.random() < 0.6:
            return self.rng.choice(EGYPTIAN_FAMILY)
        return self.fake.last_name()

    def name(self) -> str:
        first, last, roll = self.first(), self.last(), self.rng.random()
        if self.language == "zh":
            return last + first
        if roll < 0.06:
            return last
        if roll < 0.12:
            return first
        if roll < 0.22:
            return f"{last.upper()}, {first}"
        if roll < 0.30 and self.language == "ar":
            return f"{first} {self.first()} {last}"
        return f"{first} {last}"

    def date(self, born: bool = False) -> str:
        rng = self.rng
        year = rng.randint(1935, 2015) if born else rng.randint(2015, 2027)
        day = dt.date(year, rng.randint(1, 12), rng.randint(1, 28))
        style = rng.choice(
            ["%d/%m/%Y", "%m/%d/%Y", "%Y-%m-%d", "%d.%m.%Y", "%d-%m-%y", "long", "medium", "long"]
        )
        if style in ("long", "medium"):
            return format_date(
                day,
                format=style,
                locale={"ar": "ar_EG", "zh": "zh_CN", "pt": "pt_BR"}.get(self.language, self.language),
            )
        return day.strftime(style)

    def value(self, slot: str) -> str:
        rng = self.rng
        if slot in ("name", "doctor"):
            return self.name()
        if slot in ("date", "dob"):
            return self.date(born=slot == "dob")
        if slot == "age":
            return str(rng.randint(1, 99))
        if slot == "phone":
            return self.fill(rng.choice(PHONES[self.language]))
        if slot == "nid":
            return self.fill(rng.choice(IDS[self.language]))
        if slot == "mrn":
            return self.fill(rng.choice(MRNS))
        if slot == "email":
            user = self.fill(rng.choice(["????##", "???.???", "??????"])).lower()
            hosts = ["gmail.com", "yahoo.com", "outlook.com", "mail.ru", "qq.com", "example.org"]
            return f"{user}@{rng.choice(hosts)}"
        if slot == "web":
            host = self.fill("??????").lower()
            return rng.choice(
                [
                    f"https://{host}.org/p/{self.fill('#####')}",
                    f"www.{host}-health.com",
                    self.fill("10.##.#.##"),
                ]
            )
        if slot == "address":
            if self.language == "ar" and rng.random() < 0.6:
                street = rng.choice(
                    ["التحرير", "الجمهورية", "النصر", "الهرم", "فيصل", "مكرم عبيد", "جامعة الدول"]
                )
                district = rng.choice(["مدينة نصر", "الدقي", "المعادي", "سموحة"])
                return f"{rng.randint(1, 250)} شارع {street}، {district}"
            return " ".join(self.fake.address().split())
        if slot == "city":
            if self.language == "ar" and rng.random() < 0.6:
                return rng.choice(
                    ["القاهرة", "الجيزة", "الإسكندرية", "المنصورة", "طنطا", "أسيوط", "الزقازيق", "دمياط"]
                )
            return self.fake.city()
        pattern = rng.choice(HOSPITALS[self.language])
        return pattern.format(city=self.value("city"), last=self.last(), first=self.first())

    def sentence(self, template: str) -> tuple[str, list[tuple[int, int, str]]]:
        text, spans, at = "", [], 0
        for match in SLOT.finditer(template):
            text += template[at : match.start()]
            value = self.value(match.group(1))
            spans.append((len(text), len(text) + len(value), KIND[match.group(1)]))
            text += value
            at = match.end()
        return text + template[at:], spans


def documents(language: str, count: int, seed: int, test: bool = False) -> list[Doc]:
    rng = random.Random(f"{language}-{seed}-{test}")  # nosec B311 - seeded, so runs repeat
    makers = [Maker(language, rng, locale) for locale in LOCALES[language]]
    cut = slice(-HELD_OUT, None) if test else slice(None, -HELD_OUT)
    out = []
    for _ in range(count):
        maker = rng.choice(makers)
        lines = [maker.sentence(t) for t in rng.sample(WITH[language][cut], rng.randint(1, 4))]
        lines += [(t, []) for t in rng.sample(WITHOUT[language][cut], rng.randint(0, 3))]
        rng.shuffle(lines)
        glue = rng.choice(["\n", "\n", " ", "\n\n"])
        text, spans = "", []
        for line, found in lines:
            if text:
                text += glue
            spans += [(len(text) + s, len(text) + e, label) for s, e, label in found]
            text += line
        out.append(Doc(text, spans, frozenset(), language, "generated"))
    return out

/** Words used in visitor emails, in every site language. Owner emails stay in English, like the owner console. */
import type { SiteLocaleId } from '../src/i18n/locales.ts';

export const CODE_PURPOSES = ['contact', 'cv', 'architecture', 'caseStudies', 'roleFit', 'liveChat', 'install', 'booking'] as const;
export type CodePurpose = (typeof CODE_PURPOSES)[number];

export interface EmailCopy {
  name: string;
  role: string;
  hello: string;
  codeSubject: string;
  codeTitle: string;
  codeIntro: string;
  codeLabel: string;
  forLabel: string;
  purposes: Record<CodePurpose, string>;
  validLabel: string;
  /** `{n}` is the number of minutes. */
  validFor: string;
  requestedLabel: string;
  neverShare: string;
  notYou: string;
  /** Only on code emails: nobody reads replies to them. */
  noReply: string;
  receiptSubject: string;
  receiptTitle: string;
  receiptIntro: string;
  reference: string;
  subject: string;
  message: string;
  received: string;
  nextTitle: string;
  nextSteps: [string, string];
  replySubject: string;
  replyTitle: string;
  yourMessage: string;
  replyHint: string;
  visit: string;
  why: string;
  /** Signature: where Mohammed is based, and the link labels. */
  city: string;
  website: string;
  certifications: string;
  bookCall: string;
}

const en: EmailCopy = {
  name: 'Mohammed Sufyan',
  role: 'Software Engineer',
  hello: 'Hello',
  codeSubject: 'Your verification code',
  codeTitle: 'Your verification code',
  codeIntro: 'Enter this code on the site to continue.',
  codeLabel: 'Verification code',
  forLabel: 'For',
  purposes: {
    contact: 'Sending your message',
    cv: 'Opening the CV',
    architecture: 'Viewing the site architecture',
    caseStudies: 'Reading the case studies',
    roleFit: 'Checking the fit for your role',
    liveChat: 'Starting a live chat',
    install: 'Installing the app',
    booking: 'Booking a call',
  },
  validLabel: 'Valid for',
  validFor: '{n} minutes',
  requestedLabel: 'Requested',
  neverShare: 'Keep this code to yourself. Nobody from this site will ask you for it.',
  notYou: 'Not you? Ignore this email. Nothing happens without the code.',
  noReply: 'This is an automated email. Please don’t reply.',
  receiptSubject: 'Your message has arrived',
  receiptTitle: 'Your message has arrived',
  receiptIntro: 'Thank you for getting in touch. Here is a copy for your records.',
  reference: 'Reference',
  subject: 'Subject',
  message: 'Message',
  received: 'Received',
  nextTitle: 'What happens next',
  nextSteps: ['Mohammed reads your message.', 'The reply comes to this email address.'],
  replySubject: 'A reply from Mohammed Sufyan',
  replyTitle: 'Mohammed has replied',
  yourMessage: 'Your message',
  replyHint: 'To continue, reply to this email.',
  visit: 'Visit the site',
  why: 'You received this email because this address was used on mohammedsufyan.com.',
  city: 'San Jose, California',
  website: 'Website',
  certifications: 'Certifications',
  bookCall: 'Book a call',
};

const hi: EmailCopy = {
  name: 'मोहम्मद सुफ़ियान',
  role: 'सॉफ़्टवेयर इंजीनियर',
  hello: 'नमस्ते',
  codeSubject: 'आपका सत्यापन कोड',
  codeTitle: 'आपका सत्यापन कोड',
  codeIntro: 'आगे बढ़ने के लिए यह कोड साइट पर डालें।',
  codeLabel: 'सत्यापन कोड',
  forLabel: 'किसलिए',
  purposes: {
    contact: 'आपका संदेश भेजने के लिए',
    cv: 'CV खोलने के लिए',
    architecture: 'साइट का आर्किटेक्चर देखने के लिए',
    caseStudies: 'केस स्टडी पढ़ने के लिए',
    roleFit: 'आपकी भूमिका से मेल जाँचने के लिए',
    liveChat: 'लाइव चैट शुरू करने के लिए',
    install: 'ऐप इंस्टॉल करने के लिए',
    booking: 'कॉल बुक करने के लिए',
  },
  validLabel: 'मान्य अवधि',
  validFor: '{n} मिनट',
  requestedLabel: 'अनुरोध का समय',
  neverShare: 'यह कोड किसी को न बताएँ। इस साइट से कोई भी आपसे यह कोड नहीं माँगेगा।',
  notYou: 'आपने अनुरोध नहीं किया? इस ईमेल को अनदेखा करें। कोड के बिना कुछ नहीं होगा।',
  noReply: 'यह एक स्वचालित ईमेल है। कृपया इसका जवाब न दें।',
  receiptSubject: 'आपका संदेश मिल गया',
  receiptTitle: 'आपका संदेश मिल गया',
  receiptIntro: 'संपर्क करने के लिए धन्यवाद। आपके रिकॉर्ड के लिए इसकी एक प्रति यहाँ है।',
  reference: 'संदर्भ संख्या',
  subject: 'विषय',
  message: 'संदेश',
  received: 'प्राप्त हुआ',
  nextTitle: 'आगे क्या होगा',
  nextSteps: ['मोहम्मद आपका संदेश पढ़ेंगे।', 'जवाब इसी ईमेल पते पर आएगा।'],
  replySubject: 'मोहम्मद सुफ़ियान का जवाब',
  replyTitle: 'मोहम्मद ने जवाब दिया है',
  yourMessage: 'आपका संदेश',
  replyHint: 'बातचीत जारी रखने के लिए इसी ईमेल का जवाब दें।',
  visit: 'साइट पर जाएँ',
  why: 'आपको यह ईमेल इसलिए मिला क्योंकि mohammedsufyan.com पर इस पते का उपयोग हुआ था।',
  city: 'सैन होज़े, कैलिफ़ोर्निया',
  website: 'वेबसाइट',
  certifications: 'प्रमाणपत्र',
  bookCall: 'कॉल बुक करें',
};

const te: EmailCopy = {
  name: 'మహమ్మద్ సుఫియాన్',
  role: 'సాఫ్ట్‌వేర్ ఇంజినీర్',
  hello: 'నమస్కారం',
  codeSubject: 'మీ ధృవీకరణ కోడ్',
  codeTitle: 'మీ ధృవీకరణ కోడ్',
  codeIntro: 'కొనసాగడానికి ఈ కోడ్‌ను సైట్‌లో నమోదు చేయండి.',
  codeLabel: 'ధృవీకరణ కోడ్',
  forLabel: 'దేనికోసం',
  purposes: {
    contact: 'మీ సందేశం పంపడానికి',
    cv: 'CV తెరవడానికి',
    architecture: 'సైట్ ఆర్కిటెక్చర్ చూడటానికి',
    caseStudies: 'కేస్ స్టడీలు చదవడానికి',
    roleFit: 'మీ ఉద్యోగానికి సరిపోతారో చూడటానికి',
    liveChat: 'లైవ్ చాట్ ప్రారంభించడానికి',
    install: 'యాప్ ఇన్‌స్టాల్ చేయడానికి',
    booking: 'కాల్ బుక్ చేయడానికి',
  },
  validLabel: 'చెల్లుబాటు సమయం',
  validFor: '{n} నిమిషాలు',
  requestedLabel: 'కోరిన సమయం',
  neverShare: 'ఈ కోడ్‌ను ఎవరికీ చెప్పకండి. ఈ సైట్ నుండి ఎవరూ దీన్ని అడగరు.',
  notYou: 'మీరు కోరలేదా? ఈ ఇమెయిల్‌ను పట్టించుకోకండి. కోడ్ లేకుండా ఏమీ జరగదు.',
  noReply: 'ఇది ఆటోమేటిక్‌గా పంపిన ఇమెయిల్. దయచేసి దీనికి సమాధానం ఇవ్వకండి.',
  receiptSubject: 'మీ సందేశం అందింది',
  receiptTitle: 'మీ సందేశం అందింది',
  receiptIntro: 'సంప్రదించినందుకు ధన్యవాదాలు. మీ రికార్డు కోసం ఒక కాపీ ఇక్కడ ఉంది.',
  reference: 'రిఫరెన్స్',
  subject: 'విషయం',
  message: 'సందేశం',
  received: 'అందిన సమయం',
  nextTitle: 'తర్వాత ఏమి జరుగుతుంది',
  nextSteps: ['మహమ్మద్ మీ సందేశాన్ని చదువుతారు.', 'సమాధానం ఈ ఇమెయిల్ చిరునామాకే వస్తుంది.'],
  replySubject: 'మహమ్మద్ సుఫియాన్ నుండి సమాధానం',
  replyTitle: 'మహమ్మద్ సమాధానం ఇచ్చారు',
  yourMessage: 'మీ సందేశం',
  replyHint: 'కొనసాగించడానికి ఈ ఇమెయిల్‌కు సమాధానం ఇవ్వండి.',
  visit: 'సైట్‌ను చూడండి',
  why: 'mohammedsufyan.com లో ఈ చిరునామా ఉపయోగించబడినందున మీకు ఈ ఇమెయిల్ వచ్చింది.',
  city: 'శాన్ హోసే, కాలిఫోర్నియా',
  website: 'వెబ్‌సైట్',
  certifications: 'ధృవీకరణలు',
  bookCall: 'కాల్ బుక్ చేయండి',
};

const kn: EmailCopy = {
  name: 'ಮೊಹಮ್ಮದ್ ಸುಫಿಯಾನ್',
  role: 'ಸಾಫ್ಟ್‌ವೇರ್ ಎಂಜಿನಿಯರ್',
  hello: 'ನಮಸ್ಕಾರ',
  codeSubject: 'ನಿಮ್ಮ ಪರಿಶೀಲನಾ ಕೋಡ್',
  codeTitle: 'ನಿಮ್ಮ ಪರಿಶೀಲನಾ ಕೋಡ್',
  codeIntro: 'ಮುಂದುವರಿಯಲು ಈ ಕೋಡ್ ಅನ್ನು ಸೈಟ್‌ನಲ್ಲಿ ನಮೂದಿಸಿ.',
  codeLabel: 'ಪರಿಶೀಲನಾ ಕೋಡ್',
  forLabel: 'ಯಾವುದಕ್ಕಾಗಿ',
  purposes: {
    contact: 'ನಿಮ್ಮ ಸಂದೇಶ ಕಳುಹಿಸಲು',
    cv: 'CV ತೆರೆಯಲು',
    architecture: 'ಸೈಟ್‌ನ ಆರ್ಕಿಟೆಕ್ಚರ್ ನೋಡಲು',
    caseStudies: 'ಕೇಸ್ ಸ್ಟಡಿಗಳನ್ನು ಓದಲು',
    roleFit: 'ನಿಮ್ಮ ಹುದ್ದೆಗೆ ಹೊಂದಿಕೆ ಪರಿಶೀಲಿಸಲು',
    liveChat: 'ಲೈವ್ ಚಾಟ್ ಆರಂಭಿಸಲು',
    install: 'ಆ್ಯಪ್ ಇನ್‌ಸ್ಟಾಲ್ ಮಾಡಲು',
    booking: 'ಕರೆ ಬುಕ್ ಮಾಡಲು',
  },
  validLabel: 'ಮಾನ್ಯ ಅವಧಿ',
  validFor: '{n} ನಿಮಿಷಗಳು',
  requestedLabel: 'ಕೋರಿದ ಸಮಯ',
  neverShare: 'ಈ ಕೋಡ್ ಅನ್ನು ಯಾರಿಗೂ ಹೇಳಬೇಡಿ. ಈ ಸೈಟ್‌ನಿಂದ ಯಾರೂ ಅದನ್ನು ಕೇಳುವುದಿಲ್ಲ.',
  notYou: 'ನೀವು ಕೋರಲಿಲ್ಲವೇ? ಈ ಇಮೇಲ್ ಅನ್ನು ನಿರ್ಲಕ್ಷಿಸಿ. ಕೋಡ್ ಇಲ್ಲದೆ ಏನೂ ಆಗುವುದಿಲ್ಲ.',
  noReply: 'ಇದು ಸ್ವಯಂಚಾಲಿತ ಇಮೇಲ್. ದಯವಿಟ್ಟು ಇದಕ್ಕೆ ಉತ್ತರಿಸಬೇಡಿ.',
  receiptSubject: 'ನಿಮ್ಮ ಸಂದೇಶ ತಲುಪಿದೆ',
  receiptTitle: 'ನಿಮ್ಮ ಸಂದೇಶ ತಲುಪಿದೆ',
  receiptIntro: 'ಸಂಪರ್ಕಿಸಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದಗಳು. ನಿಮ್ಮ ದಾಖಲೆಗಾಗಿ ಒಂದು ಪ್ರತಿ ಇಲ್ಲಿದೆ.',
  reference: 'ಉಲ್ಲೇಖ ಸಂಖ್ಯೆ',
  subject: 'ವಿಷಯ',
  message: 'ಸಂದೇಶ',
  received: 'ತಲುಪಿದ ಸಮಯ',
  nextTitle: 'ಮುಂದೆ ಏನಾಗುತ್ತದೆ',
  nextSteps: ['ಮೊಹಮ್ಮದ್ ನಿಮ್ಮ ಸಂದೇಶವನ್ನು ಓದುತ್ತಾರೆ.', 'ಉತ್ತರ ಇದೇ ಇಮೇಲ್ ವಿಳಾಸಕ್ಕೆ ಬರುತ್ತದೆ.'],
  replySubject: 'ಮೊಹಮ್ಮದ್ ಸುಫಿಯಾನ್ ಅವರಿಂದ ಉತ್ತರ',
  replyTitle: 'ಮೊಹಮ್ಮದ್ ಉತ್ತರಿಸಿದ್ದಾರೆ',
  yourMessage: 'ನಿಮ್ಮ ಸಂದೇಶ',
  replyHint: 'ಮುಂದುವರಿಸಲು ಈ ಇಮೇಲ್‌ಗೆ ಉತ್ತರಿಸಿ.',
  visit: 'ಸೈಟ್‌ಗೆ ಭೇಟಿ ನೀಡಿ',
  why: 'mohammedsufyan.com ನಲ್ಲಿ ಈ ವಿಳಾಸವನ್ನು ಬಳಸಿದ ಕಾರಣ ನಿಮಗೆ ಈ ಇಮೇಲ್ ಬಂದಿದೆ.',
  city: 'ಸ್ಯಾನ್ ಹೋಸೆ, ಕ್ಯಾಲಿಫೋರ್ನಿಯಾ',
  website: 'ವೆಬ್‌ಸೈಟ್',
  certifications: 'ಪ್ರಮಾಣಪತ್ರಗಳು',
  bookCall: 'ಕರೆ ಬುಕ್ ಮಾಡಿ',
};

const ta: EmailCopy = {
  name: 'முகம்மது சுஃபியான்',
  role: 'மென்பொருள் பொறியாளர்',
  hello: 'வணக்கம்',
  codeSubject: 'உங்கள் சரிபார்ப்புக் குறியீடு',
  codeTitle: 'உங்கள் சரிபார்ப்புக் குறியீடு',
  codeIntro: 'தொடர இந்தக் குறியீட்டைத் தளத்தில் உள்ளிடவும்.',
  codeLabel: 'சரிபார்ப்புக் குறியீடு',
  forLabel: 'எதற்காக',
  purposes: {
    contact: 'உங்கள் செய்தியை அனுப்ப',
    cv: 'CV-ஐத் திறக்க',
    architecture: 'தளத்தின் கட்டமைப்பைப் பார்க்க',
    caseStudies: 'கேஸ் ஸ்டடிகளைப் படிக்க',
    roleFit: 'உங்கள் பணிக்குப் பொருத்தமா எனப் பார்க்க',
    liveChat: 'நேரடி அரட்டையைத் தொடங்க',
    install: 'செயலியை நிறுவ',
    booking: 'அழைப்பை முன்பதிவு செய்ய',
  },
  validLabel: 'செல்லுபடியாகும் நேரம்',
  validFor: '{n} நிமிடங்கள்',
  requestedLabel: 'கோரிய நேரம்',
  neverShare: 'இந்தக் குறியீட்டை யாரிடமும் பகிர வேண்டாம். இந்தத் தளத்திலிருந்து யாரும் அதைக் கேட்க மாட்டார்கள்.',
  notYou: 'நீங்கள் கோரவில்லையா? இந்த மின்னஞ்சலைப் புறக்கணிக்கவும். குறியீடு இல்லாமல் எதுவும் நடக்காது.',
  noReply: 'இது தானியங்கி மின்னஞ்சல். இதற்குப் பதிலளிக்க வேண்டாம்.',
  receiptSubject: 'உங்கள் செய்தி வந்து சேர்ந்தது',
  receiptTitle: 'உங்கள் செய்தி வந்து சேர்ந்தது',
  receiptIntro: 'தொடர்பு கொண்டதற்கு நன்றி. உங்கள் பதிவுக்காக ஒரு நகல் இங்கே உள்ளது.',
  reference: 'குறிப்பு எண்',
  subject: 'பொருள்',
  message: 'செய்தி',
  received: 'பெற்ற நேரம்',
  nextTitle: 'அடுத்து என்ன நடக்கும்',
  nextSteps: ['முகம்மது உங்கள் செய்தியைப் படிப்பார்.', 'பதில் இதே மின்னஞ்சல் முகவரிக்கு வரும்.'],
  replySubject: 'முகம்மது சுஃபியானின் பதில்',
  replyTitle: 'முகம்மது பதிலளித்துள்ளார்',
  yourMessage: 'உங்கள் செய்தி',
  replyHint: 'தொடர, இந்த மின்னஞ்சலுக்குப் பதிலளிக்கவும்.',
  visit: 'தளத்தைப் பார்வையிடவும்',
  why: 'mohammedsufyan.com தளத்தில் இந்த முகவரி பயன்படுத்தப்பட்டதால் இந்த மின்னஞ்சல் வந்துள்ளது.',
  city: 'சான் ஹோசே, கலிபோர்னியா',
  website: 'இணையதளம்',
  certifications: 'சான்றிதழ்கள்',
  bookCall: 'அழைப்பை முன்பதிவு செய்',
};

const ur: EmailCopy = {
  name: 'محمد سفیان',
  role: 'سافٹ ویئر انجینئر',
  hello: 'السلام علیکم',
  codeSubject: 'آپ کا تصدیقی کوڈ',
  codeTitle: 'آپ کا تصدیقی کوڈ',
  codeIntro: 'جاری رکھنے کے لیے یہ کوڈ سائٹ پر درج کریں۔',
  codeLabel: 'تصدیقی کوڈ',
  forLabel: 'مقصد',
  purposes: {
    contact: 'آپ کا پیغام بھیجنا',
    cv: 'CV کھولنا',
    architecture: 'سائٹ کا آرکیٹیکچر دیکھنا',
    caseStudies: 'کیس اسٹڈیز پڑھنا',
    roleFit: 'آپ کی ملازمت سے مطابقت دیکھنا',
    liveChat: 'لائیو چیٹ شروع کرنا',
    install: 'ایپ انسٹال کرنا',
    booking: 'کال بک کرنا',
  },
  validLabel: 'کارآمد مدت',
  validFor: '{n} منٹ',
  requestedLabel: 'درخواست کا وقت',
  neverShare: 'یہ کوڈ کسی کو نہ بتائیں۔ اس سائٹ سے کوئی آپ سے یہ کوڈ نہیں مانگے گا۔',
  notYou: 'یہ درخواست آپ نے نہیں کی؟ اس ای میل کو نظر انداز کریں۔ کوڈ کے بغیر کچھ نہیں ہوگا۔',
  noReply: 'یہ ایک خودکار ای میل ہے۔ براہ کرم اس کا جواب نہ دیں۔',
  receiptSubject: 'آپ کا پیغام مل گیا',
  receiptTitle: 'آپ کا پیغام مل گیا',
  receiptIntro: 'رابطہ کرنے کا شکریہ۔ آپ کے ریکارڈ کے لیے ایک نقل یہاں ہے۔',
  reference: 'حوالہ نمبر',
  subject: 'موضوع',
  message: 'پیغام',
  received: 'موصول ہونے کا وقت',
  nextTitle: 'آگے کیا ہوگا',
  nextSteps: ['محمد آپ کا پیغام پڑھیں گے۔', 'جواب اسی ای میل پتے پر آئے گا۔'],
  replySubject: 'محمد سفیان کا جواب',
  replyTitle: 'محمد نے جواب دیا ہے',
  yourMessage: 'آپ کا پیغام',
  replyHint: 'بات جاری رکھنے کے لیے اسی ای میل کا جواب دیں۔',
  visit: 'سائٹ دیکھیں',
  why: 'آپ کو یہ ای میل اس لیے ملی کہ mohammedsufyan.com پر یہ پتہ استعمال ہوا تھا۔',
  city: 'سان ہوزے، کیلیفورنیا',
  website: 'ویب سائٹ',
  certifications: 'اسناد',
  bookCall: 'کال بک کریں',
};

const ar: EmailCopy = {
  name: 'محمد سفيان',
  role: 'مهندس برمجيات',
  hello: 'مرحبًا',
  codeSubject: 'رمز التحقق الخاص بك',
  codeTitle: 'رمز التحقق الخاص بك',
  codeIntro: 'أدخل هذا الرمز في الموقع للمتابعة.',
  codeLabel: 'رمز التحقق',
  forLabel: 'الغرض',
  purposes: {
    contact: 'إرسال رسالتك',
    cv: 'فتح السيرة الذاتية',
    architecture: 'عرض بنية الموقع',
    caseStudies: 'قراءة دراسات الحالة',
    roleFit: 'التحقق من ملاءمة وظيفتك',
    liveChat: 'بدء محادثة مباشرة',
    install: 'تثبيت التطبيق',
    booking: 'حجز مكالمة',
  },
  validLabel: 'مدة الصلاحية',
  validFor: '{n} دقائق',
  requestedLabel: 'وقت الطلب',
  neverShare: 'لا تشارك هذا الرمز مع أحد. لن يطلبه منك أي شخص من هذا الموقع.',
  notYou: 'لم تطلب ذلك؟ تجاهل هذه الرسالة. لن يحدث شيء بدون الرمز.',
  noReply: 'هذه رسالة آلية. يُرجى عدم الرد عليها.',
  receiptSubject: 'وصلت رسالتك',
  receiptTitle: 'وصلت رسالتك',
  receiptIntro: 'شكرًا لتواصلك. إليك نسخة للاحتفاظ بها.',
  reference: 'الرقم المرجعي',
  subject: 'الموضوع',
  message: 'الرسالة',
  received: 'وقت الاستلام',
  nextTitle: 'ماذا يحدث بعد ذلك',
  nextSteps: ['يقرأ محمد رسالتك.', 'يصلك الرد على عنوان البريد هذا.'],
  replySubject: 'رد من محمد سفيان',
  replyTitle: 'ردّ محمد على رسالتك',
  yourMessage: 'رسالتك',
  replyHint: 'للمتابعة، قم بالرد على هذه الرسالة.',
  visit: 'زيارة الموقع',
  why: 'وصلتك هذه الرسالة لأن هذا العنوان استُخدم في mohammedsufyan.com.',
  city: 'سان خوسيه، كاليفورنيا',
  website: 'الموقع',
  certifications: 'الشهادات',
  bookCall: 'حجز مكالمة',
};

export const EMAIL_COPY: Record<SiteLocaleId, EmailCopy> = {
  'en-US': en, 'en-GB': en, 'hi-IN': hi, 'te-IN': te, 'kn-IN': kn, 'ta-IN': ta, 'ur-IN': ur, 'ar-SA': ar,
};

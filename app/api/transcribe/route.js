export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Primary + fallback speech-to-text models
const MODELS = ["gpt-4o-mini-transcribe", "gpt-4o-transcribe"];

// Context hint: improves recognition of Indian languages, company names and market terms
const HINT =
  "An Indian investor asking a stock market question about NSE/BSE listed companies. " +
  "They may speak English, Hindi, Gujarati, Marathi, Tamil, Telugu, Bengali, Kannada, Malayalam, Punjabi or a mix (Hinglish). " +
  "Common words: Nifty, Sensex, Bank Nifty, share price, dividend, bonus, split, results, quarterly, board meeting, market cap, P/E, " +
  "Reliance, TCS, Infosys, HDFC Bank, ICICI Bank, SBI, ITC, Larsen & Toubro, Bharti Airtel, Tata Motors, Adani, Wipro, Bajaj Finance.";

// Hints written in each language's own script: keeps output in that script and helps with company names
const HINTS = {
  en: "Stock market question about NSE/BSE companies: Nifty, Sensex, share price, dividend, results, Reliance, TCS, Infosys, HDFC Bank, ITC.",
  hi: "शेयर बाजार का सवाल: निफ्टी, सेंसेक्स, शेयर का भाव, डिविडेंड, रिजल्ट, रिलायंस, टीसीएस, इंफोसिस, एचडीएफसी बैंक, आईटीसी।",
  gu: "શેરબજારનો પ્રશ્ન: નિફ્ટી, સેન્સેક્સ, શેરનો ભાવ, ડિવિડન્ડ, પરિણામ, રિલાયન્સ, ટીસીએસ, ઇન્ફોસિસ, એચડીએફસી બેંક, આઈટીસી.",
  mr: "शेअर बाजाराचा प्रश्न: निफ्टी, सेन्सेक्स, शेअरचा भाव, लाभांश, निकाल, रिलायन्स, टीसीएस, इन्फोसिस, एचडीएफसी बँक, आयटीसी.",
  ta: "பங்குச் சந்தை கேள்வி: நிஃப்டி, சென்செக்ஸ், பங்கு விலை, டிவிடெண்ட், முடிவுகள், ரிலையன்ஸ், டிசிஎஸ், இன்ஃபோசிஸ், எச்டிஎஃப்சி வங்கி.",
  te: "స్టాక్ మార్కెట్ ప్రశ్న: నిఫ్టీ, సెన్సెక్స్, షేర్ ధర, డివిడెండ్, ఫలితాలు, రిలయన్స్, టీసీఎస్, ఇన్ఫోసిస్, హెచ్‌డీఎఫ్‌సీ బ్యాంక్.",
  bn: "শেয়ার বাজারের প্রশ্ন: নিফটি, সেনসেক্স, শেয়ারের দাম, ডিভিডেন্ড, ফলাফল, রিলায়েন্স, টিসিএস, ইনফোসিস, এইচডিএফসি ব্যাংক।",
  kn: "ಷೇರು ಮಾರುಕಟ್ಟೆ ಪ್ರಶ್ನೆ: ನಿಫ್ಟಿ, ಸೆನ್ಸೆಕ್ಸ್, ಷೇರು ಬೆಲೆ, ಡಿವಿಡೆಂಡ್, ಫಲಿತಾಂಶ, ರಿಲಯನ್ಸ್, ಟಿಸಿಎಸ್, ಇನ್ಫೋಸಿಸ್, ಎಚ್‌ಡಿಎಫ್‌ಸಿ ಬ್ಯಾಂಕ್.",
  ml: "ഓഹരി വിപണി ചോദ്യം: നിഫ്റ്റി, സെൻസെക്സ്, ഓഹരി വില, ഡിവിഡന്റ്, ഫലങ്ങൾ, റിലയൻസ്, ടിസിഎസ്, ഇൻഫോസിസ്, എച്ച്ഡിഎഫ്സി ബാങ്ക്.",
  pa: "ਸ਼ੇਅਰ ਬਾਜ਼ਾਰ ਸਵਾਲ: ਨਿਫਟੀ, ਸੈਂਸੈਕਸ, ਸ਼ੇਅਰ ਦੀ ਕੀਮਤ, ਡਿਵੀਡੈਂਡ, ਨਤੀਜੇ, ਰਿਲਾਇੰਸ, ਟੀਸੀਐਸ, ਇੰਫੋਸਿਸ, ਐਚਡੀਐਫਸੀ ਬੈਂਕ।",
};

// Unicode blocks for each script; used to check the model wrote in the expected language
const SCRIPT = {
  hi: /[\u0900-\u097F]/g, mr: /[\u0900-\u097F]/g, gu: /[\u0A80-\u0AFF]/g, ta: /[\u0B80-\u0BFF]/g,
  te: /[\u0C00-\u0C7F]/g, bn: /[\u0980-\u09FF]/g, kn: /[\u0C80-\u0CFF]/g, ml: /[\u0D00-\u0D7F]/g, pa: /[\u0A00-\u0A7F]/g,
};
const INDIC = /[\u0900-\u0D7F]/;
function looksRight(text, language) {
  // Picked an Indian language: some words in its script (English company names mixed in are fine),
  // or a very short plain-English phrase such as "TCS share price"
  if (SCRIPT[language]) return (text.match(SCRIPT[language]) || []).length >= 2 || (/^[\x00-\x7F]+$/.test(text) && text.length <= 30);
  if (language === "en") return !INDIC.test(text) && !/[\u00C0-\u024F]/.test(text);
  // Auto: accept plain English/Hinglish or any Indian script; reject other languages (e.g. accented Latin)
  return INDIC.test(text) || !/[\u00C0-\u024F]/.test(text);
}

const MAX_BYTES = 4 * 1024 * 1024; // ~4 MB ≈ several minutes of compressed speech

export async function POST(req) {
  const key = process.env.OPEN_AI_KEY || process.env.OPENAI_API_KEY;
  if (!key) return Response.json({ error: "Voice is not configured: OPEN_AI_KEY is missing." }, { status: 500 });

  let form;
  try { form = await req.formData(); } catch { return Response.json({ error: "No audio received" }, { status: 400 }); }
  const audio = form.get("audio");
  if (!audio || typeof audio === "string" || !audio.size) return Response.json({ error: "No audio received" }, { status: 400 });
  if (audio.size > MAX_BYTES) return Response.json({ error: "Recording too long. Please keep it under a minute." }, { status: 413 });
  const language = (form.get("language") || "").toString().slice(0, 5); // optional ISO code, empty = auto-detect
  const forced = (form.get("model") || "").toString();
  const models = MODELS.includes(forced) ? [forced] : MODELS;

  const type = audio.type || "audio/webm";
  const ext = type.includes("mp4") || type.includes("m4a") || type.includes("aac") ? "mp4"
    : type.includes("ogg") ? "ogg" : type.includes("wav") ? "wav" : type.includes("mpeg") ? "mp3" : "webm";
  const bytes = await audio.arrayBuffer();

  let lastErr = "";
  let lastText = "";
  for (const model of models) {
    try {
      const fd = new FormData();
      fd.append("file", new Blob([bytes], { type }), `speech.${ext}`);
      fd.append("model", model);
      fd.append("prompt", HINTS[language] || HINT);
      fd.append("response_format", "json");
      fd.append("temperature", "0");
      if (language) fd.append("language", language);
      const r = await fetch("https://api.openai.com/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}` },
        body: fd,
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { lastErr = j?.error?.message || `${model}: ${r.status}`; continue; }
      const text = (j.text || "").trim();
      // Guard against the model echoing the hint on silent audio
      if (!text || text.startsWith("An Indian investor") || Object.values(HINTS).includes(text)) return Response.json({ text: "", empty: true, model });
      // Wrong script / wrong language? try the larger model before giving up
      if (!looksRight(text, language) && model !== models[models.length - 1]) { lastText = text; continue; }
      return Response.json({ text, model });
    } catch (e) {
      lastErr = e.message;
    }
  }
  if (lastText) return Response.json({ text: lastText, model: models[0] });
  return Response.json({ error: `Couldn't transcribe: ${lastErr}` }, { status: 502 });
}

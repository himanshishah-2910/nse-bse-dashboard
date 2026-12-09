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

  const type = audio.type || "audio/webm";
  const ext = type.includes("mp4") || type.includes("m4a") || type.includes("aac") ? "mp4"
    : type.includes("ogg") ? "ogg" : type.includes("wav") ? "wav" : type.includes("mpeg") ? "mp3" : "webm";
  const bytes = await audio.arrayBuffer();

  let lastErr = "";
  for (const model of MODELS) {
    try {
      const fd = new FormData();
      fd.append("file", new Blob([bytes], { type }), `speech.${ext}`);
      fd.append("model", model);
      fd.append("prompt", HINT);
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
      if (!text || text.startsWith("An Indian investor")) return Response.json({ text: "", empty: true, model });
      return Response.json({ text, model });
    } catch (e) {
      lastErr = e.message;
    }
  }
  return Response.json({ error: `Couldn't transcribe: ${lastErr}` }, { status: 502 });
}

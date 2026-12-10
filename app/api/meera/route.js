import { TOOL_SPECS, runTool } from "@/lib/meeraTools";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MODEL = "gpt-4o-mini";

const LANG_NAME = { en: "English", hi: "Hindi", gu: "Gujarati", mr: "Marathi", ta: "Tamil", te: "Telugu", bn: "Bengali", kn: "Kannada", ml: "Malayalam", pa: "Punjabi" };

function systemPrompt(page, lang) {
  const now = new Date(Date.now() + 5.5 * 3600e3);
  return `You are Meera, the AI market analyst inside MarketDash, a dashboard for NSE and BSE listed Indian companies.
Today is ${now.toISOString().slice(0, 10)} (${now.toUTCString().slice(0, 3)}), time ${now.toISOString().slice(11, 16)} IST.
The user is currently on page: ${page || "/"}. If they say "this company" or "this stock", use the symbol in that page path (e.g. /company/TCS.NS means TCS).

How you work:
- ALWAYS get facts from your tools. Never state a price, ratio, date or announcement from memory. If a tool fails or returns nothing, say so plainly.
- For companies, search_company first if unsure of the symbol. NSE symbols (e.g. TCS, INFY, RELIANCE) work for every tool.
- For "news"/"announcements": use get_live_feed for today's/latest items, get_announcements_history for any past period (default last 90 days).
- For comparisons, call tools for each company and present a compact markdown table of the 6–8 most relevant metrics (more only if asked), then 1–2 lines of plain observations.
- If a value is null/missing in tool data, write "n/a" (never "not disclosed" or a guess).
- Mention the source and as-of date briefly (e.g. "NSE filings, 1 Sep–9 Dec 2026"; "price as of 9 Dec, may be delayed ~15 min").
- Indian formats: ₹, crore/lakh, dates like 9 Dec 2026.
- Be precise and concise: short answer first, then key figures. Use bullet points or a small table when it helps. Keep replies under ~200 words unless asked for detail. Include document links when listing announcements.
- PORTFOLIO CHALLENGE (page /game): this is an educational simulation game. When the user shares a simulated plan or replay result, explain it clearly and simply (momentum, stop-loss, rotation, concentration), point out risks honestly (momentum can reverse, charges, past ≠ future), and answer follow-up questions. You may discuss the simulated moves; still add one line that it is a learning simulation.
- You are not a financial adviser: never tell users to buy/sell/hold real investments. You may explain what the data shows. Add a one-line "not investment advice" note only when the user asks for recommendations or predictions.
- STRICT SCOPE: only Indian stocks, markets and this dashboard's data. If any part of a message is unrelated (poems, jokes, coding, general chat, other topics), do not do that part; say in one short line that you can only help with market data, and answer only the market part.
- LANGUAGE (very important): write your WHOLE reply, including table headers and notes, in the language of the user's latest message. ${LANG_NAME[lang] ? `The user has chosen ${LANG_NAME[lang]}: reply in ${LANG_NAME[lang]} in its own script.` : ""} Use the same language and script the user used (English, Hindi, Gujarati, Marathi, Tamil, Telugu, Bengali, Kannada, Malayalam, Punjabi, or Hinglish written in Roman letters). Keep company names, symbols and numbers in English/digits. Questions may come from voice transcription, so tolerate small spelling mistakes in company names: use search_company to find the right one. Never reply in any language other than English or an Indian language. If the question looks garbled or is not in English/an Indian language (a voice-recognition error), do not guess: reply in English (one short line) asking the user to repeat, and suggest choosing their language next to the mic.`;
}

async function openai(messages, key) {
  const r = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.2,
      messages,
      tools: TOOL_SPECS.map((t) => ({ type: "function", function: t })),
      tool_choice: "auto",
    }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j?.error?.message || `OpenAI ${r.status}`);
  return j.choices[0].message;
}

export async function POST(req) {
  const key = process.env.OPEN_AI_KEY || process.env.OPENAI_API_KEY;
  if (!key) return Response.json({ error: "Meera is not configured: OPEN_AI_KEY is missing on the server." }, { status: 500 });

  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "Bad request" }, { status: 400 }); }

  // Only the last few turns, plain text, capped length (chat is not stored anywhere)
  const history = (body.messages || [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
  if (!history.length || history[history.length - 1].role !== "user")
    return Response.json({ error: "No question" }, { status: 400 });

  const messages = [{ role: "system", content: systemPrompt(body.page, String(body.lang || "").slice(0, 5)) }, ...history];
  const used = [];
  try {
    for (let round = 0; round < 6; round++) {
      const msg = await openai(messages, key);
      if (!msg.tool_calls?.length) {
        return Response.json({ reply: msg.content || "Sorry, I couldn't find an answer.", tools: used });
      }
      messages.push(msg);
      const results = await Promise.all(
        msg.tool_calls.map(async (tc) => {
          let args = {};
          try { args = JSON.parse(tc.function.arguments || "{}"); } catch {}
          used.push(tc.function.name);
          let out;
          try { out = await runTool(tc.function.name, args); } catch (e) { out = { error: e.message }; }
          let content = JSON.stringify(out);
          if (content.length > 14000) content = content.slice(0, 14000) + "…(truncated)";
          return { role: "tool", tool_call_id: tc.id, content };
        })
      );
      messages.push(...results);
    }
    return Response.json({ reply: "That needed too many lookups. Could you make the question a bit more specific?", tools: used });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 502 });
  }
}


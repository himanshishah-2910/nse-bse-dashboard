// TEMP: live test of voice pipeline with synthetic samples (to be removed)
import samples from "./samples.json";
import { POST as transcribe } from "../transcribe/route";
import { POST as meera } from "../meera/route";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(req) {
  const p = new URL(req.url).searchParams;
  const lang = p.get("lang") || "hi";
  const fd = new FormData();
  if (p.get("model")) fd.append("model", p.get("model"));
  if (p.get("language")) fd.append("language", p.get("language"));
  fd.append("audio", new Blob([Buffer.from(samples[lang], "base64")], { type: "audio/webm;codecs=opus" }), "speech");
  const t = await (await transcribe(new Request("http://x/api/transcribe", { method: "POST", body: fd }))).json();
  let answer = null;
  if (p.get("ask") && t.text) {
    answer = await (await meera(new Request("http://x/api/meera", { method: "POST", body: JSON.stringify({ page: "/", lang: p.get("language") || "", messages: [{ role: "user", content: t.text }] }) }))).json();
  }
  return Response.json({ lang, transcription: t, answer });
}

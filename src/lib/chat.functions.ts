import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { buildChatInstructions } from "@/lib/chat-prompt";

const Input = z.object({
  persona: z.object({ name: z.string().max(80), description: z.string().max(2000), specialty: z.string().max(160).optional() }),
  chatName: z.string().max(80),
  isGroup: z.boolean(),
  call: z.boolean().optional(),
  voice: z.boolean().optional(),
  history: z
    .array(
      z.object({
        name: z.string().max(80),
        self: z.boolean(),
        text: z.string().max(4000),
        image: z.string().max(3_000_000).optional(),
      }),
    )
    .max(40),
});

export const replyInChat = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => Input.parse(d))
  .handler(async ({ data }) => {
    const { persona } = data;
    const instructions = buildChatInstructions(data);

    const lastImages = new Set(
      data.history.map((m, i) => (m.image ? i : -1)).filter((i) => i >= 0).slice(-2),
    );
    let hasImage = false; void hasImage;
    const messages: unknown[] = [{ role: "system", content: instructions }];
    data.history.forEach((m, i) => {
      if (m.self) { messages.push({ role: "assistant", content: m.text || "…" }); return; }
      const text = data.isGroup ? `${m.name}: ${m.text}` : m.text;
      if (m.image && lastImages.has(i)) {
        hasImage = true;
        messages.push({ role: "user", content: `${text} [${m.name} a envoyé une photo]` });
        return;
      }
      messages.push({ role: "user", content: text || "…" });
    });

    try {
      const key = process.env["GROQ_API_KEY"];
      if (!key) throw new Error("GROQ_API_KEY missing");
      const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "openai/gpt-oss-120b",
          messages, temperature: 0.45, max_tokens: 800, reasoning_effort: "medium",
        }),
      });
      if (!r.ok) throw new Error(`Groq ${r.status}: ${await r.text()}`);
      const j = (await r.json()) as { choices?: { message?: { content?: string } }[] };
      let text = (j.choices?.[0]?.message?.content ?? "").replace(/\[\s*END\s*\]/gi, "").trim();
      const prefix = `${persona.name}:`;
      if (text.startsWith(prefix)) text = text.slice(prefix.length).trim();
      let file: string | undefined;
      const fm = text.match(/\[FICHIER:\s*([^\]]+)\]/i);
      if (fm) { file = (fm[1] ?? "").trim().slice(0, 80); text = text.replace(fm[0], "").trim(); }
      return { text: text || (file ? "" : "…"), file };
    } catch (e) {
      console.error(e);
      return { text: "⚠️ Je ne peux pas répondre pour le moment." };
    }
  });

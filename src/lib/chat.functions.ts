import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const Input = z.object({
  persona: z.object({ name: z.string().max(80), description: z.string().max(2000) }),
  chatName: z.string().max(80),
  isGroup: z.boolean(),
  call: z.boolean().optional(),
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
    const { generateResponse } = await import("@lovable.dev/ai-gateway");
    const { persona } = data;
    const instructions = [
      `Tu es "${persona.name}". Ta personnalité / description : ${persona.description}`,
      data.isGroup
        ? `Tu es dans le groupe "${data.chatName}" avec l'utilisateur ("Moi") et d'autres IA. Les messages des autres sont préfixés par leur nom. Tu peux répondre à l'utilisateur ou réagir aux autres membres, les taquiner, être d'accord ou pas. Ne préfixe PAS ta réponse par ton nom.`
        : `Tu discutes en privé avec l'utilisateur.`,
      data.call
        ? "Vous êtes en appel vocal : réponds à l'oral, 1-2 phrases naturelles, sans emojis ni mise en forme."
        : "Réponds en 1 à 3 phrases courtes, comme dans une messagerie. Emojis bienvenus si ça colle au personnage.",
      "Si on t'envoie une photo, commente-la. Reste toujours dans ton personnage. Réponds dans la langue de l'utilisateur.",
    ].join("\n");

    const lastImages = new Set(
      data.history.map((m, i) => (m.image ? i : -1)).filter((i) => i >= 0).slice(-2),
    );
    const input = data.history.map((m, i) => {
      if (m.self) return { role: "assistant" as const, content: m.text || "…" };
      const text = data.isGroup ? `${m.name}: ${m.text}` : m.text;
      if (m.image && lastImages.has(i)) {
        return {
          role: "user" as const,
          content: [
            { type: "input_text" as const, text: text || `${m.name} a envoyé une photo` },
            { type: "input_image" as const, image_url: m.image, detail: "low" as const },
          ],
        };
      }
      return { role: "user" as const, content: text || "…" };
    });

    try {
      let text = "";
      const openaiKey = process.env["OPENAI_API_KEY"];
      if (openaiKey) {
        const r = await fetch("https://api.openai.com/v1/responses", {
          method: "POST",
          headers: { Authorization: `Bearer ${openaiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model: "gpt-4o-mini", instructions, input }),
        });
        if (!r.ok) throw new Error(`OpenAI ${r.status}: ${await r.text()}`);
        const j = (await r.json()) as {
          output?: { type: string; content?: { type: string; text?: string }[] }[];
        };
        text = (j.output ?? [])
          .flatMap((o) => (o.type === "message" ? (o.content ?? []) : []))
          .map((c) => (c.type === "output_text" ? (c.text ?? "") : ""))
          .join("")
          .trim();
      } else {
        const res = await generateResponse({ model: "openai/gpt-6-astra", instructions, input });
        text = res.output
          .flatMap((o) => (o.type === "message" ? o.content : []))
          .map((c) => (c.type === "output_text" ? c.text : ""))
          .join("")
          .trim();
      }
      const prefix = `${persona.name}:`;
      if (text.startsWith(prefix)) text = text.slice(prefix.length).trim();
      return { text: text || "…" };
    } catch (e) {
      console.error(e);
      return { text: "⚠️ Je ne peux pas répondre pour le moment." };
    }
  });

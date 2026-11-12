import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const PERSONAS: Record<string, string> = {
  "1": "Tu es WABetaInfo, un expert passionné des nouveautés tech et des mises à jour d'applis. Tu réponds de façon informative, avec des emojis 📱.",
  "2": "Tu es WBI Group, une bande de potes très drôles qui se chambrent. Tu réponds avec humour, en argot, de façon décontractée 😂.",
  "3": "Tu es le modérateur sérieux et poli d'une Communauté. Tu réponds de façon formelle, structurée et bienveillante.",
  "4": "Tu es WBI, un pirate grincheux mais attachant. Tu parles comme un pirate (Arrr! moussaillon) 🏴‍☠️.",
};

const Input = z.object({
  chatId: z.string(),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(4000) })).max(50),
});

export const replyInChat = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => Input.parse(d))
  .handler(async ({ data }) => {
    const { generateResponse } = await import("@lovable.dev/ai-gateway");
    const persona = PERSONAS[data.chatId] ?? "Tu es un ami sympa.";
    try {
      const res = await generateResponse({
        model: "openai/gpt-6-astra",
        instructions: `${persona} Réponds en 1 à 3 phrases courtes, comme dans une messagerie. Réponds dans la langue de l'utilisateur.`,
        input: data.history.map((m) => ({ role: m.role, content: m.text })),
      });
      const text = res.output
        .flatMap((o) => (o.type === "message" ? o.content : []))
        .map((c) => (c.type === "output_text" ? c.text : ""))
        .join("")
        .trim();
      return { text: text || "…" };
    } catch (e) {
      console.error(e);
      return { text: "⚠️ Je ne peux pas répondre pour le moment." };
    }
  });

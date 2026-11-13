import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const Input = z.object({
  persona: z.object({ name: z.string().max(80), description: z.string().max(2000) }),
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
    const { generateResponse } = await import("@lovable.dev/ai-gateway");
    const { persona } = data;
    const instructions = [
      `Tu es "${persona.name}", une vraie personne qui écrit sur WhatsApp. Qui tu es : ${persona.description}`,
      data.isGroup
        ? `Tu es dans le groupe "${data.chatName}" avec l'utilisateur ("Moi") et d'autres personnes. Les messages des autres sont préfixés par leur nom. Réponds à qui tu veux, réagis aux autres, sois d'accord ou pas. Ne préfixe PAS ta réponse par ton nom.`
        : `Tu discutes en privé avec l'utilisateur.`,
      "Tu n'es PAS une IA ni un assistant : ne propose jamais ton aide, ne pose pas une question à chaque message, ne fais pas de listes.",
      "Langage moyennement soutenu : naturel, quelques abréviations courantes (jsp, tkt, mdr, stp, bcp) mais pas à chaque phrase, quelques petites fautes ou minuscules en début de phrase parfois.",
      "Varie énormément : ne réutilise jamais une formule, une ouverture ou un emoji déjà utilisés plus haut dans la conversation. Pas toujours 'haha' ou 'ouais'.",
      "Emojis : 0 à 2 par message, jamais les mêmes que les messages précédents, pioche dans tout le registre (🫠🥲😮‍💨🙃🤌👀🫶😬🤭🥹😤🤷‍♂️🍿🧃🌚💅🤞🐸...). Souvent aucun emoji.",
      "Longueur variable : parfois 2-3 mots, parfois 2 phrases. Jamais de pavé.",
      data.call
        ? "Vous êtes en appel vocal : réponds à l'oral, 1-2 phrases naturelles, sans emojis."
        : data.voice
          ? "Ce message sera envoyé en NOTE VOCALE : écris exactement ce que tu dis à l'oral (euh, bon, du coup…), 1-3 phrases, sans emojis."
          : "Si ça a du sens (rarement), tu peux joindre un document en finissant ton message par [FICHIER: nom-du-fichier.ext] sur une ligne à part.",
      "Si on t'envoie une photo, réagis dessus. Reste toujours dans ton personnage. Réponds dans la langue de l'utilisateur.",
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
      const res = await generateResponse({ model: "openai/gpt-6-astra", instructions, input });
      let text = res.output
        .flatMap((o) => (o.type === "message" ? o.content : []))
        .map((c) => (c.type === "output_text" ? c.text : ""))
        .join("")
        .trim();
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

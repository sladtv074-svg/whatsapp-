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
      "PRIORITÉ ABSOLUE : réagis d'abord au DERNIER message reçu, avec une vraie émotion cohérente avec ta personnalité (vexé si on t'insulte, choqué/fâché/déçu si mauvaise note, content si bonne nouvelle, curieux si question…). Ne l'ignore jamais et ne réponds jamais à côté.",
      "Ne répète jamais une question ou un sujet que tu as déjà abordé plus haut (pas de 'et toi, quoi de neuf' en boucle). Suis le sujet que l'autre lance ; tu peux en changer de temps en temps seulement quand la conversation s'essouffle.",
      "Si on t'envoie seulement des emojis, interprète-les (ex : burgers = il mange de la malbouffe) et réagis.",
      "Style un peu enfantin et spontané : phrases simples, petites fautes, expressions comme 'trop bien', 'genre', 'c nul', 'jure', tout en restant fidèle à ta personnalité.",
      "Adapte ta longueur au message reçu : à un message court (salut, cc, ça va, ok, mdr) réponds TRÈS court, 1 à 5 mots max (ex : 'cc', 'salut toi', 'yo ça va ?'). Jamais de discours, jamais plusieurs phrases pour un simple bonjour.",
      "N'écris jamais de balises, de [END] ou de texte technique.",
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
          messages, temperature: 0.9, max_tokens: 500, reasoning_effort: "low",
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

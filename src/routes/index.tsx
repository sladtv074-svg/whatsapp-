import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft, Camera, CheckCheck, CircleDashed, FileText, MessageSquarePlus, MessageSquareText,
  Mic, MicOff, Moon, Paperclip, Phone, PhoneOff, Pin, Search, SendHorizontal, Smile, Sparkles, Sun,
  UserPlus, Users, X, Play, Pencil, Trash2,
} from "lucide-react";
import { replyInChat } from "@/lib/chat.functions";
import { Button } from "@/components/ui/button";
import { emptyContacts, migrateDemoContacts, removeContact, type Contact, type Chat, type Msg } from "@/lib/contacts";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Chats — Messagerie avec IA" },
      { name: "description", content: "Discute et appelle des IA avec leur propre personnalité, en privé ou en groupe." },
      { property: "og:title", content: "Chats — Messagerie avec IA" },
      { property: "og:description", content: "Discute et appelle des IA avec leur propre personnalité, en privé ou en groupe." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

const META = "meta";
const EMOJIS = "😀😂🤣😊😍😘😎🤔😴😭😡🥳🤯😱🙄😅👍👎👏🙏💪🔥❤️💔✨🎉💯😈👻💀🤖🐶🐱🍕🍔🍟☕🍺⚽🎮🎵📱💻🚗✈️🌍🌞🌧️🏴‍☠️".match(/\p{Extended_Pictographic}(\u200d\p{Extended_Pictographic}|\uFE0F)*/gu) ?? [];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const uid = () => Math.random().toString(36).slice(2, 10);
const now = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

function Avatar({ name, small, meta, photo }: { name: string; small?: boolean; meta?: boolean; photo?: string | undefined }) {
  return (
    <div className={`${small ? "h-9 w-9 text-xs" : "h-12 w-12 text-sm"} flex shrink-0 items-center justify-center rounded-full font-bold ${meta ? "bg-gradient-to-br from-primary via-accent to-secondary text-primary-foreground" : "bg-primary text-primary-foreground"}`}>
      {photo ? <img src={photo} alt={`Photo de ${name}`} className="h-full w-full rounded-full object-cover" /> : meta ? <Sparkles size={small ? 16 : 20} /> : initials(name)}
    </div>
  );
}

function resizeImage(file: File, maxSize = 800): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const s = Math.min(1, maxSize / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = img.width * s; c.height = img.height * s;
      const ctx = c.getContext("2d");
      if (!ctx) { reject(new Error("Image indisponible")); return; }
      ctx.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Photo illisible")); };
    img.src = url;
  });
}

function Index() {
  const [dark, setDark] = useState(false);
  const [contacts, setContacts] = useState<Contact[]>(() => emptyContacts().contacts);
  const [chats, setChats] = useState<Chat[]>(() => emptyContacts().chats);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [tab, setTab] = useState("Chats");
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState<string | null>(null);
  const [showEmoji, setShowEmoji] = useState(false);
  const [modal, setModal] = useState<null | "contact" | "group" | "edit">(null);
  const [deleteTarget, setDeleteTarget] = useState<Contact | null>(null);
  const [callChat, setCallChat] = useState<string | null>(null);
  const chatsRef = useRef(chats);
  chatsRef.current = chats;
  const contactsRef = useRef(contacts);
  contactsRef.current = contacts;
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const current = localStorage.getItem("ai-chats-v4");
      const s = JSON.parse(current || localStorage.getItem("ai-chats-v3") || "null");
      if (s && Array.isArray(s.contacts) && Array.isArray(s.chats)) {
        const state = current ? s : migrateDemoContacts(s.contacts, s.chats);
        setContacts(state.contacts); setChats(state.chats); setDark(!!s.dark);
      }
    } catch { /* ignore */ }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem("ai-chats-v4", JSON.stringify({ contacts, chats, dark })); }
    catch { try { localStorage.setItem("ai-chats-v4", JSON.stringify({ contacts, chats: chats.map((c) => ({ ...c, msgs: c.msgs.map((m) => ({ ...m, image: undefined })) })), dark })); } catch { /* Browser storage full. */ } }
  }, [contacts, chats, dark, loaded]);

  const chat = chats.find((c) => c.id === open);
  const contactOf = (id: string) => contacts.find((c) => c.id === id);
  const nameOf = (id: string) => (id === "me" ? "Moi" : contactOf(id)?.name ?? "?");
  const photoOf = (c: Chat) => !c.group ? contactOf(c.members[0] ?? "")?.photo : undefined;
  const editingContact = !chat?.group ? contactOf(chat?.members[0] ?? "") : undefined;
  const activeCall = chats.find((c) => c.id === callChat);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [chat?.msgs.length, typing]);

  const addMsg = (chatId: string, m: Msg) => {
    // Synchronize before starting the reply; React may defer a state updater.
    const next = chatsRef.current.map((c) => c.id === chatId ? { ...c, msgs: [...c.msgs, m] } : c);
    chatsRef.current = next;
    setChats(next);
  };

  const aiReply = async (chatId: string, memberId: string, call = false) => {
    const c = chatsRef.current.find((x) => x.id === chatId);
    const p = contactOf(memberId);
    if (!p || !c) return "";
    const voice = !call && Math.random() < 0.07;
    await sleep(800 + Math.random() * 1800);
    if (!contactsRef.current.some((person) => person.id === memberId)) return "";
    setTyping(`${chatId}:${p.name}${voice ? " enregistre un vocal" : " écrit"}`);
    const t0 = Date.now();
    const { text, file } = await replyInChat({
      data: {
        persona: { name: p.name, description: p.description, ...(p.specialty ? { specialty: p.specialty } : {}) },
        chatName: c.name, isGroup: c.group, call, voice,
        history: c.msgs.slice(-30).map((m) => ({
          name: nameOf(m.from), self: m.from === memberId,
          text: m.file ? `${m.text} [pièce jointe : ${m.file}]`.trim() : m.text, image: m.image,
        })),
      },
    });
    if (!call) await sleep(Math.max(0, Math.min(6000, 600 + text.length * 45) - (Date.now() - t0)));
    if (!contactsRef.current.some((person) => person.id === memberId)) { setTyping(null); return ""; }
    addMsg(chatId, { id: uid(), from: memberId, text, file, voice: voice && !text.startsWith("⚠️"), time: now() });
    setTyping(null);
    return text;
  };

  const runRound = async (chatId: string, call = false) => {
    const c = chatsRef.current.find((x) => x.id === chatId);
    if (!c) return [];
    const order = [...c.members].sort(() => Math.random() - 0.5);
    const replies: { id: string; text: string }[] = [];
    for (const id of c.group ? order : order.slice(0, 1)) replies.push({ id, text: await aiReply(chatId, id, call) });
    return replies;
  };

  const sendMsg = async (m: Partial<Msg>) => {
    if (!chat || typing) return;
    addMsg(chat.id, { id: uid(), from: "me", text: "", time: now(), ...m });
    setShowEmoji(false);
    await runRound(chat.id);
  };
  const send = () => { if (draft.trim()) { const t = draft; setDraft(""); sendMsg({ text: t }); } };

  const onImage = async (f?: File) => {
    if (!f) return;
    if (f.type.startsWith("image/")) sendMsg({ text: draft, image: await resizeImage(f) });
    else sendMsg({ text: draft, file: f.name });
    setDraft("");
  };

  const lastMsg = (c: Chat) => c.msgs[c.msgs.length - 1];
  const tabs = [{ n: "Chats", i: MessageSquareText }, { n: "Updates", i: CircleDashed }, { n: "Communities", i: Users }, { n: "Calls", i: Phone }];
  const isMeta = (c: Chat) => !c.group && c.members[0] === META;

  return (
    <div className={dark ? "dark" : ""}>
      <div className="flex min-h-dvh w-full bg-background">
        <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-background text-foreground">
          {!chat ? (
            <>
              <header className="flex items-center justify-between px-4 py-3">
                <h1 className="text-2xl font-semibold text-brand-text">{tab === "Chats" ? "WhatsApp" : tab}</h1>
                <div className="flex items-center gap-5">
                  <button aria-label="Changer de thème" onClick={() => setDark(!dark)}>{dark ? <Sun size={20} /> : <Moon size={20} />}</button>
                  <button aria-label="Ajouter un contact" onClick={() => setModal("contact")}><UserPlus size={20} /></button>
                  <button aria-label="Nouveau groupe" onClick={() => setModal("group")}><Users size={20} /></button>
                  <Search size={20} />
                </div>
              </header>
              <main className="flex-1 overflow-y-auto pb-20">
                {tab === "Calls" ? (
                  <>
                    <p className="px-4 py-2 text-sm font-medium text-muted-foreground">Appeler une IA</p>
                    {chats.map((c) => (
                      <div key={c.id} className="flex items-center gap-3 px-4 py-3">
                        <Avatar name={c.name} meta={isMeta(c)} photo={photoOf(c)} />
                        <div className="flex-1"><div className="font-medium">{c.name}</div><div className="text-sm text-muted-foreground">{c.group ? `${c.members.length} membres` : "Appel vocal"}</div></div>
                        <button aria-label={`Appeler ${c.name}`} onClick={() => setCallChat(c.id)} className="rounded-full p-2 text-primary hover:bg-muted"><Phone size={22} /></button>
                      </div>
                    ))}
                  </>
                ) : tab === "Chats" ? (
                  <>
                    {[...chats].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned)).map((c) => {
                      const l = lastMsg(c);
                      return (
                        <button key={c.id} onClick={() => setOpen(c.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted">
                          <Avatar name={c.name} meta={isMeta(c)} photo={photoOf(c)} />
                          <div className="min-w-0 flex-1">
                            <div className="flex justify-between gap-2"><span className="truncate font-medium">{c.name}</span>{l && <span className="text-xs text-muted-foreground">{l.time}</span>}</div>
                            <div className="flex items-center gap-1 text-sm text-muted-foreground">
                              {l?.from === "me" && <CheckCheck size={14} className="shrink-0" />}
                              <span className="truncate">
                                {!l ? (c.group ? c.members.map(nameOf).join(", ") : contactOf(c.members[0] ?? "")?.specialty || "") :
                                  `${l.from === "me" ? "Vous" : c.group ? nameOf(l.from) : ""}${l.from === "me" || c.group ? ": " : ""}${l.image ? "📷 Photo " : l.file ? "📎 " + l.file + " " : ""}${l.text}`}
                              </span>
                              {c.pinned && <Pin size={14} className="ml-auto shrink-0" />}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                    {chats.length === 0 && <div className="flex flex-col items-center gap-3 px-4 py-16 text-muted-foreground"><MessageSquareText size={40} strokeWidth={1.5} /><p>Aucun contact</p></div>}
                  </>
                ) : <p className="p-8 text-center text-muted-foreground">Rien ici pour l'instant.</p>}
              </main>
              <button aria-label="Ajouter un contact" onClick={() => setModal("contact")} className="absolute bottom-24 right-4 rounded-2xl bg-primary p-4 text-primary-foreground shadow-lg"><MessageSquarePlus size={22} /></button>
              <nav className="absolute inset-x-0 bottom-0 flex justify-around border-t bg-card py-2">
                {tabs.map(({ n, i: I }) => (
                  <button key={n} onClick={() => setTab(n)} className="flex flex-col items-center gap-1 text-xs font-medium">
                    <span className={`rounded-full px-5 py-1 ${tab === n ? "bg-secondary text-secondary-foreground" : ""}`}><I size={20} /></span>{n}
                  </button>
                ))}
              </nav>
            </>
          ) : (
            <>
              <header className="flex items-center gap-2 bg-card px-2 py-2">
                <button aria-label="Retour" onClick={() => setOpen(null)}><ArrowLeft size={22} /></button>
                {editingContact ? <Button variant="ghost" size="icon" aria-label="Modifier la photo du contact" title="Modifier le contact" onClick={() => setModal("edit")} className="rounded-full"><Avatar name={chat.name} small meta={isMeta(chat)} photo={photoOf(chat)} /></Button> : <Avatar name={chat.name} small meta={isMeta(chat)} />}
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{chat.name}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {typing?.startsWith(chat.id + ":") ? `${typing.split(":")[1]}…` : chat.group ? ["Vous", ...chat.members.map(nameOf)].join(", ") : "en ligne"}
                  </div>
                </div>
                <div className="flex gap-4 pr-2">
                  {editingContact && <Button variant="ghost" size="icon" aria-label="Modifier le contact" title="Modifier le contact" onClick={() => setModal("edit")}><Pencil /></Button>}
                  {editingContact && <Button variant="ghost" size="icon" aria-label="Supprimer le contact" title="Supprimer le contact" className="text-destructive" onClick={() => setDeleteTarget(editingContact)}><Trash2 /></Button>}
                  <button aria-label="Appel vocal" onClick={() => setCallChat(chat.id)}><Phone size={20} /></button>
                </div>
              </header>
              <main className="flex flex-1 flex-col gap-2 overflow-y-auto bg-wallpaper p-3">
                <span className="mx-auto rounded-md bg-pill px-2 py-1 text-xs">Aujourd'hui</span>
                {chat.group && <span className="mx-auto rounded-md bg-pill px-2 py-1 text-center text-xs">Groupe avec {chat.members.map(nameOf).join(", ")}.</span>}
                {chat.msgs.map((m) => {
                  const me = m.from === "me";
                  return (
                    <div key={m.id} className={`${me ? "ml-auto bg-bubble-out" : "mr-auto bg-bubble-in"} max-w-[80%] px-2 py-1.5 shadow-sm ${me ? "rounded-l-lg rounded-br-lg" : "rounded-r-lg rounded-bl-lg"}`}>
                      {!me && chat.group && <div className="px-1 text-xs font-semibold text-primary">{nameOf(m.from)}</div>}
                      {m.image && <img src={m.image} alt="Photo envoyée" className="mb-1 max-h-72 rounded-md" />}
                      {m.file && <div className="mb-1 flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm"><FileText size={18} /> {m.file}</div>}
                      <div className="flex items-end gap-2 px-1">
                        {m.voice ? <VoiceNote text={m.text} /> : <span className="whitespace-pre-wrap break-words">{m.text}</span>}
                        <span className="ml-auto flex shrink-0 items-center gap-0.5 text-[10px] text-muted-foreground">{m.time}{me && <CheckCheck size={12} />}</span>
                      </div>
                    </div>
                  );
                })}
                {typing?.startsWith(chat.id + ":") && <div className="mr-auto rounded-lg bg-bubble-in px-3 py-1.5 text-sm italic text-muted-foreground">{typing.split(":")[1]}…</div>}
                <div ref={endRef} />
              </main>
              {showEmoji && (
                <div className="grid max-h-48 grid-cols-8 gap-1 overflow-y-auto border-t bg-card p-2 text-2xl">
                  {EMOJIS.map((e) => <button key={e} onClick={() => setDraft((d) => d + e)} className="rounded hover:bg-muted">{e}</button>)}
                </div>
              )}
              <div className="flex items-center gap-2 bg-wallpaper p-2">
                <div className="flex flex-1 items-center gap-3 rounded-full bg-bubble-in px-4 py-3 text-muted-foreground">
                  <button aria-label="Emojis" onClick={() => setShowEmoji(!showEmoji)}><Smile size={20} /></button>
                  <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder="Message" className="min-w-0 flex-1 bg-transparent text-foreground outline-none" />
                  <button aria-label="Pièce jointe" onClick={() => fileRef.current?.click()}><Paperclip size={20} /></button>
                  <button aria-label="Prendre une photo" onClick={() => cameraRef.current?.click()}><Camera size={20} /></button>
                </div>
                <button aria-label="Envoyer" onClick={send} disabled={!!typing} className="rounded-full bg-primary p-3 text-primary-foreground disabled:opacity-60">{draft.trim() ? <SendHorizontal size={20} /> : <Mic size={20} />}</button>
                <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onImage(e.target.files?.[0]); e.target.value = ""; }} />
                <input ref={fileRef} type="file" hidden onChange={(e) => { onImage(e.target.files?.[0]); e.target.value = ""; }} />
              </div>
            </>
          )}

          {modal && (modal !== "edit" || editingContact) && (
            <NewModal
              kind={modal === "edit" ? "contact" : modal} contacts={contacts} initial={modal === "edit" ? editingContact : undefined} onClose={() => setModal(null)}
              onContact={(name, description, photo, specialty) => {
                if (modal === "edit" && editingContact) {
                  setContacts((cs) => cs.map((c) => c.id === editingContact.id ? { ...c, name, description, photo, specialty } : c));
                  setChats((cs) => cs.map((c) => !c.group && c.members.includes(editingContact.id) ? { ...c, name } : c));
                  setModal(null); return;
                }
                const id = uid(), cid = uid();
                setContacts((cs) => [...cs, { id, name, description, photo, specialty }]);
                setChats((cs) => [...cs, { id: cid, name, members: [id], group: false, msgs: [] }]);
                setModal(null); setTab("Chats"); setOpen(cid);
              }}
              onGroup={(name, members) => {
                const cid = uid();
                setChats((cs) => [...cs, { id: cid, name, members, group: true, msgs: [] }]);
                setModal(null); setTab("Chats"); setOpen(cid);
              }}
            />
          )}
          {deleteTarget && <div className="absolute inset-0 z-40 flex items-center justify-center bg-foreground/40 p-4" role="alertdialog" aria-modal="true" aria-labelledby="delete-title"><div className="w-full max-w-sm rounded-lg bg-card p-5"><h2 id="delete-title" className="text-lg font-semibold">Supprimer {deleteTarget.name} ?</h2><p className="my-3 text-sm text-muted-foreground">Sa conversation privée sera supprimée et ce contact sera retiré des groupes.</p><div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setDeleteTarget(null)}>Annuler</Button><Button variant="destructive" onClick={() => {
            const next = removeContact(contacts, chatsRef.current, deleteTarget.id);
            setContacts(next.contacts); contactsRef.current = next.contacts;
            setChats(next.chats); chatsRef.current = next.chats;
            setOpen(null); setCallChat(null); setModal(null); setTyping(null); setDraft(""); setDeleteTarget(null);
          }}><Trash2 />Supprimer</Button></div></div></div>}
          {callChat && activeCall && (
            <CallScreen
              chat={activeCall} photo={photoOf(activeCall)} nameOf={nameOf}
              onUserSpeech={(t) => addMsg(callChat, { id: uid(), from: "me", text: "🎙️ " + t, time: now() })}
              runRound={(call) => runRound(callChat, call)}
              onEnd={() => setCallChat(null)}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function NewModal({ kind, contacts, initial, onClose, onContact, onGroup }: {
  kind: "contact" | "group"; contacts: Contact[]; onClose: () => void;
  initial?: Contact | undefined;
  onContact: (n: string, d: string, photo: string, specialty: string) => void; onGroup: (n: string, m: string[]) => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [desc, setDesc] = useState(initial?.description ?? "");
  const [photo, setPhoto] = useState(initial?.photo ?? "");
  const [specialty, setSpecialty] = useState(initial?.specialty ?? "");
  const [photoError, setPhotoError] = useState("");
  const [uploading, setUploading] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);
  const [sel, setSel] = useState<string[]>([]);
  const ok = !uploading && name.trim() && (kind === "contact" ? desc.trim() : sel.length >= 1);
  return (
    <div className="absolute inset-0 z-20 flex items-end justify-center bg-foreground/40 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="contact-title">
      <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-lg bg-card p-5 sm:m-4 sm:rounded-lg">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="contact-title" className="text-lg font-semibold">{kind === "contact" ? initial ? "Modifier le contact" : "Ajouter une personne" : "Nouveau groupe"}</h2>
          <Button variant="ghost" size="icon" aria-label="Fermer" onClick={onClose}><X size={20} /></Button>
        </div>
        {kind === "contact" && <div className="mb-4 flex items-center gap-3">
          <Button variant="ghost" aria-label="Choisir une photo" title="Choisir une photo" disabled={uploading} onClick={() => photoRef.current?.click()} className="relative h-16 w-16 rounded-full p-0"><Avatar name={name || "?"} photo={photo} /><Camera className="absolute bottom-0 right-0 rounded-full bg-primary p-0.5 text-primary-foreground" /></Button>
          <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={uploading} onClick={() => photoRef.current?.click()}><Camera />{uploading ? "Chargement…" : photo ? "Changer la photo" : "Ajouter une photo"}</Button>{photo && <Button variant="ghost" size="icon" aria-label="Retirer la photo" title="Retirer la photo" onClick={() => setPhoto("")}><X /></Button>}</div>
          <input ref={photoRef} aria-label="Photo du contact" type="file" accept="image/*" hidden onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
            if (!f.type.startsWith("image/")) { setPhotoError("Choisis un fichier image."); return; }
            setUploading(true); setPhotoError("");
            try { setPhoto(await resizeImage(f, 256)); } catch { setPhotoError("Cette photo ne peut pas être ouverte. Essaie une autre image."); } finally { setUploading(false); }
          }} />
        </div>}
        {photoError && <p role="alert" className="mb-3 text-sm text-destructive">{photoError}</p>}
        <label htmlFor="contact-name" className="text-sm font-medium">{kind === "contact" ? "Nom" : "Nom du groupe"}</label>
        <input id="contact-name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === "contact" ? "Ex : Mamie Jeanne" : "Ex : Les potes"} className="mb-3 mt-1 w-full rounded-lg border bg-background px-3 py-2 outline-none focus:ring-2 focus:ring-ring" />
        {kind === "contact" ? (
          <>
            <label htmlFor="contact-specialty" className="text-sm font-medium">Sujet / spécialité</label>
            <input id="contact-specialty" maxLength={160} value={specialty} onChange={(e) => setSpecialty(e.target.value)} placeholder="Tous les sujets, maths, histoire, jeux vidéo…" className="mb-3 mt-1 w-full rounded-lg border bg-background px-3 py-2 outline-none focus:ring-2 focus:ring-ring" />
            <label htmlFor="contact-description" className="text-sm font-medium">Description (sa personnalité)</label>
            <textarea id="contact-description" maxLength={2000} value={desc} onChange={(e) => setDesc(e.target.value)} rows={3} placeholder="Ex : Patient, drôle, parle simplement et explique clairement" className="mt-1 w-full rounded-lg border bg-background px-3 py-2 outline-none focus:ring-2 focus:ring-ring" />
          </>
        ) : (
          <>
            <p className="text-sm font-medium">Membres IA</p>
            <div className="mt-1 max-h-56 overflow-y-auto">
              {contacts.map((c) => (
                <label key={c.id} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted">
                  <input type="checkbox" checked={sel.includes(c.id)} onChange={(e) => setSel((s) => (e.target.checked ? [...s, c.id] : s.filter((x) => x !== c.id)))} className="accent-primary" />
                  <Avatar name={c.name} small photo={c.photo} />
                  {c.name}
                </label>
              ))}
            </div>
          </>
        )}
        <Button disabled={!ok} onClick={() => (kind === "contact" ? onContact(name.trim(), desc.trim(), photo, specialty.trim()) : onGroup(name.trim(), sel))} className="mt-4 w-full">
          {kind === "contact" ? initial ? "Enregistrer" : "Ajouter" : "Créer le groupe"}
        </Button>
      </div>
    </div>
  );
}

type SR = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; abort(): void; onresult: ((e: { results: { 0: { transcript: string } }[] }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

function CallScreen({ chat, photo, nameOf, onUserSpeech, runRound, onEnd }: {
  chat: Chat; nameOf: (id: string) => string; onUserSpeech: (t: string) => void;
  photo?: string | undefined;
  runRound: (call: boolean) => Promise<{ id: string; text: string }[]>; onEnd: () => void;
}) {
  const [status, setStatus] = useState("Appel en cours…");
  const [secs, setSecs] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState<string | null>(null);
  const [supported, setSupported] = useState(true);
  const active = useRef(true);
  const mutedRef = useRef(false);
  mutedRef.current = muted;
  const recRef = useRef<SR | null>(null);

  const speak = (text: string, id: string) =>
    new Promise<void>((resolve) => {
      const u = new SpeechSynthesisUtterance(text.replace(/\p{Extended_Pictographic}/gu, ""));
      u.lang = "fr-FR";
      let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 997;
      const voices = frVoices();
      u.voice = voices[h % Math.max(1, voices.length)] ?? null;
      u.pitch = 0.92 + (h % 5) / 25; u.rate = 1 + (h % 3) / 20;
      u.onend = () => resolve(); u.onerror = () => resolve();
      speechSynthesis.speak(u);
    });

  const listen = () => {
    if (!active.current || mutedRef.current || !recRef.current) return;
    setStatus("Je t'écoute…"); setSpeaker(null);
    try { recRef.current.start(); } catch { /* already started */ }
  };

  useEffect(() => {
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    const W = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    const Ctor = W.SpeechRecognition || W.webkitSpeechRecognition;
    if (!Ctor || !("speechSynthesis" in window)) { setSupported(false); setStatus("Ton navigateur ne gère pas les appels vocaux (essaie Chrome)."); return () => clearInterval(t); }
    const rec = new Ctor();
    rec.lang = "fr-FR"; rec.interimResults = false; rec.continuous = false;
    let heard = false;
    rec.onresult = async (e) => {
      heard = true;
      const text = e.results[0]?.[0].transcript ?? "";
      onUserSpeech(text);
      setStatus("Réfléchit…");
      for (const r of await runRound(true)) {
        if (!active.current) return;
        setSpeaker(nameOf(r.id)); setStatus(r.text);
        await speak(r.text, r.id);
      }
      listen();
    };
    rec.onend = () => { if (!heard) setTimeout(listen, 300); heard = false; };
    rec.onerror = () => {};
    recRef.current = rec;
    (async () => {
      setStatus("Ça sonne…");
      await new Promise((r) => setTimeout(r, 1200));
      const first = chat.members[0] ?? "";
      const hello = `Allô ? Oui c'est ${nameOf(first)} !`;
      setSpeaker(nameOf(first)); setStatus(hello);
      await speak(hello, first);
      listen();
    })();
    return () => { active.current = false; clearInterval(t); rec.abort(); speechSynthesis.cancel(); };
  }, []);

  useEffect(() => { if (muted) recRef.current?.abort(); else if (supported) listen(); }, [muted]);

  return (
    <div className="absolute inset-0 z-30 flex flex-col items-center justify-between bg-gradient-to-b from-secondary to-background p-8 text-foreground">
      <div className="mt-10 flex flex-col items-center gap-3 text-center">
        <div className={`rounded-full p-1 ${speaker ? "animate-pulse ring-4 ring-primary" : ""}`}><Avatar name={chat.name} photo={photo} /></div>
        <h2 className="text-2xl font-semibold">{chat.name}</h2>
        <p className="text-sm text-muted-foreground">{String(Math.floor(secs / 60)).padStart(2, "0")}:{String(secs % 60).padStart(2, "0")}</p>
      </div>
      <div className="max-w-sm text-center">
        {speaker && <p className="text-sm font-semibold text-primary">{speaker}</p>}
        <p className="text-lg">{status}</p>
      </div>
      <div className="flex gap-8">
        <button aria-label={muted ? "Réactiver le micro" : "Couper le micro"} onClick={() => setMuted(!muted)} className="rounded-full bg-muted p-5">{muted ? <MicOff size={26} /> : <Mic size={26} />}</button>
        <button aria-label="Raccrocher" onClick={onEnd} className="rounded-full bg-destructive p-5 text-destructive-foreground"><PhoneOff size={26} /></button>
      </div>
    </div>
  );
}

function frVoices() {
  const all = window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith("fr"));
  const score = (v: SpeechSynthesisVoice) => (/natural|neural|online|premium|enhanced/i.test(v.name) ? 3 : 0) + (/google/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1);
  return [...all].sort((a, b) => score(b) - score(a));
}

function VoiceNote({ text }: { text: string }) {
  const [playing, setPlaying] = useState(false);
  const [showText, setShowText] = useState(false);
  const secs = Math.max(2, Math.round(text.split(/\s+/).length / 2.5));
  const play = () => {
    const synth = window.speechSynthesis;
    if (playing) { synth.cancel(); setPlaying(false); return; }
    const u = new SpeechSynthesisUtterance(text.replace(/\p{Extended_Pictographic}/gu, ""));
    u.lang = "fr-FR";
    u.voice = frVoices()[0] ?? null; u.rate = 1.03;
    u.onend = () => setPlaying(false);
    synth.cancel(); synth.speak(u); setPlaying(true);
  };
  return (
    <div className="min-w-48">
      <div className="flex items-center gap-2">
        <button aria-label={playing ? "Pause" : "Écouter le vocal"} onClick={play} className="text-muted-foreground">{playing ? <X size={22} /> : <Play size={22} />}</button>
        <div className="flex h-6 flex-1 items-center gap-0.5">
          {Array.from({ length: 24 }, (_, i) => <span key={i} className={`w-0.5 rounded-full ${playing ? "bg-primary" : "bg-muted-foreground/60"}`} style={{ height: `${25 + ((i * 37) % 70)}%` }} />)}
        </div>
        <span className="text-[10px] text-muted-foreground">0:{String(secs).padStart(2, "0")}</span>
      </div>
      <button onClick={() => setShowText(!showText)} className="text-[11px] text-primary">{showText ? "Masquer" : "Transcription"}</button>
      {showText && <p className="text-sm italic">{text}</p>}
    </div>
  );
}

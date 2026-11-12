import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { replyInChat } from "@/lib/chat.functions";
import {
  Archive, ArrowLeft, Camera, CheckCheck, ChevronRight, Lock, MessageSquarePlus, MessageSquareText,
  Mic, Moon, MoreVertical, Phone, Pin, Plus, Search, SendHorizontal, Smile, Sun, Users, Video, CircleDashed,
} from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Chats — Messaging" },
      { name: "description", content: "Chat with friends, groups and communities in light or dark mode." },
      { property: "og:title", content: "Chats — Messaging" },
      { property: "og:description", content: "Chat with friends, groups and communities in light or dark mode." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

type Msg = { text: string; time: string; me?: boolean };
type Chat = { id: string; name: string; sub: string; preview: string; date?: string; pinned?: boolean; community?: boolean; video?: boolean; msgs: Msg[] };

const initial: Chat[] = [
  { id: "1", name: "WABetaInfo", sub: "tap here for group info", preview: "WABetaInfo", pinned: true, msgs: [{ text: "WABetaInfo", time: "8:45 AM", me: true }] },
  { id: "2", name: "WBI Group", sub: "WBI, You", preview: "WABetaInfo", msgs: [{ text: "WABetaInfo", time: "8:45 AM", me: true }] },
  { id: "3", name: "Community", sub: "Community", preview: "You updated the message timer", community: true, msgs: [] },
  { id: "4", name: "WBI", sub: "online", preview: "Video call", date: "9/12/23", video: true, msgs: [] },
];

function Avatar({ small }: { small?: boolean }) {
  return (
    <div className={`${small ? "h-8 w-8 text-[10px]" : "h-12 w-12 text-sm"} flex shrink-0 items-center justify-center rounded-full bg-primary font-black text-primary-foreground`}>
      WBI
    </div>
  );
}

function Index() {
  const [dark, setDark] = useState(false);
  const [chats, setChats] = useState(initial);
  const [open, setOpen] = useState<string | null>(null);
  const [tab, setTab] = useState("Chats");
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState<string | null>(null);
  const chat = chats.find((c) => c.id === open);

  const now = () => new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const send = async () => {
    if (!draft.trim() || !chat || typing) return;
    const id = chat.id;
    const msgs = [...chat.msgs, { text: draft, time: now(), me: true }];
    setChats((cs) => cs.map((c) => (c.id === id ? { ...c, preview: draft, msgs } : c)));
    setDraft("");
    setTyping(id);
    const { text } = await replyInChat({ data: { chatId: id, history: msgs.slice(-20).map((m) => ({ role: m.me ? "user" as const : "assistant" as const, text: m.text })) } });
    setChats((cs) => cs.map((c) => (c.id === id ? { ...c, preview: text, msgs: [...c.msgs, { text, time: now() }] } : c)));
    setTyping(null);
  };

  const tabs = [
    { n: "Chats", i: MessageSquareText }, { n: "Updates", i: CircleDashed },
    { n: "Communities", i: Users }, { n: "Calls", i: Phone },
  ];

  return (
    <div className={dark ? "dark" : ""}>
      <div className="flex min-h-screen justify-center bg-muted">
        <div className="relative flex h-screen w-full max-w-md flex-col bg-background text-foreground shadow-xl">
          {!chat ? (
            <>
              <header className="flex items-center justify-between px-4 py-3">
                <h1 className="text-2xl font-semibold text-brand-text">{tab === "Chats" ? "WhatsApp" : tab}</h1>
                <div className="flex items-center gap-5">
                  <button aria-label="Toggle theme" onClick={() => setDark(!dark)}>{dark ? <Sun size={20} /> : <Moon size={20} />}</button>
                  <Camera size={20} /><Search size={20} /><Avatar small />
                </div>
              </header>
              <main className="flex-1 overflow-y-auto">
                {tab === "Chats" ? (
                  <>
                    <div className="flex items-center gap-6 px-6 py-3 font-medium"><Archive size={20} /> Archived</div>
                    {chats.map((c) => (
                      <button key={c.id} onClick={() => setOpen(c.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted">
                        <Avatar />
                        <div className="min-w-0 flex-1">
                          <div className="flex justify-between"><span className="font-medium">{c.name}</span>{c.date && <span className="text-xs text-muted-foreground">{c.date}</span>}{c.community && <ChevronRight size={18} />}</div>
                          <div className="flex items-center gap-1 truncate text-sm text-muted-foreground">
                            {c.community ? <><span className="font-medium text-foreground/80">Community</span> {c.preview}</> :
                              c.video ? <><Video size={14} /> {c.preview}</> : <><CheckCheck size={14} /> You: {c.preview}</>}
                            {c.pinned && <Pin size={14} className="ml-auto" />}
                          </div>
                        </div>
                      </button>
                    ))}
                    <p className="flex items-center justify-center gap-1 py-4 text-xs text-muted-foreground">
                      <Lock size={12} /> Your personal messages are <span className="text-primary">end-to-end encrypted</span>
                    </p>
                  </>
                ) : <p className="p-8 text-center text-muted-foreground">Nothing here yet.</p>}
              </main>
              <button aria-label="New chat" className="absolute bottom-24 right-4 rounded-2xl bg-primary p-4 text-primary-foreground shadow-lg"><MessageSquarePlus size={22} /></button>
              <nav className="flex justify-around border-t bg-card py-2">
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
                <button aria-label="Back" onClick={() => setOpen(null)}><ArrowLeft size={22} /></button>
                <Avatar small />
                <div className="flex-1"><div className="font-medium">{chat.name}</div><div className="text-xs text-muted-foreground">{chat.sub}</div></div>
                <div className="flex gap-5 pr-2"><Video size={20} /><Phone size={20} /><MoreVertical size={20} /></div>
              </header>
              <main className="flex flex-1 flex-col gap-2 overflow-y-auto bg-wallpaper p-3">
                <span className="mx-auto rounded-md bg-pill px-2 py-1 text-xs">May 2, 2023</span>
                <span className="mx-auto rounded-md bg-pill px-2 py-1 text-xs">You created group "{chat.name}"</span>
                <span className="mx-auto rounded-md bg-pill px-2 py-1 text-xs">Today</span>
                {chat.msgs.map((m, i) => (
                  <div key={i} className={`${m.me ? "ml-auto bg-bubble-out" : "mr-auto bg-bubble-in"} flex max-w-[80%] items-end gap-2 rounded-lg px-3 py-1.5`}>
                    <span className="whitespace-pre-wrap">{m.text}</span><span className="flex shrink-0 items-center gap-0.5 text-[10px] text-muted-foreground">{m.time}{m.me && <CheckCheck size={12} />}</span>
                  </div>
                ))}
                {typing === chat.id && <div className="mr-auto rounded-lg bg-bubble-in px-3 py-1.5 text-sm italic text-muted-foreground">écrit…</div>}
              </main>
              <div className="flex items-center gap-2 bg-wallpaper p-2">
                <div className="flex flex-1 items-center gap-3 rounded-full bg-bubble-in px-4 py-3 text-muted-foreground">
                  <Plus size={20} />
                  <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder="Message" className="flex-1 bg-transparent text-foreground outline-none" />
                  <Smile size={20} /><Camera size={20} />
                </div>
                <button aria-label="Send" onClick={send} className="rounded-full bg-primary p-3 text-primary-foreground">{draft ? <SendHorizontal size={20} /> : <Mic size={20} />}</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

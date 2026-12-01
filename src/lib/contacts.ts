export type Contact = {
  id: string;
  name: string;
  description: string;
  photo?: string;
  specialty?: string;
};
export type Msg = { id: string; from: string; text: string; time: string; image?: string; file?: string | undefined; voice?: boolean };
export type Chat = { id: string; name: string; members: string[]; group: boolean; pinned?: boolean; msgs: Msg[] };

export const emptyContacts = (): { contacts: Contact[]; chats: Chat[] } => ({ contacts: [], chats: [] });

export function removeContact(contacts: Contact[], chats: Chat[], id: string) {
  return {
    contacts: contacts.filter((contact) => contact.id !== id),
    chats: chats.flatMap((chat) => {
      if (!chat.members.includes(id)) return [chat];
      const members = chat.members.filter((member) => member !== id);
      return chat.group && members.length ? [{ ...chat, members }] : [];
    }),
  };
}

// Remove only the shipped demo contacts; never discard people created by the user.
export function migrateDemoContacts(contacts: Contact[], chats: Chat[]) {
  return ["meta", "lea", "karim", "maman", "thomas"].reduce(
    (state, id) => removeContact(state.contacts, state.chats, id),
    { contacts, chats },
  );
}
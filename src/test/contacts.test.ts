import { describe, expect, it } from "vitest";
import { emptyContacts, migrateDemoContacts, removeContact, type Contact, type Chat } from "@/lib/contacts";

describe("Contacts personnels", () => {
  it("starts with zero contacts and zero chats", () => {
    expect(emptyContacts()).toEqual({ contacts: [], chats: [] });
  });

  it("removes a contact and its private chat and group membership", () => {
    const contacts: Contact[] = [{ id: "a", name: "A", description: "Maths" }, { id: "b", name: "B", description: "Sport" }];
    const chats: Chat[] = [
      { id: "private", name: "A", members: ["a"], group: false, msgs: [] },
      { id: "group", name: "Groupe", members: ["a", "b"], group: true, msgs: [] },
    ];
    const state = removeContact(contacts, chats, "a");
    expect(state.contacts.map((c) => c.id)).toEqual(["b"]);
    expect(state.chats).toEqual([{ ...chats[1], members: ["b"] }]);
  });

  it("keeps custom contacts, photos and specialties when removing old demo contacts", () => {
    const custom: Contact = { id: "custom", name: "Prof", description: "Patient", photo: "data:image/jpeg;base64,abc", specialty: "Mathématiques" };
    const state = migrateDemoContacts([{ id: "lea", name: "Léa", description: "Démo" }, custom], []);
    expect(state.contacts).toEqual([custom]);
  });
});
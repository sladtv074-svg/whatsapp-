import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const reply = vi.hoisted(() => vi.fn().mockResolvedValue({ text: "391" }));
vi.mock("@/lib/chat.functions", () => ({ replyInChat: reply }));
import { Route } from "@/routes/index";

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
  reply.mockClear();
});

describe("Contexte des réponses", () => {
  it("sends the new message and chosen specialty on the first reply", async () => {
    vi.useFakeTimers();
    Element.prototype.scrollIntoView = vi.fn();
    const Page = Route.options.component;
    if (!Page) throw new Error("Missing chat page");
    render(<Page />);
    fireEvent.click(screen.getAllByRole("button", { name: "Ajouter un contact" })[0] ?? screen.getByText("Aucun contact"));
    fireEvent.change(screen.getByLabelText("Nom"), { target: { value: "Alex" } });
    fireEvent.change(screen.getByLabelText("Sujet / spécialité"), { target: { value: "Mathématiques" } });
    fireEvent.change(screen.getByLabelText("Description (sa personnalité)"), { target: { value: "Patient" } });
    fireEvent.click(screen.getByRole("button", { name: /^Ajouter$/ }));
    fireEvent.change(screen.getByPlaceholderText("Message"), { target: { value: "Combien font 17 × 23 ?" } });
    fireEvent.click(screen.getByRole("button", { name: "Envoyer" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(7000); });
    expect(reply).toHaveBeenCalledOnce();
    expect(reply.mock.calls[0]?.[0]).toMatchObject({ data: {
      persona: { name: "Alex", specialty: "Mathématiques" },
      history: [{ name: "Moi", self: false, text: "Combien font 17 × 23 ?" }],
    } });
  });
});
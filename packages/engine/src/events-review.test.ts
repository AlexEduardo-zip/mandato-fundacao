import { describe, expect, it } from "vitest";
import { stand } from "./career.js";
import { defaultConfig } from "./config.js";
import { applyEffect } from "./effects.js";
import { eligibleEvents } from "./select.js";
import { makeEvent, makeState } from "./test-utils.js";
import { startTurn } from "./turn.js";

describe("fixes from the events epic review", () => {
  it("a negative addTag undoes marks but never leaves a tag below zero", () => {
    let s = makeState();
    s = applyEffect(s, { addTag: "legacy_failure", value: -1 });
    expect(s.player.tags.legacy_failure).toBeUndefined();
    s = applyEffect(s, { addTag: "legacy_failure", value: 2 });
    s = applyEffect(s, { addTag: "legacy_failure", value: -1 });
    expect(s.player.tags.legacy_failure).toBe(1);
  });

  it("an event marked once is never drawn again", () => {
    const once = makeEvent("ev_once", { once: true, cooldownTurns: 1 });
    let s = makeState({ year: 2000 });
    expect(eligibleEvents(s, { events: [once] })).toHaveLength(1);
    s = {
      ...s,
      player: {
        ...s.player,
        year: 2010,
        history: [{ year: 2000, kind: "event", eventId: "ev_once" }],
      },
    };
    expect(eligibleEvents(s, { events: [once] })).toHaveLength(0);
  });

  it("a due consequence whose condition no longer holds is dropped", () => {
    const cons = makeEvent("ev_cons", {
      scheduledOnly: true,
      when: { office: "vereador" },
      choices: [{ id: "a", label: "a", outcomes: [{ chance: 1, text: "a", effects: [] }] }],
    });
    let s = makeState({ year: 1990, office: null });
    s = { ...s, player: { ...s.player, scheduled: [{ eventId: "ev_cons", dueYear: 1990 }] } };
    const next = startTurn(s, { events: [cons] });
    expect(next.pending).toEqual([]);
    expect(next.player.scheduled).toEqual([]);
  });

  it("a lost election adds the loss tag", () => {
    const weak = makeState({
      year: 1988,
      resources: { base: 0, media: 0, money: 0, capital: 0 },
      attributes: { electoralStrategy: 0 },
    });
    const { state, result } = stand(weak, "vereador");
    expect(result.won).toBe(false);
    expect(state.player.tags[defaultConfig.election.lossTag]).toBe(1);
  });
});

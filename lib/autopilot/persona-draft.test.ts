import { describe, expect, it } from "vitest";
import { CREDITS_ONLY_ID, DEFAULT_BILLING_ID, emptyPersonaValues, toPersonaInput } from "./persona-draft";
import { personaFormSchema } from "@/lib/schemas/persona";

describe("persona-draft helpers", () => {
  it("provides valid product defaults and omits blank optional fields in toPersonaInput", () => {
    const values = emptyPersonaValues();
    values.name = "Founder voice";
    values.identity.role = "Co-founder";
    values.identity.targetAudience = "Startup founders";
    values.research.topics = ["AI", "SaaS"];

    expect(personaFormSchema.safeParse(values).success).toBe(true);

    const input = toPersonaInput(values);
    expect("description" in input).toBe(false);
    expect("customInstructions" in input.identity).toBe(false);
    expect("connectionId" in input.ai).toBe(false);
    expect(input.publishing.approvalMode).toBe("manual");
    expect(input.research.autoRun).toBe(false);
  });
});

const withBilling = (connectionId: string) => {
  const values = emptyPersonaValues();
  values.ai.connectionId = connectionId;
  return toPersonaInput(values).ai;
};

describe("toPersonaInput: how a persona pays", () => {
  it("starts on the workspace default and sends neither a key nor a billing flag", () => {
    expect(emptyPersonaValues().ai.connectionId).toBe(DEFAULT_BILLING_ID);
    const ai = withBilling(DEFAULT_BILLING_ID);
    expect(ai).not.toHaveProperty("connectionId");
    expect(ai).not.toHaveProperty("billing");
  });

  it("'credits only' becomes billing: credits, with no key", () => {
    const ai = withBilling(CREDITS_ONLY_ID);
    expect(ai).toMatchObject({ billing: "credits" });
    expect(ai).not.toHaveProperty("connectionId");
  });

  it("a saved key is pinned by id", () => {
    const ai = withBilling("abc123");
    expect(ai).toMatchObject({ connectionId: "abc123" });
    expect(ai).not.toHaveProperty("billing");
  });
});

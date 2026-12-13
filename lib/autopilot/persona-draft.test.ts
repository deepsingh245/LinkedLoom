import { describe, expect, it } from "vitest";
import { emptyPersonaValues, toPersonaInput } from "./persona-draft";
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

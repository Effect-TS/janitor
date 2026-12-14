import { assert, describe, it } from "@effect/vitest"
import { systemPrompt } from "@janitor/domain/Chat/Prompt"

describe("systemPrompt", () => {
  it("directs issue handoffs through Molti MCP", () => {
    const prompt = systemPrompt({ audience: "slack" })
    assert.include(prompt, "issue-fix")
    assert.include(prompt, "mcp.molti.list_projects")
    assert.include(prompt, "mcp.molti.create_issue")
    assert.include(prompt, "share the draft")
  })
})

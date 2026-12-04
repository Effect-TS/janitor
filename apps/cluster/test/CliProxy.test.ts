import { assert, describe, it } from "@effect/vitest"
import * as LanguageModel from "effect/ai/LanguageModel"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as Layer from "effect/Layer"
import { ChatModels, ChatModelsLayer } from "../src/Chat/Agent.ts"
import { type CliProxyFetcher, cliProxyBinding } from "../src/CliProxy.ts"
import type { ModelLayer } from "../src/AgentModel.ts"
import { ReviewModelLayer } from "../src/PullRequestReview/ReviewAgent.ts"

const completion = {
  id: "chatcmpl-test",
  object: "chat.completion",
  created: 1,
  model: "gpt-6.1-sol",
  choices: [{ index: 0, message: { role: "assistant", content: "ok" }, finish_reason: "stop" }],
  usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
}

const withConfig = (values: Record<string, string>) =>
  ConfigProvider.layer(ConfigProvider.fromUnknown(values))

/**
 * Generates once through `model`, recording what reached the `CLIPROXY`
 * binding and the global fetch. `binding: false` leaves the binding out.
 */
const generate = (
  model: (cliProxy: CliProxyFetcher | undefined) => ModelLayer,
  values: Record<string, string>,
  binding = true,
) =>
  Effect.gen(function* () {
    const viaVpc: Array<Request> = []
    const viaGlobal: Array<Request> = []
    const cliProxy: CliProxyFetcher = {
      fetch: async (input, init) => {
        viaVpc.push(new Request(input, init))
        return Response.json(completion)
      },
    }
    // As in the Worker, other layers in the same build use the shared
    // `FetchHttpClient.layer` too, so its client is built once and reused.
    const elsewhere = Layer.effectDiscard(Effect.asVoid(HttpClient.HttpClient)).pipe(
      Layer.provide(FetchHttpClient.layer),
    )
    // The Worker's own fetch, for everything that doesn't go through the binding.
    const globalFetch: typeof globalThis.fetch = async (input, init) => {
      viaGlobal.push(new Request(input, init))
      return Response.json(completion)
    }
    const exit = yield* LanguageModel.generateText({ prompt: "Say ok" }).pipe(
      Effect.provide(
        Layer.mergeAll(elsewhere, model(binding ? cliProxy : undefined)).pipe(
          Layer.provide(withConfig(values)),
          Layer.provide(Layer.succeed(FetchHttpClient.Fetch, globalFetch)),
        ),
      ),
      Effect.exit,
    )
    return { exit, viaVpc, viaGlobal }
  })

/** The chat bot's default model, as a session builds it from `ChatModels`. */
const chatModel = (cliProxy: CliProxyFetcher | undefined): ModelLayer =>
  Layer.unwrap(Effect.map(ChatModels, (models) => models.layer(models.default))).pipe(
    Layer.provide(ChatModelsLayer(cliProxy)),
  )

describe("the review model's transport", () => {
  const endpoint = {
    PR_REVIEW_AI_API_URL: "https://cliproxy.service.example/v1",
    PR_REVIEW_AI_API_KEY: "proxy-key",
    PR_REVIEW_AI_MODEL: "gpt-6.1-sol",
  }

  it.effect("goes through the CLIPROXY binding with PR_REVIEW_AI_VIA_VPC", () =>
    Effect.gen(function* () {
      const result = yield* generate(ReviewModelLayer, {
        ...endpoint,
        PR_REVIEW_AI_VIA_VPC: "true",
      })

      assert.isTrue(result.exit._tag === "Success")
      assert.strictEqual(result.viaGlobal.length, 0)
      const [call] = result.viaVpc
      assert.strictEqual(call?.url, "https://cliproxy.service.example/v1/chat/completions")
      assert.strictEqual(call?.headers.get("authorization"), "Bearer proxy-key")
    }),
  )

  it.effect("uses the open internet without it", () =>
    Effect.gen(function* () {
      const result = yield* generate(ReviewModelLayer, endpoint)

      assert.isTrue(result.exit._tag === "Success")
      assert.strictEqual(result.viaVpc.length, 0)
      assert.strictEqual(
        result.viaGlobal[0]?.url,
        "https://cliproxy.service.example/v1/chat/completions",
      )
    }),
  )

  it.effect("fails the call rather than fall back to the open internet without the binding", () =>
    Effect.gen(function* () {
      const result = yield* generate(
        ReviewModelLayer,
        { ...endpoint, PR_REVIEW_AI_VIA_VPC: "true" },
        false,
      )

      assert.isTrue(result.exit._tag === "Failure")
      assert.strictEqual(result.viaGlobal.length, 0)
    }),
  )
})

describe("the chat model's transport", () => {
  const endpoint = {
    CHAT_AI_API_URL: "https://cliproxy.service.example/v1",
    CHAT_AI_API_KEY: "chat-key",
  }

  it.effect("goes through the CLIPROXY binding with CHAT_AI_VIA_VPC", () =>
    Effect.gen(function* () {
      const result = yield* generate(chatModel, { ...endpoint, CHAT_AI_VIA_VPC: "true" })

      assert.isTrue(result.exit._tag === "Success")
      assert.strictEqual(result.viaGlobal.length, 0)
      const [call] = result.viaVpc
      assert.strictEqual(call?.url, "https://cliproxy.service.example/v1/chat/completions")
      assert.strictEqual(call?.headers.get("authorization"), "Bearer chat-key")
    }),
  )

  it.effect("uses the open internet without it", () =>
    Effect.gen(function* () {
      const result = yield* generate(chatModel, endpoint)

      assert.isTrue(result.exit._tag === "Success")
      assert.strictEqual(result.viaVpc.length, 0)
      assert.strictEqual(result.viaGlobal.length, 1)
    }),
  )
})

describe("the CLIPROXY binding", () => {
  const bindings = (values: Record<string, string>) =>
    cliProxyBinding.pipe(
      Effect.map((env) => Object.keys(env)),
      Effect.provide(withConfig(values)),
    )
  const review = { PR_REVIEW_AI_API_URL: "https://ai.test/v1", PR_REVIEW_AI_API_KEY: "key" }
  const chat = { CHAT_AI_API_URL: "https://ai.test/v1", CHAT_AI_API_KEY: "key" }

  it.effect("is declared only while an agent that is on goes through Workers VPC", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(yield* bindings({}), [])
      assert.deepStrictEqual(yield* bindings({ ...review, ...chat }), [])
      // A flag on an agent that is off declares nothing.
      assert.deepStrictEqual(
        yield* bindings({ PR_REVIEW_AI_VIA_VPC: "true", CHAT_AI_VIA_VPC: "true" }),
        [],
      )
      assert.deepStrictEqual(yield* bindings({ ...review, PR_REVIEW_AI_VIA_VPC: "true" }), [
        "CLIPROXY",
      ])
      assert.deepStrictEqual(yield* bindings({ ...chat, CHAT_AI_VIA_VPC: "true" }), ["CLIPROXY"])
    }),
  )
})

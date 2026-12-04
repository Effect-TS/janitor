import { assert, describe, it } from "@effect/vitest"
import * as LanguageModel from "effect/ai/LanguageModel"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { ChatModels, ChatModelsLayer } from "../src/Chat/Agent.ts"
import type { ModelLayer } from "../src/AgentModel.ts"
import { ReviewModelLayer } from "../src/PullRequestReview/ReviewAgent.ts"
import { isVpcUrl, noVpc, type Vpc, type VpcFetcher, vpcBinding, vpcSettings } from "../src/Vpc.ts"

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

/** A made-up private gateway, as `VPC_HOSTS` would list it. */
const vpcHosts = ["gateway.internal.test"]
const privateUrl = "https://proxy.gateway.internal.test/v1"
const publicUrl = "https://openrouter.test/api/v1"

/**
 * Generates once through `model`, recording what reached the `VPC`
 * binding and the global fetch. `hosts` are the routed hosts; `binding:
 * false` leaves the binding out.
 */
const generate = (
  model: (vpc: Vpc) => ModelLayer,
  values: Record<string, string>,
  { hosts = vpcHosts, binding = true }: { hosts?: ReadonlyArray<string>; binding?: boolean } = {},
) =>
  Effect.gen(function* () {
    const viaVpc: Array<Request> = []
    const viaGlobal: Array<Request> = []
    const fetcher: VpcFetcher = {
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
        Layer.mergeAll(elsewhere, model({ hosts, binding: binding ? fetcher : undefined })).pipe(
          Layer.provide(withConfig(values)),
          Layer.provide(Layer.succeed(FetchHttpClient.Fetch, globalFetch)),
        ),
      ),
      Effect.exit,
    )
    return { exit, viaVpc, viaGlobal }
  })

/** The chat bot's default model, as a session builds it from `ChatModels`. */
const chatModel = (vpc: Vpc): ModelLayer =>
  Layer.unwrap(Effect.map(ChatModels, (models) => models.layer(models.default))).pipe(
    Layer.provide(ChatModelsLayer(vpc)),
  )

describe("the review model's transport", () => {
  const endpoint = { PR_REVIEW_AI_API_KEY: "proxy-key", PR_REVIEW_AI_MODEL: "gpt-6.1-sol" }

  it.effect("goes through the VPC binding for a VPC_HOSTS host", () =>
    Effect.gen(function* () {
      const result = yield* generate(ReviewModelLayer, {
        ...endpoint,
        PR_REVIEW_AI_API_URL: privateUrl,
      })

      assert.isTrue(result.exit._tag === "Success")
      assert.strictEqual(result.viaGlobal.length, 0)
      const [call] = result.viaVpc
      assert.strictEqual(call?.url, `${privateUrl}/chat/completions`)
      assert.strictEqual(call?.headers.get("authorization"), "Bearer proxy-key")
    }),
  )

  it.effect("uses the open internet for any other host, even with the binding", () =>
    Effect.gen(function* () {
      const result = yield* generate(ReviewModelLayer, {
        ...endpoint,
        PR_REVIEW_AI_API_URL: publicUrl,
      })

      assert.isTrue(result.exit._tag === "Success")
      assert.strictEqual(result.viaVpc.length, 0)
      assert.strictEqual(result.viaGlobal[0]?.url, `${publicUrl}/chat/completions`)
    }),
  )

  it.effect("fails the call rather than fall back to the open internet without the binding", () =>
    Effect.gen(function* () {
      const result = yield* generate(
        ReviewModelLayer,
        { ...endpoint, PR_REVIEW_AI_API_URL: privateUrl },
        { binding: false },
      )

      assert.isTrue(result.exit._tag === "Failure")
      assert.strictEqual(result.viaGlobal.length, 0)
    }),
  )

  it.effect("routes nothing through the binding without VPC_HOSTS", () =>
    Effect.gen(function* () {
      const result = yield* generate(
        ReviewModelLayer,
        { ...endpoint, PR_REVIEW_AI_API_URL: privateUrl },
        { hosts: noVpc.hosts, binding: false },
      )

      assert.isTrue(result.exit._tag === "Success")
      assert.strictEqual(result.viaGlobal[0]?.url, `${privateUrl}/chat/completions`)
    }),
  )
})

describe("the chat model's transport", () => {
  const endpoint = { CHAT_AI_API_KEY: "chat-key" }

  it.effect("goes through the VPC binding for a VPC_HOSTS host", () =>
    Effect.gen(function* () {
      const result = yield* generate(chatModel, { ...endpoint, CHAT_AI_API_URL: privateUrl })

      assert.isTrue(result.exit._tag === "Success")
      assert.strictEqual(result.viaGlobal.length, 0)
      const [call] = result.viaVpc
      assert.strictEqual(call?.url, `${privateUrl}/chat/completions`)
      assert.strictEqual(call?.headers.get("authorization"), "Bearer chat-key")
    }),
  )

  it.effect("uses the open internet for any other host", () =>
    Effect.gen(function* () {
      const result = yield* generate(chatModel, { ...endpoint, CHAT_AI_API_URL: publicUrl })

      assert.isTrue(result.exit._tag === "Success")
      assert.strictEqual(result.viaVpc.length, 0)
      assert.strictEqual(result.viaGlobal.length, 1)
    }),
  )
})

describe("isVpcUrl", () => {
  it("matches a listed host and its subdomains only", () => {
    assert.isTrue(isVpcUrl(vpcHosts, privateUrl))
    assert.isTrue(isVpcUrl(vpcHosts, "https://gateway.internal.test"))
    assert.isTrue(isVpcUrl(vpcHosts, "https://a.b.gateway.internal.test:8443/v1"))
    assert.isFalse(isVpcUrl(vpcHosts, publicUrl))
    // The host must end with a whole label, not merely share characters.
    assert.isFalse(isVpcUrl(vpcHosts, "https://evilgateway.internal.test/v1"))
    assert.isFalse(isVpcUrl(vpcHosts, "https://gateway.internal.test.evil.test/v1"))
    assert.isFalse(isVpcUrl(vpcHosts, "https://evil.test/proxy.gateway.internal.test"))
    assert.isFalse(isVpcUrl(vpcHosts, "not a url"))
    assert.isFalse(isVpcUrl([], privateUrl))
  })
})

describe("vpcSettings", () => {
  const read = (values: Record<string, string>) =>
    vpcSettings.pipe(Effect.provide(withConfig(values)))

  it.effect("is off while both are unset or empty", () =>
    Effect.gen(function* () {
      assert.isTrue(Option.isNone(yield* read({})))
      // A blank value counts as unset.
      assert.isTrue(Option.isNone(yield* read({ VPC_SERVICE: "", VPC_HOSTS: " " })))
    }),
  )

  it.effect("normalizes the host list", () =>
    Effect.gen(function* () {
      const settings = yield* read({
        VPC_SERVICE: "gateway",
        VPC_HOSTS: " .Gateway.Internal.test , ,other.test",
      })
      assert.deepStrictEqual(
        settings,
        Option.some({ service: "gateway", hosts: ["gateway.internal.test", "other.test"] }),
      )
    }),
  )

  it.effect("fails with only one of the two", () =>
    Effect.gen(function* () {
      assert.isTrue((yield* Effect.exit(read({ VPC_SERVICE: "gateway" })))._tag === "Failure")
      assert.isTrue(
        (yield* Effect.exit(read({ VPC_HOSTS: "gateway.internal.test" })))._tag === "Failure",
      )
    }),
  )
})

describe("the VPC binding", () => {
  const bindings = (values: Record<string, string>) =>
    vpcBinding.pipe(
      Effect.map((env) => Object.keys(env)),
      Effect.provide(withConfig(values)),
    )
  const vpc = { VPC_SERVICE: "gateway", VPC_HOSTS: vpcHosts.join(",") }
  const review = (url: string) => ({ PR_REVIEW_AI_API_URL: url, PR_REVIEW_AI_API_KEY: "key" })
  const chat = (url: string) => ({ CHAT_AI_API_URL: url, CHAT_AI_API_KEY: "key" })

  it.effect("is declared only while an agent that is on has its endpoint on a VPC_HOSTS host", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(yield* bindings({}), [])
      assert.deepStrictEqual(yield* bindings(vpc), [])
      assert.deepStrictEqual(
        yield* bindings({ ...vpc, ...review(publicUrl), ...chat(publicUrl) }),
        [],
      )
      // A private URL on an agent that is off (no key) declares nothing.
      assert.deepStrictEqual(
        yield* bindings({ ...vpc, PR_REVIEW_AI_API_URL: privateUrl, CHAT_AI_API_URL: privateUrl }),
        [],
      )
      assert.deepStrictEqual(yield* bindings({ ...vpc, ...review(privateUrl) }), ["VPC"])
      assert.deepStrictEqual(yield* bindings({ ...vpc, ...chat(privateUrl) }), ["VPC"])
      assert.deepStrictEqual(
        yield* bindings({ ...vpc, ...review(publicUrl), ...chat(privateUrl) }),
        ["VPC"],
      )
    }),
  )

  it.effect("is never declared without VPC_SERVICE and VPC_HOSTS", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(yield* bindings({ ...review(privateUrl), ...chat(privateUrl) }), [])
    }),
  )
})

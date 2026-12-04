import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Effect from "effect/Effect"
import { chatAiViaVpc, chatBotGate } from "./Chat/Config.ts"
import { pullRequestReviewGate, pullRequestReviewViaVpc } from "./PullRequestReview/Config.ts"

/**
 * The CLI proxy over Workers VPC (docs/pr-review.md): a VPC Service, created
 * outside janitor, that reaches the private service gateway through a
 * Cloudflare Tunnel. A model with `PR_REVIEW_AI_VIA_VPC` or `CHAT_AI_VIA_VPC`
 * sends its requests, full URL included, to the Worker's `CLIPROXY` binding;
 * the URL's host still picks the service behind the gateway.
 */
export const CLIPROXY_VPC_SERVICE = "service-gateway-prod"

/** The `CLIPROXY` binding as workerd hands it to the Worker. */
export interface CliProxyFetcher {
  readonly fetch: typeof globalThis.fetch
}

/**
 * The Worker's `CLIPROXY` binding, declared only while an agent that is on
 * goes through it. A deployment that never does needs no VPC Service, and
 * the deploy token needs no Connectivity Directory permission.
 */
export const cliProxyBinding = Effect.gen(function* () {
  const review = (yield* pullRequestReviewGate) && (yield* pullRequestReviewViaVpc)
  const chat = (yield* chatBotGate) && (yield* chatAiViaVpc)
  return review || chat
    ? { CLIPROXY: Cloudflare.VpcService.lookup({ name: CLIPROXY_VPC_SERVICE }) }
    : {}
})

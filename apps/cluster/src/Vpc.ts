import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Config from "effect/Config"
import { SourceError } from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import { chatAiApiUrl, chatBotGate } from "./Chat/Config.ts"
import { pullRequestReviewApiUrl, pullRequestReviewGate } from "./PullRequestReview/Config.ts"

/**
 * Private services over Workers VPC (docs/pr-review.md): a VPC Service,
 * created outside janitor, that reaches a private gateway through a
 * Cloudflare Tunnel. Hosts listed in `VPC_HOSTS` exist only behind it, so a
 * model whose endpoint is on one of them sends its requests, full URL
 * included, to the Worker's `VPC` binding; the URL's host still picks the
 * service behind the gateway. Every other endpoint uses the open internet.
 *
 * Nothing about the deployment's network is in the code: without
 * `VPC_SERVICE` and `VPC_HOSTS` there is no binding and no host is routed.
 * The binding's own name, `VPC`, is internal to janitor and stays fixed.
 */
export interface VpcSettings {
  /** `VPC_SERVICE`: the name of the Workers VPC Service the Worker binds. */
  readonly service: string
  /** `VPC_HOSTS`: comma-separated hosts reached through it, each with its subdomains. */
  readonly hosts: ReadonlyArray<string>
}

/** A blank value counts as unset, so clearing a setting turns routing off. */
const optionalString = (name: string) =>
  Config.option(Config.String(name)).pipe(
    Config.map(Option.filter((value) => value.trim().length > 0)),
  )

/** A host as `VPC_HOSTS` lists it: trimmed, lower case, without a leading dot. */
const normalizeHost = (host: string) => host.trim().toLowerCase().replace(/^\.+/, "")

/**
 * `VPC_SERVICE` and `VPC_HOSTS`, both or neither: one without the other
 * fails, so a half-configured deployment never deploys.
 */
export const vpcSettings: Config.Config<Option.Option<VpcSettings>> = Config.all({
  service: optionalString("VPC_SERVICE"),
  hosts: optionalString("VPC_HOSTS"),
}).pipe(
  Config.mapEffect(({ service, hosts }) => {
    if (Option.isNone(service) && Option.isNone(hosts)) return Effect.succeedNone
    if (Option.isNone(service) || Option.isNone(hosts)) {
      return Effect.fail(
        new Config.ConfigError(
          new SourceError({
            message: "VPC_SERVICE and VPC_HOSTS must be set together, or neither",
          }),
        ),
      )
    }
    const list = hosts.value
      .split(",")
      .map(normalizeHost)
      .filter((host) => host.length > 0)
    return Effect.succeedSome({ service: service.value.trim(), hosts: list })
  }),
)

/** The `VPC` binding as workerd hands it to the Worker. */
export interface VpcFetcher {
  readonly fetch: typeof globalThis.fetch
}

/** What a model needs to pick its transport at runtime. */
export interface Vpc {
  /** `VPC_HOSTS`, empty when the deployment routes nothing through Workers VPC. */
  readonly hosts: ReadonlyArray<string>
  /** The `VPC` binding, absent unless the deploy declared it. */
  readonly binding: VpcFetcher | undefined
}

/** No VPC routing: every endpoint uses the open internet. */
export const noVpc: Vpc = { hosts: [], binding: undefined }

/** Whether `url`'s host is one of `hosts` or a subdomain of one. */
export const isVpcUrl = (hosts: ReadonlyArray<string>, url: string): boolean =>
  Option.liftThrowable(() => new URL(url))().pipe(
    Option.exists(({ hostname }) =>
      hosts.some((host) => hostname === host || hostname.endsWith(`.${host}`)),
    ),
  )

const usesVpc = (hosts: ReadonlyArray<string>, gate: boolean, apiUrl: Option.Option<string>) =>
  gate && Option.exists(apiUrl, (url) => isVpcUrl(hosts, url))

/**
 * The Worker's `VPC` binding, declared only while an agent that is on has its
 * endpoint on a `VPC_HOSTS` host. A deployment that never does needs no VPC
 * Service, and the deploy token needs no Connectivity Directory permission.
 */
export const vpcBinding = Effect.gen(function* () {
  const settings = yield* vpcSettings
  if (Option.isNone(settings)) return {}
  const { service, hosts } = settings.value
  const review = usesVpc(hosts, yield* pullRequestReviewGate, yield* pullRequestReviewApiUrl)
  const chat = usesVpc(hosts, yield* chatBotGate, yield* chatAiApiUrl)
  return review || chat ? { VPC: Cloudflare.VpcService.lookup({ name: service }) } : {}
})

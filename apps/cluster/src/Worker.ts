import * as ConfigProvider from "effect/ConfigProvider"
import { RepositoryEligibility } from "./RepositoryEligibility.ts"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import { RepositoryLive } from "./LiveHub.ts"
import { liveUpdatesLayer, flushLive } from "./LiveUpdates.ts"
import type { LiveNamespace } from "./LiveUpdates.ts"
import { ActivityReader } from "./Labeling/Activity.ts"
import * as Schema from "effect/Schema"
import { RuleTestJobLayer, RuleTestJobRegistration, RuleTestJobs } from "./Labeling/RuleTestJob.ts"
import { RepositoryConnections } from "./RepositoryConnections.ts"
import { deployment } from "./Deployment.ts"
import { Readiness } from "./Ingress/Readiness.ts"
import {
  DiscoverInstallationsLayer,
  DiscoverInstallationsRegistration,
} from "./GitHub/DiscoverInstallations.ts"
import { LabelingSyncIntegrationLayer } from "./Labeling/SyncIntegration.ts"
import { LabelingAutomationIntegrationLayer } from "./Labeling/AutomationIntegration.ts"
import { LabelItemLayer, LabelItemRegistration } from "./Labeling/DirectLabeling.ts"
import * as AlchemyCloudflareCluster from "@effect/platform-cloudflare/AlchemyCloudflareCluster"
import { ALCHEMY_DEV } from "alchemy"
import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Postgres from "@alchemy.run/sql/Postgres"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Stream from "effect/Stream"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import * as Etag from "effect/http/Etag"
import * as Chat from "effect/chat/Chat"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpPlatform from "effect/http/HttpPlatform"
import * as HttpRouter from "effect/http/HttpRouter"
import { GitHubEventsDeadLetterQueue, GitHubEventsQueue } from "./GitHub/EventQueue.ts"
import { GitHubWebhookPayloadsBucket } from "./GitHub/PayloadStore.ts"
import { ingressSecrets } from "./Ingress/GitHubWebhook.ts"
import * as Access from "./Ingress/Access.ts"
import * as AccessJwt from "./Ingress/AccessJwt.ts"
import { makeRoutesLayer } from "./Ingress/Routes.ts"
import * as Config from "effect/Config"
import * as OpenRouterClient from "@effect/ai-openrouter/OpenRouterClient"
import * as OpenRouterDecisionModel from "@effect/ai-openrouter/OpenRouterDecisionModel"
import * as Cause from "effect/Cause"
import * as HttpServerRespondable from "effect/http/HttpServerRespondable"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import { JanitorHyperdrive } from "./Database.ts"
import * as PostgresTypes from "./PostgresTypes.ts"
import {
  GitHubEventsDeadLetter,
  GitHubPayloadReader,
  handleMessage,
} from "./GitHub/WebhookConsumer.ts"
import * as GitHubAppAuth from "./GitHub/AppAuth.ts"
import { GitHubBudget } from "./GitHub/RateBudget.ts"
import { GitHubHttpCache } from "./GitHub/HttpCache.ts"
import { GitHubReadModel } from "./GitHub/ReadModel.ts"
import { GitHubTransport } from "./GitHub/Transport.ts"
import {
  SyncInstallationInventoryLayer,
  SyncInstallationInventoryRegistration,
} from "./GitHub/SyncInstallationInventory.ts"
import { RefreshEntityLayer, RefreshEntityRegistration } from "./GitHub/RefreshEntity.ts"
import {
  SyncRepositoryTrackLayer,
  SyncRepositoryTrackRegistration,
} from "./GitHub/SyncRepositoryTrack.ts"
import { ContentPurge } from "./ContentPurge.ts"
import { RulesetActivation } from "./Labeling/Activation.ts"
import { LabelingOverview } from "./Labeling/Overview.ts"
import {
  AiClassifier,
  AiConsentService,
  ClassifierProvider,
  providerConfig,
  AiInputBudget,
  AiCacheTtl,
  aiCacheTtlConfig,
} from "./Labeling/Classifier.ts"
import { LabelingConfiguration } from "./Labeling/Configuration.ts"
import { Policies } from "./Labeling/Policies.ts"
import { LabelingRules } from "./Labeling/Rules.ts"
import { LabelingTest } from "./Labeling/Test.ts"
import { SyncPlanner } from "./SyncPlanner.ts"
import { SyncRepairCronLayer, SyncRepairCronName } from "./SyncRepairCron.ts"
import { SyncStatus } from "./SyncStatus.ts"
import { SyncTargets } from "./SyncTargets.ts"
import { GitHubWebhookJournal } from "./GitHub/WebhookJournal.ts"
import {
  ProjectGitHubWebhookLayer,
  ProjectGitHubWebhookRegistration,
} from "./GitHub/ProjectWebhook.ts"
import { WorkflowDispatcher } from "./WorkflowDispatcher.ts"
import { WorkflowOutbox, OutboxWake } from "./WorkflowOutbox.ts"
import { WorkflowOutboxCronLayer, WorkflowOutboxCronName } from "./WorkflowOutboxCron.ts"
import * as AccountLinking from "./AccountLinking.ts"
import { Teammates } from "./Teammates.ts"
import {
  SandboxWorkspaces,
  type WorkspaceNamespace,
} from "./PullRequestReview/Sandbox/WorkspaceClient.ts"
import {
  AdmitPullRequestReviewLayer,
  AdmitPullRequestReviewRegistration,
  PullRequestReviewAutomationIntegrationLayer,
} from "./PullRequestReview/Admission.ts"
import { pullRequestReviewInit } from "./PullRequestReview/Config.ts"
import { RunPublisherLayer } from "./PullRequestReview/Publish.ts"
import { ReviewAgentLayer, ReviewModelLayer } from "./PullRequestReview/ReviewAgent.ts"
import {
  PullRequestReviewRun,
  PullRequestReviewRunLayer,
  RunTranscripts,
} from "./PullRequestReview/RunEntity.ts"
import {
  PullRequestScheduler,
  PullRequestSchedulerLayer,
  RepositoryDisabler,
} from "./PullRequestReview/Scheduler.ts"
import { PullRequestReviewStore } from "./PullRequestReview/Store.ts"
import { AutomationIntegration } from "./AutomationIntegration.ts"
import {
  exportGitEgress,
  ReviewWorkspace,
  ReviewWorkspaceLive,
} from "./PullRequestReview/Sandbox/WorkspaceObject.ts"
import { type Vpc, type VpcFetcher, vpcBinding, vpcSettings } from "./Vpc.ts"
import { ChatModelsLayer } from "./Chat/Agent.ts"
import {
  chatBotGate,
  chatBotInit,
  chatBrowserRun,
  type ChatEgressSecrets,
  chatEgressSecrets,
  chatGateModel,
  chatSandboxInit,
  chatSkillsConfig,
} from "./Chat/Config.ts"
import { ReplyGate } from "./Chat/Gate.ts"
import { ChatKillSwitch, ChatKillSwitchStore } from "./Chat/KillSwitch.ts"
import { mcpCredentialsFrom } from "./Chat/McpCredentialClient.ts"
import { McpCredentialLive, McpCredentialObject } from "./Chat/McpCredentialObject.ts"
import { ChatMcpServers } from "./Chat/McpServers.ts"
import { McpServerStore } from "./Chat/McpServerStore.ts"
import {
  type Backfill,
  ChatBackfill,
  ChatSession,
  ChatSessionControl,
  ChatSessionLayer,
} from "./Chat/Session.ts"
import { ChatSessionIndex } from "./Chat/SessionIndex.ts"
import { discordSettings } from "./Chat/Discord/Config.ts"
import { ChatDiscordGateway, ChatDiscordGatewayLive, GATEWAY_NAME } from "./Chat/Discord/Gateway.ts"
import { DiscordSessions } from "./Chat/Discord/Ingress.ts"
import * as DiscordApi from "./Chat/Discord/Api.ts"
import { SlackConfig, slackSettings } from "./Chat/Slack/Config.ts"
import { SlackSessions, SlackWebhookRoutesLayer } from "./Chat/Slack/Ingress.ts"
import * as SlackApi from "./Chat/Slack/Api.ts"
import { ChatCredentials } from "./Chat/Egress/BotApp.ts"
import { ChatSandboxPool, ChatSandboxPoolLive } from "./Chat/Sandbox/PoolObject.ts"
import { ChatSandboxes } from "./Chat/Sandbox/Sandboxes.ts"
import { ChatSkills, SkillsGitHub } from "./Chat/Sandbox/Skills.ts"
import {
  ChatWorkspace,
  ChatWorkspaceLive,
  exportChatEgress,
} from "./Chat/Sandbox/WorkspaceObject.ts"

/** The hostname both Workers serve. The website Worker owns the domain. */
const ZONE = "effectful.co"
/**
 * The audience `alchemy dev` stamps on its simulated Access context. Real
 * audiences are 64 hex characters, so this can never match a deployed one.
 */
const LOCAL_DEV_AUDIENCE = "local-dev"
const LOCAL_DEV_EMAIL = "dev@janitor.local"

/**
 * `CloudflareRuntime` imports `cloudflare:workers`, which exists only in the
 * bundled Worker. Alchemy's plan and Vitest import this module in Node, so
 * they get an empty layer instead.
 */
const CloudflareRuntimeLayer = globalThis.__ALCHEMY_RUNTIME__
  ? Layer.unwrap(
      Effect.promise(() =>
        import("@effect/platform-cloudflare/CloudflareRuntime").then((module) => module.layer),
      ),
    )
  : Layer.empty

export default class ClusterWorker extends Cloudflare.Worker<ClusterWorker>()(
  "ClusterWorker",
  Effect.gen(function* () {
    // Under `alchemy dev` there is no edge: Access is not declared and the
    // local identity stands in for it. This must be the `Config` value and
    // not `AlchemyContext`: the bind phase is bundled into the Worker, and
    // that service exists only in the CLI process, so reading it here fails
    // at runtime with "Service not found: alchemy/Context".
    const dev = yield* ALCHEMY_DEV
    const localPort = yield* Config.Int("JANITOR_LOCAL_API_PORT").pipe(Config.withDefault(8787))
    const webPort = yield* Config.Int("JANITOR_LOCAL_WEB_PORT").pipe(Config.withDefault(1337))
    const target = yield* deployment
    const access = yield* Access.declare({ dev, domain: target.domain, stage: target.stage })
    // The private service gateway's Workers VPC Service, bound as `VPC` only
    // while PR review's or the chat bot's endpoint is behind it.
    const vpc = yield* vpcBinding

    // A deploy leaves the local audience empty and declares no simulated
    // identity, so the runtime fallback that admits header-less requests has
    // nothing it could ever match.
    const localDev = dev
      ? { audience: LOCAL_DEV_AUDIENCE, identity: { email: LOCAL_DEV_EMAIL } }
      : undefined

    return {
      main: import.meta.url,
      // The pinned local workerd is 1.20260704.1; newer dates fail at startup.
      // `enable_ctx_exports` gives the PR review and chat workspace DOs
      // `ctx.exports.GitEgress` and `ctx.exports.ChatEgress` to route their
      // sandboxes' egress to.
      compatibility: {
        date: dev ? "2026-07-04" : "2026-09-05",
        flags: ["nodejs_compat", "enable_ctx_exports"],
      },
      // The website Worker holds the custom domain for this hostname. A route
      // is more specific than a custom domain, so the API paths land here and
      // everything else falls through to the website. Access protects the
      // hostname, so both are covered without either Worker enrolling.
      routes: dev ? [] : [{ pattern: `${target.domain}/api/v1/*`, zoneName: ZONE }],
      workersDev: false,
      observability: { enabled: true, headSamplingRate: 1, traces: { enabled: true } },
      limits: { cpuMs: 300_000 },
      // Read at init from the environment: the plan-phase Config interceptor
      // only binds values it can resolve from the deploy environment.
      env: {
        ACCESS_AUD: access?.aud ?? "",
        LOCAL_DEV_AUDIENCE: localDev?.audience ?? "",
        // Platform callbacks return to the browser at this origin.
        PUBLIC_ORIGIN: dev ? `http://localhost:${webPort}` : `https://${target.domain}`,
        ...vpc,
      },
      dev: {
        port: localPort,
        // Fail rather than drift to another port: the web app's dev proxy
        // and the README both name this one.
        strictPort: true,
        ...(localDev === undefined
          ? {}
          : { access: { aud: localDev.audience, identity: localDev.identity } }),
      },
    }
  }),
  Effect.gen(function* () {
    const hyperdrive = yield* Cloudflare.Hyperdrive.Connect(JanitorHyperdrive)

    const githubEventsQueue = yield* GitHubEventsQueue
    const githubDeadLetterQueue = yield* Cloudflare.Queues.WriteQueue(
      yield* GitHubEventsDeadLetterQueue,
    )
    const githubPayloadsBucket = yield* Cloudflare.R2.ReadWriteBucket(
      yield* GitHubWebhookPayloadsBucket,
    )

    const DatabaseLayer = Postgres.PostgresLayer({
      url: hyperdrive.connectionString,
      types: PostgresTypes.types,
    })

    // Every secret is read here, during init, so Alchemy binds it at deploy
    // time. The cluster layer is built lazily and cannot register bindings.
    const dev = yield* ALCHEMY_DEV
    const appConfig = Config.unwrap(
      GitHubAppAuth.config({
        appId: "GITHUB_APP_ID",
        privateKey: "GITHUB_APP_PRIVATE_KEY",
      }),
    )
    // Development uses the development GitHub App when Infisical supplies its
    // credentials. Without them live GitHub access stays disabled and a
    // placeholder secret stands in for the webhook signature.
    const appCredentials = dev ? yield* Config.option(appConfig) : Option.some(yield* appConfig)
    const localCredentials = Option.isNone(appCredentials)
      ? ConfigProvider.layer(
          ConfigProvider.fromUnknown({ GITHUB_WEBHOOK_SECRET: "janitor-local-webhook" }),
        )
      : Layer.empty
    const secrets = yield* Config.unwrap(ingressSecrets).pipe(Effect.provide(localCredentials))
    // The classifier provider is optional: without a key every classifier
    // policy evaluates unknown, which preserves labels.
    const ai = yield* Config.unwrap(providerConfig)
    // PR review reads its settings later, in the cluster layer; reading them
    // here is what binds them.
    yield* pullRequestReviewInit
    // `VPC_SERVICE` and `VPC_HOSTS`, read here so the deployed Worker has
    // them: the models route by `VPC_HOSTS` at runtime.
    const vpcRouting = yield* vpcSettings
    // The chat bot is off for the whole deployment until `CHAT_AI_API_URL` and
    // `CHAT_AI_API_KEY` are set; until then no other chat setting is read, and
    // no chat sandbox, egress entrypoint or session is bound.
    const chatBot = yield* chatBotGate
    if (chatBot) {
      yield* chatSandboxInit
      yield* chatBotInit
    }
    const chatGate = chatBot ? yield* chatGateModel : ""
    // Slack stays off until all four `SLACK_*` settings are set.
    const slack = chatBot ? yield* slackSettings : Option.none()
    // Discord stays off until all three `DISCORD_*` settings are set.
    const discord = chatBot ? yield* discordSettings : Option.none()
    // The chat bot's GitHub App and Multica PAT, each optional: without them
    // the chat egress proxy hands GitHub and Multica no credential.
    const chatSecrets: ChatEgressSecrets = chatBot
      ? yield* chatEgressSecrets
      : { app: Option.none(), multicaToken: Option.none() }
    // The repository the bot's skills come from, read through janitor's App;
    // unset, the bot gets only the bundled `multica-platform` skill.
    const chatSkills = chatBot ? yield* chatSkillsConfig : Option.none()
    const cacheTtl = yield* aiCacheTtlConfig
    const inputBudget = yield* Config.schema(
      Schema.Int.check(Schema.isBetween({ minimum: 4000, maximum: 64000 })),
      "LABELING_AI_INPUT_BYTES",
    ).pipe(Config.withDefault(16000))
    const ProviderLayer = Option.match(ai.apiKey, {
      onNone: () => ClassifierProvider.unavailable,
      onSome: (apiKey) =>
        ClassifierProvider.fromDecisionModel({ provider: "openrouter", model: ai.model }).pipe(
          Layer.provide(OpenRouterDecisionModel.layer({ model: ai.model })),
          Layer.provide(OpenRouterClient.layer({ apiKey })),
          Layer.provide(FetchHttpClient.layer),
        ),
    })
    // Account linking is optional; the account page says whether this
    // deployment can connect GitHub accounts.
    const linking = yield* Config.unwrap(AccountLinking.linkingSecrets)

    const GitHubAuthLayer = Option.match(appCredentials, {
      onSome: GitHubAppAuth.layerFrom,
      onNone: () =>
        Layer.succeed(GitHubAppAuth.GitHubAppAuth, {
          appJwt: Effect.fail(
            new GitHubAppAuth.GitHubAppAuthError({
              operation: "signJwt",
              message: "Live GitHub access is disabled without development App credentials",
            }),
          ),
          installationToken: () =>
            Effect.fail(
              new GitHubAppAuth.GitHubAppAuthError({
                operation: "installationToken",
                message: "Live GitHub access is disabled without development App credentials",
              }),
            ),
          revokeInstallationToken: () => Effect.void,
          invalidateInstallationToken: () => Effect.void,
        }),
    })
    // PR review sandboxes: one workspace DO per run, each owning a container
    // whose egress goes through the `GitEgress` entrypoint.
    yield* exportGitEgress
    const workspaces = yield* ReviewWorkspace.pipe(
      Effect.provide(
        ReviewWorkspaceLive.pipe(
          Layer.provide(GitHubAuthLayer),
          Layer.provide(FetchHttpClient.layer),
        ),
      ),
    )
    // Chat sandboxes: one workspace DO per chat session, each owning a
    // container, and one pool DO that decides which sessions hold one. Their
    // egress goes through the `ChatEgress` entrypoint, with the tokens the
    // session's workspace mints. Both classes stay declared while the bot is
    // off, so turning it off never deletes their storage; the workspace has
    // no container then, and nothing acquires one.
    if (chatBot) yield* exportChatEgress
    // Browser Run's Quick Actions, which `ChatEgress` runs for the sandbox
    // through this binding, so no Cloudflare token is involved.
    if (chatBot && (yield* chatBrowserRun)) yield* Cloudflare.Workers.Browser("BROWSER")
    const chatWorkspaces = yield* ChatWorkspace.pipe(
      Effect.provide(
        ChatWorkspaceLive.pipe(
          Layer.provide(ChatCredentials.layerFrom(chatSecrets)),
          Layer.provide(
            ChatSkills.layerFrom(chatSkills).pipe(
              Layer.provide(SkillsGitHub.layer),
              Layer.provide(GitHubAuthLayer),
            ),
          ),
          Layer.provide(FetchHttpClient.layer),
        ),
      ),
    )
    const chatPools = yield* ChatSandboxPool.pipe(Effect.provide(ChatSandboxPoolLive))
    // Each dashboard MCP server's credential: one object per server, named by
    // its id. Declared even while the bot is off, so its storage survives that.
    const mcpCredentialObjects = yield* McpCredentialObject.pipe(
      Effect.provide(McpCredentialLive.pipe(Layer.provide(FetchHttpClient.layer))),
    )
    const GitHubTransportLayer = GitHubTransport.layer.pipe(
      Layer.provideMerge(GitHubAuthLayer),
      Layer.provideMerge(GitHubBudget.layer),
      Layer.provide(FetchHttpClient.layer),
    )

    yield* RepositoryLive
    const liveEnvironment = yield* Cloudflare.Workers.WorkerEnvironment
    // Empty everywhere except under `alchemy dev`; see the bind phase.
    const localDevAudience =
      typeof liveEnvironment.LOCAL_DEV_AUDIENCE === "string" &&
      liveEnvironment.LOCAL_DEV_AUDIENCE.length > 0
        ? liveEnvironment.LOCAL_DEV_AUDIENCE
        : undefined
    const publicOrigin =
      typeof liveEnvironment.PUBLIC_ORIGIN === "string" ? liveEnvironment.PUBLIC_ORIGIN : ""
    // The `VPC_HOSTS` models reach through the `VPC` binding, which is
    // present only while one of their endpoints is on them; see the bind phase.
    const vpc: Vpc = {
      hosts: Option.match(vpcRouting, { onNone: () => [], onSome: ({ hosts }) => hosts }),
      binding: liveEnvironment.VPC as VpcFetcher | undefined,
    }
    let notifyOutbox: Effect.Effect<void> = Effect.void
    const ChatLayer = chatBot
      ? ChatSessionLayer.pipe(
          Layer.provide(ChatModelsLayer(vpc)),
          // The reply gate asks Jev with labeling's OpenRouter key.
          Layer.provide(ReplyGate.decisionModel({ apiKey: ai.apiKey, model: chatGate })),
          Layer.provide(
            ChatSandboxes.layer({
              pools: chatPools,
              workspaces: chatWorkspaces,
              namespace: liveEnvironment.ChatWorkspace as WorkspaceNamespace,
            }),
          ),
          // `Chat` with each platform that is on; a thread on one that is
          // off fails `NoAdapter` and backfills nothing.
          Layer.provide(
            Layer.effect(
              ChatBackfill,
              Effect.gen(function* () {
                const backfills: Record<string, Backfill> = {}
                if (Option.isSome(slack)) backfills.slack = yield* SlackApi.connect(slack.value)
                if (Option.isSome(discord))
                  backfills.discord = yield* DiscordApi.connect(discord.value)
                return backfills
              }),
            ).pipe(Layer.provideMerge(Chat.layer), Layer.provide(FetchHttpClient.layer)),
          ),
          Layer.provide(ChatKillSwitch.stored),
          // Private servers need Slack, for the channel check; without it
          // only the other servers are offered.
          Layer.provide(
            Option.match(slack, {
              onNone: () => ChatMcpServers.layerWithoutSlack,
              onSome: (config) =>
                ChatMcpServers.layer.pipe(Layer.provide(SlackConfig.layerFrom(config))),
            }).pipe(Layer.provide(FetchHttpClient.layer)),
          ),
        )
      : Layer.empty
    const ClusterLayer = Layer.mergeAll(
      DiscoverInstallationsLayer,
      ProjectGitHubWebhookLayer,
      SyncInstallationInventoryLayer,
      SyncRepositoryTrackLayer,
      RefreshEntityLayer,
      LabelItemLayer,
      RuleTestJobLayer,
      WorkflowOutboxCronLayer,
      SyncRepairCronLayer,
      AdmitPullRequestReviewLayer,
      PullRequestSchedulerLayer,
      RepositoryDisabler.layer,
      RunTranscripts.layer,
      chatBot ? ChatSessionControl.layer : ChatSessionControl.unavailable,
      ChatLayer,
      PullRequestReviewRunLayer.pipe(
        Layer.provide(RunPublisherLayer),
        Layer.provide(ReviewAgentLayer.pipe(Layer.provide(ReviewModelLayer(vpc)))),
      ),
    ).pipe(
      Layer.provideMerge(
        Layer.mergeAll(
          LabelingSyncIntegrationLayer,
          AutomationIntegration.combine(
            LabelingAutomationIntegrationLayer,
            PullRequestReviewAutomationIntegrationLayer,
          ),
        ),
      ),
      Layer.provideMerge(
        Layer.mergeAll(
          SyncPlanner.layer,
          SyncStatus.layer,
          RepositoryConnections.layer,
          AccountLinking.AccountLinking.layer.pipe(
            Layer.provide(AccountLinking.configLayer(linking, publicOrigin)),
            Layer.provide(FetchHttpClient.layer),
          ),
          LabelingRules.layer,
          LabelingTest.layer,
          RuleTestJobs.layer,
          LabelingOverview.layer,
          ActivityReader.layer,
          PullRequestReviewStore.layer,
          ChatSessionIndex.layer,
          ChatKillSwitchStore.layer,
          McpServerStore.layer,
          mcpCredentialsFrom(mcpCredentialObjects),
        ),
      ),
      Layer.provideMerge(Policies.layer),
      Layer.provideMerge(Layer.mergeAll(LabelingConfiguration.layer, AiClassifier.layer)),
      Layer.provideMerge(AiConsentService.layer),
      Layer.provideMerge(ProviderLayer),
      Layer.provideMerge(
        WorkflowDispatcher.layer([
          DiscoverInstallationsRegistration,
          ProjectGitHubWebhookRegistration,
          SyncInstallationInventoryRegistration,
          SyncRepositoryTrackRegistration,
          RefreshEntityRegistration,
          LabelItemRegistration,
          RuleTestJobRegistration,
          AdmitPullRequestReviewRegistration,
        ]),
      ),
      Layer.provideMerge(GitHubTransportLayer),
      Layer.provideMerge(Teammates.layer),
      Layer.provideMerge(
        Layer.mergeAll(
          RepositoryEligibility.layer,
          GitHubWebhookJournal.layer,
          Readiness.layer,
          liveUpdatesLayer(liveEnvironment.RepositoryLive as LiveNamespace),
          GitHubReadModel.layer,
          SyncTargets.layer,
          ContentPurge.layer,
          GitHubHttpCache.layer,
          GitHubPayloadReader.fromBucket(githubPayloadsBucket),
          GitHubEventsDeadLetter.fromQueue(githubDeadLetterQueue),
          RulesetActivation.layer,
          SandboxWorkspaces.layer({
            stubs: workspaces,
            namespace: liveEnvironment.PullRequestReviewWorkspace as WorkspaceNamespace,
          }),
        ),
      ),
      Layer.provideMerge(WorkflowOutbox.layer),
      Layer.provide(DatabaseLayer),
      Layer.provide(Layer.succeed(AiInputBudget, inputBudget)),
      Layer.provide(Layer.succeed(AiCacheTtl, cacheTtl)),
      Layer.provide(
        Layer.succeed(
          OutboxWake,
          Effect.suspend(() => notifyOutbox),
        ),
      ),
      // Reaches the fetch, queue and cron handlers through `cluster.provide`.
      Layer.provideMerge(CloudflareRuntimeLayer),
    )

    const cluster = yield* AlchemyCloudflareCluster.make({
      entities: chatBot
        ? [PullRequestScheduler, PullRequestReviewRun, ChatSession]
        : [PullRequestScheduler, PullRequestReviewRun],
      layer: ClusterLayer,
    })
    const wakeOutboxDispatch = cluster.wake(WorkflowOutboxCronName)
    notifyOutbox = wakeOutboxDispatch()
    const wakeSyncRepair = cluster.wake(SyncRepairCronName)
    // The Discord gateway: one object holding the bot's socket and handing
    // messages to the chat sessions. Declared while Discord is off, so
    // turning it off never deletes its storage; its alarm then stops the
    // shard. The cron turns it on, and starts it again after a deploy.
    const gateways = yield* ChatDiscordGateway.pipe(
      Effect.provide(ChatDiscordGatewayLive(DiscordSessions.fromCluster(cluster.provide))),
    )
    const startDiscordGateway = Option.isSome(discord)
      ? Effect.suspend(() => gateways.getByName(GATEWAY_NAME).start()).pipe(
          Effect.catchCause((cause) =>
            Effect.logError("Couldn't start the Discord gateway", cause),
          ),
        )
      : Effect.void
    yield* Cloudflare.Workers.cron("* * * * *", () =>
      cluster.provide(
        Effect.all([wakeOutboxDispatch(), wakeSyncRepair(), startDiscordGateway], {
          discard: true,
        }),
      ),
    )

    yield* Cloudflare.Queues.consumeQueueMessages(
      githubEventsQueue,
      { batchSize: 10, maxRetries: 10, retryDelay: "1 minute" },
      (messages) =>
        cluster.provide(
          Stream.runForEach(messages, (message) =>
            handleMessage(message).pipe(
              Effect.catchCause(
                Effect.fnUntraced(function* (cause) {
                  yield* Effect.logError("GitHub webhook consumer defect", cause).pipe(
                    Effect.annotateLogs({ messageId: message.id }),
                  )
                  message.retry()
                }),
              ),
            ),
          ),
        ),
    )

    // Signed webhook ingress and the human sync routes live in the same
    // deployment as the consumer and workflows, so there is no internal hop
    // between acceptance and journaling.
    const HttpPlatformStubLayer = Layer.succeed(HttpPlatform.HttpPlatform, {
      platform: "web",
      compression: {
        algorithms: new Set<HttpPlatform.CompressionAlgorithm>(),
        compressResponse: () =>
          Effect.die("HttpPlatform.compression.compressResponse not supported"),
      },
      fileResponse: () => Effect.die("HttpPlatform.fileResponse not supported"),
      fileWebResponse: () => Effect.die("HttpPlatform.fileWebResponse not supported"),
    })
    const env = yield* Cloudflare.Workers.WorkerEnvironment
    // The audience binding is empty during plan, when no request can arrive.
    // At runtime an empty audience matches no assertion, so a missing binding
    // fails closed rather than open.
    const accessAudience = typeof env.ACCESS_AUD === "string" ? env.ACCESS_AUD : ""
    const slackRoutes = Option.match(slack, {
      onNone: () => Layer.empty,
      onSome: (config) =>
        SlackWebhookRoutesLayer.pipe(
          Layer.provide(SlackConfig.layerFrom(config)),
          Layer.provide(SlackSessions.fromCluster(cluster.provide)),
          Layer.provide(FetchHttpClient.layer),
        ),
    })
    const apiRoutes = yield* HttpRouter.toHttpEffect(
      makeRoutesLayer(secrets, { localDevAudience }, slackRoutes).pipe(
        Layer.provide(
          AccessJwt.layerFrom({ teamDomain: Access.TEAM_DOMAIN, audience: accessAudience }),
        ),
        Layer.provide([
          Etag.layer,
          HttpPlatformStubLayer,
          // `HttpApiBuilder` asks for a file system to serve file bodies; no route does.
          FileSystem.layerNoop({}),
          Path.layer,
          FetchHttpClient.layer,
        ]),
      ),
    )
    // Route errors that know their response (400 for a malformed request,
    // 404 for no route) become that response; anything else is a 500.
    const api = apiRoutes.pipe(
      Effect.catchCause((cause) => {
        const error = Cause.squash(cause)
        const expected = HttpServerRespondable.isRespondable(error)
        return (
          expected
            ? Effect.logWarning("API request rejected", cause)
            : Effect.logError("API request failed", cause)
        ).pipe(
          Effect.andThen(
            HttpServerRespondable.toResponseOrElseDefect(
              error,
              HttpServerResponse.empty({ status: 500 }),
            ),
          ),
        )
      }),
    )

    return {
      fetch: cluster.provide(
        api.pipe(
          Effect.tap((response) =>
            Effect.gen(function* () {
              const request = yield* HttpServerRequest.HttpServerRequest
              if (response.status < 400 && request.method !== "GET" && request.method !== "HEAD") {
                const execution = yield* Cloudflare.Workers.WorkerExecutionContext
                yield* execution.waitUntil(flushLive)
              }
            }),
          ),
        ),
      ),
    }
  }).pipe(
    Effect.provide([
      // Reaches the Durable Objects, which run with this program's context
      // rather than the cluster's.
      CloudflareRuntimeLayer,
      Cloudflare.Hyperdrive.ConnectBinding,
      Cloudflare.Queues.WriteQueueBinding,
      Cloudflare.Queues.EventSourceLive,
      Cloudflare.R2.ReadWriteBucketBinding,
      Cloudflare.R2.WriteBucketBinding,
      Cloudflare.Workers.RateLimitBinding,
      Cloudflare.Workers.BrowserBinding,
      Cloudflare.Workers.CronEventSourceLive,
    ]),
  ),
) {}

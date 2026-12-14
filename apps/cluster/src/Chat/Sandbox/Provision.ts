import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import * as Schema from "effect/Schema"

/**
 * Provisioning a chat sandbox (EFF-3016): the Worker posts the sandbox's
 * environment and skills to the container's `/provision`, and the container
 * applies them. Nothing is checked out; the model clones on demand.
 *
 * The egress proxy replaces the placeholder sent by `gh` with a real token.
 */

const GIT_NAME = "Effect Bot"
const GIT_EMAIL = "tech-ops@effectful.co"

/** A skill folder name, as in `.agents/skills/<name>`. */
const SkillName = Schema.String.check(Schema.isPattern(/^[a-z0-9][a-z0-9-]*$/))

/** A relative path inside a skill folder, with no `.` or `..` segments. */
const SkillPath = Schema.String.check(
  Schema.makeFilter(
    (path) =>
      path.length > 0 &&
      !path.startsWith("/") &&
      path.split("/").every((segment) => segment !== "" && segment !== "." && segment !== ".."),
    { expected: "a relative path inside the skill folder" },
  ),
)

export const SkillFile = Schema.Struct({
  path: SkillPath,
  content: Schema.String,
})
export type SkillFile = typeof SkillFile.Type

export const Skill = Schema.Struct({
  name: SkillName,
  files: Schema.Array(SkillFile),
})
export type Skill = typeof Skill.Type

export const ProvisionRequest = Schema.Struct({
  /** Set in the container's process environment, which every command inherits. */
  environment: Schema.Record(Schema.String, Schema.String),
  /** Written to `$HOME/.agents/skills/<name>`, replacing any folder there. */
  skills: Schema.Array(Skill),
})
export type ProvisionRequest = typeof ProvisionRequest.Type

/**
 * The Git identity and placeholder token for `gh`.
 */
export const sandboxEnvironment = (): Record<string, string> => ({
  GIT_AUTHOR_NAME: GIT_NAME,
  GIT_AUTHOR_EMAIL: GIT_EMAIL,
  GIT_COMMITTER_NAME: GIT_NAME,
  GIT_COMMITTER_EMAIL: GIT_EMAIL,
  GH_TOKEN: "placeholder",
})

/** What the Worker posts to `/provision`: the sandbox environment and its skills (`Skills.ts`). */
export const provisionRequest = (skills: ReadonlyArray<Skill>): ProvisionRequest => ({
  environment: sandboxEnvironment(),
  skills,
})

/**
 * Sets the container environment and writes the skill folders under `home`.
 * Idempotent so the workspace can retry provisioning.
 */
export const applyProvision = Effect.fnUntraced(function* (options: {
  readonly request: ProvisionRequest
  readonly env: Record<string, string | undefined>
  readonly home: string
}) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  for (const [name, value] of Object.entries(options.request.environment)) {
    options.env[name] = value
  }
  for (const skill of options.request.skills) {
    const folder = path.join(options.home, ".agents", "skills", skill.name)
    yield* fs.remove(folder, { recursive: true, force: true })
    for (const file of skill.files) {
      const target = path.join(folder, file.path)
      yield* fs.makeDirectory(path.dirname(target), { recursive: true })
      yield* fs.writeFileString(target, file.content)
    }
  }
})

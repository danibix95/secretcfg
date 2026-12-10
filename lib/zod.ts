/** ZodSecret module
 *
 * @module @danibix95/secretcfg/zod
 */
import dotenvx from '@dotenvx/dotenvx'
import { parse as parseIni } from '@std/ini'
import * as path from '@std/path'
import { parse as parseYamlRaw } from '@std/yaml'
import { Buffer } from 'node:buffer'
import { readFileSync } from 'node:fs'
import process from 'node:process'
import { z } from 'zod'

// ========= Explicit types for publishing the library ========= //

type EnvConfigZodObject = z.ZodObject<{
  type: z.ZodLiteral<'env'>
  key: z.ZodString
  optional: z.ZodOptional<z.ZodDefault<z.ZodBoolean>>
  encoding: z.ZodOptional<
    z.ZodEnum<{
      base64: 'base64'
    }>
  >
}, z.core.$strip>

type FileConfigZodObject = z.ZodObject<{
  type: z.ZodLiteral<'file'>
  path: z.ZodString
  key: z.ZodOptional<z.ZodString>
  encoding: z.ZodOptional<
    z.ZodEnum<{
      base64: 'base64'
    }>
  >
}, z.core.$strip>

type FromEnvZodPipe = z.ZodPipe<
  EnvConfigZodObject,
  z.ZodTransform<string, {
    type: 'env'
    key: string
    optional?: boolean | undefined
    encoding?: 'base64' | undefined
  }>
>

type FromFileZodPipe = z.ZodPipe<
  FileConfigZodObject,
  z.ZodTransform<string, {
    type: 'file'
    path: string
    key?: string | undefined
    encoding?: 'base64' | undefined
  }>
>

type ZodSecretZodUnion = z.ZodUnion<readonly [z.ZodString, FromEnvZodPipe, FromFileZodPipe]>

// ============================================================= //

const fromPlain: z.ZodString = z.string().meta({
  title: 'PlainSecretConfig',
  description: 'a secret value stored directly as plain text',
})

const envConfig: EnvConfigZodObject = z
  .object({
    type: z.literal('env'),
    key: z.string().min(1),
    optional: z.boolean().default(false).optional(),
    encoding: z.enum(['base64']).optional(),
  })
  .meta({
    id: 'EnvSecretConfig',
    title: 'EnvSecretConfig',
    description: 'a secret whose value must be loaded from an environment variable',
  })

const fileConfig: FileConfigZodObject = z
  .object({
    type: z.literal('file'),
    path: z.string().min(1),
    key: z.string().min(1).optional(),
    encoding: z.enum(['base64']).optional(),
  })
  .meta({
    id: 'FileSecretConfig',
    title: 'FileSecretConfig',
    description: 'a secret whose value must be loaded from a file or a key within a file',
  })

const fromEnv: FromEnvZodPipe = envConfig.transform(loadFromEnv)
const fromFile: FromFileZodPipe = fileConfig.transform(loadFromFile)

function loadFromEnv(t: EnvConfig, ctx: z.RefinementCtx): string {
  const value = process.env[t.key]

  if (!value || value.trim().length === 0) {
    // by default treat empty of missing value as an error
    ctx.issues.push({ code: 'custom', message: 'environment variable does not exist', input: t.key, path: [t.key] })

    return z.NEVER
  }

  if (t.encoding) {
    return Buffer.from(value, t.encoding).toString('utf8')
  }

  return value
}

function loadFromFile(t: FileConfig, ctx: z.RefinementCtx): string {
  const filepath = path.resolve(process.cwd(), t.path)
  const extension = path.extname(filepath).replace(/^\./, '')

  let rawConfig: string
  try {
    rawConfig = readFileSync(filepath, { encoding: 'utf-8' })
  } catch (err) {
    const message = `failed to read selected file: ${errorMessage(err)}`
    ctx.issues.push({ code: 'custom', message, input: t.path, path: [t.path] })

    return z.NEVER
  }

  if (!t.key) {
    return decode(rawConfig, t.encoding)
  }

  switch (extension) {
    case 'json': {
      try {
        return extractKey({ rawConfig, key: t.key, parse: JSON.parse, ctx, encoding: t.encoding })
      } catch (err) {
        const message = `failed to extract key '${t.key}' from JSON file: ${errorMessage(err)}`
        ctx.issues.push({ code: 'custom', message, input: t.path, key: t.key, path: [t.path] })

        return z.NEVER
      }
    }
    case 'yml':
    case 'yaml': {
      try {
        return extractKey({ rawConfig, key: t.key, parse: parseYaml, ctx, encoding: t.encoding })
      } catch (err) {
        const message = `failed to extract key '${t.key}' from YAML file: ${errorMessage(err)}`
        ctx.issues.push({ code: 'custom', message, input: t.path, key: t.key, path: [t.path] })

        return z.NEVER
      }
    }
    case 'env': {
      try {
        return extractKey({ rawConfig, key: t.key, parse: dotenvx.parse, ctx, encoding: t.encoding })
      } catch (err) {
        const message = `failed to extract key '${t.key}' from  .env file: ${errorMessage(err)}`
        ctx.issues.push({ code: 'custom', message, input: t.path, key: t.key, path: [t.path] })

        return z.NEVER
      }
    }
    case 'ini': {
      try {
        return extractKey({ rawConfig, key: t.key, parse: parseIni, ctx, encoding: t.encoding })
      } catch (err) {
        const message = `failed to extract key '${t.key}' from INI file: ${errorMessage(err)}`
        ctx.issues.push({ code: 'custom', message, input: t.path, key: t.key, path: [t.path] })

        return z.NEVER
      }
    }
    default: {
      const message = `key '${t.key}' cannot be extracted from a file with an unknown extension`
      ctx.issues.push({ code: 'custom', message, input: t.path, key: t.key, path: [t.path] })

      return z.NEVER
    }
  }
}

function extractKey({
  rawConfig,
  key,
  parse,
  ctx,
  encoding,
}: {
  rawConfig: string
  key: string
  parse: (data: string) => Record<string, unknown>
  ctx: z.RefinementCtx
  encoding: 'base64' | undefined
}): string {
  const config = parse(rawConfig)

  if (config[key] && ['string', 'number', 'boolean'].includes(typeof config[key])) {
    return decode(String(config[key]), encoding)
  }

  const message = `selected key '${key}' can not be converted to a meaningful string`
  ctx.issues.push({ code: 'custom', message, input: path, key })

  return z.NEVER
}

function decode(value: string, requestedEncoding?: 'base64') {
  if (requestedEncoding === 'base64') {
    return Buffer.from(value, 'base64').toString('utf-8')
  }

  return value
}

function parseYaml(content: string): Record<string, unknown> {
  const output = parseYamlRaw(content)

  if (!output) {
    throw new Error('empty yaml document found')
  }

  if (Array.isArray(output)) {
    throw new Error('yaml document with a top-level array is not supported for loading secret')
  }

  if (Object.getOwnPropertySymbols(output).length > 0) {
    throw new Error('yaml document must not generate any Object symbols')
  }

  return output as Record<string, unknown>
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : ''
}

function isZodPipeDef(zodTypeDef: z.core.$ZodTypeDef): zodTypeDef is z.core.$ZodPipeDef {
  return zodTypeDef.type === 'pipe'
}

/** A secret container, which resolves its value depending on the configured type.
 *
 *  Inspired by https://docs.rs/secret_rs/latest/secret_rs/
 */
export const zodSecret: ZodSecretZodUnion = z.union([
  fromPlain,
  fromEnv,
  fromFile,
]).meta({
  id: 'ZodSecret',
  title: 'ZodSecret',
  description: 'A secret container, which resolves its value depending on the configured type',
})

export type EnvConfig = z.infer<typeof envConfig>
export type FileConfig = z.infer<typeof fileConfig>
export type ZodSecret = z.infer<typeof zodSecret>

/** A function that overrides the JSON schema definition of a Zod Secret with its input one.
 *  This is necessary since Zod Secret relies on transform operation,
 *  which cannot be represented as JSON schema.
 *
 * @param ctx
 */
export function zodSecretSchemaOverride(ctx: {
  zodSchema: z.core.$ZodTypes
  jsonSchema: z.core.JSONSchema.BaseSchema
  path: (string | number)[]
}) {
  const def = ctx.zodSchema._zod.def

  // handle unions, so that in the case a transform/pipe is found,
  // the underlying type definition is extracted
  if (def.type === 'union') {
    ctx.jsonSchema.anyOf = def.options.map((option: z.core.$ZodType) => {
      // extract underlying schema on transform/pipe
      const targetDef = isZodPipeDef(option._zod.def) ? option._zod.def.in : option

      // recursively generate the JSON schema to extract the schema before the transform
      const schema = z.toJSONSchema(targetDef, { unrepresentable: 'throw' })

      // remove schema version, since it already specified at the root of the schema
      delete schema.$schema

      return inlineRootDefinition(schema)
    })
  }
}

/** zod moves a root schema that has an `id` into `$defs` and replaces it with a `$ref`.
 *  once embedded into another schema, that `$ref` would point to a definition missing from the root:
 *  inline the definition back, so that the embedded schema stays self-contained.
 *
 * @param schema
 */
function inlineRootDefinition(schema: z.core.JSONSchema.BaseSchema): z.core.JSONSchema.BaseSchema {
  const { $ref, $defs, ...rest } = schema
  const defsKeys = Object.keys($defs ?? {})

  // only handle the case of a single definition referenced by the root
  if (!$ref || !$defs || defsKeys.length !== 1 || $ref !== `#/$defs/${defsKeys[0]}`) {
    return schema
  }

  const definition = $defs[defsKeys[0]]
  if (typeof definition !== 'object') {
    return schema
  }

  return { ...rest, ...definition }
}

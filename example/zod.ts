import { zodSecret } from '@danibix/secretcfg/zod'
import process from 'node:process'
import { z } from 'zod'

const configSchema = z.object({
  plainString: zodSecret,
  sensitiveEnvValue: zodSecret,
  sensitiveFileContent: zodSecret,
  sensitiveFileKeyValue: zodSecret,
})

async function main() {
  process.env.SENSITIVE_ENV = 'sensitve'

  const singleSecretPath = await Deno.makeTempFile({ suffix: '.txt' })
  await Deno.writeTextFile(singleSecretPath, 'dGhpcyB3YXMgYSBzZWNyZXQ=')

  const keysSecretPath = await Deno.makeTempFile({ suffix: '.json' })
  await Deno.writeTextFile(keysSecretPath, JSON.stringify({ 'secret_key': '3791', 'other': 'earth' }))

  const config = configSchema.parse({
    'plainString': 'hello',
    'sensitiveEnvValue': {
      'type': 'env',
      'key': 'SENSITIVE_ENV',
    },
    'sensitiveFileContent': {
      'type': 'file',
      'path': singleSecretPath,
      'encoding': 'base64',
    },
    'sensitiveFileKeyValue': {
      'type': 'file',
      'path': keysSecretPath,
      'key': 'secret_key',
    },
  })

  console.info(config)
}

await main()

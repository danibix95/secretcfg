import { assertEquals } from '@std/assert'
import { resolve } from '@std/path'
import process from 'node:process'
import z from 'zod'
import { type EnvConfig, type FileConfig, zodSecret, ZodSecretOverride } from '../lib/zod.ts'

Deno.test('Zod Secret', async (t) => {
  await t.step('OK', async (t) => {
    await t.step('from plain value', (_) => {
      const zodConfig = z.object({
        prop: zodSecret,
      })

      const plainConfig = {
        prop: 'plaintext',
      }

      const expected = {
        prop: 'plaintext',
      }

      assertEquals(zodConfig.parse(plainConfig), expected)
    })

    await t.step('from environment variable', (_) => {
      const zodConfig = z.object({
        prop: zodSecret,
      })

      const fromEnvConfig = {
        prop: {
          type: 'env',
          key: 'TEST_ZOD_SECRET',
        } as EnvConfig,
      }

      // biome-ignore lint/complexity/useLiteralKeys: modifying the environment
      process.env['TEST_ZOD_SECRET'] = 'mellon'

      const expected = {
        prop: 'mellon',
      }

      assertEquals(zodConfig.parse(fromEnvConfig), expected)
    })

    await t.step('from base64 encoded environment variable', (_) => {
      const zodConfig = z.object({
        prop: zodSecret,
      })

      const fromEnvConfig = {
        prop: {
          type: 'env',
          key: 'TEST_ZOD_SECRET',
          encoding: 'base64',
        } as EnvConfig,
      }

      // biome-ignore lint/complexity/useLiteralKeys: modifying the environment
      process.env['TEST_ZOD_SECRET'] = 'bWVsbG9u'

      const expected = {
        prop: 'mellon',
      }

      assertEquals(zodConfig.parse(fromEnvConfig), expected)
    })

    await t.step('from whole text file', (_) => {
      const zodConfig = z.object({
        prop: zodSecret,
      })

      const fromFileConfig = {
        prop: {
          type: 'file',
          path: './tests/fixtures/test.txt',
        } as FileConfig,
      }

      const expected = {
        prop: 'as-is',
      }

      assertEquals(zodConfig.parse(fromFileConfig), expected)
    })

    await t.step('from whole encoded text file', (_) => {
      const zodConfig = z.object({
        prop: zodSecret,
      })

      const fromFileConfig = {
        prop: {
          type: 'file',
          path: './tests/fixtures/test_encoded.txt',
          encoding: 'base64',
        } as FileConfig,
      }

      const expected = {
        prop: 'encoded',
      }

      assertEquals(zodConfig.parse(fromFileConfig), expected)
    })

    await t.step('from whole JSON file with absolute path', (_) => {
      const zodConfig = z.object({
        prop: zodSecret,
      })

      const fromFileConfig = {
        prop: {
          type: 'file',
          path: resolve(process.cwd(), 'tests/fixtures/test.json'),
        } as FileConfig,
      }

      const expected = {
        prop: '{\n  "coolSecret": "hello there!"\n}\n',
      }

      assertEquals(zodConfig.parse(fromFileConfig), expected)
    })

    await t.step('from key in JSON file', (_) => {
      const zodConfig = z.object({
        prop: zodSecret,
      })

      const fromFileConfig = {
        prop: {
          type: 'file',
          path: './tests/fixtures/test.json',
          key: 'coolSecret',
        } as FileConfig,
      }

      const expected = {
        prop: 'hello there!',
      }

      assertEquals(zodConfig.parse(fromFileConfig), expected)
    })

    await t.step('from key in YAML file', (_) => {
      const zodConfig = z.object({
        prop: zodSecret,
      })

      const fromFileConfig = {
        prop: {
          type: 'file',
          path: './tests/fixtures/test.yaml',
          key: 'coolSecret',
        } as FileConfig,
      }

      const expected = {
        prop: 'here 4',
      }

      assertEquals(zodConfig.parse(fromFileConfig), expected)
    })

    await t.step('from key in YML file', (_) => {
      const zodConfig = z.object({
        prop: zodSecret,
      })

      const fromFileConfig = {
        prop: {
          type: 'file',
          path: './tests/fixtures/test.yml',
          key: 'coolSecret',
        } as FileConfig,
      }

      const expected = {
        prop: 'here 3',
      }

      assertEquals(zodConfig.parse(fromFileConfig), expected)
    })

    await t.step('from key in INI file', (_) => {
      const zodConfig = z.object({
        prop: zodSecret,
      })

      const fromFileConfig = {
        prop: {
          type: 'file',
          path: './tests/fixtures/test.ini',
          key: 'DB_NAME',
        } as FileConfig,
      }

      const expected = {
        prop: 'my_cool_name',
      }

      assertEquals(zodConfig.parse(fromFileConfig), expected)
    })

    await t.step('from key in ENV file', (_) => {
      const zodConfig = z.object({
        prop: zodSecret,
      })

      const fromFileConfig = {
        prop: {
          type: 'file',
          path: './tests/fixtures/fake.env',
          key: 'DB_CONNECTION_STRING',
        } as FileConfig,
      }

      const expected = {
        prop: 'mongodb://localhost:27017/local',
      }

      assertEquals(zodConfig.parse(fromFileConfig), expected)
    })
  })

  await t.step('KO', async (t) => {
    await t.step('from missing environment variable', (_) => {
      const zodConfig = z.object({
        prop: zodSecret,
      })

      const fromEnvConfig = {
        prop: {
          type: 'env',
          key: 'TEST_ZOD_SECRET_UNKNOWN',
          // default value
          optional: false,
        } as EnvConfig,
      }

      assertEquals(zodConfig.safeDecode(fromEnvConfig).success, false)
    })

    await t.step('from unknown key in YML file', (_) => {
      const zodConfig = z.object({
        prop: zodSecret,
      })

      const fromFileConfig = {
        prop: {
          type: 'file',
          path: './tests/fixtures/test.yaml',
          key: 'unknown',
        } as FileConfig,
      }

      assertEquals(zodConfig.safeDecode(fromFileConfig).success, false)
    })

    await t.step('from object key in YML file', (_) => {
      const zodConfig = z.object({
        prop: zodSecret,
      })

      const fromFileConfig = {
        prop: {
          type: 'file',
          path: './tests/fixtures/invalid_key.yml',
          key: 'coolSecret',
        } as FileConfig,
      }

      assertEquals(zodConfig.safeDecode(fromFileConfig).success, false)
    })

    await t.step('from invalid file', async (t) => {
      const zodConfig = z.object({
        prop: zodSecret,
      })

      const extensions = ['json', 'yaml', 'env', 'ini']

      for (const ext of extensions) {
        await t.step(ext, (_) => {
          const fromFileConfig = {
            prop: {
              type: 'file',
              path: `./tests/fixtures/invalid.${ext}`,
              key: 'not_needed',
            } as FileConfig,
          }

          assertEquals(zodConfig.safeDecode(fromFileConfig).success, false)
        })
      }
    })

    await t.step('from yaml containing a top-level array', (_) => {
      const zodConfig = z.object({
        prop: zodSecret,
      })

      const fromFileConfig = {
        prop: {
          type: 'file',
          path: './tests/fixtures/array.yml',
          key: 'coolSecret',
        } as FileConfig,
      }

      assertEquals(zodConfig.safeDecode(fromFileConfig).success, false)
    })

    await t.step('from yaml containing empty value', (_) => {
      const zodConfig = z.object({
        prop: zodSecret,
      })

      const fromFileConfig = {
        prop: {
          type: 'file',
          path: './tests/fixtures/empty.yml',
          key: 'coolSecret',
        } as FileConfig,
      }

      assertEquals(zodConfig.safeDecode(fromFileConfig).success, false)
    })

    await t.step('from not-existing file', (_) => {
      const zodConfig = z.object({
        prop: zodSecret,
      })

      const fromFileConfig = {
        prop: {
          type: 'file',
          path: './tests/fixtures/unknown',
          key: 'coolSecret',
        } as FileConfig,
      }

      assertEquals(zodConfig.safeDecode(fromFileConfig).success, false)
    })

    await t.step('from key in unknown file', (_) => {
      const zodConfig = z.object({
        prop: zodSecret,
      })

      const fromFileConfig = {
        prop: {
          type: 'file',
          path: './tests/fixtures/test.txt',
          key: 'not_needed',
        } as FileConfig,
      }

      assertEquals(zodConfig.safeDecode(fromFileConfig).success, false)
    })
  })

  await t.step('JSON Schema representation', (_) => {
    const zodConfig = z.object({
      prop: zodSecret,
    })

    const expected = {
      '$schema': 'https://json-schema.org/draft/2020-12/schema',
      'type': 'object',
      'properties': {
        'prop': { '$ref': '#/$defs/zod_secret' },
      },
      'required': ['prop'],
      'additionalProperties': false,
      '$defs': {
        'zod_secret': {
          'anyOf': [
            {
              'type': 'string',
              'title': 'PlainSecretConfig',
              'description': 'a secret value stored directly as plain text',
            },
            {
              'type': 'object',
              'properties': {
                'type': { 'type': 'string', 'const': 'env' },
                'key': { 'type': 'string', 'minLength': 1 },
                'optional': { 'default': false, 'type': 'boolean' },
                'encoding': { 'type': 'string', 'enum': ['base64'] },
              },
              'required': ['type', 'key'],
              'additionalProperties': false,
              'id': 'EnvSecretConfig',
              'title': 'EnvSecretConfig',
              'description': 'a secret whose value must be loaded from an environment variable',
            },
            {
              'type': 'object',
              'properties': {
                'type': { 'type': 'string', 'const': 'file' },
                'path': { 'type': 'string', 'minLength': 1 },
                'key': { 'type': 'string', 'minLength': 1 },
                'encoding': { 'type': 'string', 'enum': ['base64'] },
              },
              'required': ['type', 'path'],
              'additionalProperties': false,
              'id': 'FileSecretConfig',
              'title': 'FileSecretConfig',
              'description': 'a secret whose value must be loaded from a file or a key within a file',
            },
          ],
          'id': 'zod_secret',
          'title': 'ZodSecret',
          'description': 'A secret container, which resolves its value depending on the configured type',
        },
      },
    }

    assertEquals(
      JSON.stringify(z.toJSONSchema(zodConfig, { override: ZodSecretOverride, unrepresentable: 'any' })),
      JSON.stringify(expected),
    )
  })
})

# Secretcfg

`secretcfg` is a library exposing custom types, using existing parsing/validation
libraries, for loading sensitive values, either from environment variables or
from file system, into a centralized configuration.

It is inspired by the Rust library [`secret_rs`](https://docs.rs/secret_rs/latest/secret_rs/) and the goal of this library is twofold:

- **Improve developer experience**: centralize all application configuration in one location,
  allowing both sensitive and non-sensitive values to be accessed within the same data structure.
- **Simplify secret management**: facilitate secret injection in cloud-native environments
  (e.g., Kubernetes) where secrets are often provided as environment variables or mounted files.

In the following sections are described for which parsing/validation libraries
this project provides a type:

| Parsing / Validation Library | Provided Type          |
|------------------------------|------------------------|
| [Zod](https://zod.dev/)      | [ZodSecret](#zod-secret) |

## Zod Secret

`ZodSecret` is a custom Zod type that supports injecting secrets from the
file system or environment variables into a configuration data structure.

### Overview

`ZodSecret` allows applications to load a configuration (typically from a JSON file)
that contains references to external secret values without exposing them in plaintext.

During the Zod parsing/transformation process, `ZodSecret` transparently resolves
these references. Secrets can be loaded from:

- a **plaintext value** &rarr; for non-sensitive defaults or simple configurations
- an **environment variable** &rarr; useful for local development or K8s `env` secrets
- a **file** &rarr; loads the entire content of a file
- a **specific key within a file** &rarr; supports extracting values
  from `.json`, `.yml`, `.yaml`, `.env`, and `.ini` files

Additionally, when loading from an environment variable or a file, you can optionally
specify an `encoding`. Currently, only `base64` is supported, enabling the loading of
secrets stored in encoded formats.

### Configuration Examples

Here are the supported ways to define a secret within your configuration:

#### 1. Plaintext String
```json
{
  "base_url": "not-so-secret-value"
}
```

#### 2. Environment Variable
```json
{
  "db_password": {
    "type": "env",
    "key": "DATABASE_PASSWORD"
  }
}
```

#### 3. File (Full Content)
```json
{
  "ssl_certificate": {
    "type": "file",
    "path": "/etc/secrets/cert.pem"
  }
}
```

#### 4. Key within a File (JSON, YAML, .env, or INI)
```json
{
  "kafka_password": {
    "type": "file",
    "path": "/etc/configs/kafka_secrets.json",
    "key": "KAFKA_PASSWORD"
  }
}
```

#### 5. Encoded Secret (Base64)
```json
{
  "legacy_secret": {
    "type": "env",
    "key": "ENCODED_VALUE",
    "encoding": "base64"
  }
}
```

### Usage

```ts
import { z } from 'zod'
import { ZodSecret } from '@danibix/secretcfg/zod'

const configSchema = z.object({
  plainString: ZodSecret,
  sensitiveEnvValue: ZodSecret,
  sensitiveFileContent: ZodSecret,
  sensitiveFileKeyValue: ZodSecret,
})

const config = configSchema.parse({
  "plainString": "hello",
  "sensitiveEnvValue": {
    "type": "env",
    "key": "SENSITIVE_ENV",
  },
  "sensitiveFileContent": {
    "type": "file",
    "path": "/configs/single_secret.pem",
    "encoding": "base64"
  },
  "sensitiveFileKeyValue": {
    "type": "file",
    "path": "/configs/all_secrets.json",
    "key": "secret_key",
  }
})
```

#### JSON Schema generation

`ZodSecret` leverage the `transform` feature of Zod. Consequently it cannot be represented
directly as a JSON schema type (see [_unrepresentable_](https://zod.dev/json-schema?id=unrepresentable#unrepresentable)).
In fact, trying to generate a JSON schema that includes a `ZodSecret` would raise an error by default.

To address this limitation, this library provides a function (`zodSecretSchemaOverride`) that
overrides the `ZodSecret` default definition, loading the input type schema and setting it
in the correct output property.

The function can be used as follows:

```ts
import { z } from 'zod'
import { zodSecretSchemaOverride } from '@danibix95/secretcfg/zod'

const configSchema = z.object({
  plainString: ZodSecret,
  sensitiveEnvValue: ZodSecret,
  sensitiveFileContent: ZodSecret,
  sensitiveFileKeyValue: ZodSecret,
})

console.info(JSON.stringify(z.toJSONSchema(zodConfig, { override: zodSecretSchemaOverride, unrepresentable: 'any' })))
```

> [!WARNING]
> It is necessary to set `unrepresentable` as `any`, so that processing those
> kind of types does not raise an error.  
> Beware that other unrepresentable types in your schema will be defined
> as `any`, that is `{}`, meaning that errors are just skipped.


#### Error Handling

When a `ZodSecret` type loads its corresponding configuration, it tries to match one
of the possible definitions. In case no match with expected property format is found,
that is either secret definition is invalid, environment variable is not defined or
secret file does not exists, a broader `invalid_union` error is returned.

In order to resolve a loading issue, first it is necessary to ensure that provided
configuration respects one of the possible formats of `ZodSecret` type. Then, in case
the property is correctly set, it is advisable to check environment content or the
file containing the secret value(s).

The key to understand which is the actual error that triggered the `invalid_union`
is to read for a particular configuration property which are its errors, one for
each `ZodSecret` shape.

In the following example, represents an error that can be received when the configuration
is correct, but the actual secret is not available. In this particular case, `KAFKA_BROKERS`
environment variable was not defined.

```json
[
  {
    "code": "invalid_union",
    "errors": [
      [
        {
          "expected": "string",
          "code": "invalid_type",
          "path": [],
          "message": "Invalid input: expected string, received object"
        }
      ],
      [
        {
          "code": "custom",
          "message": "environment variable does not exist",
          "path": [
            "KAFKA_BROKERS"
          ]
        }
      ],
      [
        {
          "code": "invalid_value",
          "values": [
            "file"
          ],
          "path": [
            "type"
          ],
          "message": "Invalid input: expected \"file\""
        },
        {
          "expected": "string",
          "code": "invalid_type",
          "path": [
            "path"
          ],
          "message": "Invalid input: expected string, received undefined"
        }
      ]
    ],
    "path": [
      "kafka",
      "bootstrap.servers"
    ],
    "message": "Invalid input"
  }
]
```

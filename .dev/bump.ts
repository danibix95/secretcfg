// This script enables the automatic increment of package version

import { resolve } from '@std/path'
import { format, increment, parse } from '@std/semver'
import process from 'node:process'

const denoFilepath = resolve(process.cwd(), './deno.json')
console.log(denoFilepath)
const denoJson = JSON.parse(await Deno.readTextFile(denoFilepath))
const currentVersion = parse(denoJson.version)

const releaseType = (Deno.args[0] as 'major' | 'minor' | 'patch') || 'patch'
const nextVersion = increment(currentVersion, releaseType)

denoJson.version = format(nextVersion)

await Deno.writeTextFile(denoFilepath, JSON.stringify(denoJson, null, 2) + '\n')

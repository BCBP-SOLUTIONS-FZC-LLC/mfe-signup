// Pins and checks the vendored Swagger files (docs/api).
//   node scripts/contracts.mjs pin [IAM_DIR] [BFF_FILE]   copy the sources into docs/api and rewrite PIN.json
//   node scripts/contracts.mjs check [IAM_DIR] [BFF_FILE] compare the sources with the pin and print what differs
// IAM_DIR defaults to IAM_SWAGGER_DIR, else ../docs/IAM_swagger. BFF_FILE defaults to SIGNUP_BFF_SWAGGER
// (bff-signup publishes no version tag: the pin is the SHA-256). Read the diff before re-pinning.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const VENDOR = join(ROOT, 'docs/api')
const IAM_FILES = ['iam-realm-provisioner.yaml', 'iam-org-membership.yaml']
const BFF = 'signup-bff.swagger.yaml'
const [mode = 'check', iamArg, bffArg] = process.argv.slice(2)
const iamDir = resolve(iamArg ?? process.env.IAM_SWAGGER_DIR ?? join(ROOT, '../docs/IAM_swagger'))
const bffFile = bffArg ?? process.env.SIGNUP_BFF_SWAGGER
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
const sources = { ...Object.fromEntries(IAM_FILES.map((f) => [f, join(iamDir, f)])), ...(bffFile ? { [BFF]: resolve(bffFile) } : {}) }

for (const [name, path] of Object.entries(sources)) {
  if (!existsSync(path)) {
    console.error(`No source for ${name} at ${path}.`)
    process.exit(2)
  }
}

const pinFile = join(VENDOR, 'PIN.json')
const pin = JSON.parse(readFileSync(pinFile, 'utf8'))

if (mode === 'pin') {
  for (const [name, path] of Object.entries(sources)) {
    copyFileSync(path, join(VENDOR, name))
    pin.files[name] = sha(join(VENDOR, name))
  }
  pin.pinnedOn = new Date().toISOString().slice(0, 10)
  writeFileSync(pinFile, `${JSON.stringify(pin, null, 2)}\n`)
  console.log(`Pinned ${Object.keys(sources).length} file(s)`)
} else {
  let drift = 0
  for (const [name, path] of Object.entries(sources)) {
    if (sha(path) !== pin.files[name]) {
      drift++
      console.log(`DIFFERS  ${name}`)
    }
  }
  // The vendored copies must also match the pin (a hand edit cannot make a wrong adapter pass).
  for (const name of Object.keys(pin.files)) {
    if (sha(join(VENDOR, name)) !== pin.files[name]) {
      drift++
      console.log(`VENDORED COPY CHANGED  ${name}`)
    }
  }
  console.log(drift === 0 ? 'The Swagger files match the pin.' : `${drift} file(s) differ from the pin: read the diff, update the adapter and fixtures, then re-pin.`)
  process.exit(drift === 0 ? 0 : 1)
}

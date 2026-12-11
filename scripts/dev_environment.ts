/**
 * Development environment of a checkout (docs/architecture.md,
 * "Environnement de dev"):
 *
 * - setup: .env, services, databases, migrations and demo data
 * - lan: dev server open to the local network
 * - clean: drops the databases of a git worktree
 *
 * Run by Node.js alone, not by Ace, which needs the .env file that "setup"
 * creates.
 */

import pg from 'pg'
import { parseEnv } from 'node:util'
import { createServer } from 'node:net'
import { createSocket } from 'node:dgram'
import { basename, dirname, join } from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'

const ROOT = join(import.meta.dirname, '..')
const ENV_FILE = join(ROOT, '.env')
const ENV_TEST_LOCAL_FILE = join(ROOT, '.env.test.local')

/**
 * Databases of the main checkout: those of .env.example and .env.test.
 */
const MAIN_DATABASE = 'aquatracking'

/**
 * In a git worktree, ".git" is a file that points to the main checkout.
 */
const isWorktree = statSync(join(ROOT, '.git')).isFile()

/**
 * The databases of a worktree are named after its folder. Cut so that the
 * name, with its suffix, fits the 63 characters of PostgreSQL.
 */
const slug = basename(ROOT)
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '_')
  .slice(0, 40)
const database = isWorktree ? `${MAIN_DATABASE}_${slug}` : MAIN_DATABASE
const testDatabase = `${database}_test`

function fail(message: string): never {
  console.error(message)
  process.exit(1)
}

function run(command: string, args: string[]) {
  const { status, error } = spawnSync(command, args, { cwd: ROOT, stdio: 'inherit' })
  if (error) {
    fail(`${command}: ${error.message}`)
  }
  if (status !== 0) {
    process.exit(status ?? 1)
  }
}

function setVariable(contents: string, key: string, value: string) {
  return contents.replace(new RegExp(`^${key}=.*$`, 'm'), () => `${key}=${value}`)
}

/**
 * The demo account chosen in the .env of the main checkout, as its lines
 * are written, for a new worktree to have the same.
 */
function mainDemoAccount() {
  const gitFolder = execFileSync(
    'git',
    ['rev-parse', '--path-format=absolute', '--git-common-dir'],
    { cwd: ROOT, encoding: 'utf8' }
  ).trim()
  const file = join(dirname(gitFolder), '.env')
  const contents = existsSync(file) ? readFileSync(file, 'utf8') : ''
  return [...contents.matchAll(/^(DEMO_EMAIL|DEMO_PASSWORD)=(.+)$/gm)]
}

/**
 * Adds the variables of .env.example that the contents do not have, at
 * their end. A variable left empty is kept empty.
 */
function completeFromExample(contents: string) {
  const variables = parseEnv(contents)
  const missing = [...readFileSync(`${ENV_FILE}.example`, 'utf8').matchAll(/^(\w+)=.*$/gm)]
    .filter(([, key]) => !(key in variables))
    .map(([line]) => line)
  return missing.length === 0 ? contents : `${contents.trimEnd()}\n\n${missing.join('\n')}\n`
}

/**
 * Creates .env from .env.example, or completes an existing one. Its values
 * are kept, except for an empty key, and for the database of the main
 * checkout in a worktree.
 */
function writeEnvFiles() {
  let contents = existsSync(ENV_FILE)
    ? completeFromExample(readFileSync(ENV_FILE, 'utf8'))
    : readFileSync(`${ENV_FILE}.example`, 'utf8')
  const variables = parseEnv(contents)
  if (isWorktree && !existsSync(ENV_FILE)) {
    for (const [, key, value] of mainDemoAccount()) {
      contents = setVariable(contents, key, value)
    }
  }
  if (!variables.APP_KEY) {
    contents = setVariable(contents, 'APP_KEY', randomBytes(32).toString('base64url'))
  }
  if (variables.DB_DATABASE === MAIN_DATABASE) {
    contents = setVariable(contents, 'DB_DATABASE', database)
  }
  writeFileSync(ENV_FILE, contents)

  if (isWorktree) {
    writeFileSync(ENV_TEST_LOCAL_FILE, `DB_DATABASE=${testDatabase}\n`)
  }
}

function startServices() {
  run('docker', ['compose', 'up', '--detach', '--wait'])
}

/**
 * Runs queries on the PostgreSQL server of .env, outside the databases of
 * the checkout.
 */
async function withServer(callback: (client: pg.Client) => Promise<void>) {
  const variables = parseEnv(readFileSync(ENV_FILE, 'utf8'))
  const client = new pg.Client({
    host: variables.DB_HOST,
    port: Number(variables.DB_PORT || 5432),
    user: variables.DB_USER,
    password: variables.DB_PASSWORD,
    database: 'postgres',
  })
  await client.connect()
  try {
    await callback(client)
  } finally {
    await client.end()
  }
}

async function setup() {
  writeEnvFiles()
  startServices()

  const { DB_DATABASE: devDatabase, ...variables } = parseEnv(readFileSync(ENV_FILE, 'utf8'))
  await withServer(async (client) => {
    for (const name of [devDatabase!, testDatabase]) {
      const { rowCount } = await client.query('select 1 from pg_database where datname = $1', [
        name,
      ])
      if (!rowCount) {
        await client.query(`create database ${client.escapeIdentifier(name)}`)
      }
    }
  })

  run('node', ['ace', 'migration:run'])
  run('node', ['ace', 'db:seed'])

  console.log(`
Ready, on the database "${devDatabase}".
  pnpm dev       http://localhost:3333
  pnpm dev:lan   open to the local network
Demo account: ${variables.DEMO_EMAIL || 'demo@aquatracking.test'} / ${variables.DEMO_PASSWORD ? 'DEMO_PASSWORD of .env' : 'demo-password'}`)
}

/**
 * Address of this machine on the local network: the one of the default
 * route. Connecting a UDP socket sends nothing.
 */
function lanAddress() {
  return new Promise<string>((resolve, reject) => {
    const socket = createSocket('udp4')
    socket.once('error', reject)
    socket.connect(53, '1.1.1.1', () => {
      const { address } = socket.address()
      socket.close(() => resolve(address))
    })
  })
}

function isFree(port: number) {
  return new Promise<boolean>((resolve) => {
    const server = createServer()
    server.once('error', () => resolve(false))
    server.listen(port, () => server.close(() => resolve(true)))
  })
}

/**
 * Starts the dev server on every interface. HOST, PORT and APP_URL go
 * through the process and not .env, which the tests read too. The port is
 * chosen here rather than by Ace, for APP_URL to have the right one.
 */
async function lan() {
  const address = await lanAddress().catch(() => fail('No local network found.'))
  let port = 3333
  while (!(await isFree(port))) {
    port += 10
  }
  const url = `http://${address}:${port}`
  console.log(`Open to the local network: ${url}`)

  /**
   * Replaces this process, so that stopping it stops the dev server. The
   * screen is not cleared, to keep the address above.
   */
  process.chdir(ROOT)
  const args = ['ace', 'serve', '--hmr', '--no-clear']
  process.execve!(process.execPath, [process.execPath, ...args], {
    ...process.env,
    HOST: '0.0.0.0',
    PORT: String(port),
    APP_URL: url,
  })
}

async function clean() {
  if (!isWorktree) {
    fail('Only the databases of a git worktree are dropped, not those of the main checkout.')
  }
  if (!existsSync(ENV_FILE)) {
    console.log('Nothing to clean: this worktree was never set up.')
    return
  }
  startServices()
  await withServer(async (client) => {
    for (const name of [database, testDatabase]) {
      await client.query(`drop database if exists ${client.escapeIdentifier(name)} with (force)`)
      console.log(`Dropped "${name}".`)
    }
  })
}

const commands: Record<string, () => Promise<void>> = { setup, lan, clean }
const command = commands[process.argv[2]]
if (!command) {
  fail(`Usage: node scripts/dev_environment.ts ${Object.keys(commands).join('|')}`)
}
await command()

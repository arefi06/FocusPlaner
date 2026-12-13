// Проверка, что в исходниках, собранном dist и VITE-переменных нет секретных
// ключей Supabase. Запускается в CI и локально: `node scripts/check-secrets.mjs`.
// Документация (AGENTS/PRD/PLAN) намеренно не сканируется: там есть примеры
// вида `sb_secret_…`, которые не являются ключами.

import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const TEXT_FILE = /\.(?:js|jsx|mjs|cjs|ts|tsx|css|html|json|sql|example)$/i
const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  '.pnpm-store',
  'playwright-report',
  'test-results',
  'blob-report',
])
const SCAN_DIRS = ['src', 'supabase']
const EXTRA_FILES = ['index.html', 'vite.config.js', 'package.json', '.env.example']

const SECRET_PATTERNS = [
  { kind: 'Supabase secret key', regex: /sb_secret_[A-Za-z0-9_-]{20,}/g },
  { kind: 'service role env', regex: /\bSUPABASE_SERVICE_ROLE_KEY\b/g },
]
const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g

function redact(value) {
  return value.length <= 12 ? '***' : `${value.slice(0, 12)}…`
}

function decodeJwtPayload(token) {
  try {
    const payload = token.split('.')[1]
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
  } catch {
    return null
  }
}

export function findSecrets(text) {
  const findings = []

  for (const { kind, regex } of SECRET_PATTERNS) {
    for (const match of text.matchAll(regex)) {
      findings.push({ kind, value: match[0] })
    }
  }

  for (const match of text.matchAll(JWT_RE)) {
    const payload = decodeJwtPayload(match[0])
    if (payload?.role === 'service_role') {
      findings.push({ kind: 'service_role JWT', value: match[0] })
    }
  }

  return findings
}

function walk(directory, files = []) {
  if (!existsSync(directory)) return files

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name) || entry.name.startsWith('.tmp-')) continue
      walk(fullPath, files)
    } else if (TEXT_FILE.test(entry.name)) {
      files.push(fullPath)
    }
  }

  return files
}

function collectFiles() {
  const files = SCAN_DIRS.flatMap((directory) => walk(path.join(ROOT, directory)))
  for (const name of EXTRA_FILES) {
    const fullPath = path.join(ROOT, name)
    if (existsSync(fullPath)) files.push(fullPath)
  }
  files.push(...walk(path.join(ROOT, 'dist')))
  return files
}

function main() {
  const findings = []
  const files = collectFiles()

  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    for (const finding of findSecrets(text)) {
      findings.push({ ...finding, file: path.relative(ROOT, file) })
    }
  }

  for (const [name, value] of Object.entries(process.env)) {
    if (!name.startsWith('VITE_') || !value) continue
    for (const finding of findSecrets(value)) {
      findings.push({ ...finding, file: `env:${name}` })
    }
  }

  if (findings.length === 0) {
    console.log(`check-secrets: ok (${files.length} files)`)
    return
  }

  for (const finding of findings) {
    console.error(
      `::error file=${finding.file}::${finding.kind} найден: ${redact(finding.value)}`,
    )
  }
  process.exitCode = 1
}

const isMain =
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url

if (isMain) main()

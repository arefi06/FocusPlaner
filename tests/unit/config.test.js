import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = process.cwd()

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8')
}

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name)
    return entry.isDirectory() ? walk(fullPath) : [fullPath]
  })
}

describe('R27. Сборка и конфигурация без секретов', () => {
  it('в package.json есть скрипт test и тестовые devDependencies', () => {
    const pkg = JSON.parse(read('package.json'))

    expect(pkg.scripts.test).toBe('vitest run')
    expect(pkg.scripts['test:watch']).toBe('vitest')
    for (const dependency of [
      'vitest',
      'jsdom',
      '@testing-library/react',
      '@testing-library/jest-dom',
    ]) {
      expect(pkg.devDependencies).toHaveProperty(dependency)
    }
  })

  it('.env.example содержит только публичные VITE-переменные', () => {
    const env = read('.env.example')
    const activeLines = env
      .split(/\r?\n/)
      .filter((line) => line.trim() && !line.trim().startsWith('#'))

    expect(env).toContain('VITE_SUPABASE_URL')
    expect(env).toContain('VITE_SUPABASE_PUBLISHABLE_KEY')
    expect(activeLines.join('\n')).not.toMatch(
      /VITE_SUPABASE_(SECRET|SERVICE_ROLE)/,
    )
  })

  it('в собранном index.html есть CSP и Referrer-Policy', () => {
    const file = path.join(root, 'dist', 'index.html')
    if (!fs.existsSync(file)) return

    const html = fs.readFileSync(file, 'utf8')
    expect(html).toContain('Content-Security-Policy')
    expect(html).toContain('strict-origin-when-cross-origin')
    expect(html).toContain('script-src')
    expect(html).toContain('font-src')
  })

  it('в исходниках и dist нет секретного ключа sb_secret_', () => {
    const sourceFiles = walk(path.join(root, 'src')).filter((file) =>
      /\.(js|jsx|css|html)$/.test(file),
    )
    for (const file of sourceFiles) {
      const text = fs.readFileSync(file, 'utf8')
      expect(text, file).not.toMatch(/sb_secret_[A-Za-z0-9_-]{10,}/)
      expect(text, file).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY/)
    }

    const dist = path.join(root, 'dist')
    if (!fs.existsSync(dist)) return
    const distFiles = walk(dist).filter((file) => /\.(js|html)$/.test(file))
    for (const file of distFiles) {
      expect(fs.readFileSync(file, 'utf8'), file).not.toMatch(/sb_secret_[A-Za-z0-9_-]{10,}/)
    }
  })
})

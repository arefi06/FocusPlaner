import { describe, expect, it } from 'vitest'
import { findSecrets } from '../../scripts/check-secrets.mjs'

function encode(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url')
}

function jwt(payload) {
  const header = encode({ alg: 'HS256', typ: 'JWT' })
  return `${header}.${encode(payload)}.c2lnbmF0dXJl`
}

describe('B16. CI-проверка секретов', () => {
  it('не находит секретов в обычном тексте', () => {
    expect(findSecrets('VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_example')).toEqual([])
  })

  it('находит реальный secret key', () => {
    const key = `sb_secret_${'a'.repeat(32)}`
    expect(findSecrets(`const key = '${key}'`)).toEqual([
      { kind: 'Supabase secret key', value: key },
    ])
  })

  it('находит JWT с ролью service_role', () => {
    const token = jwt({ role: 'service_role', iss: 'supabase' })
    expect(findSecrets(`Bearer ${token}`)).toEqual([
      { kind: 'service_role JWT', value: token },
    ])
  })

  it('не считает секретом обычный JWT с ролью anon', () => {
    expect(findSecrets(`Bearer ${jwt({ role: 'anon' })}`)).toEqual([])
  })

  it('находит имя переменной service role', () => {
    expect(findSecrets('SUPABASE_SERVICE_ROLE_KEY=...')).toHaveLength(1)
  })
})

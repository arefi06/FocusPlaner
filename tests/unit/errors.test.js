import { describe, expect, it } from 'vitest'
import {
  authErrorMessage,
  authLinkErrorMessage,
  isNetworkError,
  syncErrorMessage,
} from '../../src/auth/errors.js'

describe('R19. Ошибки входа и синхронизации переводятся на русский', () => {
  it.each([
    [null, null],
    [{ code: 'otp_expired' }, 'Ссылка истекла или уже использована. Запросите новую.'],
    [{ error: 'access_denied' }, 'Вход отменён. Попробуйте ещё раз.'],
    [{ error: 'other' }, 'Не удалось войти по ссылке. Запросите новую.'],
  ])('authLinkErrorMessage(%o) → %s', (input, expected) => {
    expect(authLinkErrorMessage(input)).toBe(expected)
  })

  it.each([
    [null, 'Не удалось выполнить вход. Попробуйте ещё раз.'],
    [
      { code: 'provider_disabled' },
      'Вход через Google не включён в Supabase. Включите провайдер Google и укажите Client ID и Secret.',
    ],
    [
      { message: 'redirect_uri_mismatch' },
      'Google не разрешает адрес возврата. Проверьте Authorized redirect URI в Google Cloud — он должен указывать на callback Supabase.',
    ],
    [
      { code: 'access_denied' },
      'Вход через Google отменён. Попробуйте ещё раз.',
    ],
    [{ code: 'otp_expired' }, 'Ссылка истекла. Запросите новую.'],
    [{ code: 'email_address_invalid' }, 'Проверьте адрес почты.'],
    [{ code: 'invalid_credentials' }, 'Ссылка не подошла. Запросите новую.'],
    [
      { code: 'over_email_send_rate_limit' },
      'Слишком много писем. Попробуйте позже или запросите новую ссылку.',
    ],
    [{ code: 'signup_disabled' }, 'Регистрация по почте сейчас закрыта.'],
    [
      { code: 'email_provider_disabled' },
      'Вход по почте отключён в Supabase. Включите Email-провайдер.',
    ],
    [
      { code: 'email_address_not_authorized' },
      'Адрес не разрешён для отправки писем. Добавьте его в Team проекта Supabase или настройте SMTP.',
    ],
    [
      { code: 'unexpected_failure' },
      'Не удалось отправить письмо. Проверьте SMTP в Supabase: сервер, порт, логин и адрес отправителя.',
    ],
    [
      { message: 'Failed to fetch' },
      'Нет связи с сервером. Проверьте сеть и попробуйте снова.',
    ],
    [{ message: 'unknown' }, 'Не удалось выполнить вход. Попробуйте ещё раз.'],
  ])('authErrorMessage(%o) → %s', (input, expected) => {
    expect(authErrorMessage(input)).toBe(expected)
  })

  it.each([
    [null, 'Не удалось сохранить. Попробуйте ещё раз.'],
    [{ code: '42501' }, 'Нет доступа к плану. Войдите заново.'],
    [{ code: 'PGRST301' }, 'Сессия истекла. Войдите заново.'],
    [
      { message: 'timeout' },
      'Нет связи с сервером. Изменения сохранены на устройстве.',
    ],
    [
      { message: 'unknown' },
      'Не удалось сохранить в облако. Попробуйте ещё раз.',
    ],
  ])('syncErrorMessage(%o) → %s', (input, expected) => {
    expect(syncErrorMessage(input)).toBe(expected)
  })

  it('isNetworkError распознаёт сетевые сообщения и не срабатывает на обычные', () => {
    expect(isNetworkError({ message: 'Failed to fetch' })).toBe(true)
    expect(isNetworkError({ details: 'request timeout' })).toBe(true)
    expect(isNetworkError({ message: 'invalid input' })).toBe(false)
    expect(isNetworkError(null)).toBe(false)
  })
})

const NETWORK_HINTS = ['fetch', 'network', 'failed to fetch', 'timeout', 'load failed']

function textOf(error) {
  return `${error?.message ?? ''} ${error?.details ?? ''}`.toLowerCase()
}

export function isNetworkError(error) {
  const text = textOf(error)
  return NETWORK_HINTS.some((hint) => text.includes(hint))
}

export function authLinkErrorMessage(linkError) {
  if (!linkError) return null

  const code = linkError.code ?? ''
  if (code === 'otp_expired') {
    return 'Ссылка истекла или уже использована. Запросите новую.'
  }
  if (linkError.error === 'access_denied') {
    return 'Вход отменён. Попробуйте ещё раз.'
  }
  return 'Не удалось войти по ссылке. Запросите новую.'
}

export function authErrorMessage(error) {
  if (!error) return 'Не удалось выполнить вход. Попробуйте ещё раз.'

  const code = error.code ?? ''
  const text = textOf(error)

  if (
    code === 'provider_disabled' ||
    text.includes('provider is not enabled') ||
    text.includes('unsupported provider')
  ) {
    return 'Вход через Google не включён в Supabase. Включите провайдер Google и укажите Client ID и Secret.'
  }
  if (text.includes('redirect_uri_mismatch') || text.includes('redirect uri')) {
    return 'Google не разрешает адрес возврата. Проверьте Authorized redirect URI в Google Cloud — он должен указывать на callback Supabase.'
  }
  if (code === 'access_denied' || text.includes('access_denied') || text.includes('user denied')) {
    return 'Вход через Google отменён. Попробуйте ещё раз.'
  }
  if (code === 'otp_expired' || text.includes('expired')) {
    return 'Ссылка истекла. Запросите новую.'
  }
  if (code === 'email_address_invalid' || text.includes('invalid email')) {
    return 'Проверьте адрес почты.'
  }
  if (code === 'invalid_credentials' || text.includes('invalid') || text.includes('token')) {
    return 'Ссылка не подошла. Запросите новую.'
  }
  if (code === 'over_email_send_rate_limit' || text.includes('rate limit')) {
    return 'Слишком много писем. Попробуйте позже или запросите новую ссылку.'
  }
  if (code === 'signup_disabled') {
    return 'Регистрация по почте сейчас закрыта.'
  }
  if (code === 'email_provider_disabled') {
    return 'Вход по почте отключён в Supabase. Включите Email-провайдер.'
  }
  if (code === 'email_address_not_authorized' || text.includes('not authorized')) {
    return 'Адрес не разрешён для отправки писем. Добавьте его в Team проекта Supabase или настройте SMTP.'
  }
  if (
    code === 'unexpected_failure' ||
    code === 500 ||
    text.includes('error sending')
  ) {
    return 'Не удалось отправить письмо. Проверьте SMTP в Supabase: сервер, порт, логин и адрес отправителя.'
  }
  if (isNetworkError(error)) {
    return 'Нет связи с сервером. Проверьте сеть и попробуйте снова.'
  }
  return 'Не удалось выполнить вход. Попробуйте ещё раз.'
}

export function syncErrorMessage(error) {
  if (!error) return 'Не удалось сохранить. Попробуйте ещё раз.'

  const code = error.code ?? ''
  const text = textOf(error)

  if (code === '42501' || text.includes('permission denied')) {
    return 'Нет доступа к плану. Войдите заново.'
  }
  if (code === 'PGRST301' || text.includes('jwt') || text.includes('expired')) {
    return 'Сессия истекла. Войдите заново.'
  }
  if (isNetworkError(error)) {
    return 'Нет связи с сервером. Изменения сохранены на устройстве.'
  }
  return 'Не удалось сохранить в облако. Попробуйте ещё раз.'
}

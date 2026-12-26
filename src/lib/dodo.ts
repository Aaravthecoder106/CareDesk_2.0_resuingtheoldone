import DodoPayments from 'dodopayments'

let _dodo: DodoPayments | null = null

function isConfigured(value: string | undefined): value is string {
  return !!value && value.trim().length > 0 && value !== 'placeholder'
}

export function getDodoEnvironment(): 'test_mode' | 'live_mode' {
  return process.env.DODO_PAYMENTS_ENVIRONMENT === 'live_mode' ? 'live_mode' : 'test_mode'
}

export function isDodoConfigured(): boolean {
  return isConfigured(process.env.DODO_PAYMENTS_API_KEY)
}

export function isDodoWebhookConfigured(): boolean {
  return isConfigured(process.env.DODO_PAYMENTS_WEBHOOK_KEY)
}

export function getDodoClient(): DodoPayments {
  if (!_dodo) {
    if (!isDodoConfigured()) {
      throw new Error('Dodo Payments is not configured: set DODO_PAYMENTS_API_KEY.')
    }
    _dodo = new DodoPayments({
      bearerToken: process.env.DODO_PAYMENTS_API_KEY!,
      webhookKey: process.env.DODO_PAYMENTS_WEBHOOK_KEY,
      environment: getDodoEnvironment(),
    })
  }
  return _dodo
}

export function getDodoWebhookClient(): DodoPayments {
  if (!isDodoWebhookConfigured()) {
    throw new Error('Dodo Payments webhook secret is not configured: set DODO_PAYMENTS_WEBHOOK_KEY.')
  }
  return new DodoPayments({
    bearerToken: process.env.DODO_PAYMENTS_API_KEY || 'webhook-verify-only',
    webhookKey: process.env.DODO_PAYMENTS_WEBHOOK_KEY!,
    environment: getDodoEnvironment(),
  })
}

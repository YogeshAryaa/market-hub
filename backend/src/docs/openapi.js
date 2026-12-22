const secured = [{ bearerAuth: [] }];
const op = (summary, auth = true) => ({ summary, ...(auth ? { security: secured } : {}), responses: { 200: { description: 'OK' }, 400: { description: 'Validation error' }, 401: { description: 'Unauthorized' } } });
const routes = {
  '/auth/register': { post: op('Create account', false) }, '/auth/login': { post: op('Sign in', false) }, '/auth/logout': { post: op('Sign out') }, '/auth/me': { get: op('Current user'), put: op('Update profile'), delete: op('Delete account and all data') },
  '/auth/forgot-password': { post: op('Request password reset', false) }, '/auth/reset-password': { post: op('Reset password', false) }, '/auth/export': { get: op('Export all my data (JSON)') },
  '/contacts': { get: op('List/search/filter contacts'), post: op('Create contact') }, '/contacts/{id}': { get: op('Get contact'), put: op('Update contact'), delete: op('Delete contact') },
  '/contacts/import/preview': { post: op('Preview CSV/Excel and suggest column mapping') }, '/contacts/import': { post: op('Import contacts with mapping') }, '/contacts/export': { get: op('Export CSV/XLSX') },
  '/contacts/{id}/consent': { post: op('Grant/revoke channel consent') }, '/contacts/{id}/history': { get: op('Communication history') }, '/contacts/{id}/replied': { post: op('Mark contact as replied (stops follow-ups)') },
  '/contact-lists': { get: op('List contact lists'), post: op('Create list') }, '/contact-lists/{id}': { put: op('Rename list'), delete: op('Delete list') },
  '/campaigns': { get: op('List campaigns'), post: op('Create campaign') }, '/campaigns/audience': { get: op('Eligible audience breakdown') }, '/campaigns/check-content': { post: op('Content quality check') }, '/campaigns/test-email': { post: op('Send a test email') },
  '/campaigns/{id}': { get: op('Campaign with stats'), put: op('Edit draft'), delete: op('Delete') }, '/campaigns/{id}/messages': { get: op('Per-recipient delivery status') },
  '/campaigns/{id}/start': { post: op('Start or schedule') }, '/campaigns/{id}/pause': { post: op('Pause') }, '/campaigns/{id}/resume': { post: op('Resume') }, '/campaigns/{id}/cancel': { post: op('Cancel') }, '/campaigns/{id}/duplicate': { post: op('Duplicate') },
  '/ai/status': { get: op('AI provider availability') }, '/ai/generate': { post: op('Generate one message') }, '/ai/variations': { post: op('Generate variations') }, '/ai/subject-lines': { post: op('Subject lines') }, '/ai/improve-message': { post: op('Rewrite / fix grammar') }, '/ai/follow-up': { post: op('Follow-up draft') }, '/ai/cta': { post: op('Call-to-action ideas') },
  '/follow-ups': { get: op('List follow-up steps'), post: op('Create follow-up step') }, '/follow-ups/pending': { get: op('Follow-ups awaiting approval') }, '/follow-ups/messages/{id}/approve': { post: op('Approve') },
  '/integrations': { get: op('Connections & status') }, '/integrations/email/connect': { post: op('Connect and verify an SMTP account') },
  '/analytics/dashboard': { get: op('Dashboard totals and daily series') }, '/analytics/channels': { get: op('Per-channel stats') }, '/analytics/campaigns': { get: op('Campaign comparison') },
  '/public/unsubscribe/{token}': { get: op('Unsubscribe confirmation page', false), post: op('Unsubscribe (also RFC 8058 one-click)', false) },
  '/inbox': { get: op('Unified inbox (replies, bounces, auto-replies)') }, '/inbox/poll': { post: op('Check mailbox now') }, '/inbox/{id}': { get: op('Open message + thread') }, '/inbox/{id}/reply': { post: op('Reply to a message') },
  '/templates': { get: op('List templates'), post: op('Create template') }, '/templates/{id}': { put: op('Update template'), delete: op('Delete template') },
  '/integrations/email/{id}/imap': { post: op('Enable reply detection via IMAP') }, '/integrations/email/{id}/settings': { put: op('Daily limit and warm-up') }, '/integrations/email/{id}/domain-check': { get: op('SPF / DKIM / DMARC check') },
  '/public/o/{file}': { get: op('Open-tracking pixel', false) }, '/public/c/{token}': { get: op('Click-tracking redirect', false) },
  '/webhooks/email': { post: op('Signed delivery/bounce/complaint events', false) },
};
export const openapi = { openapi: '3.0.3', info: { title: 'MarketingHub API', version: '1.0.0' }, servers: [{ url: '/api/v1' }], components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } }, paths: routes };

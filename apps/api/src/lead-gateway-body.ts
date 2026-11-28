import type { LeadKind, LeadRequest } from '@limans/domain/lead'

const SUBJECTS: Record<LeadKind, (project: string) => string> = {
  footer: () => 'Повідомлення з підвалу',
  chat: project => `${project} — Питання з чату`,
  director: project => `${project} — Повідомлення Директору`,
  replace: project => `${project} — Заміна аромату`,
  callback: () => 'Зворотний зв’язок',
  review: project => `Новий відгук ${project}`,
  wholesale: project => `${project} — Заявка для оптовиків`,
  aroma: project => `${project} — Отримати аромат`,
  testers: project => `${project} — Тестові аромати`,
  payment: project => `${project} — Повідомлення про оплату`,
}

const TYPES: Record<LeadKind, string> = {
  footer: 'message',
  chat: 'message',
  director: 'message',
  replace: 'callback',
  callback: 'callback',
  review: 'review',
  wholesale: 'message',
  aroma: 'message',
  testers: 'message',
  payment: 'payment',
}

export function leadGatewayBody(input: {
  project: string
  env: string | undefined
  lead: LeadRequest
}): Record<string, unknown> {
  const { project, lead } = input
  return {
    type: TYPES[lead.kind],
    subject: SUBJECTS[lead.kind](project),
    ...(lead.name ? { name: lead.name } : {}),
    ...(lead.phone ? { phone: lead.phone } : {}),
    ...(lead.message ? { message: lead.message } : {}),
    project,
    source: lead.pageUrl,
    ...(input.env === 'test' ? { env: 'test' } : {}),
  }
}

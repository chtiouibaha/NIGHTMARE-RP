// Labels shared by the player tickets page and the staff ticket queue (English and Arabic).
export type TicketCategory = 'general' | 'player_report' | 'bug' | 'technical' | 'other';
export type TicketStatus = 'open' | 'answered' | 'closed';
export type Translate = (en: string, ar: string) => string;

export const TICKET_CATEGORIES: readonly TicketCategory[] = ['general', 'player_report', 'bug', 'technical', 'other'];
export const TICKET_STATUSES: readonly TicketStatus[] = ['open', 'answered', 'closed'];

export function ticketCategoryLabel(category: TicketCategory, tr: Translate): string {
  switch (category) {
    case 'general': return tr('General', 'عام');
    case 'player_report': return tr('Player report', 'بلاغ عن لاعب');
    case 'bug': return tr('Bug report', 'بلاغ عن خلل');
    case 'technical': return tr('Technical support', 'دعم تقني');
    default: return tr('Other', 'أخرى');
  }
}

export function ticketStatusLabel(status: TicketStatus, tr: Translate): string {
  if (status === 'open') return tr('Open', 'مفتوحة');
  if (status === 'answered') return tr('Answered', 'تمت الإجابة');
  return tr('Closed', 'مغلقة');
}

// The page header (title, eyebrow, line) of /tickets (player) and /admin/tickets (staff).
export function ticketsPageHeader(mode: 'player' | 'staff', tr: Translate): [string, string, string] {
  return mode === 'staff'
    ? [tr('Support tickets', 'تذاكر الدعم'), tr('Staff ticket queue', 'قائمة تذاكر الطاقم'), tr('Answer player support tickets. What you can do depends on your permissions.', 'أجب على تذاكر دعم اللاعبين. ما يمكنك فعله يعتمد على صلاحياتك.')]
    : [tr('Support tickets', 'تذاكر الدعم'), tr('Help desk', 'مكتب المساعدة'), tr('Ask the staff for help and follow their answers.', 'اطلب المساعدة من الطاقم وتابع ردودهم.')];
}

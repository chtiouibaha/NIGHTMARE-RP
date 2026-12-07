import { TICKET_CATEGORIES, ticketCategoryLabel, ticketStatusLabel, ticketsPageHeader } from './ticket-labels';

const en = (english: string) => english;
const ar = (_english: string, arabic: string) => arabic;

describe('ticket labels', () => {
  it('gives the real header of both ticket pages in English and Arabic, with no demo or "local" wording', () => {
    expect(ticketsPageHeader('player', en)).toEqual(['Support tickets', 'Help desk', 'Ask the staff for help and follow their answers.']);
    expect(ticketsPageHeader('staff', en)).toEqual(['Support tickets', 'Staff ticket queue', 'Answer player support tickets. What you can do depends on your permissions.']);
    expect(ticketsPageHeader('player', ar)).toEqual(['تذاكر الدعم', 'مكتب المساعدة', 'اطلب المساعدة من الطاقم وتابع ردودهم.']);
    expect(ticketsPageHeader('staff', ar)).toEqual(['تذاكر الدعم', 'قائمة تذاكر الطاقم', 'أجب على تذاكر دعم اللاعبين. ما يمكنك فعله يعتمد على صلاحياتك.']);
    for (const mode of ['player', 'staff'] as const) {
      expect(ticketsPageHeader(mode, en).join(' ')).not.toMatch(/demo|local|sample/i);
      expect(ticketsPageHeader(mode, ar).join(' ')).not.toMatch(/تجريبي|محلي/);
    }
  });

  it('has a label in both languages for every category and status', () => {
    expect(TICKET_CATEGORIES.map(category => ticketCategoryLabel(category, en))).toEqual(['General', 'Player report', 'Bug report', 'Technical support', 'Other']);
    expect(TICKET_CATEGORIES.map(category => ticketCategoryLabel(category, ar))).toEqual(['عام', 'بلاغ عن لاعب', 'بلاغ عن خلل', 'دعم تقني', 'أخرى']);
    expect((['open', 'answered', 'closed'] as const).map(status => ticketStatusLabel(status, ar))).toEqual(['مفتوحة', 'تمت الإجابة', 'مغلقة']);
  });
});

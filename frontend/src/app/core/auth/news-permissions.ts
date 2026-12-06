// Who may create, edit and delete news articles and homepage announcements.
// The backend checks the real permissions on every request; this only decides which buttons to show.
export function canManageNews(role: string | null | undefined): boolean {
  return ['Owner', 'Supervisor'].includes(role ?? '');
}

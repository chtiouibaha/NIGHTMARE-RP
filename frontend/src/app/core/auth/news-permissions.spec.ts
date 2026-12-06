import { canManageNews } from './news-permissions';

describe('canManageNews', () => {
  it('is true for Owner and Supervisor', () => {
    expect(canManageNews('Owner')).toBe(true);
    expect(canManageNews('Supervisor')).toBe(true);
  });

  it('is false for Admin, Moderator, Citizen and when there is no role', () => {
    for (const role of ['Admin', 'Moderator', 'Citizen', '', null, undefined]) expect(canManageNews(role)).toBe(false);
  });

  it('matches the role name exactly', () => {
    expect(canManageNews('owner')).toBe(false);
    expect(canManageNews(' Owner')).toBe(false);
  });
});

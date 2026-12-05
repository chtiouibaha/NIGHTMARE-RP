import { DemoApplication, DemoAuditEvent, DemoBan, DemoPlayer, DemoTicket, DemoUnbanRequest } from '../../core/data/demo-store';
import { aggregatePlayerHistory, filterAuditEvents, filterDemoFiveMPlayers, filterDemoFiveMResources, filterDemoPlayers, filterDemoTickets } from './portal-page';
import { DemoFiveMOnlinePlayer, DemoFiveMResource } from '../../core/data/demo-fivem.service';

const players: DemoPlayer[] = [
  { id: '1', name: 'Alex Morgan', discord: 'alexm#2041', citizenId: 'NR-1001', registeredAt: '12 Oct 2026', whitelistStatus: 'Whitelisted', accountStatus: 'Active', role: 'Admin', lastActivity: '24 Nov 2026', whitelistHistory: [], moderationHistory: [] },
  { id: '2', name: 'Taylor Reed', discord: 'treed#5301', citizenId: 'NR-1003', registeredAt: '10 Oct 2026', whitelistStatus: 'Whitelisted', accountStatus: 'Active', role: 'Moderator', lastActivity: '22 Nov 2026', whitelistHistory: [], moderationHistory: [] },
  { id: '3', name: 'Morgan Hayes', discord: 'mhayes#1204', citizenId: 'NR-2001', registeredAt: '08 Oct 2026', whitelistStatus: 'Not whitelisted', accountStatus: 'Pending', role: 'Citizen', lastActivity: 'No recent activity', whitelistHistory: [], moderationHistory: [] }
];

describe('player management filtering', () => {
  const sort = { key: 'name' as const, direction: 'asc' as const };

  it('searches by player name or Discord ID', () => {
    expect(filterDemoPlayers(players, 'treed#5301', 'all', 'all', 'all', sort).map(player => player.id)).toEqual(['2']);
    expect(filterDemoPlayers(players, 'morgan', 'all', 'all', 'all', sort).map(player => player.id)).toEqual(['1', '3']);
  });

  it('combines whitelist, account status, and role filters', () => {
    expect(filterDemoPlayers(players, '', 'Whitelisted', 'Active', 'Moderator', sort).map(player => player.id)).toEqual(['2']);
    expect(filterDemoPlayers(players, '', 'Not whitelisted', 'Pending', 'all', sort).map(player => player.id)).toEqual(['3']);
  });

  it('sorts in both directions', () => {
    expect(filterDemoPlayers(players, '', 'all', 'all', 'all', sort).map(player => player.name)).toEqual(['Alex Morgan', 'Morgan Hayes', 'Taylor Reed']);
    expect(filterDemoPlayers(players, '', 'all', 'all', 'all', { ...sort, direction: 'desc' }).map(player => player.name)).toEqual(['Taylor Reed', 'Morgan Hayes', 'Alex Morgan']);
  });
});

describe('audit log filtering', () => {
  const events: DemoAuditEvent[] = [
    { id: 'AUD-1', actorName: 'Alex Morgan', actorRole: 'Owner', actionType: 'News article created', targetType: 'NewsArticle', targetId: 'ANN-1', description: 'Created city update', timestamp: '2026-12-03T10:00:00.000Z', status: 'Success' },
    { id: 'AUD-2', actorName: 'Jordan Blake', actorRole: 'Supervisor', actionType: 'Whitelist approved', targetType: 'Application', targetId: 'APP-1', description: 'Approved Morgan Hayes', timestamp: '2026-12-02T10:00:00.000Z', status: 'Success' }
  ];

  it('searches, filters by role/date, and sorts audit events', () => {
    const sort = { key: 'timestamp' as const, direction: 'desc' as const };
    expect(filterAuditEvents(events, 'Morgan Hayes', 'all', 'all', '', sort).map(event => event.id)).toEqual(['AUD-2']);
    expect(filterAuditEvents(events, '', 'all', 'Owner', '2026-12-03', sort).map(event => event.id)).toEqual(['AUD-1']);
    expect(filterAuditEvents(events, '', 'Whitelist approved', 'all', '', { key: 'actionType', direction: 'asc' }).length).toBe(1);
  });
});

describe('player profile history aggregation', () => {
  const player: DemoPlayer = { id: 'player-1', name: 'Morgan Hayes', discord: 'mhayes#1204', discordId: 'discord-1', citizenId: 'NR-2001', registeredAt: '08 Oct 2026', whitelistStatus: 'Whitelisted', accountStatus: 'Active', role: 'Citizen', lastActivity: '03 Dec 2026', whitelistHistory: [], moderationHistory: [] };
  const application: DemoApplication = { id: 'APP-1', playerId: 'player-1', applicantName: 'Morgan Hayes', discord: 'mhayes#1204', applicationDate: '01 Dec 2026', status: 'Approved', reviewer: 'Jordan Blake', reviewDate: '02 Dec 2026', decision: 'Approved', notes: 'Good answers', answers: { characterName: 'Morgan', age: '24', experience: 'Experience', scenario: 'Scenario', agreement: 'Agreed' } };
  const ban: DemoBan = { id: 'BAN-1', playerId: 'player-1', playerName: 'Morgan Hayes', discord: 'mhayes#1204', reason: 'Fail RP', type: 'Temporary', startDate: '03 Dec 2026', expiryDate: '10 Dec 2026', staffMember: 'Taylor Reed', status: 'Active' };
  const unban: DemoUnbanRequest = { id: 'UNBAN-1', banId: 'BAN-1', playerId: 'player-1', applicant: 'Morgan Hayes', reason: 'Request review', submissionDate: '04 Dec 2026', status: 'Pending', reviewer: '—', reviewDate: '—', decisionNotes: '' };

  it('combines application, ban, unban, and related audit data without duplicating audited reviews', () => {
    const audit: DemoAuditEvent[] = [
      { id: 'AUD-1', actorName: 'Jordan Blake', actorRole: 'Supervisor', actionType: 'Whitelist approved', targetType: 'Application', targetId: 'APP-1', description: 'Approved whitelist', timestamp: '2026-12-02T10:00:00Z', status: 'Success' },
      { id: 'AUD-2', actorName: 'Supervisor', actorRole: 'Supervisor', actionType: 'Player information updated', targetType: 'Player', targetId: 'player-1', description: 'Updated player information', timestamp: '2026-12-03T10:00:00Z', status: 'Success' }
    ];
    const history = aggregatePlayerHistory(player, [application], [ban], [unban], audit);
    expect(history.map(entry => entry.id)).toEqual(expect.arrayContaining(['APP-1-submitted', 'APP-1-reviewed', 'BAN-1', 'UNBAN-1-submitted', 'AUD-2']));
    expect(history.filter(entry => entry.id === 'AUD-1')).toHaveLength(0);
  });
});

describe('ticket filtering', () => {
  const tickets: DemoTicket[] = [
    { id: 'TKT-1', reference: '#000001', subject: 'Bug report', description: 'A long enough description for this test ticket.', category: 'Bug Report', priority: 'High', status: 'Open', creatorPlayerId: 'p1', creatorDisplayName: 'Morgan Hayes', createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-02T10:00:00Z', messages: [] },
    { id: 'TKT-2', reference: '#000002', subject: 'General question', description: 'A long enough description for another test ticket.', category: 'General Support', priority: 'Normal', status: 'Closed', creatorPlayerId: 'p2', creatorDisplayName: 'Jamie Parker', createdAt: '2026-12-03T10:00:00Z', updatedAt: '2026-12-03T12:00:00Z', messages: [] }
  ];

  it('searches, filters, and sorts tickets', () => {
    const sort = { key: 'updatedAt' as const, direction: 'desc' as const };
    expect(filterDemoTickets(tickets, 'Morgan', 'all', 'all', 'all', 'all', sort).map(ticket => ticket.id)).toEqual(['TKT-1']);
    expect(filterDemoTickets(tickets, '', 'Closed', 'all', 'all', 'all', sort).map(ticket => ticket.id)).toEqual(['TKT-2']);
  });
});

describe('FiveM demo filtering', () => {
  const players: DemoFiveMOnlinePlayer[] = [
    { id: 12, name: 'Alex Morgan', connectionDuration: '1h', ping: 42, status: 'Active' },
    { id: 27, name: 'Sam Carter', connectionDuration: '2h', ping: null, status: 'Idle' }
  ];
  const resources: DemoFiveMResource[] = [
    { name: 'nightmare-core', state: 'Started', category: 'Core', lastUpdated: 'today' },
    { name: 'nightmare-events', state: 'Stopped', category: 'Gameplay', lastUpdated: 'today' }
  ];

  it('searches players by name or ID and filters status', () => {
    expect(filterDemoFiveMPlayers(players, '27', 'all').map(player => player.name)).toEqual(['Sam Carter']);
    expect(filterDemoFiveMPlayers(players, '', 'Active').map(player => player.name)).toEqual(['Alex Morgan']);
  });

  it('searches and filters resources by state', () => {
    expect(filterDemoFiveMResources(resources, 'events', 'all').map(resource => resource.name)).toEqual(['nightmare-events']);
    expect(filterDemoFiveMResources(resources, '', 'Started').map(resource => resource.name)).toEqual(['nightmare-core']);
  });
});

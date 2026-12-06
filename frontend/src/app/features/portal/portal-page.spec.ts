import { DemoTicket } from '../../core/data/demo-store';
import { filterDemoFiveMPlayers, filterDemoFiveMResources, filterDemoTickets } from './portal-page';
import { DemoFiveMOnlinePlayer, DemoFiveMResource } from '../../core/data/demo-fivem.service';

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

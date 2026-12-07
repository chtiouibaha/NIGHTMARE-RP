import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { of } from 'rxjs';
import { PortalPage, filterDemoFiveMPlayers, filterDemoFiveMResources } from './portal-page';
import { DemoFiveMOnlinePlayer, DemoFiveMResource } from '../../core/data/demo-fivem.service';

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

// The page header of the two real ticket pages (T-d/T-e): real wording, and no "DEMO ADMIN AREA" pill.
describe('PortalPage ticket pages header', () => {
  const render = (page: string, path: string, ticketMode?: 'player' | 'staff') => {
    const data = ticketMode ? { page, ticketMode } : { page };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: TranslocoService, useValue: { setActiveLang: () => undefined } },
        { provide: ActivatedRoute, useValue: { data: of(data), snapshot: { data, url: path.split('/').filter(Boolean).map(segment => ({ path: segment })) } } }
      ]
    });
    const fixture = TestBed.createComponent(PortalPage);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('.page-hero') as HTMLElement;
  };

  beforeEach(() => localStorage.clear());

  it('/tickets (player): no demo pill, the real header line', () => {
    const hero = render('tickets', '/tickets', 'player');
    expect(hero.querySelector('.demo-pill')).toBeNull();
    expect(hero.textContent).toContain('Ask the staff for help and follow their answers.');
    expect(hero.textContent).not.toMatch(/demo|local/i);
  });

  it('/admin/tickets (staff): no demo pill, the real header line', () => {
    const hero = render('tickets', '/admin/tickets', 'staff');
    expect(hero.querySelector('.demo-pill')).toBeNull();
    expect(hero.textContent).toContain('Answer player support tickets.');
    expect(hero.textContent).not.toMatch(/demo|local/i);
  });

  it('still shows the pill on a demo admin page (control)', () => {
    expect(render('vehicles', '/admin/vehicles').querySelector('.demo-pill')).not.toBeNull();
  });
});

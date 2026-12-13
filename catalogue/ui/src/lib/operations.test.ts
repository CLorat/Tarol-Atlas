import { describe, expect, it } from 'vitest';
import { system } from './fixture';
import type { Snapshot } from './landscape';
import { systemOperations } from './operations';
import type { TeamsRow } from './api';

const team = (id: string, name: string) => ({ id, name }) as unknown as TeamsRow;
const of = (systems: Snapshot['systems']) =>
    systemOperations({ teams: [team('p', 'Platform'), team('db', 'Database')], systems } as unknown as Snapshot);

describe('operations (D-49)', () => {
    it('names the teams and keeps what is not recorded apart from no', () => {
        const ops = of([
            system('shop', 'Webshop', 'Live', {
                monitoringTool: 'Grafana',
                monitoringUrl: 'https://grafana.example.org/d/shop',
                centralLogging: true,
                siem: false,
                alertTeam: 'p',
                supportHours: 'AroundTheClock',
                osPatchedBy: 'p',
                middlewarePatchedBy: 'db',
            }),
        ]).get('shop');
        expect(ops).toMatchObject({
            monitoringTool: 'Grafana',
            centralLogging: true,
            siem: false,
            alertTeam: 'Platform',
            osPatchedBy: 'Platform',
            middlewarePatchedBy: 'Database',
            applicationPatchedBy: '',
            unmonitored: false,
        });
    });

    it('marks a live system nobody monitors, and an RTO under 4 h supported in business hours only', () => {
        const ops = of([
            system('crm', 'CRM', 'Live', { recoveryTime: 'Hour1', supportHours: 'BusinessHours' }),
            system('plan', 'Planned', 'Planned'),
            system('bi', 'Reporting', 'Live', {
                monitoringTool: 'Zabbix',
                recoveryTime: 'Week1',
                supportHours: 'BusinessHours',
            }),
        ]);
        expect(ops.get('crm')).toMatchObject({ unmonitored: true, supportShorterThanRto: true });
        expect(ops.get('plan')).toMatchObject({ unmonitored: false });
        expect(ops.get('bi')).toMatchObject({ unmonitored: false, supportShorterThanRto: false });
    });
});

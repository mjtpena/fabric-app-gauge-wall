import { date, decimal, entity, int, role, set, text, uuid } from '@microsoft/rayfin-core';

export type MachineClass = 'compressor' | 'boiler' | 'chiller' | 'generator' | 'conveyor' | 'forklift';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.createdBy) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.createdBy),
  exclude: ['createdBy', 'createdAt'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.createdBy) })
export class Machine {
  @uuid() id!: string;
  @text({ min: 2, max: 30 }) tag!: string;
  @text({ min: 3, max: 100 }) name!: string;
  @set('compressor', 'boiler', 'chiller', 'generator', 'conveyor', 'forklift') machineClass!: MachineClass;
  @text({ min: 2, max: 60 }) site!: string;
  @date() installedOn!: Date;
  @decimal() hoursPerDay!: number;
  @int() criticality!: number;
  @text({ max: 100 }) createdBy!: string;
  @date() createdAt!: Date;
}

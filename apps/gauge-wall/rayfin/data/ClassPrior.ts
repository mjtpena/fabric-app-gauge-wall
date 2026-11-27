import { date, decimal, entity, role, set, text, uuid } from '@microsoft/rayfin-core';

import type { MachineClass } from './Machine.js';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.updatedBy) })
@role('authenticated', 'update', { policy: (claims, item) => claims.sub.eq(item.updatedBy) })
export class ClassPrior {
  @uuid() id!: string;
  @set('compressor', 'boiler', 'chiller', 'generator', 'conveyor', 'forklift') machineClass!: MachineClass;
  @decimal() beta!: number;
  @decimal() eta!: number;
  @decimal() downtimeCostPerHour!: number;
  @text({ max: 100 }) updatedBy!: string;
  @date() updatedAt!: Date;
}

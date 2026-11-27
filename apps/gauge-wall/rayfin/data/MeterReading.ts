import { date, decimal, entity, role, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.createdBy) })
export class MeterReading {
  @uuid() id!: string;
  @uuid() machineId!: string;
  @date() at!: Date;
  @decimal() runHours!: number;
  @text({ max: 100 }) createdBy!: string;
}

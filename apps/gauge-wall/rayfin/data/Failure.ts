import { date, decimal, entity, role, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.createdBy) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.createdBy),
  exclude: ['createdBy'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.createdBy) })
export class Failure {
  @uuid() id!: string;
  @uuid() machineId!: string;
  @date() at!: Date;
  @decimal() runHoursAtFailure!: number;
  @text({ min: 2, max: 40 }) mode!: string;
  @decimal() downtimeHours!: number;
  @text({ max: 100 }) createdBy!: string;
}

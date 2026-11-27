import { date, entity, role, set, text, uuid } from '@microsoft/rayfin-core';

export type TaskKind = 'inspect' | 'service' | 'replace';
export type TaskStatus = 'open' | 'done';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.createdBy) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.createdBy),
  exclude: ['createdBy', 'createdAt'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.createdBy) })
export class Task {
  @uuid() id!: string;
  @uuid() machineId!: string;
  @date() dueOn!: Date;
  @set('inspect', 'service', 'replace') kind!: TaskKind;
  @set('open', 'done') status!: TaskStatus;
  @text({ max: 300, optional: true }) resolutionNote?: string;
  @uuid({ optional: true }) replacementMachineId?: string;
  @text({ max: 100 }) createdBy!: string;
  @date() createdAt!: Date;
}

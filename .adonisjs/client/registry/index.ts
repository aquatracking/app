/* eslint-disable prettier/prettier */
import type { AdonisEndpoint } from '@tuyau/core/types'
import type { Registry } from './schema.d.ts'
import type { ApiDefinition } from './tree.d.ts'

export type { Route, Path } from './schema.d.ts'

const placeholder: any = {}

const routes = {
  'event_stream': {
    methods: ["GET","HEAD"],
    pattern: '/__transmit/events',
    tokens: [[0,"__transmit"],[0,"events"]],
    types: placeholder as Registry['event_stream']['types'],
  },
  'subscribe': {
    methods: ["POST"],
    pattern: '/__transmit/subscribe',
    tokens: [[0,"__transmit"],[0,"subscribe"]],
    types: placeholder as Registry['subscribe']['types'],
  },
  'unsubscribe': {
    methods: ["POST"],
    pattern: '/__transmit/unsubscribe',
    tokens: [[0,"__transmit"],[0,"unsubscribe"]],
    types: placeholder as Registry['unsubscribe']['types'],
  },
  'health_checks.live': {
    methods: ["GET","HEAD"],
    pattern: '/health/live',
    tokens: [[0,"health"],[0,"live"]],
    types: placeholder as Registry['health_checks.live']['types'],
  },
  'service_worker.show': {
    methods: ["GET","HEAD"],
    pattern: '/sw.js',
    tokens: [[0,"sw.js"]],
    types: placeholder as Registry['service_worker.show']['types'],
  },
  'offline.show': {
    methods: ["GET","HEAD"],
    pattern: '/offline',
    tokens: [[0,"offline"]],
    types: placeholder as Registry['offline.show']['types'],
  },
  'styleguide.show': {
    methods: ["GET","HEAD"],
    pattern: '/dev/styleguide',
    tokens: [[0,"dev"],[0,"styleguide"]],
    types: placeholder as Registry['styleguide.show']['types'],
  },
  'oauth.protected_resource': {
    methods: ["GET","HEAD"],
    pattern: '/.well-known/oauth-protected-resource/mcp',
    tokens: [[0,".well-known"],[0,"oauth-protected-resource"],[0,"mcp"]],
    types: placeholder as Registry['oauth.protected_resource']['types'],
  },
  'oauth.protected_resource_root': {
    methods: ["GET","HEAD"],
    pattern: '/.well-known/oauth-protected-resource',
    tokens: [[0,".well-known"],[0,"oauth-protected-resource"]],
    types: placeholder as Registry['oauth.protected_resource_root']['types'],
  },
  'oauth.authorization_server': {
    methods: ["GET","HEAD"],
    pattern: '/.well-known/oauth-authorization-server',
    tokens: [[0,".well-known"],[0,"oauth-authorization-server"]],
    types: placeholder as Registry['oauth.authorization_server']['types'],
  },
  'oauth_tokens.store': {
    methods: ["POST"],
    pattern: '/oauth/token',
    tokens: [[0,"oauth"],[0,"token"]],
    types: placeholder as Registry['oauth_tokens.store']['types'],
  },
  'mcp.handle': {
    methods: ["POST"],
    pattern: '/mcp',
    tokens: [[0,"mcp"]],
    types: placeholder as Registry['mcp.handle']['types'],
  },
  'mcp.get': {
    methods: ["GET","HEAD"],
    pattern: '/mcp',
    tokens: [[0,"mcp"]],
    types: placeholder as Registry['mcp.get']['types'],
  },
  'mcp.delete': {
    methods: ["DELETE"],
    pattern: '/mcp',
    tokens: [[0,"mcp"]],
    types: placeholder as Registry['mcp.delete']['types'],
  },
  'device_api.store': {
    methods: ["POST"],
    pattern: '/api/device/measures',
    tokens: [[0,"api"],[0,"device"],[0,"measures"]],
    types: placeholder as Registry['device_api.store']['types'],
  },
  'setup.show': {
    methods: ["GET","HEAD"],
    pattern: '/setup',
    tokens: [[0,"setup"]],
    types: placeholder as Registry['setup.show']['types'],
  },
  'setup.store': {
    methods: ["POST"],
    pattern: '/setup',
    tokens: [[0,"setup"]],
    types: placeholder as Registry['setup.store']['types'],
  },
  'session.create': {
    methods: ["GET","HEAD"],
    pattern: '/login',
    tokens: [[0,"login"]],
    types: placeholder as Registry['session.create']['types'],
  },
  'session.store': {
    methods: ["POST"],
    pattern: '/login',
    tokens: [[0,"login"]],
    types: placeholder as Registry['session.store']['types'],
  },
  'registration.create': {
    methods: ["GET","HEAD"],
    pattern: '/invitations/:token',
    tokens: [[0,"invitations"],[1,"token"]],
    types: placeholder as Registry['registration.create']['types'],
  },
  'registration.store': {
    methods: ["POST"],
    pattern: '/invitations/:token',
    tokens: [[0,"invitations"],[1,"token"]],
    types: placeholder as Registry['registration.store']['types'],
  },
  'password_reset.create': {
    methods: ["GET","HEAD"],
    pattern: '/forgot-password',
    tokens: [[0,"forgot-password"]],
    types: placeholder as Registry['password_reset.create']['types'],
  },
  'password_reset.store': {
    methods: ["POST"],
    pattern: '/forgot-password',
    tokens: [[0,"forgot-password"]],
    types: placeholder as Registry['password_reset.store']['types'],
  },
  'password_reset.edit': {
    methods: ["GET","HEAD"],
    pattern: '/reset-password/:token',
    tokens: [[0,"reset-password"],[1,"token"]],
    types: placeholder as Registry['password_reset.edit']['types'],
  },
  'password_reset.update': {
    methods: ["POST"],
    pattern: '/reset-password/:token',
    tokens: [[0,"reset-password"],[1,"token"]],
    types: placeholder as Registry['password_reset.update']['types'],
  },
  'session.destroy': {
    methods: ["POST"],
    pattern: '/logout',
    tokens: [[0,"logout"]],
    types: placeholder as Registry['session.destroy']['types'],
  },
  'profile.edit': {
    methods: ["GET","HEAD"],
    pattern: '/profile',
    tokens: [[0,"profile"]],
    types: placeholder as Registry['profile.edit']['types'],
  },
  'profile.update': {
    methods: ["PUT"],
    pattern: '/profile',
    tokens: [[0,"profile"]],
    types: placeholder as Registry['profile.update']['types'],
  },
  'profile.update_password': {
    methods: ["PUT"],
    pattern: '/profile/password',
    tokens: [[0,"profile"],[0,"password"]],
    types: placeholder as Registry['profile.update_password']['types'],
  },
  'connected_apps.destroy': {
    methods: ["DELETE"],
    pattern: '/profile/connected-apps/:id',
    tokens: [[0,"profile"],[0,"connected-apps"],[1,"id"]],
    types: placeholder as Registry['connected_apps.destroy']['types'],
  },
  'oauth_authorizations.show': {
    methods: ["GET","HEAD"],
    pattern: '/oauth/authorize',
    tokens: [[0,"oauth"],[0,"authorize"]],
    types: placeholder as Registry['oauth_authorizations.show']['types'],
  },
  'oauth_authorizations.store': {
    methods: ["POST"],
    pattern: '/oauth/authorize',
    tokens: [[0,"oauth"],[0,"authorize"]],
    types: placeholder as Registry['oauth_authorizations.store']['types'],
  },
  'vivariums.index': {
    methods: ["GET","HEAD"],
    pattern: '/',
    tokens: [[0,"/"]],
    types: placeholder as Registry['vivariums.index']['types'],
  },
  'agenda.index': {
    methods: ["GET","HEAD"],
    pattern: '/agenda',
    tokens: [[0,"agenda"]],
    types: placeholder as Registry['agenda.index']['types'],
  },
  'vivariums.archived': {
    methods: ["GET","HEAD"],
    pattern: '/vivariums/archived',
    tokens: [[0,"vivariums"],[0,"archived"]],
    types: placeholder as Registry['vivariums.archived']['types'],
  },
  'vivariums.create': {
    methods: ["GET","HEAD"],
    pattern: '/vivariums/create',
    tokens: [[0,"vivariums"],[0,"create"]],
    types: placeholder as Registry['vivariums.create']['types'],
  },
  'vivariums.store': {
    methods: ["POST"],
    pattern: '/vivariums',
    tokens: [[0,"vivariums"]],
    types: placeholder as Registry['vivariums.store']['types'],
  },
  'vivariums.show': {
    methods: ["GET","HEAD"],
    pattern: '/vivariums/:id',
    tokens: [[0,"vivariums"],[1,"id"]],
    types: placeholder as Registry['vivariums.show']['types'],
  },
  'vivariums.edit': {
    methods: ["GET","HEAD"],
    pattern: '/vivariums/:id/edit',
    tokens: [[0,"vivariums"],[1,"id"],[0,"edit"]],
    types: placeholder as Registry['vivariums.edit']['types'],
  },
  'vivariums.update': {
    methods: ["PUT"],
    pattern: '/vivariums/:id',
    tokens: [[0,"vivariums"],[1,"id"]],
    types: placeholder as Registry['vivariums.update']['types'],
  },
  'vivariums.archive': {
    methods: ["POST"],
    pattern: '/vivariums/:id/archive',
    tokens: [[0,"vivariums"],[1,"id"],[0,"archive"]],
    types: placeholder as Registry['vivariums.archive']['types'],
  },
  'vivariums.unarchive': {
    methods: ["POST"],
    pattern: '/vivariums/:id/unarchive',
    tokens: [[0,"vivariums"],[1,"id"],[0,"unarchive"]],
    types: placeholder as Registry['vivariums.unarchive']['types'],
  },
  'vivarium_images.update': {
    methods: ["PUT"],
    pattern: '/vivariums/:id/image',
    tokens: [[0,"vivariums"],[1,"id"],[0,"image"]],
    types: placeholder as Registry['vivarium_images.update']['types'],
  },
  'vivarium_images.destroy': {
    methods: ["DELETE"],
    pattern: '/vivariums/:id/image',
    tokens: [[0,"vivariums"],[1,"id"],[0,"image"]],
    types: placeholder as Registry['vivarium_images.destroy']['types'],
  },
  'vivarium_images.show': {
    methods: ["GET","HEAD"],
    pattern: '/vivariums/:id/image/:filename',
    tokens: [[0,"vivariums"],[1,"id"],[0,"image"],[1,"filename"]],
    types: placeholder as Registry['vivarium_images.show']['types'],
  },
  'tracked_measures.index': {
    methods: ["GET","HEAD"],
    pattern: '/vivariums/:id/tracked-measures',
    tokens: [[0,"vivariums"],[1,"id"],[0,"tracked-measures"]],
    types: placeholder as Registry['tracked_measures.index']['types'],
  },
  'tracked_measures.store': {
    methods: ["POST"],
    pattern: '/vivariums/:id/tracked-measures',
    tokens: [[0,"vivariums"],[1,"id"],[0,"tracked-measures"]],
    types: placeholder as Registry['tracked_measures.store']['types'],
  },
  'tracked_measures.reorder': {
    methods: ["PUT"],
    pattern: '/vivariums/:id/tracked-measures/order',
    tokens: [[0,"vivariums"],[1,"id"],[0,"tracked-measures"],[0,"order"]],
    types: placeholder as Registry['tracked_measures.reorder']['types'],
  },
  'tracked_measures.update': {
    methods: ["PUT"],
    pattern: '/vivariums/:id/tracked-measures/:trackedMeasureId',
    tokens: [[0,"vivariums"],[1,"id"],[0,"tracked-measures"],[1,"trackedMeasureId"]],
    types: placeholder as Registry['tracked_measures.update']['types'],
  },
  'tracked_measures.destroy': {
    methods: ["DELETE"],
    pattern: '/vivariums/:id/tracked-measures/:trackedMeasureId',
    tokens: [[0,"vivariums"],[1,"id"],[0,"tracked-measures"],[1,"trackedMeasureId"]],
    types: placeholder as Registry['tracked_measures.destroy']['types'],
  },
  'activity.index': {
    methods: ["GET","HEAD"],
    pattern: '/vivariums/:id/activity',
    tokens: [[0,"vivariums"],[1,"id"],[0,"activity"]],
    types: placeholder as Registry['activity.index']['types'],
  },
  'activity.readings': {
    methods: ["GET","HEAD"],
    pattern: '/vivariums/:id/measures',
    tokens: [[0,"vivariums"],[1,"id"],[0,"measures"]],
    types: placeholder as Registry['activity.readings']['types'],
  },
  'activity.log': {
    methods: ["GET","HEAD"],
    pattern: '/vivariums/:id/log',
    tokens: [[0,"vivariums"],[1,"id"],[0,"log"]],
    types: placeholder as Registry['activity.log']['types'],
  },
  'measures.store_reading': {
    methods: ["POST"],
    pattern: '/vivariums/:id/readings',
    tokens: [[0,"vivariums"],[1,"id"],[0,"readings"]],
    types: placeholder as Registry['measures.store_reading']['types'],
  },
  'measures.edit_reading': {
    methods: ["GET","HEAD"],
    pattern: '/vivariums/:id/readings/:measuredAt/edit',
    tokens: [[0,"vivariums"],[1,"id"],[0,"readings"],[1,"measuredAt"],[0,"edit"]],
    types: placeholder as Registry['measures.edit_reading']['types'],
  },
  'measures.update_reading': {
    methods: ["PUT"],
    pattern: '/vivariums/:id/readings/:measuredAt',
    tokens: [[0,"vivariums"],[1,"id"],[0,"readings"],[1,"measuredAt"]],
    types: placeholder as Registry['measures.update_reading']['types'],
  },
  'measures.destroy_reading': {
    methods: ["DELETE"],
    pattern: '/vivariums/:id/readings/:measuredAt',
    tokens: [[0,"vivariums"],[1,"id"],[0,"readings"],[1,"measuredAt"]],
    types: placeholder as Registry['measures.destroy_reading']['types'],
  },
  'log_entries.store': {
    methods: ["POST"],
    pattern: '/vivariums/:id/log',
    tokens: [[0,"vivariums"],[1,"id"],[0,"log"]],
    types: placeholder as Registry['log_entries.store']['types'],
  },
  'log_entries.update': {
    methods: ["PUT"],
    pattern: '/vivariums/:id/log/:entryId',
    tokens: [[0,"vivariums"],[1,"id"],[0,"log"],[1,"entryId"]],
    types: placeholder as Registry['log_entries.update']['types'],
  },
  'log_entries.destroy': {
    methods: ["DELETE"],
    pattern: '/vivariums/:id/log/:entryId',
    tokens: [[0,"vivariums"],[1,"id"],[0,"log"],[1,"entryId"]],
    types: placeholder as Registry['log_entries.destroy']['types'],
  },
  'inhabitants.index': {
    methods: ["GET","HEAD"],
    pattern: '/vivariums/:id/population',
    tokens: [[0,"vivariums"],[1,"id"],[0,"population"]],
    types: placeholder as Registry['inhabitants.index']['types'],
  },
  'inhabitants.store': {
    methods: ["POST"],
    pattern: '/vivariums/:id/population',
    tokens: [[0,"vivariums"],[1,"id"],[0,"population"]],
    types: placeholder as Registry['inhabitants.store']['types'],
  },
  'inhabitants.show': {
    methods: ["GET","HEAD"],
    pattern: '/vivariums/:id/population/:inhabitantId',
    tokens: [[0,"vivariums"],[1,"id"],[0,"population"],[1,"inhabitantId"]],
    types: placeholder as Registry['inhabitants.show']['types'],
  },
  'inhabitants.update': {
    methods: ["PUT"],
    pattern: '/vivariums/:id/population/:inhabitantId',
    tokens: [[0,"vivariums"],[1,"id"],[0,"population"],[1,"inhabitantId"]],
    types: placeholder as Registry['inhabitants.update']['types'],
  },
  'inhabitants.destroy': {
    methods: ["DELETE"],
    pattern: '/vivariums/:id/population/:inhabitantId',
    tokens: [[0,"vivariums"],[1,"id"],[0,"population"],[1,"inhabitantId"]],
    types: placeholder as Registry['inhabitants.destroy']['types'],
  },
  'todo.index': {
    methods: ["GET","HEAD"],
    pattern: '/vivariums/:id/todo',
    tokens: [[0,"vivariums"],[1,"id"],[0,"todo"]],
    types: placeholder as Registry['todo.index']['types'],
  },
  'recurring_tasks.store': {
    methods: ["POST"],
    pattern: '/vivariums/:id/recurring-tasks',
    tokens: [[0,"vivariums"],[1,"id"],[0,"recurring-tasks"]],
    types: placeholder as Registry['recurring_tasks.store']['types'],
  },
  'recurring_tasks.update': {
    methods: ["PUT"],
    pattern: '/vivariums/:id/recurring-tasks/:taskId',
    tokens: [[0,"vivariums"],[1,"id"],[0,"recurring-tasks"],[1,"taskId"]],
    types: placeholder as Registry['recurring_tasks.update']['types'],
  },
  'recurring_tasks.destroy': {
    methods: ["DELETE"],
    pattern: '/vivariums/:id/recurring-tasks/:taskId',
    tokens: [[0,"vivariums"],[1,"id"],[0,"recurring-tasks"],[1,"taskId"]],
    types: placeholder as Registry['recurring_tasks.destroy']['types'],
  },
  'planned_entries.store': {
    methods: ["POST"],
    pattern: '/vivariums/:id/planned-entries',
    tokens: [[0,"vivariums"],[1,"id"],[0,"planned-entries"]],
    types: placeholder as Registry['planned_entries.store']['types'],
  },
  'planned_entries.update': {
    methods: ["PUT"],
    pattern: '/vivariums/:id/planned-entries/:plannedEntryId',
    tokens: [[0,"vivariums"],[1,"id"],[0,"planned-entries"],[1,"plannedEntryId"]],
    types: placeholder as Registry['planned_entries.update']['types'],
  },
  'planned_entries.destroy': {
    methods: ["DELETE"],
    pattern: '/vivariums/:id/planned-entries/:plannedEntryId',
    tokens: [[0,"vivariums"],[1,"id"],[0,"planned-entries"],[1,"plannedEntryId"]],
    types: placeholder as Registry['planned_entries.destroy']['types'],
  },
  'charts.show': {
    methods: ["GET","HEAD"],
    pattern: '/vivariums/:id/charts/:code',
    tokens: [[0,"vivariums"],[1,"id"],[0,"charts"],[1,"code"]],
    types: placeholder as Registry['charts.show']['types'],
  },
  'vivarium_members.index': {
    methods: ["GET","HEAD"],
    pattern: '/vivariums/:id/members',
    tokens: [[0,"vivariums"],[1,"id"],[0,"members"]],
    types: placeholder as Registry['vivarium_members.index']['types'],
  },
  'vivarium_members.store': {
    methods: ["POST"],
    pattern: '/vivariums/:id/members',
    tokens: [[0,"vivariums"],[1,"id"],[0,"members"]],
    types: placeholder as Registry['vivarium_members.store']['types'],
  },
  'vivarium_members.destroy': {
    methods: ["DELETE"],
    pattern: '/vivariums/:id/members/:memberId',
    tokens: [[0,"vivariums"],[1,"id"],[0,"members"],[1,"memberId"]],
    types: placeholder as Registry['vivarium_members.destroy']['types'],
  },
  'vivarium_members.leave': {
    methods: ["DELETE"],
    pattern: '/vivariums/:id/membership',
    tokens: [[0,"vivariums"],[1,"id"],[0,"membership"]],
    types: placeholder as Registry['vivarium_members.leave']['types'],
  },
  'devices.index': {
    methods: ["GET","HEAD"],
    pattern: '/vivariums/:id/devices',
    tokens: [[0,"vivariums"],[1,"id"],[0,"devices"]],
    types: placeholder as Registry['devices.index']['types'],
  },
  'devices.store': {
    methods: ["POST"],
    pattern: '/vivariums/:id/devices',
    tokens: [[0,"vivariums"],[1,"id"],[0,"devices"]],
    types: placeholder as Registry['devices.store']['types'],
  },
  'devices.update': {
    methods: ["PATCH"],
    pattern: '/vivariums/:id/devices/:deviceId',
    tokens: [[0,"vivariums"],[1,"id"],[0,"devices"],[1,"deviceId"]],
    types: placeholder as Registry['devices.update']['types'],
  },
  'devices.regenerate_token': {
    methods: ["POST"],
    pattern: '/vivariums/:id/devices/:deviceId/token',
    tokens: [[0,"vivariums"],[1,"id"],[0,"devices"],[1,"deviceId"],[0,"token"]],
    types: placeholder as Registry['devices.regenerate_token']['types'],
  },
  'devices.disable': {
    methods: ["POST"],
    pattern: '/vivariums/:id/devices/:deviceId/disable',
    tokens: [[0,"vivariums"],[1,"id"],[0,"devices"],[1,"deviceId"],[0,"disable"]],
    types: placeholder as Registry['devices.disable']['types'],
  },
  'devices.enable': {
    methods: ["POST"],
    pattern: '/vivariums/:id/devices/:deviceId/enable',
    tokens: [[0,"vivariums"],[1,"id"],[0,"devices"],[1,"deviceId"],[0,"enable"]],
    types: placeholder as Registry['devices.enable']['types'],
  },
  'devices.destroy': {
    methods: ["DELETE"],
    pattern: '/vivariums/:id/devices/:deviceId',
    tokens: [[0,"vivariums"],[1,"id"],[0,"devices"],[1,"deviceId"]],
    types: placeholder as Registry['devices.destroy']['types'],
  },
  'device_measures.destroy_period': {
    methods: ["DELETE"],
    pattern: '/vivariums/:id/devices/:deviceId/measures',
    tokens: [[0,"vivariums"],[1,"id"],[0,"devices"],[1,"deviceId"],[0,"measures"]],
    types: placeholder as Registry['device_measures.destroy_period']['types'],
  },
  'device_measures.destroy': {
    methods: ["DELETE"],
    pattern: '/vivariums/:id/device-measures/:measureId',
    tokens: [[0,"vivariums"],[1,"id"],[0,"device-measures"],[1,"measureId"]],
    types: placeholder as Registry['device_measures.destroy']['types'],
  },
  'admin.users.index': {
    methods: ["GET","HEAD"],
    pattern: '/admin/users',
    tokens: [[0,"admin"],[0,"users"]],
    types: placeholder as Registry['admin.users.index']['types'],
  },
  'admin.users.toggle_admin': {
    methods: ["PUT"],
    pattern: '/admin/users/:id/admin',
    tokens: [[0,"admin"],[0,"users"],[1,"id"],[0,"admin"]],
    types: placeholder as Registry['admin.users.toggle_admin']['types'],
  },
  'admin.users.destroy': {
    methods: ["DELETE"],
    pattern: '/admin/users/:id',
    tokens: [[0,"admin"],[0,"users"],[1,"id"]],
    types: placeholder as Registry['admin.users.destroy']['types'],
  },
  'admin.users.create_password_reset': {
    methods: ["POST"],
    pattern: '/admin/users/:id/password-reset',
    tokens: [[0,"admin"],[0,"users"],[1,"id"],[0,"password-reset"]],
    types: placeholder as Registry['admin.users.create_password_reset']['types'],
  },
  'admin.invitations.index': {
    methods: ["GET","HEAD"],
    pattern: '/admin/invitations',
    tokens: [[0,"admin"],[0,"invitations"]],
    types: placeholder as Registry['admin.invitations.index']['types'],
  },
  'admin.invitations.store': {
    methods: ["POST"],
    pattern: '/admin/invitations',
    tokens: [[0,"admin"],[0,"invitations"]],
    types: placeholder as Registry['admin.invitations.store']['types'],
  },
  'admin.invitations.renew': {
    methods: ["POST"],
    pattern: '/admin/invitations/:id/renew',
    tokens: [[0,"admin"],[0,"invitations"],[1,"id"],[0,"renew"]],
    types: placeholder as Registry['admin.invitations.renew']['types'],
  },
  'admin.invitations.destroy': {
    methods: ["DELETE"],
    pattern: '/admin/invitations/:id',
    tokens: [[0,"admin"],[0,"invitations"],[1,"id"]],
    types: placeholder as Registry['admin.invitations.destroy']['types'],
  },
} as const satisfies Record<string, AdonisEndpoint>

export { routes }

export const registry = {
  routes,
  $tree: {} as ApiDefinition,
}

declare module '@tuyau/core/types' {
  export interface UserRegistry {
    routes: typeof routes
    $tree: ApiDefinition
  }
}

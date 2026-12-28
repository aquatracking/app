import '@adonisjs/core/types/http'

type ParamValue = string | number | bigint | boolean

export type ScannedRoutes = {
  ALL: {
    'event_stream': { paramsTuple?: []; params?: {} }
    'subscribe': { paramsTuple?: []; params?: {} }
    'unsubscribe': { paramsTuple?: []; params?: {} }
    'health_checks.live': { paramsTuple?: []; params?: {} }
    'service_worker.show': { paramsTuple?: []; params?: {} }
    'offline.show': { paramsTuple?: []; params?: {} }
    'styleguide.show': { paramsTuple?: []; params?: {} }
    'oauth.protected_resource': { paramsTuple?: []; params?: {} }
    'oauth.protected_resource_root': { paramsTuple?: []; params?: {} }
    'oauth.authorization_server': { paramsTuple?: []; params?: {} }
    'oauth_tokens.store': { paramsTuple?: []; params?: {} }
    'mcp.handle': { paramsTuple?: []; params?: {} }
    'mcp.get': { paramsTuple?: []; params?: {} }
    'mcp.delete': { paramsTuple?: []; params?: {} }
    'device_api.store': { paramsTuple?: []; params?: {} }
    'setup.show': { paramsTuple?: []; params?: {} }
    'setup.store': { paramsTuple?: []; params?: {} }
    'session.create': { paramsTuple?: []; params?: {} }
    'session.store': { paramsTuple?: []; params?: {} }
    'registration.create': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'registration.store': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'password_reset.create': { paramsTuple?: []; params?: {} }
    'password_reset.store': { paramsTuple?: []; params?: {} }
    'password_reset.edit': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'password_reset.update': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'session.destroy': { paramsTuple?: []; params?: {} }
    'profile.edit': { paramsTuple?: []; params?: {} }
    'profile.update': { paramsTuple?: []; params?: {} }
    'profile.update_password': { paramsTuple?: []; params?: {} }
    'connected_apps.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'oauth_authorizations.show': { paramsTuple?: []; params?: {} }
    'oauth_authorizations.store': { paramsTuple?: []; params?: {} }
    'vivariums.index': { paramsTuple?: []; params?: {} }
    'agenda.index': { paramsTuple?: []; params?: {} }
    'vivariums.archived': { paramsTuple?: []; params?: {} }
    'vivariums.create': { paramsTuple?: []; params?: {} }
    'vivariums.store': { paramsTuple?: []; params?: {} }
    'vivariums.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'vivariums.edit': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'vivariums.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'vivariums.archive': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'vivariums.unarchive': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'photos.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'photos.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'photos.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'photoId': ParamValue} }
    'photos.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'photoId': ParamValue} }
    'photo_galleries.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'photoId': ParamValue} }
    'photo_framings.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'photoId': ParamValue} }
    'photo_files.show': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'photoId': ParamValue} }
    'photo_files.thumbnail': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'photoId': ParamValue} }
    'vivarium_covers.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'vivarium_covers.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'tracked_measures.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'tracked_measures.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'tracked_measures.reorder': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'tracked_measures.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'trackedMeasureId': ParamValue} }
    'tracked_measures.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'trackedMeasureId': ParamValue} }
    'activity.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'activity.readings': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'activity.log': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'measures.store_reading': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'measures.edit_reading': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'measuredAt': ParamValue} }
    'measures.update_reading': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'measuredAt': ParamValue} }
    'measures.destroy_reading': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'measuredAt': ParamValue} }
    'log_entries.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'log_entries.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'entryId': ParamValue} }
    'log_entries.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'entryId': ParamValue} }
    'inhabitants.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inhabitants.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inhabitants.show': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'inhabitantId': ParamValue} }
    'inhabitants.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'inhabitantId': ParamValue} }
    'inhabitants.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'inhabitantId': ParamValue} }
    'todo.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'recurring_tasks.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'recurring_tasks.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'taskId': ParamValue} }
    'recurring_tasks.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'taskId': ParamValue} }
    'planned_entries.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'planned_entries.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'plannedEntryId': ParamValue} }
    'planned_entries.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'plannedEntryId': ParamValue} }
    'charts.show': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'code': ParamValue} }
    'vivarium_members.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'vivarium_members.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'vivarium_members.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'memberId': ParamValue} }
    'vivarium_members.leave': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'devices.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'devices.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'devices.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'deviceId': ParamValue} }
    'devices.regenerate_token': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'deviceId': ParamValue} }
    'devices.disable': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'deviceId': ParamValue} }
    'devices.enable': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'deviceId': ParamValue} }
    'devices.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'deviceId': ParamValue} }
    'device_measures.destroy_period': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'deviceId': ParamValue} }
    'device_measures.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'measureId': ParamValue} }
    'admin.users.index': { paramsTuple?: []; params?: {} }
    'admin.users.toggle_admin': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.users.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.users.create_password_reset': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.invitations.index': { paramsTuple?: []; params?: {} }
    'admin.invitations.store': { paramsTuple?: []; params?: {} }
    'admin.invitations.renew': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.invitations.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
  GET: {
    'event_stream': { paramsTuple?: []; params?: {} }
    'health_checks.live': { paramsTuple?: []; params?: {} }
    'service_worker.show': { paramsTuple?: []; params?: {} }
    'offline.show': { paramsTuple?: []; params?: {} }
    'styleguide.show': { paramsTuple?: []; params?: {} }
    'oauth.protected_resource': { paramsTuple?: []; params?: {} }
    'oauth.protected_resource_root': { paramsTuple?: []; params?: {} }
    'oauth.authorization_server': { paramsTuple?: []; params?: {} }
    'mcp.get': { paramsTuple?: []; params?: {} }
    'setup.show': { paramsTuple?: []; params?: {} }
    'session.create': { paramsTuple?: []; params?: {} }
    'registration.create': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'password_reset.create': { paramsTuple?: []; params?: {} }
    'password_reset.edit': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'profile.edit': { paramsTuple?: []; params?: {} }
    'oauth_authorizations.show': { paramsTuple?: []; params?: {} }
    'vivariums.index': { paramsTuple?: []; params?: {} }
    'agenda.index': { paramsTuple?: []; params?: {} }
    'vivariums.archived': { paramsTuple?: []; params?: {} }
    'vivariums.create': { paramsTuple?: []; params?: {} }
    'vivariums.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'vivariums.edit': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'photos.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'photo_files.show': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'photoId': ParamValue} }
    'photo_files.thumbnail': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'photoId': ParamValue} }
    'tracked_measures.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'activity.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'activity.readings': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'activity.log': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'measures.edit_reading': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'measuredAt': ParamValue} }
    'inhabitants.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inhabitants.show': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'inhabitantId': ParamValue} }
    'todo.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'charts.show': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'code': ParamValue} }
    'vivarium_members.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'devices.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.users.index': { paramsTuple?: []; params?: {} }
    'admin.invitations.index': { paramsTuple?: []; params?: {} }
  }
  HEAD: {
    'event_stream': { paramsTuple?: []; params?: {} }
    'health_checks.live': { paramsTuple?: []; params?: {} }
    'service_worker.show': { paramsTuple?: []; params?: {} }
    'offline.show': { paramsTuple?: []; params?: {} }
    'styleguide.show': { paramsTuple?: []; params?: {} }
    'oauth.protected_resource': { paramsTuple?: []; params?: {} }
    'oauth.protected_resource_root': { paramsTuple?: []; params?: {} }
    'oauth.authorization_server': { paramsTuple?: []; params?: {} }
    'mcp.get': { paramsTuple?: []; params?: {} }
    'setup.show': { paramsTuple?: []; params?: {} }
    'session.create': { paramsTuple?: []; params?: {} }
    'registration.create': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'password_reset.create': { paramsTuple?: []; params?: {} }
    'password_reset.edit': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'profile.edit': { paramsTuple?: []; params?: {} }
    'oauth_authorizations.show': { paramsTuple?: []; params?: {} }
    'vivariums.index': { paramsTuple?: []; params?: {} }
    'agenda.index': { paramsTuple?: []; params?: {} }
    'vivariums.archived': { paramsTuple?: []; params?: {} }
    'vivariums.create': { paramsTuple?: []; params?: {} }
    'vivariums.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'vivariums.edit': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'photos.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'photo_files.show': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'photoId': ParamValue} }
    'photo_files.thumbnail': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'photoId': ParamValue} }
    'tracked_measures.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'activity.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'activity.readings': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'activity.log': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'measures.edit_reading': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'measuredAt': ParamValue} }
    'inhabitants.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inhabitants.show': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'inhabitantId': ParamValue} }
    'todo.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'charts.show': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'code': ParamValue} }
    'vivarium_members.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'devices.index': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.users.index': { paramsTuple?: []; params?: {} }
    'admin.invitations.index': { paramsTuple?: []; params?: {} }
  }
  POST: {
    'subscribe': { paramsTuple?: []; params?: {} }
    'unsubscribe': { paramsTuple?: []; params?: {} }
    'oauth_tokens.store': { paramsTuple?: []; params?: {} }
    'mcp.handle': { paramsTuple?: []; params?: {} }
    'device_api.store': { paramsTuple?: []; params?: {} }
    'setup.store': { paramsTuple?: []; params?: {} }
    'session.store': { paramsTuple?: []; params?: {} }
    'registration.store': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'password_reset.store': { paramsTuple?: []; params?: {} }
    'password_reset.update': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'session.destroy': { paramsTuple?: []; params?: {} }
    'oauth_authorizations.store': { paramsTuple?: []; params?: {} }
    'vivariums.store': { paramsTuple?: []; params?: {} }
    'vivariums.archive': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'vivariums.unarchive': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'photos.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'tracked_measures.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'measures.store_reading': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'log_entries.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inhabitants.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'recurring_tasks.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'planned_entries.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'vivarium_members.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'devices.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'devices.regenerate_token': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'deviceId': ParamValue} }
    'devices.disable': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'deviceId': ParamValue} }
    'devices.enable': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'deviceId': ParamValue} }
    'admin.users.create_password_reset': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.invitations.store': { paramsTuple?: []; params?: {} }
    'admin.invitations.renew': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
  DELETE: {
    'mcp.delete': { paramsTuple?: []; params?: {} }
    'connected_apps.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'photos.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'photoId': ParamValue} }
    'vivarium_covers.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'tracked_measures.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'trackedMeasureId': ParamValue} }
    'measures.destroy_reading': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'measuredAt': ParamValue} }
    'log_entries.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'entryId': ParamValue} }
    'inhabitants.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'inhabitantId': ParamValue} }
    'recurring_tasks.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'taskId': ParamValue} }
    'planned_entries.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'plannedEntryId': ParamValue} }
    'vivarium_members.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'memberId': ParamValue} }
    'vivarium_members.leave': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'devices.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'deviceId': ParamValue} }
    'device_measures.destroy_period': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'deviceId': ParamValue} }
    'device_measures.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'measureId': ParamValue} }
    'admin.users.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.invitations.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
  PUT: {
    'profile.update': { paramsTuple?: []; params?: {} }
    'profile.update_password': { paramsTuple?: []; params?: {} }
    'vivariums.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'photos.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'photoId': ParamValue} }
    'photo_galleries.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'photoId': ParamValue} }
    'photo_framings.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'photoId': ParamValue} }
    'vivarium_covers.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'tracked_measures.reorder': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'tracked_measures.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'trackedMeasureId': ParamValue} }
    'measures.update_reading': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'measuredAt': ParamValue} }
    'log_entries.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'entryId': ParamValue} }
    'inhabitants.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'inhabitantId': ParamValue} }
    'recurring_tasks.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'taskId': ParamValue} }
    'planned_entries.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'plannedEntryId': ParamValue} }
    'admin.users.toggle_admin': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
  PATCH: {
    'devices.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'deviceId': ParamValue} }
  }
}
declare module '@adonisjs/core/types/http' {
  export interface RoutesList extends ScannedRoutes {}
}
/* eslint-disable prettier/prettier */
import type { routes } from './index.ts'

export interface ApiDefinition {
  eventStream: typeof routes['event_stream']
  subscribe: typeof routes['subscribe']
  unsubscribe: typeof routes['unsubscribe']
  healthChecks: {
    live: typeof routes['health_checks.live']
  }
  serviceWorker: {
    show: typeof routes['service_worker.show']
  }
  offline: {
    show: typeof routes['offline.show']
  }
  styleguide: {
    show: typeof routes['styleguide.show']
  }
  oauth: {
    protectedResource: typeof routes['oauth.protected_resource']
    protectedResourceRoot: typeof routes['oauth.protected_resource_root']
    authorizationServer: typeof routes['oauth.authorization_server']
  }
  oauthTokens: {
    store: typeof routes['oauth_tokens.store']
  }
  mcp: {
    handle: typeof routes['mcp.handle']
    get: typeof routes['mcp.get']
    delete: typeof routes['mcp.delete']
  }
  deviceApi: {
    store: typeof routes['device_api.store']
  }
  setup: {
    show: typeof routes['setup.show']
    store: typeof routes['setup.store']
  }
  session: {
    create: typeof routes['session.create']
    store: typeof routes['session.store']
    destroy: typeof routes['session.destroy']
  }
  registration: {
    create: typeof routes['registration.create']
    store: typeof routes['registration.store']
  }
  passwordReset: {
    create: typeof routes['password_reset.create']
    store: typeof routes['password_reset.store']
    edit: typeof routes['password_reset.edit']
    update: typeof routes['password_reset.update']
  }
  profile: {
    edit: typeof routes['profile.edit']
    update: typeof routes['profile.update']
    updatePassword: typeof routes['profile.update_password']
  }
  connectedApps: {
    destroy: typeof routes['connected_apps.destroy']
  }
  oauthAuthorizations: {
    show: typeof routes['oauth_authorizations.show']
    store: typeof routes['oauth_authorizations.store']
  }
  vivariums: {
    index: typeof routes['vivariums.index']
    archived: typeof routes['vivariums.archived']
    create: typeof routes['vivariums.create']
    store: typeof routes['vivariums.store']
    show: typeof routes['vivariums.show']
    edit: typeof routes['vivariums.edit']
    update: typeof routes['vivariums.update']
    archive: typeof routes['vivariums.archive']
    unarchive: typeof routes['vivariums.unarchive']
  }
  agenda: {
    index: typeof routes['agenda.index']
  }
  photos: {
    index: typeof routes['photos.index']
    store: typeof routes['photos.store']
    update: typeof routes['photos.update']
    destroy: typeof routes['photos.destroy']
  }
  photoGalleries: {
    update: typeof routes['photo_galleries.update']
  }
  photoFramings: {
    update: typeof routes['photo_framings.update']
  }
  photoFiles: {
    show: typeof routes['photo_files.show']
    thumbnail: typeof routes['photo_files.thumbnail']
  }
  vivariumCovers: {
    update: typeof routes['vivarium_covers.update']
    destroy: typeof routes['vivarium_covers.destroy']
  }
  trackedMeasures: {
    index: typeof routes['tracked_measures.index']
    store: typeof routes['tracked_measures.store']
    reorder: typeof routes['tracked_measures.reorder']
    update: typeof routes['tracked_measures.update']
    destroy: typeof routes['tracked_measures.destroy']
  }
  activity: {
    index: typeof routes['activity.index']
    readings: typeof routes['activity.readings']
    log: typeof routes['activity.log']
  }
  measures: {
    storeReading: typeof routes['measures.store_reading']
    editReading: typeof routes['measures.edit_reading']
    updateReading: typeof routes['measures.update_reading']
    destroyReading: typeof routes['measures.destroy_reading']
  }
  logEntries: {
    store: typeof routes['log_entries.store']
    update: typeof routes['log_entries.update']
    destroy: typeof routes['log_entries.destroy']
  }
  inhabitants: {
    index: typeof routes['inhabitants.index']
    store: typeof routes['inhabitants.store']
    show: typeof routes['inhabitants.show']
    update: typeof routes['inhabitants.update']
    destroy: typeof routes['inhabitants.destroy']
  }
  todo: {
    index: typeof routes['todo.index']
  }
  recurringTasks: {
    store: typeof routes['recurring_tasks.store']
    update: typeof routes['recurring_tasks.update']
    destroy: typeof routes['recurring_tasks.destroy']
  }
  plannedEntries: {
    store: typeof routes['planned_entries.store']
    update: typeof routes['planned_entries.update']
    destroy: typeof routes['planned_entries.destroy']
  }
  charts: {
    show: typeof routes['charts.show']
  }
  vivariumMembers: {
    index: typeof routes['vivarium_members.index']
    store: typeof routes['vivarium_members.store']
    destroy: typeof routes['vivarium_members.destroy']
    leave: typeof routes['vivarium_members.leave']
  }
  devices: {
    index: typeof routes['devices.index']
    store: typeof routes['devices.store']
    update: typeof routes['devices.update']
    regenerateToken: typeof routes['devices.regenerate_token']
    disable: typeof routes['devices.disable']
    enable: typeof routes['devices.enable']
    destroy: typeof routes['devices.destroy']
  }
  deviceMeasures: {
    destroyPeriod: typeof routes['device_measures.destroy_period']
    destroy: typeof routes['device_measures.destroy']
  }
  admin: {
    users: {
      index: typeof routes['admin.users.index']
      toggleAdmin: typeof routes['admin.users.toggle_admin']
      destroy: typeof routes['admin.users.destroy']
      createPasswordReset: typeof routes['admin.users.create_password_reset']
    }
    invitations: {
      index: typeof routes['admin.invitations.index']
      store: typeof routes['admin.invitations.store']
      renew: typeof routes['admin.invitations.renew']
      destroy: typeof routes['admin.invitations.destroy']
    }
  }
}

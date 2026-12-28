/* eslint-disable prettier/prettier */
/// <reference path="../manifest.d.ts" />

import type { ExtractBody, ExtractErrorResponse, ExtractQuery, ExtractQueryForGet, ExtractRawResponse, ExtractResponse, Method, PathWithRegistry, PatternsByMethod, RouteWithRegistry } from '@tuyau/core/types'
import type { InferInput, SimpleError } from '@vinejs/vine/types'
import type { routes } from './index.ts'

export type ParamValue = string | number | bigint | boolean

export interface Registry {
  'event_stream': {
    methods: ["GET","HEAD"]
    pattern: '/__transmit/events'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: unknown
      errorResponse: unknown
      rawResponse: ExtractRawResponse<unknown>
    }
  }
  'subscribe': {
    methods: ["POST"]
    pattern: '/__transmit/subscribe'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: unknown
      errorResponse: unknown
      rawResponse: ExtractRawResponse<unknown>
    }
  }
  'unsubscribe': {
    methods: ["POST"]
    pattern: '/__transmit/unsubscribe'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: unknown
      errorResponse: unknown
      rawResponse: ExtractRawResponse<unknown>
    }
  }
  'health_checks.live': {
    methods: ["GET","HEAD"]
    pattern: '/health/live'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/health_checks_controller').default['live']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/health_checks_controller').default['live']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/health_checks_controller').default['live']>>>
    }
  }
  'service_worker.show': {
    methods: ["GET","HEAD"]
    pattern: '/sw.js'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/service_worker_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/service_worker_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/service_worker_controller').default['show']>>>
    }
  }
  'offline.show': {
    methods: ["GET","HEAD"]
    pattern: '/offline'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/offline_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/offline_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/offline_controller').default['show']>>>
    }
  }
  'styleguide.show': {
    methods: ["GET","HEAD"]
    pattern: '/dev/styleguide'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/styleguide_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/styleguide_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/styleguide_controller').default['show']>>>
    }
  }
  'oauth.protected_resource': {
    methods: ["GET","HEAD"]
    pattern: '/.well-known/oauth-protected-resource/mcp'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/oauth/oauth_metadata_controller').default['protectedResource']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/oauth/oauth_metadata_controller').default['protectedResource']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/oauth/oauth_metadata_controller').default['protectedResource']>>>
    }
  }
  'oauth.protected_resource_root': {
    methods: ["GET","HEAD"]
    pattern: '/.well-known/oauth-protected-resource'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/oauth/oauth_metadata_controller').default['protectedResource']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/oauth/oauth_metadata_controller').default['protectedResource']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/oauth/oauth_metadata_controller').default['protectedResource']>>>
    }
  }
  'oauth.authorization_server': {
    methods: ["GET","HEAD"]
    pattern: '/.well-known/oauth-authorization-server'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/oauth/oauth_metadata_controller').default['authorizationServer']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/oauth/oauth_metadata_controller').default['authorizationServer']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/oauth/oauth_metadata_controller').default['authorizationServer']>>>
    }
  }
  'oauth_tokens.store': {
    methods: ["POST"]
    pattern: '/oauth/token'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/oauth/oauth_tokens_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/oauth/oauth_tokens_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/oauth/oauth_tokens_controller').default['store']>>>
    }
  }
  'mcp.handle': {
    methods: ["POST"]
    pattern: '/mcp'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/mcp_controller').default['handle']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/mcp_controller').default['handle']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/mcp_controller').default['handle']>>>
    }
  }
  'mcp.get': {
    methods: ["GET","HEAD"]
    pattern: '/mcp'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/mcp_controller').default['methodNotAllowed']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/mcp_controller').default['methodNotAllowed']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/mcp_controller').default['methodNotAllowed']>>>
    }
  }
  'mcp.delete': {
    methods: ["DELETE"]
    pattern: '/mcp'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/mcp_controller').default['methodNotAllowed']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/mcp_controller').default['methodNotAllowed']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/mcp_controller').default['methodNotAllowed']>>>
    }
  }
  'device_api.store': {
    methods: ["POST"]
    pattern: '/api/device/measures'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/device').deviceSendValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/device').deviceSendValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/device_apis_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/device_apis_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/device_apis_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'setup.show': {
    methods: ["GET","HEAD"]
    pattern: '/setup'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/setup_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/setup_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/setup_controller').default['show']>>>
    }
  }
  'setup.store': {
    methods: ["POST"]
    pattern: '/setup'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/setup').setupValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/setup').setupValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/setup_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/setup_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/setup_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'session.create': {
    methods: ["GET","HEAD"]
    pattern: '/login'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/auth/session_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/auth/session_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/auth/session_controller').default['create']>>>
    }
  }
  'session.store': {
    methods: ["POST"]
    pattern: '/login'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/auth').loginValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/auth').loginValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/auth/session_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/auth/session_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/auth/session_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'registration.create': {
    methods: ["GET","HEAD"]
    pattern: '/invitations/:token'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/auth/registration_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/auth/registration_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/auth/registration_controller').default['create']>>>
    }
  }
  'registration.store': {
    methods: ["POST"]
    pattern: '/invitations/:token'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/auth').registrationValidator)>>
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/auth').registrationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/auth/registration_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/auth/registration_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/auth/registration_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'password_reset.create': {
    methods: ["GET","HEAD"]
    pattern: '/forgot-password'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/auth/password_reset_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/auth/password_reset_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/auth/password_reset_controller').default['create']>>>
    }
  }
  'password_reset.store': {
    methods: ["POST"]
    pattern: '/forgot-password'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/auth').forgotPasswordValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/auth').forgotPasswordValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/auth/password_reset_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/auth/password_reset_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/auth/password_reset_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'password_reset.edit': {
    methods: ["GET","HEAD"]
    pattern: '/reset-password/:token'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/auth/password_reset_controller').default['edit']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/auth/password_reset_controller').default['edit']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/auth/password_reset_controller').default['edit']>>>
    }
  }
  'password_reset.update': {
    methods: ["POST"]
    pattern: '/reset-password/:token'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/auth').resetPasswordValidator)>>
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/auth').resetPasswordValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/auth/password_reset_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/auth/password_reset_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/auth/password_reset_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'session.destroy': {
    methods: ["POST"]
    pattern: '/logout'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/auth/session_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/auth/session_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/auth/session_controller').default['destroy']>>>
    }
  }
  'profile.edit': {
    methods: ["GET","HEAD"]
    pattern: '/profile'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/profile_controller').default['edit']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/profile_controller').default['edit']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/profile_controller').default['edit']>>>
    }
  }
  'profile.update': {
    methods: ["PUT"]
    pattern: '/profile'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/profile').updateProfileValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/profile').updateProfileValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/profile_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/profile_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/profile_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'profile.update_password': {
    methods: ["PUT"]
    pattern: '/profile/password'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/profile').updatePasswordValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/profile').updatePasswordValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/profile_controller').default['updatePassword']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/profile_controller').default['updatePassword']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/profile_controller').default['updatePassword']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'connected_apps.destroy': {
    methods: ["DELETE"]
    pattern: '/profile/connected-apps/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/connected_apps_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/connected_apps_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/connected_apps_controller').default['destroy']>>>
    }
  }
  'oauth_authorizations.show': {
    methods: ["GET","HEAD"]
    pattern: '/oauth/authorize'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/oauth/oauth_authorizations_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/oauth/oauth_authorizations_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/oauth/oauth_authorizations_controller').default['show']>>>
    }
  }
  'oauth_authorizations.store': {
    methods: ["POST"]
    pattern: '/oauth/authorize'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/oauth').consentValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/oauth').consentValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/oauth/oauth_authorizations_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/oauth/oauth_authorizations_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/oauth/oauth_authorizations_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'vivariums.index': {
    methods: ["GET","HEAD"]
    pattern: '/'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['index']>>>
    }
  }
  'agenda.index': {
    methods: ["GET","HEAD"]
    pattern: '/agenda'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/agenda_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/agenda_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/agenda_controller').default['index']>>>
    }
  }
  'vivariums.archived': {
    methods: ["GET","HEAD"]
    pattern: '/vivariums/archived'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['archived']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['archived']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['archived']>>>
    }
  }
  'vivariums.create': {
    methods: ["GET","HEAD"]
    pattern: '/vivariums/create'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['create']>>>
    }
  }
  'vivariums.store': {
    methods: ["POST"]
    pattern: '/vivariums'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/vivarium').createVivariumValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/vivarium').createVivariumValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'vivariums.show': {
    methods: ["GET","HEAD"]
    pattern: '/vivariums/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['show']>>>
    }
  }
  'vivariums.edit': {
    methods: ["GET","HEAD"]
    pattern: '/vivariums/:id/edit'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['edit']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['edit']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['edit']>>>
    }
  }
  'vivariums.update': {
    methods: ["PUT"]
    pattern: '/vivariums/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/vivarium').updateVivariumValidator)>|InferInput<(typeof import('luxon').DateTime)['DATE_MED']>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/vivarium').updateVivariumValidator)>|InferInput<(typeof import('luxon').DateTime)['DATE_MED']>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'vivariums.archive': {
    methods: ["POST"]
    pattern: '/vivariums/:id/archive'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['archive']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['archive']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['archive']>>>
    }
  }
  'vivariums.unarchive': {
    methods: ["POST"]
    pattern: '/vivariums/:id/unarchive'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['unarchive']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['unarchive']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/vivariums_controller').default['unarchive']>>>
    }
  }
  'photos.index': {
    methods: ["GET","HEAD"]
    pattern: '/vivariums/:id/photos'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/photos_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/photos_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/photos_controller').default['index']>>>
    }
  }
  'photos.store': {
    methods: ["POST"]
    pattern: '/vivariums/:id/photos'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/photo').createPhotoValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/photo').createPhotoValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/photos_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/photos_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/photos_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'photos.update': {
    methods: ["PUT"]
    pattern: '/vivariums/:id/photos/:photoId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/photo').updatePhotoValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; photoId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/photo').updatePhotoValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/photos_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/photos_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/photos_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'photos.destroy': {
    methods: ["DELETE"]
    pattern: '/vivariums/:id/photos/:photoId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; photoId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/photos_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/photos_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/photos_controller').default['destroy']>>>
    }
  }
  'photo_galleries.update': {
    methods: ["PUT"]
    pattern: '/vivariums/:id/photos/:photoId/gallery'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/photo').updatePhotoGalleryValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; photoId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/photo').updatePhotoGalleryValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/photo_galleries_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/photo_galleries_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/photo_galleries_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'photo_framings.update': {
    methods: ["PUT"]
    pattern: '/vivariums/:id/photos/:photoId/framing'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/photo').updatePhotoFramingValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; photoId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/photo').updatePhotoFramingValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/photo_framings_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/photo_framings_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/photo_framings_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'photo_files.show': {
    methods: ["GET","HEAD"]
    pattern: '/vivariums/:id/photos/:photoId/image'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; photoId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/photo_files_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/photo_files_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/photo_files_controller').default['show']>>>
    }
  }
  'photo_files.thumbnail': {
    methods: ["GET","HEAD"]
    pattern: '/vivariums/:id/photos/:photoId/thumbnail'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; photoId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/photo_files_controller').default['thumbnail']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/photo_files_controller').default['thumbnail']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/photo_files_controller').default['thumbnail']>>>
    }
  }
  'vivarium_covers.update': {
    methods: ["PUT"]
    pattern: '/vivariums/:id/cover'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/photo').updateVivariumCoverValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/photo').updateVivariumCoverValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/vivarium_covers_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/vivarium_covers_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/vivarium_covers_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'vivarium_covers.destroy': {
    methods: ["DELETE"]
    pattern: '/vivariums/:id/cover'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/vivarium_covers_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/vivarium_covers_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/vivarium_covers_controller').default['destroy']>>>
    }
  }
  'tracked_measures.index': {
    methods: ["GET","HEAD"]
    pattern: '/vivariums/:id/tracked-measures'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tracked_measures_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tracked_measures_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/tracked_measures_controller').default['index']>>>
    }
  }
  'tracked_measures.store': {
    methods: ["POST"]
    pattern: '/vivariums/:id/tracked-measures'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/tracked_measure').addTrackedMeasureValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/tracked_measure').addTrackedMeasureValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tracked_measures_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tracked_measures_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/tracked_measures_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'tracked_measures.reorder': {
    methods: ["PUT"]
    pattern: '/vivariums/:id/tracked-measures/order'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/tracked_measure').reorderTrackedMeasuresValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/tracked_measure').reorderTrackedMeasuresValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tracked_measures_controller').default['reorder']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tracked_measures_controller').default['reorder']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/tracked_measures_controller').default['reorder']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'tracked_measures.update': {
    methods: ["PUT"]
    pattern: '/vivariums/:id/tracked-measures/:trackedMeasureId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/tracked_measure').rangesAndScheduleValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; trackedMeasureId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/tracked_measure').rangesAndScheduleValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tracked_measures_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tracked_measures_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/tracked_measures_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'tracked_measures.destroy': {
    methods: ["DELETE"]
    pattern: '/vivariums/:id/tracked-measures/:trackedMeasureId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; trackedMeasureId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tracked_measures_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tracked_measures_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/tracked_measures_controller').default['destroy']>>>
    }
  }
  'activity.index': {
    methods: ["GET","HEAD"]
    pattern: '/vivariums/:id/activity'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/activity_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/activity_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/activity_controller').default['index']>>>
    }
  }
  'activity.readings': {
    methods: ["GET","HEAD"]
    pattern: '/vivariums/:id/measures'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/activity_controller').default['readings']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/activity_controller').default['readings']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/activity_controller').default['readings']>>>
    }
  }
  'activity.log': {
    methods: ["GET","HEAD"]
    pattern: '/vivariums/:id/log'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/activity_controller').default['log']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/activity_controller').default['log']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/activity_controller').default['log']>>>
    }
  }
  'measures.store_reading': {
    methods: ["POST"]
    pattern: '/vivariums/:id/readings'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/reading').readingValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/reading').readingValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/measures_controller').default['storeReading']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/measures_controller').default['storeReading']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/measures_controller').default['storeReading']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'measures.edit_reading': {
    methods: ["GET","HEAD"]
    pattern: '/vivariums/:id/readings/:measuredAt/edit'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; measuredAt: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/measures_controller').default['editReading']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/measures_controller').default['editReading']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/measures_controller').default['editReading']>>>
    }
  }
  'measures.update_reading': {
    methods: ["PUT"]
    pattern: '/vivariums/:id/readings/:measuredAt'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/reading').readingValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; measuredAt: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/reading').readingValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/measures_controller').default['updateReading']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/measures_controller').default['updateReading']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/measures_controller').default['updateReading']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'measures.destroy_reading': {
    methods: ["DELETE"]
    pattern: '/vivariums/:id/readings/:measuredAt'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; measuredAt: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/measures_controller').default['destroyReading']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/measures_controller').default['destroyReading']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/measures_controller').default['destroyReading']>>>
    }
  }
  'log_entries.store': {
    methods: ["POST"]
    pattern: '/vivariums/:id/log'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/log_entry').logEntryValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/log_entry').logEntryValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/log_entries_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/log_entries_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/log_entries_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'log_entries.update': {
    methods: ["PUT"]
    pattern: '/vivariums/:id/log/:entryId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/log_entry').logEntryValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; entryId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/log_entry').logEntryValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/log_entries_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/log_entries_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/log_entries_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'log_entries.destroy': {
    methods: ["DELETE"]
    pattern: '/vivariums/:id/log/:entryId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; entryId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/log_entries_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/log_entries_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/log_entries_controller').default['destroy']>>>
    }
  }
  'inhabitants.index': {
    methods: ["GET","HEAD"]
    pattern: '/vivariums/:id/population'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/inhabitants_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/inhabitants_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/inhabitants_controller').default['index']>>>
    }
  }
  'inhabitants.store': {
    methods: ["POST"]
    pattern: '/vivariums/:id/population'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/inhabitant').planInhabitantValidator)>|InferInput<(typeof import('#validators/inhabitant').createInhabitantValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/inhabitant').planInhabitantValidator)>|InferInput<(typeof import('#validators/inhabitant').createInhabitantValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/inhabitants_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/inhabitants_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/inhabitants_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'inhabitants.show': {
    methods: ["GET","HEAD"]
    pattern: '/vivariums/:id/population/:inhabitantId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; inhabitantId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/inhabitants_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/inhabitants_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/inhabitants_controller').default['show']>>>
    }
  }
  'inhabitants.update': {
    methods: ["PUT"]
    pattern: '/vivariums/:id/population/:inhabitantId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/inhabitant').updateInhabitantValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; inhabitantId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/inhabitant').updateInhabitantValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/inhabitants_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/inhabitants_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/inhabitants_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'inhabitants.destroy': {
    methods: ["DELETE"]
    pattern: '/vivariums/:id/population/:inhabitantId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; inhabitantId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/inhabitants_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/inhabitants_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/inhabitants_controller').default['destroy']>>>
    }
  }
  'todo.index': {
    methods: ["GET","HEAD"]
    pattern: '/vivariums/:id/todo'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/todo_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/todo_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/todo_controller').default['index']>>>
    }
  }
  'recurring_tasks.store': {
    methods: ["POST"]
    pattern: '/vivariums/:id/recurring-tasks'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/recurring_task').recurringTaskValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/recurring_task').recurringTaskValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/recurring_tasks_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/recurring_tasks_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/recurring_tasks_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'recurring_tasks.update': {
    methods: ["PUT"]
    pattern: '/vivariums/:id/recurring-tasks/:taskId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/recurring_task').recurringTaskValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; taskId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/recurring_task').recurringTaskValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/recurring_tasks_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/recurring_tasks_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/recurring_tasks_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'recurring_tasks.destroy': {
    methods: ["DELETE"]
    pattern: '/vivariums/:id/recurring-tasks/:taskId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; taskId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/recurring_tasks_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/recurring_tasks_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/recurring_tasks_controller').default['destroy']>>>
    }
  }
  'planned_entries.store': {
    methods: ["POST"]
    pattern: '/vivariums/:id/planned-entries'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/planned_entry').plannedEntryValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/planned_entry').plannedEntryValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/planned_entries_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/planned_entries_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/planned_entries_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'planned_entries.update': {
    methods: ["PUT"]
    pattern: '/vivariums/:id/planned-entries/:plannedEntryId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/planned_entry').plannedEntryValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; plannedEntryId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/planned_entry').plannedEntryValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/planned_entries_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/planned_entries_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/planned_entries_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'planned_entries.destroy': {
    methods: ["DELETE"]
    pattern: '/vivariums/:id/planned-entries/:plannedEntryId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; plannedEntryId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/planned_entries_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/planned_entries_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/planned_entries_controller').default['destroy']>>>
    }
  }
  'charts.show': {
    methods: ["GET","HEAD"]
    pattern: '/vivariums/:id/charts/:code'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; code: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/charts_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/charts_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/charts_controller').default['show']>>>
    }
  }
  'vivarium_members.index': {
    methods: ["GET","HEAD"]
    pattern: '/vivariums/:id/members'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/vivarium_members_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/vivarium_members_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/vivarium_members_controller').default['index']>>>
    }
  }
  'vivarium_members.store': {
    methods: ["POST"]
    pattern: '/vivariums/:id/members'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/vivarium_member').addMemberValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/vivarium_member').addMemberValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/vivarium_members_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/vivarium_members_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/vivarium_members_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'vivarium_members.destroy': {
    methods: ["DELETE"]
    pattern: '/vivariums/:id/members/:memberId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; memberId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/vivarium_members_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/vivarium_members_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/vivarium_members_controller').default['destroy']>>>
    }
  }
  'vivarium_members.leave': {
    methods: ["DELETE"]
    pattern: '/vivariums/:id/membership'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/vivarium_members_controller').default['leave']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/vivarium_members_controller').default['leave']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/vivarium_members_controller').default['leave']>>>
    }
  }
  'devices.index': {
    methods: ["GET","HEAD"]
    pattern: '/vivariums/:id/devices'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/devices_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/devices_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/devices_controller').default['index']>>>
    }
  }
  'devices.store': {
    methods: ["POST"]
    pattern: '/vivariums/:id/devices'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/device').deviceNameValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/device').deviceNameValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/devices_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/devices_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/devices_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'devices.update': {
    methods: ["PATCH"]
    pattern: '/vivariums/:id/devices/:deviceId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/device').deviceNameValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; deviceId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/device').deviceNameValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/devices_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/devices_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/devices_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'devices.regenerate_token': {
    methods: ["POST"]
    pattern: '/vivariums/:id/devices/:deviceId/token'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; deviceId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/devices_controller').default['regenerateToken']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/devices_controller').default['regenerateToken']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/devices_controller').default['regenerateToken']>>>
    }
  }
  'devices.disable': {
    methods: ["POST"]
    pattern: '/vivariums/:id/devices/:deviceId/disable'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; deviceId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/devices_controller').default['disable']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/devices_controller').default['disable']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/devices_controller').default['disable']>>>
    }
  }
  'devices.enable': {
    methods: ["POST"]
    pattern: '/vivariums/:id/devices/:deviceId/enable'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; deviceId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/devices_controller').default['enable']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/devices_controller').default['enable']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/devices_controller').default['enable']>>>
    }
  }
  'devices.destroy': {
    methods: ["DELETE"]
    pattern: '/vivariums/:id/devices/:deviceId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; deviceId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/devices_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/devices_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/devices_controller').default['destroy']>>>
    }
  }
  'device_measures.destroy_period': {
    methods: ["DELETE"]
    pattern: '/vivariums/:id/devices/:deviceId/measures'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/device').devicePeriodValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; deviceId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/device').devicePeriodValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/device_measures_controller').default['destroyPeriod']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/device_measures_controller').default['destroyPeriod']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/device_measures_controller').default['destroyPeriod']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'device_measures.destroy': {
    methods: ["DELETE"]
    pattern: '/vivariums/:id/device-measures/:measureId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; measureId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/device_measures_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/device_measures_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/device_measures_controller').default['destroy']>>>
    }
  }
  'admin.users.index': {
    methods: ["GET","HEAD"]
    pattern: '/admin/users'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/users_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/users_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/users_controller').default['index']>>>
    }
  }
  'admin.users.toggle_admin': {
    methods: ["PUT"]
    pattern: '/admin/users/:id/admin'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin').updateAdminValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin').updateAdminValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/users_controller').default['toggleAdmin']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/users_controller').default['toggleAdmin']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/users_controller').default['toggleAdmin']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.users.destroy': {
    methods: ["DELETE"]
    pattern: '/admin/users/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin').deleteUserValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin').deleteUserValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/users_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/users_controller').default['destroy']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/users_controller').default['destroy']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.users.create_password_reset': {
    methods: ["POST"]
    pattern: '/admin/users/:id/password-reset'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/users_controller').default['createPasswordReset']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/users_controller').default['createPasswordReset']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/users_controller').default['createPasswordReset']>>>
    }
  }
  'admin.invitations.index': {
    methods: ["GET","HEAD"]
    pattern: '/admin/invitations'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/invitations_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/invitations_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/invitations_controller').default['index']>>>
    }
  }
  'admin.invitations.store': {
    methods: ["POST"]
    pattern: '/admin/invitations'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin').createInvitationValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/admin').createInvitationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/invitations_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/invitations_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/invitations_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.invitations.renew': {
    methods: ["POST"]
    pattern: '/admin/invitations/:id/renew'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/invitations_controller').default['renew']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/invitations_controller').default['renew']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/invitations_controller').default['renew']>>>
    }
  }
  'admin.invitations.destroy': {
    methods: ["DELETE"]
    pattern: '/admin/invitations/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin/invitations_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin/invitations_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin/invitations_controller').default['destroy']>>>
    }
  }
}

export namespace Route {
  export type Request<Name extends keyof typeof routes> = RouteWithRegistry.Request<typeof routes, Name>
  export type Response<Name extends keyof typeof routes> = RouteWithRegistry.Response<typeof routes, Name>
  export type Params<Name extends keyof typeof routes> = RouteWithRegistry.Params<typeof routes, Name>
  export type Body<Name extends keyof typeof routes> = RouteWithRegistry.Body<typeof routes, Name>
  export type Query<Name extends keyof typeof routes> = RouteWithRegistry.Query<typeof routes, Name>
  export type Error<Name extends keyof typeof routes> = RouteWithRegistry.Error<typeof routes, Name>
}

export namespace Path {
  export type Request<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Request<typeof routes, M, P>
  export type Response<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Response<typeof routes, M, P>
  export type Params<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Params<typeof routes, M, P>
  export type Body<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Body<typeof routes, M, P>
  export type Query<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Query<typeof routes, M, P>
  export type Error<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Error<typeof routes, M, P>
}

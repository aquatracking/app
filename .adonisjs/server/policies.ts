export const policies = {
  ConnectedAppPolicy: () => import('#policies/connected_app_policy'),
  InvitationPolicy: () => import('#policies/invitation_policy'),
  UserPolicy: () => import('#policies/user_policy'),
  VivariumPolicy: () => import('#policies/vivarium_policy'),
}


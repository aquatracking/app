import { inject } from '@adonisjs/core'
import Vivarium from '#models/vivarium'
import type { HttpContext } from '@adonisjs/core/http'
import VivariumPolicy from '#policies/vivarium_policy'
import { WindowProps } from '#helpers/window_props'
import VivariumMember from '#models/vivarium_member'
import { addMemberValidator } from '#validators/vivarium_member'
import VivariumTransformer from '#transformers/vivarium_transformer'
import { VivariumMemberService } from '#services/vivarium_member_service'
import VivariumMemberTransformer from '#transformers/vivarium_member_transformer'

/**
 * Sharing of a vivarium (docs/features/11-sharing.md): its owner adds and
 * removes members, a member leaves it.
 */
@inject()
export default class VivariumMembersController {
  constructor(
    protected vivariumMemberService: VivariumMemberService,
    protected windowProps: WindowProps
  ) {}

  /**
   * The members page, seen by the owner and the members. Only the owner
   * gets the emails of the members.
   */
  async index({ params, auth, bouncer, inertia, i18n }: HttpContext) {
    const vivarium = await Vivarium.query()
      .where('id', params.id)
      .withScopes((scopes) => scopes.withSharing())
      .preload('cover')
      .firstOrFail()
    await bouncer.with(VivariumPolicy).authorize('view', vivarium)
    const members = await this.vivariumMemberService.list(vivarium)

    return inertia.render('vivarium_members/index', {
      vivarium: VivariumTransformer.transform(vivarium, auth.getUserOrFail()).useVariant(
        'forDashboard'
      ),
      ownerName: vivarium.owner.displayName,
      members: (await bouncer.with(VivariumPolicy).allows('removeMember', vivarium))
        ? VivariumMemberTransformer.transform(members).useVariant('forOwner')
        : VivariumMemberTransformer.transform(members),
      ...this.windowProps.props({ auth, inertia, i18n }, vivarium),
    })
  }

  async store({ params, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('addMember', vivarium)
    const { email } = await request.validateUsing(addMemberValidator, {
      meta: { vivariumId: vivarium.id, ownerId: vivarium.userId },
    })

    await this.vivariumMemberService.add(vivarium, email)

    session.notify('success', i18n.t('vivarium_members.added', { email }))
    return response.redirect().toRoute('vivarium_members.index', { id: vivarium.id })
  }

  /**
   * The owner removes a member. An id that is not a member of this
   * vivarium is not found.
   */
  async destroy({ params, bouncer, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('removeMember', vivarium)
    const member = await VivariumMember.query()
      .where('vivarium_id', vivarium.id)
      .where('id', params.memberId)
      .preload('user')
      .firstOrFail()

    await this.vivariumMemberService.remove(member)

    session.notify('success', i18n.t('vivarium_members.removed', { name: member.user.displayName }))
    return response.redirect().toRoute('vivarium_members.index', { id: vivarium.id })
  }

  /**
   * A member leaves the vivarium and goes back to the home page.
   */
  async leave({ params, auth, bouncer, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('leave', vivarium)

    await this.vivariumMemberService.leave(vivarium, auth.getUserOrFail())

    session.notify('success', i18n.t('vivarium_members.left', { name: vivarium.name }))
    return response.redirect().toRoute('vivariums.index')
  }
}

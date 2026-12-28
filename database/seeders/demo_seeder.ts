import sharp from 'sharp'
import env from '#start/env'
import type { LogCategory } from '#catalog/log_categories'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtemp, rm } from 'node:fs/promises'
import { DateTime } from 'luxon'
import User from '#models/user'
import Measure from '#models/measure'
import LogEntry from '#models/log_entry'
import MeasureType from '#models/measure_type'
import ReadingNote from '#models/reading_note'
import TrackedMeasure from '#models/tracked_measure'
import Inhabitant from '#models/inhabitant'
import PlannedEntry from '#models/planned_entry'
import type Vivarium from '#models/vivarium'
import RecurringTask from '#models/recurring_task'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import { BaseSeeder } from '@adonisjs/lucid/seeders'
import { DeviceService } from '#services/device_service'
import { PhotoService } from '#services/photo_service'
import { VivariumService } from '#services/vivarium_service'
import { VivariumMemberService } from '#services/vivarium_member_service'

const ZONE = 'Europe/Paris'
export const DEMO_EMAIL = env.get('DEMO_EMAIL', 'demo@aquatracking.test').toLowerCase()
export const DEMO_PASSWORD = env.get('DEMO_PASSWORD')?.release() ?? 'demo-password'
export const DEMO_MEMBER_EMAIL = 'member@aquatracking.test'

/**
 * Width and height of the photos, in pixels.
 */
const PHOTO_SHAPES = {
  landscape: [1200, 900],
  portrait: [900, 1200],
  square: [900, 900],
  panorama: [1600, 700],
} as const

/**
 * Demo data of the development databases: an administrator, a second user
 * and vivariums of each kind and of several shapes (twice as long as high,
 * a cube, higher than long, without dimensions), with three months of
 * history up to today. Only fills a database without any user; start again
 * from an empty one with "node ace migration:fresh --seed".
 */
export default class extends BaseSeeder {
  static environment = ['development']

  private now = DateTime.now().setZone(ZONE)
  private today = this.now.startOf('day')
  private types = new Map<string, string>()
  private measures: Partial<Measure>[] = []
  private notes: Partial<ReadingNote>[] = []
  private entries: Partial<LogEntry>[] = []
  private randomState = 42

  async run() {
    if (await User.query().select('id').first()) {
      return
    }

    /**
     * Filled in part, the database would have users and be left as it is
     * by the next run. It had none: all of them, and their vivariums, are
     * those of this run. The error thrown is the first one, even when the
     * database cannot be emptied either.
     */
    try {
      await this.fill()
    } catch (error) {
      await this.empty().catch(() => {})
      throw error
    }
  }

  /**
   * Deletes the files of the photos too, which no row would lead to. The
   * vivariums go first: deleting them with several users at once would
   * update photos whose vivarium is already gone.
   */
  private async empty() {
    const vivariums = await db.from('vivariums').select('id')
    await db.from('vivariums').delete()
    await User.query().delete()
    const photos = await app.container.make(PhotoService)
    await photos.deleteFilesOf(vivariums.map(({ id }) => id))
  }

  private async fill() {
    const types = await MeasureType.all()
    this.types = new Map(types.map((type) => [type.code, type.id]))

    const owner = await this.user(DEMO_EMAIL, 'Camille', { isAdmin: true })
    const member = await this.user(DEMO_MEMBER_EMAIL, 'Sacha', { invitedById: owner.id })

    const planted = await this.plantedAquarium(owner)
    const reef = await this.reef(owner)
    await this.terrarium(owner)
    const shared = await this.paludarium(member)
    const archived = await this.archivedAquarium(owner)

    await Measure.createMany(this.measures)
    await ReadingNote.createMany(this.notes)
    await LogEntry.createMany(this.entries)
    await this.photos({ planted, reef, shared, archived }, owner, member)
    await archived.merge({ archivedAt: this.daysAgo(140).toUTC() }).save()

    const members = await app.container.make(VivariumMemberService)
    await members.add(planted, member.email)
    await members.add(shared, owner.email)
  }

  /**
   * Four months of photos of the planted aquarium, by both users, with a
   * framed cover and a hidden photo; the reef has photos but no cover, and
   * the terrarium has none. Three entries of the log of the planted aquarium
   * have photos: one, more than the four a line shows, and one in the
   * gallery.
   */
  private async photos(
    {
      planted,
      reef,
      shared,
      archived,
    }: Record<'planted' | 'reef' | 'shared' | 'archived', Vivarium>,
    owner: User,
    member: User
  ) {
    const service = await app.container.make(PhotoService)
    const directory = await mkdtemp(join(tmpdir(), 'aquatracking-demo-'))
    const add = async (
      vivarium: Vivarium,
      author: User,
      daysAgo: number,
      caption: string | null = null,
      shape: keyof typeof PHOTO_SHAPES = 'landscape'
    ) => {
      const sourcePath = join(directory, 'photo.png')
      await this.picture(sourcePath, shape)
      return service.add(vivarium, author, {
        sourcePath,
        crop: null,
        takenOn: this.date(this.daysAgo(daysAgo)),
        caption,
      })
    }
    const attach = async (
      category: LogCategory,
      author: User,
      caption: string | null = null,
      { shape = 'landscape' as keyof typeof PHOTO_SHAPES, inGallery = false } = {}
    ) => {
      const entry = await LogEntry.query()
        .where('vivarium_id', planted.id)
        .where('category', category)
        .orderBy('occurred_at', 'desc')
        .firstOrFail()
      const sourcePath = join(directory, 'photo.png')
      await this.picture(sourcePath, shape)
      return service.add(planted, author, {
        sourcePath,
        crop: null,
        logEntryId: entry.id,
        inGallery,
        caption,
      })
    }

    try {
      await add(planted, owner, 120, 'Mise en eau, encore trouble.')
      await add(planted, owner, 118, 'Le sol avant les plantes', 'portrait')
      await add(planted, owner, 104)
      await add(planted, member, 97, 'Premières pousses de Rotala', 'portrait')
      await add(planted, owner, 80, 'Arrivée des néons')
      await add(planted, owner, 80, null, 'square')
      await add(planted, owner, 66)
      const blurred = await add(planted, member, 65, 'Floue, à refaire')
      await add(planted, member, 51, 'Corydoras au repos sous la racine', 'panorama')
      await add(planted, owner, 38, null, 'portrait')
      await add(planted, owner, 24, 'Après la taille.\nLes tiges coupées sont replantées devant.')
      const cover = await add(planted, owner, 10, 'Vue de face')
      await add(planted, member, 3, 'Algues sur la vitre de gauche', 'portrait')
      await add(planted, owner, 0)
      await service.setInGallery(planted, blurred.id, false, { mayRemoveCover: true })
      await service.chooseCover(planted, cover.id)
      await service.frame(planted, cover.id, { x: 0.45, y: 0.6, height: 0.6 })

      await attach('note', member, 'Vu ce matin, à surveiller')
      await attach('inhabitants', owner, 'Les deux nouveaux', { inGallery: true })
      await attach('pruning', owner, 'Avant la taille')
      await attach('pruning', owner, null, { shape: 'portrait' })
      await attach('pruning', owner)
      await attach('pruning', member, 'Les tiges coupées', { shape: 'square' })
      await attach('pruning', member, null, { shape: 'panorama' })
      await attach('pruning', owner, 'Après la taille')

      await add(reef, owner, 88, 'Pierres vivantes en place')
      await add(reef, owner, 52, 'Première acropora', 'portrait')
      await add(reef, owner, 20)

      const front = await add(shared, member, 44, 'Premier jour')
      await add(shared, owner, 12, 'Vu chez Sacha', 'portrait')
      await service.chooseCover(shared, front.id)

      await add(archived, owner, 400)
      const last = await add(archived, owner, 160, 'Avant le démontage')
      await service.chooseCover(archived, last.id)
    } finally {
      await rm(directory, { recursive: true })
    }
  }

  /**
   * Draws a picture of its own colors: a few random pixels, enlarged until
   * they blend into each other.
   */
  private async picture(path: string, shape: keyof typeof PHOTO_SHAPES) {
    const [width, height] = PHOTO_SHAPES[shape]
    const tint = [this.random(), this.random(), this.random()]
    const pixels = Array.from({ length: 4 * 4 }, () => {
      const light = 60 + 195 * this.random()
      return tint.map((part) => Math.round(light * (0.3 + 0.7 * part)))
    })
    await sharp(Buffer.from(pixels.flat()), { raw: { width: 4, height: 4, channels: 3 } })
      .resize(width, height, { fit: 'fill', kernel: 'cubic' })
      .png({ compressionLevel: 1 })
      .toFile(path)
  }

  private user(email: string, firstName: string, data: Partial<User>) {
    return User.create({
      email,
      firstName,
      password: DEMO_PASSWORD,
      locale: 'fr',
      timezone: ZONE,
      ...data,
    })
  }

  /**
   * Freshwater, followed closely: something late, for today, for later and
   * without a date in the routine, and nitrates above their target range.
   */
  private async plantedAquarium(owner: User) {
    const vivarium = await this.vivarium(owner, {
      kind: 'aquarium',
      name: 'Aquarium planté',
      description: 'Bac planté, néons et corydoras.',
      waterType: 'fresh',
      lengthCm: 80,
      widthCm: 40,
      heightCm: 40,
      volumeLiters: 120,
      startedOn: this.date(this.daysAgo(120)),
    })
    for (let days = 90; days >= 0; days--) {
      this.measure(vivarium, 'temperature', days, 9, 25, 0.4, 1)
      if (days % 7 === 2) {
        this.measure(vivarium, 'ph', days, 19, 6.9, 0.15, 2)
        this.measure(vivarium, 'kh', days, 19, 5, 0.5, 1)
        this.measure(vivarium, 'gh', days, 19, 8, 1, 0)
        this.measure(vivarium, 'no3', days, 19, days < 20 ? 32 : 15, 5, 1)
      }
    }
    this.measure(vivarium, 'no2', 75, 19, 0.02, 0, 3)
    this.note(vivarium, 9, 19, 'Nitrates refaits deux fois, même valeur.')
    this.note(vivarium, 30, 19, 'Bandelettes presque périmées.\nRefaire le KH en gouttes.')

    const waterChange = await this.task(vivarium, {
      category: 'water_change',
      volumeLiters: 30,
      instructions: 'Couper la pompe et le chauffage. Eau à 25 °C.',
      frequency: 'week',
      weekdays: [7],
      startsOn: this.date(this.daysAgo(90)),
    })
    const fertilizer = await this.task(vivarium, {
      category: 'product',
      productName: 'Engrais liquide',
      dose: 5,
      doseUnit: 'ml',
      frequency: 'day',
      interval: 2,
      startsOn: this.date(this.daysAgo(30)),
    })
    await this.task(vivarium, {
      category: 'maintenance',
      task: 'Nettoyage de la pompe',
      frequency: 'month',
      weekdays: [6],
      monthWeek: 1,
      startsOn: this.date(this.daysAgo(60)),
    })
    for (let days = 90; days >= 1; days--) {
      if (this.daysAgo(days).weekday === 7) {
        this.entry(vivarium, days, 10, {
          category: 'water_change',
          volumeLiters: 30,
          recurringTaskId: waterChange.id,
        })
      }
      if (days <= 30 && days >= 4 && days % 2 === 0) {
        this.entry(vivarium, days, 19, {
          category: 'product',
          productName: 'Engrais liquide',
          dose: 5,
          doseUnit: 'ml',
          recurringTaskId: fertilizer.id,
        })
      }
    }
    await this.population(vivarium)
    this.entry(vivarium, 40, 18, { category: 'pruning', comment: 'Rotala et Hygrophila' })
    this.entry(vivarium, 25, 9, { category: 'top_off', volumeLiters: 2.5 })
    this.entry(vivarium, 12, 20, {
      category: 'note',
      comment: 'Eau légèrement trouble après la taille.',
    })

    await PlannedEntry.createMany([
      {
        vivariumId: vivarium.id,
        category: 'pruning',
        comment: 'Rotala à l’arrière',
        dueOn: this.date(this.daysAgo(2)),
      },
      {
        vivariumId: vivarium.id,
        category: 'top_off',
        volumeLiters: 2.5,
        dueOn: this.date(this.today),
      },
      {
        vivariumId: vivarium.id,
        category: 'maintenance',
        task: 'Remplacer la mousse du filtre',
        dueOn: this.date(this.today.plus({ days: 3 })),
      },
      {
        vivariumId: vivarium.id,
        category: 'note',
        comment: 'Ajouter 6 néons',
        instructions: 'Acclimater 30 minutes, lumière éteinte.',
      },
    ])
    return vivarium
  }

  /**
   * The population of the planted aquarium (docs/features/17-population.md):
   * fauna and flora, counted or not, corydoras already present when they
   * were recorded, a named individual, neons counted
   * every month by a recurring task, an arrival of neons planned in a
   * week, cardinal tetras planned, not arrived yet
   * (docs/features/18-planned-inhabitants.md), and two former inhabitants.
   */
  private async population(vivarium: Vivarium) {
    const inhabitant = (data: Partial<Inhabitant>) =>
      Inhabitant.create({ vivariumId: vivarium.id, kind: 'fauna', counted: true, ...data })
    const movement = (of: Inhabitant, daysAgo: number, hour: number, data: Partial<LogEntry>) =>
      this.entry(vivarium, daysAgo, hour, { category: 'inhabitants', inhabitantId: of.id, ...data })

    const corydoras = await inhabitant({
      species: 'Corydoras panda',
      scientificName: 'Corydoras panda',
    })
    movement(corydoras, 110, 15, { movement: 'census', quantity: 7 })
    movement(corydoras, 40, 9, { movement: 'death', quantity: 1 })
    const shrimps = await inhabitant({
      species: 'Crevettes Red Cherry',
      scientificName: 'Neocaridina davidi',
      counted: false,
    })
    movement(shrimps, 100, 15, { movement: 'arrival', quantity: 20 })
    movement(shrimps, 45, 20, {
      movement: 'birth',
      comment: 'Premières crevettes nées dans le bac',
    })
    movement(shrimps, 30, 20, { movement: 'census', quantity: 40 })
    const gaston = await inhabitant({
      species: 'Ancistrus',
      scientificName: 'Ancistrus sp.',
      name: 'Gaston',
    })
    movement(gaston, 105, 16, { movement: 'arrival', quantity: 1 })

    const neons = await inhabitant({
      species: 'Néon bleu',
      scientificName: 'Paracheirodon innesi',
    })
    const census = await this.task(vivarium, {
      category: 'inhabitants',
      inhabitantId: neons.id,
      movement: 'census',
      frequency: 'month',
      monthDay: Math.min(this.daysAgo(20).day, 28),
      startsOn: this.date(this.daysAgo(50)),
    })
    movement(neons, 100, 16, { movement: 'arrival', quantity: 12 })
    movement(neons, 70, 9, { movement: 'death', quantity: 1, comment: 'Trouvé derrière le filtre' })
    movement(neons, 20, 21, { movement: 'census', quantity: 10, recurringTaskId: census.id })
    movement(neons, 5, 18, { movement: 'arrival', quantity: 2 })
    await PlannedEntry.create({
      vivariumId: vivarium.id,
      category: 'inhabitants',
      inhabitantId: neons.id,
      movement: 'arrival',
      quantity: 5,
      comment: 'Commandés à l’animalerie',
      dueOn: this.date(this.today.plus({ days: 7 })),
    })
    const cardinals = await inhabitant({
      species: 'Néon cardinal',
      scientificName: 'Paracheirodon axelrodi',
    })
    await PlannedEntry.create({
      vivariumId: vivarium.id,
      category: 'inhabitants',
      inhabitantId: cardinals.id,
      movement: 'arrival',
      quantity: 10,
      instructions: 'Acclimater une demi-heure au goutte-à-goutte',
      dueOn: this.date(this.today.plus({ days: 3 })),
    })

    for (const [species, scientificName, quantity, counted] of [
      ['Anubias nana', 'Anubias barteri var. nana', 5, true],
      ['Cryptocoryne wendtii', 'Cryptocoryne wendtii', 8, true],
      ['Mousse de Java', 'Taxiphyllum barbieri', 3, false],
    ] as const) {
      const plant = await inhabitant({ species, scientificName, kind: 'flora', counted })
      movement(plant, 118, 11, { movement: 'arrival', quantity })
    }

    const guppies = await inhabitant({ species: 'Guppy', scientificName: 'Poecilia reticulata' })
    movement(guppies, 115, 15, { movement: 'arrival', quantity: 5 })
    movement(guppies, 80, 17, { movement: 'removal', comment: 'Donnés à un ami' })
    const rasboras = await inhabitant({
      species: 'Rasbora arlequin',
      scientificName: 'Trigonostigma heteromorpha',
    })
    movement(rasboras, 112, 15, { movement: 'arrival', quantity: 8 })
    movement(rasboras, 60, 10, { movement: 'death', quantity: 2 })
    movement(rasboras, 50, 18, {
      movement: 'removal',
      quantity: 6,
      comment: 'Repris par l’animalerie',
    })
  }

  /**
   * Salt water, left aside for two weeks: values to measure and stale.
   */
  private async reef(owner: User) {
    const vivarium = await this.vivarium(owner, {
      kind: 'aquarium',
      name: 'Nano récifal',
      waterType: 'salt',
      lengthCm: 30,
      widthCm: 30,
      heightCm: 30,
      volumeLiters: 25,
      startedOn: this.date(this.daysAgo(90)),
    })
    for (let days = 80; days >= 14; days -= 2) {
      this.measure(vivarium, 'temperature', days, 8, 25.5, 0.3, 1)
      if (days % 10 === 4) {
        this.measure(vivarium, 'kh', days, 20, 8, 0.5, 1)
        this.measure(vivarium, 'salinity', days, 20, 34.5, 0.8, 1)
        this.measure(vivarium, 'ca', days, 20, 420, 20, 0)
        this.measure(vivarium, 'mg', days, 20, 1300, 40, 0)
      }
    }
    await this.task(vivarium, {
      category: 'top_off',
      volumeLiters: 0.5,
      instructions: 'Eau osmosée uniquement.',
      frequency: 'day',
      startsOn: this.date(this.today),
    })
    this.entry(vivarium, 20, 18, { category: 'water_change', volumeLiters: 3 })
    return vivarium
  }

  /**
   * Measured by a sensor up to now: every hour, then every 10 minutes for
   * the last three days, whose days are shown by hours, with a heat peak
   * two days ago.
   */
  private async terrarium(owner: User) {
    const vivarium = await this.vivarium(owner, {
      kind: 'terrarium',
      name: 'Terrarium dendrobates',
      climate: 'tropical',
      lengthCm: 45,
      widthCm: 45,
      heightCm: 60,
      startedOn: this.date(this.daysAgo(60)),
    })
    const temperature = await TrackedMeasure.query()
      .where('vivarium_id', vivarium.id)
      .where('measure_type_id', this.types.get('temperature')!)
      .firstOrFail()
    await temperature.merge({ targetMin: 21, targetMax: 27, alertMax: 30 }).save()

    const devices = await app.container.make(DeviceService)
    const { device } = await devices.create(vivarium, 'Sonde du terrarium')
    const sent = { source: 'device', deviceId: device.id } as const
    const lastHour = this.now.startOf('hour')
    const peak = this.daysAgo(2).set({ hour: 15 })
    for (
      let measuredAt = lastHour.minus({ hours: 14 * 24 });
      measuredAt <= lastHour;
      measuredAt = measuredAt.plus({ minutes: measuredAt < this.daysAgo(3) ? 60 : 10 })
    ) {
      const isDay = measuredAt.hour >= 8 && measuredAt.hour < 20
      const value = measuredAt.hasSame(peak, 'hour') ? 33 : isDay ? 25 : 22
      this.measureAt(vivarium, 'temperature', measuredAt, value, 0.5, 1, sent)
      this.measureAt(vivarium, 'humidity', measuredAt, isDay ? 80 : 90, 3, 0, sent)
    }
    await device.merge({ lastSentAt: lastHour.toUTC(), lastStatus: 'accepted' }).save()

    const misting = await this.task(vivarium, {
      category: 'maintenance',
      task: 'Brumisation',
      frequency: 'day',
      startsOn: this.date(this.daysAgo(30)),
    })
    for (let days = 30; days >= 1; days--) {
      this.entry(vivarium, days, 8, {
        category: 'maintenance',
        task: 'Brumisation',
        recurringTaskId: misting.id,
      })
    }
  }

  /**
   * Owned by the second user.
   */
  private async paludarium(owner: User) {
    const vivarium = await this.vivarium(owner, {
      kind: 'paludarium',
      name: 'Paludarium de Sacha',
      waterType: 'fresh',
      climate: 'tropical',
      volumeLiters: 45,
      startedOn: this.date(this.daysAgo(45)),
    })
    for (let days = 40; days >= 1; days -= 3) {
      this.measure(vivarium, 'temperature', days, 18, 24, 0.5, 1)
      this.measure(vivarium, 'humidity', days, 18, 85, 5, 0)
    }
    return vivarium
  }

  private async archivedAquarium(owner: User) {
    const vivarium = await this.vivarium(owner, {
      kind: 'aquarium',
      name: 'Ancien bac 60 L',
      waterType: 'fresh',
      volumeLiters: 60,
      startedOn: this.date(this.daysAgo(700)),
    })
    for (let days = 200; days >= 150; days -= 7) {
      this.measure(vivarium, 'temperature', days, 9, 24, 0.5, 1)
      this.measure(vivarium, 'no3', days, 9, 20, 5, 1)
    }
    return vivarium
  }

  private async vivarium(
    owner: User,
    data: Pick<Vivarium, 'kind' | 'name' | 'startedOn'> & Partial<Vivarium>
  ) {
    const service = await app.container.make(VivariumService)
    return service.create(owner, {
      description: null,
      waterType: null,
      climate: null,
      lengthCm: null,
      widthCm: null,
      heightCm: null,
      volumeLiters: null,
      ...data,
    } as Parameters<VivariumService['create']>[1])
  }

  private task(vivarium: Vivarium, data: Partial<RecurringTask>) {
    return RecurringTask.create({ vivariumId: vivarium.id, interval: 1, ...data })
  }

  /**
   * Adds a manual measure, unless its time is yet to come today.
   */
  private measure(
    vivarium: Vivarium,
    code: string,
    daysAgo: number,
    hour: number,
    value: number,
    spread: number,
    decimals: number
  ) {
    const measuredAt = this.daysAgo(daysAgo).set({ hour })
    if (measuredAt <= this.now) {
      this.measureAt(vivarium, code, measuredAt, value, spread, decimals, { source: 'manual' })
    }
  }

  /**
   * Adds a measure around a value.
   */
  private measureAt(
    vivarium: Vivarium,
    code: string,
    measuredAt: DateTime,
    value: number,
    spread: number,
    decimals: number,
    origin: Partial<Measure>
  ) {
    this.measures.push({
      vivariumId: vivarium.id,
      measureTypeId: this.types.get(code)!,
      value: Number((value + (this.random() * 2 - 1) * spread).toFixed(decimals)),
      measuredAt: measuredAt.toUTC(),
      ...origin,
    })
  }

  /**
   * Adds a note to the reading of this day and hour.
   */
  private note(vivarium: Vivarium, daysAgo: number, hour: number, note: string) {
    this.notes.push({
      vivariumId: vivarium.id,
      measuredAt: this.daysAgo(daysAgo).set({ hour }).toUTC(),
      note,
    })
  }

  private entry(vivarium: Vivarium, daysAgo: number, hour: number, data: Partial<LogEntry>) {
    this.entries.push({
      vivariumId: vivarium.id,
      authorId: vivarium.userId,
      occurredAt: this.daysAgo(daysAgo).set({ hour }).toUTC(),
      ...data,
    })
  }

  private daysAgo(days: number) {
    return this.today.minus({ days })
  }

  /**
   * A local date, as the models store it: at midnight in UTC.
   */
  private date(day: DateTime) {
    return DateTime.fromISO(day.toISODate()!, { zone: 'utc' })
  }

  /**
   * The same values on every database (Park-Miller generator).
   */
  private random() {
    this.randomState = (this.randomState * 16807) % 2147483647
    return this.randomState / 2147483647
  }
}

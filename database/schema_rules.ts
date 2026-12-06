import { type SchemaRules } from '@adonisjs/lucid/types/schema_generator'

export default {
  tables: {
    vivariums: {
      columns: {
        /**
         * PostgreSQL returns "numeric" as a string, to keep its precision:
         * a volume with one decimal fits a JavaScript number.
         */
        volume_liters: {
          tsType: 'number',
          decorators: [
            {
              name: '@column',
              args: { consume: (value: string | null) => (value === null ? null : Number(value)) },
            },
          ],
        },
      },
    },
    measures: {
      columns: {
        /**
         * Same as "volume_liters": three decimals at most fit a number.
         */
        value: {
          tsType: 'number',
          decorators: [{ name: '@column', args: { consume: (value: string) => Number(value) } }],
        },
      },
    },
    /**
     * Target range and alert limits (docs/features/10-target-ranges.md):
     * same precision as "measures.value", nullable.
     */
    tracked_measures: {
      columns: Object.fromEntries(
        ['target_min', 'target_max', 'alert_min', 'alert_max'].map((column) => [
          column,
          {
            tsType: 'number',
            decorators: [
              {
                name: '@column',
                args: {
                  consume: (value: string | null) => (value === null ? null : Number(value)),
                },
              },
            ],
          },
        ])
      ),
    },
    /**
     * Volume and dose of an entry of the log (docs/features/13-log.md):
     * two decimals at most fit a number, nullable.
     */
    log_entries: {
      columns: Object.fromEntries(
        ['volume_liters', 'dose'].map((column) => [
          column,
          {
            tsType: 'number',
            decorators: [
              {
                name: '@column',
                args: {
                  consume: (value: string | null) => (value === null ? null : Number(value)),
                },
              },
            ],
          },
        ])
      ),
    },
    /**
     * Rights of an assistant (docs/features/08-mcp.md): PostgreSQL returns
     * a "text[]" as an array of strings.
     */
    connected_apps: { columns: { scopes: { tsType: 'string[]' } } },
    /**
     * Reasons of refusal of the last send of a sensor
     * (docs/features/12-sensors.md): an array, which the pg driver would
     * otherwise send as a PostgreSQL array instead of JSON.
     */
    devices: {
      columns: {
        last_rejections: {
          tsType: 'unknown',
          decorators: [
            {
              name: '@column',
              args: {
                prepare: (value: unknown) => (value === null ? null : JSON.stringify(value)),
              },
            },
          ],
        },
      },
    },
    oauth_authorization_codes: { columns: { scopes: { tsType: 'string[]' } } },
  },
} satisfies SchemaRules

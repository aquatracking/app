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
     * Rights of an assistant (docs/features/08-mcp.md): PostgreSQL returns
     * a "text[]" as an array of strings.
     */
    connected_apps: { columns: { scopes: { tsType: 'string[]' } } },
    oauth_authorization_codes: { columns: { scopes: { tsType: 'string[]' } } },
  },
} satisfies SchemaRules

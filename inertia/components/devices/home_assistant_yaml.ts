/**
 * A tracked parameter offered by the Home Assistant guide.
 */
export interface GuideParameter {
  code: string
  unit: string
}

/**
 * The Home Assistant configuration of a sensor
 * (docs/features/12-sensors.md#guide-home-assistant), in three blocks:
 * - "secrets": the line of secrets.yaml with the token, which "!secret"
 *   can only replace as a whole value, "Bearer " included;
 * - "configuration": the "rest_command" of configuration.yaml, one per
 *   sensor (per token), which sends the measures it is given;
 * - "automation": an automation to paste in the YAML editor of the
 *   interface, which sends the state of an entity on each change and
 *   every 5 minutes, only while the probe reported a value in the last
 *   30 minutes: AquaTracking dates a measure at its reception, a stale
 *   value sent again would look fresh (ADR 0010). The temperature, the
 *   most common sensor, when the vivarium tracks it.
 */
export function homeAssistantYaml(options: {
  url: string
  token: string
  name: string
  parameters: GuideParameter[]
}) {
  const parameter =
    options.parameters.find(({ code }) => code === 'temperature') ?? options.parameters[0]
  const code = parameter?.code ?? 'temperature'
  const slug =
    options.name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'sensor'
  const command = `aquatracking_${slug}`
  const objectId = `${slug}_${code}`
  const entity = `sensor.${objectId}`
  /**
   * The state object by subscript: the dotted form fails on an object id
   * that starts with a digit, as many Zigbee entities do.
   */
  const stateObject = `states.sensor['${objectId}']`

  /**
   * A JSON string is a valid double-quoted YAML scalar.
   */
  const quoted = (value: string) => JSON.stringify(value)

  return {
    secrets: `${command}: ${quoted(`Bearer ${options.token}`)}\n`,
    configuration: `rest_command:
  ${command}:
    url: ${quoted(options.url)}
    method: post
    headers:
      authorization: !secret ${command}
    content_type: "application/json"
    payload: "{{ {'measures': measures} | to_json }}"
`,
    automation: `alias: ${quoted(`AquaTracking – ${options.name}`)}
triggers:
  - trigger: state
    entity_id: ${entity}
  - trigger: time_pattern
    minutes: "/5"
conditions:
  - condition: template
    value_template: >
      {{ states('${entity}') | is_number
         and now() - ${stateObject}.last_reported < timedelta(minutes=30) }}
actions:
  - action: rest_command.${command}
    data:
      measures:
        - type: ${code}
          value: "{{ states('${entity}') | float }}"
`,
  }
}

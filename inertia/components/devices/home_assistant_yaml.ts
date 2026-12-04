/**
 * A tracked parameter offered by the Home Assistant guide.
 */
export interface GuideParameter {
  code: string
  unit: string
}

/**
 * The Home Assistant configuration of a sensor
 * (docs/features/12-sensors.md#guide-home-assistant): a "rest_command"
 * that sends the state of an entity, and an automation that runs it on
 * each change of state and every 5 minutes. The temperature, the most
 * common sensor, when the vivarium tracks it. The automation has a key of
 * its own, merged by Home Assistant with "automation: !include …" of the
 * default configuration.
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
  const entity = `sensor.${slug}_${code}`

  return `rest_command:
  ${command}:
    url: "${options.url}"
    method: post
    headers:
      authorization: "Bearer ${options.token}"
    content_type: "application/json"
    payload: '{"measures": [{"type": "${code}", "value": {{ states("${entity}") }}}]}'

automation aquatracking:
  - alias: "AquaTracking – ${options.name.replace(/[\\"]/g, "'")}"
    triggers:
      - trigger: state
        entity_id: ${entity}
      - trigger: time_pattern
        minutes: "/5"
    conditions:
      - condition: template
        value_template: "{{ states('${entity}') | is_number }}"
    actions:
      - action: rest_command.${command}
`
}

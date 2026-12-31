/**
 * Best guess at the reader's country, for units and search order only. Many
 * browsers outside America are set to US English, so the clock is checked too.
 */
export function guessCountry(language: string, zone: string): string | undefined {
  if (zone === 'Europe/London') return 'GB'
  let region: string | undefined
  try {
    region = new Intl.Locale(language).region
  } catch {
    return undefined
  }
  const inAmerica = zone.startsWith('America/') || zone.startsWith('US/') || zone === 'Pacific/Honolulu'
  return region === 'US' && !inAmerica ? undefined : region
}

export const homeCountry = (): string | undefined =>
  guessCountry(navigator.language, Intl.DateTimeFormat().resolvedOptions().timeZone)

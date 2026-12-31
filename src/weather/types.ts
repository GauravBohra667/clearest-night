/** Hourly weather, one entry per hour, starting at `start` (UTC milliseconds). */
export interface HourlyWeather {
  start: number
  /** Total cloud, 0 to 100. Null where the service has no value. */
  cloud: Array<number | null>
  /** Relative humidity, 0 to 100. */
  humidity: Array<number | null>
  /** Air temperature, °C. */
  temperature: Array<number | null>
  /** Wind speed 10 m above the ground, km/h. */
  wind: Array<number | null>
}

/** Cloud from many runs of the same forecast with slightly different starts. */
export interface CloudEnsemble {
  start: number
  /** One list of hourly cloud (0 to 100) per run. */
  members: Array<Array<number | null>>
  /** When it was downloaded. Can be earlier than the forecast it's used with. */
  fetchedAt?: number
}

export interface Forecast {
  /** When it was downloaded, Unix milliseconds. */
  fetchedAt: number
  hourly: HourlyWeather
  /** Null if the ensemble couldn't be fetched. The rest still works. */
  ensemble: CloudEnsemble | null
}

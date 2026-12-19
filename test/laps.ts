import { drivers, simulateLap } from '../src/laps.ts'

const rows = []
for (const [name, driver] of Object.entries({ ...drivers, liftOnly: drivers.beginner })) {
  const laps = Array.from({ length: 20 }, (_, i) => simulateLap(driver, i + 1, name === 'liftOnly'))
  const mean = (key: keyof typeof laps[number]) =>
    (laps.reduce((sum, lap) => sum + lap[key], 0) / laps.length).toFixed(2)
  rows.push({
    driver: name,
    clean: laps.filter(lap => !lap.contacts).length + '/' + laps.length,
    'contacts/lap': mean('contacts'),
    'lap (s)': mean('seconds'),
    'average (km/h)': mean('average'),
    'peak (km/h)': mean('peak'),
    'wide (s)': mean('wide')
  })
}
console.table(rows)

// Scheduling policy for healthy adults. The Python energy estimate is not an intake target.
// See docs/SPORTVOEDING.md. These reminders do not count as consumed portions.
export function nutrition(minutes: number, age: number, requested: number | null = null) {
  const valid = Number.isFinite(minutes) && minutes > 75 && minutes <= 4320 &&
    Number.isFinite(age) && age >= 18 && age <= 90;
  const rate = valid ? (requested === null ? (minutes > 150 ? 60 : 30)
    : requested === 30 || requested === 60 ? requested : 0) : 0;
  const interval = rate ? 1800 / rate : 0;
  const schedule: number[] = [];
  if (interval) {
    for (let m = interval; m < minutes; m += interval) schedule.push(m);
  }
  return { rate, interval, schedule };
}

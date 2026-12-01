// Share a row between events that don't overlap. Keep a multi-day event on
// the same row for all of its days, including when the week fills up.
export function calendarWeekRows<T>(week: string[], events: T[], occursOn: (event: T, date: string) => boolean): (T | undefined)[][] {
  const rows: (T | undefined)[][] = [];
  for (const event of events) {
    const days = week.flatMap((date, index) => occursOn(event, date) ? [index] : []);
    if (!days.length) continue;
    let row = rows.find((candidate) => days.every((day) => candidate[day] === undefined));
    if (!row) {
      row = Array<T | undefined>(week.length).fill(undefined);
      rows.push(row);
    }
    for (const day of days) row[day] = event;
  }
  return rows;
}

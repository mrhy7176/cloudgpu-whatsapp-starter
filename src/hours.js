/**
 * Business-hours check. Reads business.yml schedule + timezone, returns
 * whether we're currently open (and the day's hours string for logging).
 */

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

function partsInTimezone(date, timezone) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = fmt.formatToParts(date);
  let day = "monday";
  let hour = 0;
  let minute = 0;
  for (const p of parts) {
    if (p.type === "weekday") day = p.value.toLowerCase();
    else if (p.type === "hour") hour = parseInt(p.value, 10);
    else if (p.type === "minute") minute = parseInt(p.value, 10);
  }
  return { day, hour, minute };
}

/**
 * @param {{timezone:string, hours:Record<string,string|"closed">}} business
 * @returns {{open:boolean, daySchedule:string, day:string, timezone:string}}
 */
export function isOpenNow(business) {
  const timezone = business?.timezone || "UTC";
  const schedule = business?.hours || {};
  const { day, hour, minute } = partsInTimezone(new Date(), timezone);
  const daySchedule = schedule[day];
  if (!daySchedule || daySchedule === "closed" || daySchedule === "Closed") {
    return { open: false, daySchedule: "closed", day, timezone };
  }
  // Format "HH:MM-HH:MM"
  const match = String(daySchedule).match(/^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/);
  if (!match) {
    // Malformed schedule — fail open (assume open). Better than failing closed
    // and never responding.
    return { open: true, daySchedule: "open (malformed schedule)", day, timezone };
  }
  const [, oH, oM, cH, cM] = match.map(Number);
  const now = hour * 60 + minute;
  const open = oH * 60 + oM;
  const close = cH * 60 + cM;
  return {
    open: now >= open && now < close,
    daySchedule: String(daySchedule),
    day,
    timezone,
  };
}

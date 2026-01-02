import { format } from 'date-fns';
import { toZonedTime } from 'date-fns-tz';

/**
 * Get the current time in a specific timezone
 */
export function getCurrentTimeInTimezone(timezone: string): Date {
  return toZonedTime(new Date(), timezone);
}

/**
 * Check if a birthday matches today's date in the given timezone
 * Birthday format: Date object or YYYY-MM-DD string (only month and day are compared)
 */
export function isBirthdayToday(birthday: Date | string, timezone: string): boolean {
  const zonedTime = getCurrentTimeInTimezone(timezone);
  const todayMonthDay = format(zonedTime, 'MM-dd');

  // Convert to Date if it's a string
  const birthdayDate = typeof birthday === 'string' ? new Date(birthday) : birthday;
  const birthdayMonthDay = format(birthdayDate, 'MM-dd');

  return todayMonthDay === birthdayMonthDay;
}

/**
 * Check if the birthday hour has already passed today in the given timezone
 * Used to prevent duplicate messages when updating user timezone
 */
export function hasBirthdayHourPassedToday(
  birthday: Date | string,
  timezone: string,
  hour: number,
): boolean {
  const zonedTime = getCurrentTimeInTimezone(timezone);
  const currentHour = parseInt(format(zonedTime, 'HH'), 10);

  // If birthday is not today, hour hasn't passed
  if (!isBirthdayToday(birthday, timezone)) {
    return false;
  }

  // Check if current hour is >= target birthday hour
  return currentHour >= hour;
}

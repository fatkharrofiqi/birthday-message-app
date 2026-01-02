import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCurrentTimeInTimezone, isBirthdayToday } from '@/utils/timezone';

describe('Timezone Utilities', () => {
  describe('getCurrentTimeInTimezone', () => {
    it('should return a Date object', () => {
      const result = getCurrentTimeInTimezone('America/New_York');
      expect(result).toBeInstanceOf(Date);
    });

    it('should return different times for different timezones', () => {
      const nyTime = getCurrentTimeInTimezone('America/New_York');
      const tokyoTime = getCurrentTimeInTimezone('Asia/Tokyo');

      // Tokyo is ahead of NY, so hours should be different
      expect(nyTime.getHours()).not.toBe(tokyoTime.getHours());
    });
  });

  describe('isBirthdayToday', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('should return true when birthday matches today (month and day)', () => {
      vi.setSystemTime(new Date('2024-05-15T12:00:00Z'));

      // Birthday on May 15 (any year)
      const result = isBirthdayToday('1990-05-15', 'UTC');
      expect(result).toBe(true);
    });

    it('should return false when birthday does not match today', () => {
      vi.setSystemTime(new Date('2024-05-15T12:00:00Z'));

      // Birthday on May 16
      const result = isBirthdayToday('1990-05-16', 'UTC');
      expect(result).toBe(false);
    });

    it('should handle leap year birthdays', () => {
      vi.setSystemTime(new Date('2024-02-29T12:00:00Z'));

      // 2024 is a leap year
      const result = isBirthdayToday('2000-02-29', 'UTC');
      expect(result).toBe(true);
    });
  });
});

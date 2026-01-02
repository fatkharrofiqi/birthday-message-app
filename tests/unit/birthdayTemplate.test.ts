import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BirthdayTemplate } from '@/services/templates/birthdayTemplate';
import { isBirthdayToday } from '@/utils/timezone';

// Mock timezone utils
vi.mock('@/utils/timezone', () => ({
  isBirthdayToday: vi.fn(),
  getCurrentTimeInTimezone: vi.fn(),
}));

describe('BirthdayTemplate', () => {
  let template: BirthdayTemplate;

  beforeEach(() => {
    vi.clearAllMocks();
    template = new BirthdayTemplate();
  });

  describe('generateMessage', () => {
    it('should generate birthday message with full name', () => {
      const user = {
        id: 'user-123',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        birthday: '1990-05-15',
        timezone: 'America/New_York',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const message = template.generateMessage(user);

      expect(message).toBe("Hey, John Doe it's your birthday");
    });

    it('should handle single character first name', () => {
      const user = {
        id: 'user-123',
        firstName: 'A',
        lastName: 'Smith',
        email: 'a@example.com',
        birthday: '1990-05-15',
        timezone: 'America/New_York',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const message = template.generateMessage(user);

      expect(message).toBe("Hey, A Smith it's your birthday");
    });

    it('should handle names with special characters', () => {
      const user = {
        id: 'user-123',
        firstName: 'José',
        lastName: 'García-López',
        email: 'jose@example.com',
        birthday: '1990-05-15',
        timezone: 'America/New_York',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const message = template.generateMessage(user);

      expect(message).toBe("Hey, José García-López it's your birthday");
    });

    it('should handle names with numbers', () => {
      const user = {
        id: 'user-123',
        firstName: 'John123',
        lastName: 'Doe456',
        email: 'john@example.com',
        birthday: '1990-05-15',
        timezone: 'America/New_York',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const message = template.generateMessage(user);

      expect(message).toBe("Hey, John123 Doe456 it's your birthday");
    });

    it('should handle empty last name', () => {
      const user = {
        id: 'user-123',
        firstName: 'John',
        lastName: '',
        email: 'john@example.com',
        birthday: '1990-05-15',
        timezone: 'America/New_York',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const message = template.generateMessage(user);

      expect(message).toBe("Hey, John  it's your birthday");
    });
  });

  describe('generateJobId', () => {
    it('should generate unique job id with user id and date', () => {
      const userId = 'user-123';
      const dateStr = '2026-01-15';

      const jobId = template.generateJobId(userId, dateStr);

      expect(jobId).toBe('birthday-user-123-2026-01-15');
    });

    it('should handle different date formats', () => {
      const userId = 'user-456';

      const dates = ['2026-01-15', '2025-12-31', '2024-02-29'];

      const jobIds = dates.map((dateStr) => template.generateJobId(userId, dateStr));

      expect(jobIds[0]).toBe('birthday-user-456-2026-01-15');
      expect(jobIds[1]).toBe('birthday-user-456-2025-12-31');
      expect(jobIds[2]).toBe('birthday-user-456-2024-02-29');
    });

    it('should handle special characters in user id', () => {
      const userId = 'user-with-dashes_123';
      const dateStr = '2026-01-15';

      const jobId = template.generateJobId(userId, dateStr);

      expect(jobId).toBe('birthday-user-with-dashes_123-2026-01-15');
    });

    it('should generate consistent job ids for same inputs', () => {
      const userId = 'user-123';
      const dateStr = '2026-01-15';

      const jobId1 = template.generateJobId(userId, dateStr);
      const jobId2 = template.generateJobId(userId, dateStr);

      expect(jobId1).toBe(jobId2);
    });
  });

  describe('isDueToday', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-01-15T09:00:00Z'));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('should return true when birthday is today', () => {
      const user = {
        id: 'user-123',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        birthday: '1990-01-15',
        timezone: 'America/New_York',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      vi.mocked(isBirthdayToday).mockReturnValue(true);

      const result = template.isDueToday(user);

      expect(result).toBe(true);
      expect(isBirthdayToday).toHaveBeenCalledWith('1990-01-15', 'America/New_York');
    });

    it('should return false when birthday is not today', () => {
      const user = {
        id: 'user-123',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        birthday: '1990-05-15',
        timezone: 'America/New_York',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      vi.mocked(isBirthdayToday).mockReturnValue(false);

      const result = template.isDueToday(user);

      expect(result).toBe(false);
    });

    it('should handle leap year birthdays', () => {
      const user = {
        id: 'user-123',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        birthday: '2000-02-29',
        timezone: 'UTC',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      vi.setSystemTime(new Date('2024-02-29T12:00:00Z')); // Leap year
      vi.mocked(isBirthdayToday).mockReturnValue(true);

      const result = template.isDueToday(user);

      expect(result).toBe(true);
    });

    it('should handle different timezones', () => {
      const timezones = ['America/New_York', 'Asia/Tokyo', 'Europe/London', 'UTC'];

      for (const timezone of timezones) {
        const user = {
          id: `user-${timezone}`,
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@example.com',
          birthday: '1990-01-15',
          timezone,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        vi.mocked(isBirthdayToday).mockReturnValue(true);

        const result = template.isDueToday(user);

        expect(result).toBe(true);
        expect(isBirthdayToday).toHaveBeenCalledWith('1990-01-15', timezone);
      }
    });
  });
});

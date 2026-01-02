import { describe, expect, it } from 'vitest';
import { createUserSchema, updateUserSchema } from '@/types';

describe('Validation Schemas', () => {
  describe('createUserSchema', () => {
    it('should validate a valid user input', () => {
      const validInput = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        birthday: '1990-05-15',
        timezone: 'America/New_York',
      };

      const result = createUserSchema.safeParse(validInput);
      expect(result.success).toBe(true);
    });

    it('should reject empty firstName', () => {
      const input = {
        firstName: '',
        lastName: 'Doe',
        email: 'john@example.com',
        birthday: '1990-05-15',
        timezone: 'America/New_York',
      };

      const result = createUserSchema.safeParse(input);
      expect(result.success).toBe(false);
    });

    it('should reject invalid email', () => {
      const input = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'invalid-email',
        birthday: '1990-05-15',
        timezone: 'America/New_York',
      };

      const result = createUserSchema.safeParse(input);
      expect(result.success).toBe(false);
    });

    it('should reject invalid birthday format', () => {
      const input = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        birthday: '05-15-1990', // Wrong format
        timezone: 'America/New_York',
      };

      const result = createUserSchema.safeParse(input);
      expect(result.success).toBe(false);
    });

    it('should reject invalid timezone', () => {
      const input = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        birthday: '1990-05-15',
        timezone: 'Invalid/Timezone',
      };

      const result = createUserSchema.safeParse(input);
      expect(result.success).toBe(false);
    });

    it('should accept valid IANA timezones', () => {
      const timezones = [
        'America/New_York',
        'Europe/London',
        'Asia/Tokyo',
        'Australia/Sydney',
        'UTC',
      ];

      for (const timezone of timezones) {
        const input = {
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@example.com',
          birthday: '1990-05-15',
          timezone,
        };

        const result = createUserSchema.safeParse(input);
        expect(result.success).toBe(true);
      }
    });
  });

  describe('updateUserSchema', () => {
    it('should allow partial updates', () => {
      const partialInput = {
        firstName: 'Jane',
      };

      const result = updateUserSchema.safeParse(partialInput);
      expect(result.success).toBe(true);
    });

    it('should allow empty object', () => {
      const result = updateUserSchema.safeParse({});
      expect(result.success).toBe(true);
    });

    it('should still validate fields when provided', () => {
      const input = {
        email: 'invalid-email',
      };

      const result = updateUserSchema.safeParse(input);
      expect(result.success).toBe(false);
    });
  });
});

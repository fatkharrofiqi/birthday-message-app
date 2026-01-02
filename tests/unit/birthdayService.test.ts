import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@/db/schema/users';
import { birthdayService } from '@/services/birthdayService';

// Mock BullMQ Queue - prevent Redis connection
const mockJobInstances: Map<string, { id: string; remove: () => Promise<void> }> = new Map();
const mockAddFn = vi.fn().mockResolvedValue({ id: 'mock-job-id' });

vi.mock('bullmq', async () => {
  const actual = await vi.importActual<typeof import('bullmq')>('bullmq');
  return {
    ...actual,
    Queue: class {
      async getJob(id: string) {
        const job = { id, remove: vi.fn() };
        mockJobInstances.set(id, job);
        return job;
      }
      async addBulk() {
        return;
      }
      async add() {
        return mockAddFn();
      }
    },
  };
});

// Mock database
vi.mock('@/config/database', () => ({
  db: {
    transaction: vi.fn(),
  },
}));

// Mock utilities
vi.mock('@/utils/timezone', () => ({
  getTodayInTimezone: vi.fn((_tz: string) => {
    return '2026-01-15';
  }),
  isBirthdayToday: vi.fn((birthday: Date | string, _timezone: string) => {
    const bday = typeof birthday === 'string' ? new Date(birthday) : birthday;
    const month = bday.getMonth() + 1;
    const day = bday.getDate();
    return month === 1 && day === 15;
  }),
  hasBirthdayHourPassedToday: vi.fn(
    (_birthday: Date | string, _timezone: string, _hour: number) => {
      // Default: hour has not passed (return false)
      // Tests will override this with vi.mockImplementation
      return false;
    },
  ),
}));

describe('BirthdayService.handleUserUpdate', () => {
  let mockTx: {
    select: ReturnType<typeof vi.fn>;
    from: ReturnType<typeof vi.fn>;
    where: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    insert: ReturnType<typeof vi.fn>;
    values: ReturnType<typeof vi.fn>;
    onConflictDoNothing: ReturnType<typeof vi.fn>;
    returning: ReturnType<typeof vi.fn>;
  };
  let mockDb: {
    transaction: ReturnType<typeof vi.fn>;
    [key: string]: unknown;
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    mockAddFn.mockClear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-15T09:00:00Z'));

    mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue([]),
      delete: vi.fn().mockReturnThis(),
      insert: vi.fn().mockReturnThis(),
      values: vi.fn().mockReturnThis(),
      onConflictDoNothing: vi.fn().mockReturnThis(),
      returning: vi.fn().mockResolvedValue([]),
    };

    const { db: actualDb } = await import('@/config/database');
    mockDb = vi.mocked(actualDb) as unknown as {
      transaction: ReturnType<typeof vi.fn>;
      [key: string]: unknown;
    };
    mockDb.transaction = vi.fn().mockImplementation((callback) => callback(mockTx));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('Case 1: No changes in birthday and timezone', () => {
    it('should return early without any action', async () => {
      const userId = 'user-123';
      const oldUser: User = {
        id: userId,
        firstName: 'Budi',
        lastName: 'Santoso',
        email: 'budi@example.com',
        birthday: '1990-01-15',
        timezone: 'Asia/Jakarta',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const newUser: User = {
        ...oldUser,
        firstName: 'Budi Updated', // Only name changed
      };

      await birthdayService.handleUserUpdate(userId, oldUser, newUser);

      expect(mockDb.transaction).not.toHaveBeenCalled();
    });
  });

  describe('Case 2: Birthday changed to today', () => {
    it('should create new message queue record when new birthday is today', async () => {
      const userId = 'user-123';
      const oldUser: User = {
        id: userId,
        firstName: 'Budi',
        lastName: 'Santoso',
        email: 'budi@example.com',
        birthday: '1990-05-20', // 20 May - not today
        timezone: 'Asia/Jakarta',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const newUser: User = {
        ...oldUser,
        birthday: '1990-01-15', // 15 Jan - today
      };

      mockTx.where.mockResolvedValueOnce([]);
      mockTx.returning.mockResolvedValueOnce([{ id: 'queue-record-1' }]);

      // Mock: birthday hour has NOT passed yet (return false)
      // This allows new record to be created
      const { hasBirthdayHourPassedToday } = await import('@/utils/timezone');
      vi.mocked(hasBirthdayHourPassedToday).mockReturnValue(false);

      await birthdayService.handleUserUpdate(userId, oldUser, newUser);

      expect(mockDb.transaction).toHaveBeenCalled();
      expect(mockTx.delete).not.toHaveBeenCalled();
      expect(mockTx.insert).toHaveBeenCalled();
      expect(mockAddFn).toHaveBeenCalledTimes(1);
    });

    it('should not create duplicate if record already exists', async () => {
      const userId = 'user-123';
      const oldUser: User = {
        id: userId,
        firstName: 'Budi',
        lastName: 'Santoso',
        email: 'budi@example.com',
        birthday: '1990-05-20',
        timezone: 'Asia/Jakarta',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const newUser: User = {
        ...oldUser,
        birthday: '1990-01-15',
      };

      mockTx.where.mockResolvedValueOnce([]);
      mockTx.returning.mockResolvedValueOnce([]); // Empty = conflict

      await birthdayService.handleUserUpdate(userId, oldUser, newUser);

      expect(mockTx.insert).toHaveBeenCalled();
      expect(mockAddFn).not.toHaveBeenCalled(); // Should not add to queue if record already exists
    });
  });

  describe('Case 3: Birthday changed away from today', () => {
    it('should cancel BullMQ job and delete old record when old birthday was today', async () => {
      const userId = 'user-123';
      const queueRecordId = 'queue-record-1';
      const bullmqJobId = `birthday-${userId}-2026-01-15`;

      const oldUser: User = {
        id: userId,
        firstName: 'Budi',
        lastName: 'Santoso',
        email: 'budi@example.com',
        birthday: '1990-01-15', // 15 Jan - today
        timezone: 'Asia/Jakarta',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const newUser: User = {
        ...oldUser,
        birthday: '1990-05-20', // 20 May - not today
      };

      mockTx.where.mockResolvedValueOnce([
        {
          id: queueRecordId,
          bullmqJobId,
        },
      ]);
      mockTx.where.mockResolvedValueOnce([{ id: queueRecordId }]);

      await birthdayService.handleUserUpdate(userId, oldUser, newUser);

      expect(mockDb.transaction).toHaveBeenCalled();
      expect(mockTx.delete).toHaveBeenCalled();
      expect(mockTx.insert).not.toHaveBeenCalled();
      expect(mockAddFn).not.toHaveBeenCalled(); // Should not add to queue when deleting
    });
  });

  describe('Case 4: Timezone changed affecting birthday hour', () => {
    it('should create new record when birthday hour reached in new timezone', async () => {
      const userId = 'user-123';

      const oldUser: User = {
        id: userId,
        firstName: 'Budi',
        lastName: 'Santoso',
        email: 'budi@example.com',
        birthday: '1990-01-15',
        timezone: 'Asia/Jakarta', // WIB (UTC+7)
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const newUser: User = {
        ...oldUser,
        timezone: 'Asia/Tokyo', // JST (UTC+9) - 2 hours ahead
      };

      // Mock: birthday hour has NOT passed yet (return false)
      // This allows new record to be created
      const { hasBirthdayHourPassedToday } = await import('@/utils/timezone');
      vi.mocked(hasBirthdayHourPassedToday).mockReturnValue(false);

      mockTx.where.mockResolvedValueOnce([]);
      mockTx.returning.mockResolvedValueOnce([{ id: 'queue-record-new' }]);

      await birthdayService.handleUserUpdate(userId, oldUser, newUser);

      expect(mockDb.transaction).toHaveBeenCalled();
      expect(mockTx.insert).toHaveBeenCalled();
      expect(mockAddFn).toHaveBeenCalledTimes(1); // Should add to queue for new timezone
    });
  });

  describe('Case 5: Both birthday and timezone changed', () => {
    it('should cancel old and create new when appropriate', async () => {
      const userId = 'user-123';
      const oldQueueRecordId = 'queue-record-old';

      const oldUser: User = {
        id: userId,
        firstName: 'Budi',
        lastName: 'Santoso',
        email: 'budi@example.com',
        birthday: '1990-01-15',
        timezone: 'Asia/Jakarta',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const newUser: User = {
        ...oldUser,
        birthday: '1990-12-25',
        timezone: 'Asia/Tokyo',
      };

      mockTx.where.mockResolvedValueOnce([
        { id: oldQueueRecordId, bullmqJobId: `birthday-${userId}-2026-01-15` },
      ]);
      mockTx.where.mockResolvedValueOnce([{ id: oldQueueRecordId }]);

      await birthdayService.handleUserUpdate(userId, oldUser, newUser);

      expect(mockTx.delete).toHaveBeenCalled();
      expect(mockTx.insert).not.toHaveBeenCalled();
      expect(mockAddFn).not.toHaveBeenCalled(); // Should not add to queue when deleting old
    });
  });

  describe('Edge Cases', () => {
    it('should handle multiple old records gracefully', async () => {
      const userId = 'user-123';

      const oldUser: User = {
        id: userId,
        firstName: 'Budi',
        lastName: 'Santoso',
        email: 'budi@example.com',
        birthday: '1990-01-15',
        timezone: 'Asia/Jakarta',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const newUser: User = {
        ...oldUser,
        birthday: '1990-05-20',
      };

      mockTx.where.mockResolvedValueOnce([
        { id: 'record-1', bullmqJobId: 'job-1' },
        { id: 'record-2', bullmqJobId: 'job-2' },
        { id: 'record-3', bullmqJobId: 'job-3' },
      ]);
      mockTx.where.mockResolvedValueOnce([
        { id: 'record-1' },
        { id: 'record-2' },
        { id: 'record-3' },
      ]);

      await birthdayService.handleUserUpdate(userId, oldUser, newUser);

      expect(mockTx.delete).toHaveBeenCalled();
    });

    it('should handle records without BullMQ job ID', async () => {
      const userId = 'user-123';

      const oldUser: User = {
        id: userId,
        firstName: 'Budi',
        lastName: 'Santoso',
        email: 'budi@example.com',
        birthday: '1990-01-15',
        timezone: 'Asia/Jakarta',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const newUser: User = {
        ...oldUser,
        birthday: '1990-05-20',
      };

      mockTx.where.mockResolvedValueOnce([{ id: 'record-1', bullmqJobId: null }]);
      mockTx.where.mockResolvedValueOnce([{ id: 'record-1' }]);

      await birthdayService.handleUserUpdate(userId, oldUser, newUser);

      expect(mockTx.delete).toHaveBeenCalled();
    });

    it('should handle transaction rollback on error', async () => {
      const userId = 'user-123';

      const oldUser: User = {
        id: userId,
        firstName: 'Budi',
        lastName: 'Santoso',
        email: 'budi@example.com',
        birthday: '1990-01-15',
        timezone: 'Asia/Jakarta',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const newUser: User = {
        ...oldUser,
        birthday: '1990-05-20',
      };

      mockTx.where.mockRejectedValueOnce(new Error('Database error'));

      await expect(birthdayService.handleUserUpdate(userId, oldUser, newUser)).rejects.toThrow(
        'Database error',
      );
    });
  });

  describe('Case 6: Birthday hour already passed', () => {
    it('should not create message when birthday hour has passed today', async () => {
      const userId = 'user-123';
      const oldUser: User = {
        id: userId,
        firstName: 'Budi',
        lastName: 'Santoso',
        email: 'budi@example.com',
        birthday: '1990-05-20',
        timezone: 'Asia/Jakarta',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const newUser: User = {
        ...oldUser,
        birthday: '1990-01-15', // Birthday is today
      };

      // Mock: birthday hour HAS passed (return true)
      // This should prevent new record from being created
      const { hasBirthdayHourPassedToday } = await import('@/utils/timezone');
      vi.mocked(hasBirthdayHourPassedToday).mockReturnValue(true);

      await birthdayService.handleUserUpdate(userId, oldUser, newUser);

      // Should not create new record or add to queue
      expect(mockTx.insert).not.toHaveBeenCalled();
      expect(mockAddFn).not.toHaveBeenCalled();
    });

    it('should cancel old job when birthday changed and old hour has passed', async () => {
      const userId = 'user-123';
      const queueRecordId = 'queue-record-1';
      const bullmqJobId = `birthday-${userId}-2026-01-15`;

      const oldUser: User = {
        id: userId,
        firstName: 'Budi',
        lastName: 'Santoso',
        email: 'budi@example.com',
        birthday: '1990-01-15', // Birthday is today
        timezone: 'Asia/Jakarta',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const newUser: User = {
        ...oldUser,
        birthday: '1990-05-20', // Birthday changed
      };

      // Mock: old birthday hour HAS passed (return true)
      const { hasBirthdayHourPassedToday } = await import('@/utils/timezone');
      vi.mocked(hasBirthdayHourPassedToday).mockReturnValue(true);

      mockTx.where.mockResolvedValueOnce([{ id: queueRecordId, bullmqJobId }]);
      mockTx.where.mockResolvedValueOnce([{ id: queueRecordId }]);

      await birthdayService.handleUserUpdate(userId, oldUser, newUser);

      // Should not delete old record because hour has passed (message was already sent)
      expect(mockTx.delete).not.toHaveBeenCalled();
      expect(mockTx.insert).not.toHaveBeenCalled();
      expect(mockAddFn).not.toHaveBeenCalled();
    });
  });
});

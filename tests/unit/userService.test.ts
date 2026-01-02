import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@/db/schema/users';
import { userService } from '@/services/userService';

// Mock BullMQ Queue
const mockJobInstances: Map<string, { id: string; remove: () => Promise<void> }> = new Map();
const mockGetJobFn = vi.fn();
const mockJobRemoveFn = vi.fn().mockResolvedValue(undefined);

vi.mock('bullmq', async () => {
  const actual = await vi.importActual<typeof import('bullmq')>('bullmq');
  return {
    ...actual,
    Queue: class {
      async getJob(id: string) {
        return mockGetJobFn(id);
      }
    },
  };
});

// Mock database
const mockUserInstances = new Map<string, User>();
const mockInsertChain = {
  values: vi.fn(() => mockInsertChain),
  returning: vi.fn(),
};
const mockUpdateChain = {
  set: vi.fn(() => mockUpdateChain),
  where: vi.fn(() => mockUpdateChain),
  returning: vi.fn(),
};
const mockSelectChain = {
  from: vi.fn(),
  where: vi.fn(),
};
const mockDeleteChain = {
  where: vi.fn(() => mockDeleteChain),
  returning: vi.fn(),
};

vi.mock('@/config/database', () => ({
  db: {
    insert: vi.fn(() => mockInsertChain),
    select: vi.fn(() => mockSelectChain),
    update: vi.fn(() => mockUpdateChain),
    delete: vi.fn(() => mockDeleteChain),
  },
}));

// Mock birthday service
vi.mock('@/services/birthdayService', () => ({
  birthdayService: {
    handleUserUpdate: vi.fn().mockResolvedValue(undefined),
  },
}));

describe('UserService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-15T09:00:00Z'));

    mockUserInstances.clear();
    mockInsertChain.values.mockReset();
    mockInsertChain.returning.mockReset();
    mockUpdateChain.set.mockReset();
    mockUpdateChain.where.mockReset();
    mockUpdateChain.returning.mockReset();
    mockSelectChain.from.mockReset();
    mockSelectChain.where.mockReset();
    mockDeleteChain.where.mockReset();
    mockDeleteChain.returning.mockReset();
    mockGetJobFn.mockReset();
    mockJobRemoveFn.mockReset();

    mockGetJobFn.mockImplementation((id: string) => {
      const job = { id, remove: mockJobRemoveFn };
      mockJobInstances.set(id, job);
      return job;
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    mockJobInstances.clear();
  });

  describe('createUser', () => {
    it('should create a new user successfully', async () => {
      const input = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        birthday: '1990-05-15',
        timezone: 'America/New_York',
      };

      const mockUser: User = {
        id: 'user-123',
        ...input,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockInsertChain.values.mockReturnValue(mockInsertChain);
      mockInsertChain.returning.mockResolvedValue([mockUser]);

      const result = await userService.createUser(input);

      expect(result).toEqual(mockUser);
      expect(mockInsertChain.values).toHaveBeenCalledWith({
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        birthday: '1990-05-15',
        timezone: 'America/New_York',
      });
      expect(mockInsertChain.returning).toHaveBeenCalled();
    });

    it('should throw error when database fails to create user', async () => {
      const input = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        birthday: '1990-05-15',
        timezone: 'America/New_York',
      };

      mockInsertChain.values.mockReturnValue(mockInsertChain);
      mockInsertChain.returning.mockResolvedValue([]);

      await expect(userService.createUser(input)).rejects.toThrow('Failed to create user');
    });

    it('should handle different timezones correctly', async () => {
      const timezones = ['Asia/Jakarta', 'Europe/London', 'Asia/Tokyo', 'UTC'];

      for (const timezone of timezones) {
        mockInsertChain.values.mockReturnValue(mockInsertChain);
        mockInsertChain.returning.mockResolvedValue([
          {
            id: `user-${timezone}`,
            firstName: 'John',
            lastName: 'Doe',
            email: `john+${timezone}@example.com`,
            birthday: '1990-05-15',
            timezone,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ]);

        const result = await userService.createUser({
          firstName: 'John',
          lastName: 'Doe',
          email: `john+${timezone}@example.com`,
          birthday: '1990-05-15',
          timezone,
        });

        expect(result.timezone).toBe(timezone);
      }
    });
  });

  describe('getUserById', () => {
    it('should return user when found by id', async () => {
      const mockUser: User = {
        id: 'user-123',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        birthday: '1990-05-15',
        timezone: 'America/New_York',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockSelectChain.from.mockReturnValue(mockSelectChain);
      mockSelectChain.where.mockResolvedValue([mockUser]);

      const result = await userService.getUserById('user-123');

      expect(result).toEqual(mockUser);
    });

    it('should return null when user not found', async () => {
      mockSelectChain.from.mockReturnValue(mockSelectChain);
      mockSelectChain.where.mockResolvedValue([]);

      const result = await userService.getUserById('non-existent-id');

      expect(result).toBeNull();
    });

    it('should handle empty user id', async () => {
      mockSelectChain.from.mockReturnValue(mockSelectChain);
      mockSelectChain.where.mockResolvedValue([]);

      const result = await userService.getUserById('');

      expect(result).toBeNull();
    });
  });

  describe('getUserByEmail', () => {
    it('should return user when found by email', async () => {
      const mockUser: User = {
        id: 'user-123',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        birthday: '1990-05-15',
        timezone: 'America/New_York',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockSelectChain.from.mockReturnValue(mockSelectChain);
      mockSelectChain.where.mockResolvedValue([mockUser]);

      const result = await userService.getUserByEmail('john@example.com');

      expect(result).toEqual(mockUser);
    });

    it('should return null when user not found by email', async () => {
      mockSelectChain.from.mockReturnValue(mockSelectChain);
      mockSelectChain.where.mockResolvedValue([]);

      const result = await userService.getUserByEmail('nonexistent@example.com');

      expect(result).toBeNull();
    });

    it('should handle case-insensitive email lookup', async () => {
      const mockUser: User = {
        id: 'user-123',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        birthday: '1990-05-15',
        timezone: 'America/New_York',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockSelectChain.from.mockReturnValue(mockSelectChain);
      mockSelectChain.where.mockResolvedValue([mockUser]);

      const result = await userService.getUserByEmail('JOHN@EXAMPLE.COM');

      expect(result).toEqual(mockUser);
    });
  });

  describe('updateUser', () => {
    it('should update user successfully', async () => {
      const oldUser: User = {
        id: 'user-123',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        birthday: '1990-05-15',
        timezone: 'America/New_York',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const updatedUser: User = {
        ...oldUser,
        firstName: 'Jane',
        updatedAt: new Date(),
      };

      const { birthdayService: mockBirthdayService } = await import('@/services/birthdayService');

      mockSelectChain.from.mockReturnValue(mockSelectChain);
      mockSelectChain.where.mockResolvedValue([oldUser]);
      mockUpdateChain.set.mockReturnValue(mockUpdateChain);
      mockUpdateChain.where.mockReturnValue(mockUpdateChain);
      mockUpdateChain.returning.mockResolvedValue([updatedUser]);

      const result = await userService.updateUser('user-123', { firstName: 'Jane' });

      expect(result).toEqual(updatedUser);
      expect(mockUpdateChain.set).toHaveBeenCalledWith(
        expect.objectContaining({
          firstName: 'Jane',
        }),
      );
      expect(mockBirthdayService.handleUserUpdate).toHaveBeenCalledWith(
        'user-123',
        oldUser,
        updatedUser,
      );
    });

    it('should return null when user not found', async () => {
      mockSelectChain.from.mockReturnValue(mockSelectChain);
      mockSelectChain.where.mockResolvedValue([]);

      const result = await userService.updateUser('non-existent-id', { firstName: 'Jane' });

      expect(result).toBeNull();
    });

    it('should handle partial updates', async () => {
      const oldUser: User = {
        id: 'user-123',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        birthday: '1990-05-15',
        timezone: 'America/New_York',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const updatedUser: User = {
        ...oldUser,
        email: 'jane@example.com',
        updatedAt: new Date(),
      };

      mockSelectChain.from.mockReturnValue(mockSelectChain);
      mockSelectChain.where.mockResolvedValue([oldUser]);
      mockUpdateChain.set.mockReturnValue(mockUpdateChain);
      mockUpdateChain.where.mockReturnValue(mockUpdateChain);
      mockUpdateChain.returning.mockResolvedValue([updatedUser]);

      const result = await userService.updateUser('user-123', { email: 'jane@example.com' });

      expect(result?.email).toBe('jane@example.com');
      expect(result?.firstName).toBe('John'); // unchanged
    });

    it('should update birthday and trigger birthday service', async () => {
      const oldUser: User = {
        id: 'user-123',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        birthday: '1990-05-15',
        timezone: 'America/New_York',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const updatedUser: User = {
        ...oldUser,
        birthday: '1990-06-20',
        updatedAt: new Date(),
      };

      const { birthdayService: mockBirthdayService } = await import('@/services/birthdayService');

      mockSelectChain.from.mockReturnValue(mockSelectChain);
      mockSelectChain.where.mockResolvedValue([oldUser]);
      mockUpdateChain.set.mockReturnValue(mockUpdateChain);
      mockUpdateChain.where.mockReturnValue(mockUpdateChain);
      mockUpdateChain.returning.mockResolvedValue([updatedUser]);

      await userService.updateUser('user-123', { birthday: '1990-06-20' });

      expect(mockBirthdayService.handleUserUpdate).toHaveBeenCalledWith(
        'user-123',
        oldUser,
        updatedUser,
      );
    });

    it('should update timezone and trigger birthday service', async () => {
      const oldUser: User = {
        id: 'user-123',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        birthday: '1990-05-15',
        timezone: 'America/New_York',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const updatedUser: User = {
        ...oldUser,
        timezone: 'Asia/Tokyo',
        updatedAt: new Date(),
      };

      const { birthdayService: mockBirthdayService } = await import('@/services/birthdayService');

      mockSelectChain.from.mockReturnValue(mockSelectChain);
      mockSelectChain.where.mockResolvedValue([oldUser]);
      mockUpdateChain.set.mockReturnValue(mockUpdateChain);
      mockUpdateChain.where.mockReturnValue(mockUpdateChain);
      mockUpdateChain.returning.mockResolvedValue([updatedUser]);

      await userService.updateUser('user-123', { timezone: 'Asia/Tokyo' });

      expect(mockBirthdayService.handleUserUpdate).toHaveBeenCalledWith(
        'user-123',
        oldUser,
        updatedUser,
      );
    });
  });

  describe('getAllUsers', () => {
    it('should return all users', async () => {
      const mockUsers: User[] = [
        {
          id: 'user-1',
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@example.com',
          birthday: '1990-05-15',
          timezone: 'America/New_York',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: 'user-2',
          firstName: 'Jane',
          lastName: 'Smith',
          email: 'jane@example.com',
          birthday: '1992-06-20',
          timezone: 'Asia/Tokyo',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      mockSelectChain.from.mockResolvedValue(mockUsers);

      const result = await userService.getAllUsers();

      expect(result).toEqual(mockUsers);
      expect(result).toHaveLength(2);
    });

    it('should return empty array when no users exist', async () => {
      mockSelectChain.from.mockResolvedValue([]);

      const result = await userService.getAllUsers();

      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
    });

    it('should handle large result sets', async () => {
      const mockUsers: User[] = Array.from({ length: 100 }, (_, i) => ({
        id: `user-${i}`,
        firstName: `User${i}`,
        lastName: `Test${i}`,
        email: `user${i}@example.com`,
        birthday: '1990-05-15',
        timezone: 'America/New_York',
        createdAt: new Date(),
        updatedAt: new Date(),
      }));

      mockSelectChain.from.mockResolvedValue(mockUsers);

      const result = await userService.getAllUsers();

      expect(result).toHaveLength(100);
    });
  });

  describe('deleteUser', () => {
    it('should delete user and cancel pending BullMQ jobs', async () => {
      const userId = 'user-123';
      const bullmqJobId = `birthday-${userId}-2026-01-15`;

      const mockChain = { where: vi.fn().mockResolvedValueOnce([{ bullmqJobId }]) };
      mockSelectChain.from.mockReturnValue(mockChain);
      mockDeleteChain.returning.mockResolvedValueOnce([{ id: userId }]);

      const result = await userService.deleteUser(userId);

      expect(result).toBe(true);
      expect(mockGetJobFn).toHaveBeenCalledWith(bullmqJobId);
      expect(mockJobRemoveFn).toHaveBeenCalledTimes(1);
    });

    it('should handle multiple message queue records for same user', async () => {
      const userId = 'user-123';

      const mockChain = {
        where: vi
          .fn()
          .mockResolvedValueOnce([
            { bullmqJobId: 'job-1' },
            { bullmqJobId: 'job-2' },
            { bullmqJobId: 'job-3' },
          ]),
      };
      mockSelectChain.from.mockReturnValue(mockChain);
      mockDeleteChain.returning.mockResolvedValueOnce([{ id: userId }]);

      const result = await userService.deleteUser(userId);

      expect(result).toBe(true);
      expect(mockGetJobFn).toHaveBeenCalledTimes(3);
      expect(mockJobRemoveFn).toHaveBeenCalledTimes(3);
    });

    it('should handle records without BullMQ job ID', async () => {
      const userId = 'user-123';

      const mockChain = { where: vi.fn().mockResolvedValueOnce([{ bullmqJobId: null }]) };
      mockSelectChain.from.mockReturnValue(mockChain);
      mockDeleteChain.returning.mockResolvedValueOnce([{ id: userId }]);

      const result = await userService.deleteUser(userId);

      expect(result).toBe(true);
      expect(mockGetJobFn).not.toHaveBeenCalled();
      expect(mockJobRemoveFn).not.toHaveBeenCalled();
    });

    it('should handle empty message queue records', async () => {
      const userId = 'user-123';

      const mockChain = { where: vi.fn().mockResolvedValueOnce([]) };
      mockSelectChain.from.mockReturnValue(mockChain);
      mockDeleteChain.returning.mockResolvedValueOnce([{ id: userId }]);

      const result = await userService.deleteUser(userId);

      expect(result).toBe(true);
      expect(mockGetJobFn).not.toHaveBeenCalled();
    });

    it('should return false when user not found', async () => {
      const userId = 'user-123';

      const mockChain = { where: vi.fn().mockResolvedValueOnce([]) };
      mockSelectChain.from.mockReturnValue(mockChain);
      mockDeleteChain.returning.mockResolvedValueOnce([]);

      const result = await userService.deleteUser(userId);

      expect(result).toBe(false);
    });

    it('should continue deleting user even if BullMQ job cancellation fails', async () => {
      const userId = 'user-123';
      const bullmqJobId = `birthday-${userId}-2026-01-15`;

      const mockChain = { where: vi.fn().mockResolvedValueOnce([{ bullmqJobId }]) };
      mockSelectChain.from.mockReturnValue(mockChain);
      mockGetJobFn.mockRejectedValueOnce(new Error('Redis connection error'));
      mockDeleteChain.returning.mockResolvedValueOnce([{ id: userId }]);

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

      const result = await userService.deleteUser(userId);

      expect(result).toBe(true);
      expect(consoleSpy).toHaveBeenCalled();
      expect(consoleSpy.mock.calls[0]?.[0]).toContain('⚠️ Failed to cancel BullMQ job');

      consoleSpy.mockRestore();
    });

    it('should handle missing job in BullMQ gracefully', async () => {
      const userId = 'user-123';
      const bullmqJobId = `birthday-${userId}-2026-01-15`;

      const mockChain = { where: vi.fn().mockResolvedValueOnce([{ bullmqJobId }]) };
      mockSelectChain.from.mockReturnValue(mockChain);
      mockGetJobFn.mockResolvedValueOnce(undefined);
      mockDeleteChain.returning.mockResolvedValueOnce([{ id: userId }]);

      const result = await userService.deleteUser(userId);

      expect(result).toBe(true);
      expect(mockJobRemoveFn).not.toHaveBeenCalled();
    });
  });
});

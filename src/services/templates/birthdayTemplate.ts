import type { User } from '@/db/schema/users';
import { isBirthdayToday } from '@/utils/timezone';
import type { IMessageTemplate } from '../messageService';

/**
 * Birthday Message Template
 * Generates birthday messages and checks if a birthday is due today
 */
export class BirthdayTemplate implements IMessageTemplate {
  generateMessage(user: User): string {
    const fullName = `${user.firstName} ${user.lastName}`;
    return `Hey, ${fullName} it's your birthday`;
  }

  generateJobId(userId: string, dateStr: string): string {
    return `birthday-${userId}-${dateStr}`;
  }

  isDueToday(user: User): boolean {
    return isBirthdayToday(user.birthday, user.timezone);
  }
}

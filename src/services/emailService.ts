import type { AxiosError } from 'axios';
import axios from 'axios';
import { env } from '@/config/env';
import type { SendEmailRequest, SendEmailResponse } from '@/types/index';

export class EmailService {
  private readonly baseUrl: string;

  constructor(baseUrl?: string) {
    this.baseUrl = baseUrl || env.EMAIL_SERVICE_URL;
  }

  /**
   * Send an email
   * Retry logic is handled by BullMQ at the job level
   */
  async sendEmail(request: SendEmailRequest): Promise<SendEmailResponse> {
    try {
      const response = await axios.post<SendEmailResponse>(this.baseUrl, request, {
        timeout: 10000, // 10 second timeout
        headers: {
          'Content-Type': 'application/json',
        },
      });
      console.log(`Email sent to ${request.email} successfully`);
      return response.data;
    } catch (error) {
      const axiosError = error as AxiosError;

      if (axiosError.response) {
        // Server responded with error status
        throw new Error(
          `Email service error: ${axiosError.response.status} - ${JSON.stringify(axiosError.response.data)}`,
        );
      } else if (axiosError.code === 'ECONNABORTED') {
        throw new Error('Email service timeout');
      } else if (axiosError.code === 'ECONNREFUSED') {
        throw new Error('Email service unavailable');
      }

      throw error;
    }
  }
}

// Singleton instance
export const emailService = new EmailService();

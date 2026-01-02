import axios from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EmailService } from '@/services/emailService';

// Mock axios
vi.mock('axios');

describe('EmailService', () => {
  let emailService: EmailService;

  beforeEach(() => {
    vi.clearAllMocks();
    emailService = new EmailService('http://mock-email-service.com/api/send');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('sendEmail', () => {
    it('should send email successfully', async () => {
      const mockResponse = { success: true, messageId: 'msg-123' };
      vi.mocked(axios.post).mockResolvedValue({ data: mockResponse });

      const request = {
        email: 'test@example.com',
        message: 'Hello World',
      };

      const result = await emailService.sendEmail(request);

      expect(result).toEqual(mockResponse);
      expect(axios.post).toHaveBeenCalledWith(
        'http://mock-email-service.com/api/send',
        request,
        expect.objectContaining({
          timeout: 10000,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });

    it('should handle server error response', async () => {
      const mockError = {
        response: {
          status: 400,
          data: { error: 'Invalid email address' },
        },
      };
      vi.mocked(axios.post).mockRejectedValue(mockError);

      const request = {
        email: 'invalid-email',
        message: 'Test',
      };

      await expect(emailService.sendEmail(request)).rejects.toThrow(
        'Email service error: 400 - {"error":"Invalid email address"}',
      );
    });

    it('should handle timeout error', async () => {
      const mockError = {
        code: 'ECONNABORTED',
        message: 'timeout of 10000ms exceeded',
      };
      vi.mocked(axios.post).mockRejectedValue(mockError);

      const request = {
        email: 'test@example.com',
        message: 'Test',
      };

      await expect(emailService.sendEmail(request)).rejects.toThrow('Email service timeout');
    });

    it('should handle connection refused error', async () => {
      const mockError = {
        code: 'ECONNREFUSED',
        message: 'Connection refused',
      };
      vi.mocked(axios.post).mockRejectedValue(mockError);

      const request = {
        email: 'test@example.com',
        message: 'Test',
      };

      await expect(emailService.sendEmail(request)).rejects.toThrow('Email service unavailable');
    });

    it('should handle network error', async () => {
      const mockError = new Error('Network Error');
      vi.mocked(axios.post).mockRejectedValue(mockError);

      const request = {
        email: 'test@example.com',
        message: 'Test',
      };

      await expect(emailService.sendEmail(request)).rejects.toThrow('Network Error');
    });

    it('should handle 500 internal server error', async () => {
      const mockError = {
        response: {
          status: 500,
          data: { error: 'Internal server error' },
        },
      };
      vi.mocked(axios.post).mockRejectedValue(mockError);

      const request = {
        email: 'test@example.com',
        message: 'Test',
      };

      await expect(emailService.sendEmail(request)).rejects.toThrow(
        'Email service error: 500 - {"error":"Internal server error"}',
      );
    });

    it('should handle 404 not found', async () => {
      const mockError = {
        response: {
          status: 404,
          data: { error: 'Endpoint not found' },
        },
      };
      vi.mocked(axios.post).mockRejectedValue(mockError);

      const request = {
        email: 'test@example.com',
        message: 'Test',
      };

      await expect(emailService.sendEmail(request)).rejects.toThrow(
        'Email service error: 404 - {"error":"Endpoint not found"}',
      );
    });

    it('should use default baseUrl from env when not provided', async () => {
      vi.clearAllMocks();
      vi.mock('axios');

      const defaultService = new EmailService();
      const mockResponse = { success: true };
      vi.mocked(axios.post).mockResolvedValue({ data: mockResponse });

      const request = {
        email: 'test@example.com',
        message: 'Test',
      };

      await defaultService.sendEmail(request);

      expect(axios.post).toHaveBeenCalled();
      const callArgs = vi.mocked(axios.post).mock.calls[0];
      expect(callArgs?.[0]).toMatch(/^https?:\/\//); // Should be a valid URL
    });
  });
});

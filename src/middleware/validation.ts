import type { NextFunction, Request, Response } from 'express';
import { type ZodError, type ZodType, z } from 'zod';
import { AppError } from './errorHandler.js';

export function validateBody<T extends ZodType>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const zodError = error as ZodError;
        const messages = zodError.issues.map((e) => `${e.path.join('.')}: ${e.message}`).join(', ');
        next(new AppError(messages, 400));
      } else {
        next(error);
      }
    }
  };
}

export function validateParams<T extends ZodType>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      const parsed = schema.parse(req.params);
      req.params = parsed as typeof req.params;
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const zodError = error as ZodError;
        const messages = zodError.issues.map((e) => `${e.path.join('.')}: ${e.message}`).join(', ');
        next(new AppError(messages, 400));
      } else {
        next(error);
      }
    }
  };
}

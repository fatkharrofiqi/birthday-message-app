import type { NextFunction, Request, Response } from 'express';
import { AppError } from '@/middleware/errorHandler.js';
import { userService } from '@/services/userService.js';
import type {
  ApiResponse,
  CreateUserInput,
  UpdateUserInput,
  UserResponse,
} from '../types/index.js';

export class UserController {
  /**
   * POST /user - Create a new user
   */
  async createUser(
    req: Request<object, ApiResponse<UserResponse>, CreateUserInput>,
    res: Response<ApiResponse<UserResponse>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      // Check if email already exists
      const existingUser = await userService.getUserByEmail(req.body.email);
      if (existingUser) {
        throw new AppError('User with this email already exists', 409);
      }

      const user = await userService.createUser(req.body);

      res.status(201).json({
        success: true,
        data: {
          ...user,
          createdAt: user.createdAt.toISOString(),
          updatedAt: user.updatedAt.toISOString(),
        },
        message: 'User created successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /user/:id - Get a user by ID
   */
  async getUser(
    req: Request<{ id: string }>,
    res: Response<ApiResponse<UserResponse>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const user = await userService.getUserById(req.params.id);

      if (!user) {
        throw new AppError('User not found', 404);
      }

      res.json({
        success: true,
        data: {
          ...user,
          createdAt: user.createdAt.toISOString(),
          updatedAt: user.updatedAt.toISOString(),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /user/:id - Update a user
   */
  async updateUser(
    req: Request<{ id: string }, ApiResponse<UserResponse>, UpdateUserInput>,
    res: Response<ApiResponse<UserResponse>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      // Check if updating email and it conflicts
      if (req.body.email) {
        const existingUser = await userService.getUserByEmail(req.body.email);
        if (existingUser && existingUser.id !== req.params.id) {
          throw new AppError('User with this email already exists', 409);
        }
      }

      const user = await userService.updateUser(req.params.id, req.body);

      if (!user) {
        throw new AppError('User not found', 404);
      }

      res.json({
        success: true,
        data: {
          ...user,
          createdAt: user.createdAt.toISOString(),
          updatedAt: user.updatedAt.toISOString(),
        },
        message: 'User updated successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /user/:id - Delete a user
   */
  async deleteUser(
    req: Request<{ id: string }>,
    res: Response<ApiResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const deleted = await userService.deleteUser(req.params.id);

      if (!deleted) {
        throw new AppError('User not found', 404);
      }

      res.json({
        success: true,
        message: 'User deleted successfully',
      });
    } catch (error) {
      next(error);
    }
  }
}

export const userController = new UserController();

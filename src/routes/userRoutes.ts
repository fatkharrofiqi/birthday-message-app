import { Router, type Router as RouterType } from 'express';
import { z } from 'zod';
import { userController } from '../controllers/userController.js';
import { validateBody, validateParams } from '../middleware/validation.js';
import { createUserSchema, updateUserSchema } from '../types/index.js';

const router: RouterType = Router();

const idParamSchema = z.object({
  id: z.uuid(),
});

// POST /user - Create user
router.post('/', validateBody(createUserSchema), userController.createUser.bind(userController));

// GET /user/:id - Get user by ID
router.get('/:id', validateParams(idParamSchema), userController.getUser.bind(userController));

// PUT /user/:id - Update user (bonus)
router.put(
  '/:id',
  validateParams(idParamSchema),
  validateBody(updateUserSchema),
  userController.updateUser.bind(userController),
);

// DELETE /user/:id - Delete user
router.delete(
  '/:id',
  validateParams(idParamSchema),
  userController.deleteUser.bind(userController),
);

export default router;

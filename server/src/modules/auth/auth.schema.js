import { z } from 'zod';

const email = z.string().trim().toLowerCase().email('Enter a valid email');
const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters'); // bcrypt limit

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required').max(72),
});

export const inviteSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(80),
  email,
  role: z.enum(['ADMIN', 'TECHNICIAN']).default('TECHNICIAN'),
  speciality: z.string().trim().max(80).optional(),
});

export const updateMeSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  notificationPrefs: z
    .object({
      newJob: z.boolean(),
      critical: z.boolean(),
      serviceDue: z.boolean(),
    })
    .optional(),
});

export const acceptInviteSchema = z.object({
  token: z.string().min(10, 'Invite token is required'),
  password,
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z.object({
  token: z.string().min(10),
  password,
});

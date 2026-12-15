'use strict';

/**
 * Shared Zod v4 Runtime Validation Contracts (Pure CommonJS).
 */

const { z } = require('zod');

const PrioritySchema = z.enum(['low', 'normal', 'high']);

const SubtaskInputSchema = z.union([
  z.string(),
  z.object({
    id: z.string().optional(),
    title: z.string(),
    completed: z.boolean().optional(),
  }),
]);

const CreateCategoryBodySchema = z
  .object({
    id: z.string().max(128).optional(),
    name: z.string().trim().min(1, 'Kategori adı gereklidir.').max(200),
    color: z.string().max(64).optional(),
    pinned: z.boolean().optional(),
  })
  .passthrough();

const UpdateCategoryBodySchema = z
  .object({
    name: z.string().max(200).optional(),
    color: z.string().max(64).optional(),
    pinned: z.boolean().optional(),
  })
  .passthrough();

const ReorderIdsBodySchema = z
  .object({
    orderedIds: z.array(z.unknown()),
  })
  .passthrough();

const CreateTodoBodySchema = z
  .object({
    id: z.string().max(128).optional(),
    title: z.string().trim().min(1, 'Görev başlığı gereklidir.').max(500),
    notes: z.string().max(50_000).optional(),
    completed: z.boolean().optional(),
    important: z.boolean().optional(),
    pinned: z.boolean().optional(),
    priority: z.unknown().optional(),
    startDate: z.string().nullable().optional(),
    dueDate: z.string().nullable().optional(),
    dueTime: z.string().nullable().optional(),
    tags: z.array(z.unknown()).optional(),
    categoryId: z.string().nullable().optional(),
    subtasks: z.array(SubtaskInputSchema).optional(),
  })
  .passthrough();

const UpdateTodoBodySchema = z
  .object({
    title: z.string().max(500).optional(),
    notes: z.string().max(50_000).optional(),
    completed: z.boolean().optional(),
    important: z.boolean().optional(),
    pinned: z.boolean().optional(),
    priority: z.unknown().optional(),
    startDate: z.string().nullable().optional(),
    dueDate: z.string().nullable().optional(),
    dueTime: z.string().nullable().optional(),
    tags: z.array(z.unknown()).optional(),
    categoryId: z.string().nullable().optional(),
  })
  .passthrough();

const CreateSubtaskBodySchema = z
  .object({
    title: z.string().trim().min(1, 'Alt görev başlığı gereklidir.').max(500),
  })
  .passthrough();

const UpdateSubtaskBodySchema = z
  .object({
    title: z.string().max(500).optional(),
    completed: z.boolean().optional(),
  })
  .passthrough();

const SettingsPatchBodySchema = z.record(z.string(), z.unknown());

const CrashReportBodySchema = z.object({
  source: z.string().trim().min(1).max(64).default('renderer'),
  name: z.string().max(128).optional(),
  message: z.string().max(2000),
  stack: z.string().max(10_000).optional(),
  componentStack: z.string().max(10_000).optional(),
  context: z.record(z.string(), z.unknown()).optional(),
});

const AppLockTypeSchema = z.enum(['pin4', 'pin6', 'pin8', 'password']);
const AppLockAutoLockMinutesSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(5),
  z.literal(15),
  z.literal(30),
  z.literal(60),
]);

const AppLockSetupBodySchema = z
  .object({
    type: AppLockTypeSchema,
    secret: z.string().min(4).max(128),
    autoLockMinutes: AppLockAutoLockMinutesSchema.optional(),
    lockOnMinimize: z.boolean().optional(),
  })
  .strict();

const AppLockVerifyBodySchema = z
  .object({
    secret: z.string().min(1).max(128),
  })
  .strict();

const AppLockChangeBodySchema = z
  .object({
    currentSecret: z.string().min(1).max(128),
    type: AppLockTypeSchema,
    newSecret: z.string().min(4).max(128),
  })
  .strict();

const AppLockDisableBodySchema = z
  .object({
    currentSecret: z.string().min(1).max(128),
  })
  .strict();

const AppLockRecoverBodySchema = z
  .object({
    recoveryCode: z.string().min(4).max(64),
  })
  .strict();

const AppLockConfigBodySchema = z
  .object({
    autoLockMinutes: AppLockAutoLockMinutesSchema.optional(),
    lockOnMinimize: z.boolean().optional(),
  })
  .strict();

module.exports = {
  z,
  PrioritySchema,
  SubtaskInputSchema,
  CreateCategoryBodySchema,
  UpdateCategoryBodySchema,
  ReorderIdsBodySchema,
  CreateTodoBodySchema,
  UpdateTodoBodySchema,
  CreateSubtaskBodySchema,
  UpdateSubtaskBodySchema,
  SettingsPatchBodySchema,
  CrashReportBodySchema,
  AppLockSetupBodySchema,
  AppLockVerifyBodySchema,
  AppLockChangeBodySchema,
  AppLockDisableBodySchema,
  AppLockRecoverBodySchema,
  AppLockConfigBodySchema,
};

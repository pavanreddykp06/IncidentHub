import { z } from 'zod';
import { paginationFields } from '../incidents/validation.js';
import { roles, userManagementRepository } from '../models/user.js';

const listSchema = z.strictObject({
  ...paginationFields,
  search: z.string().trim().min(1).max(100).optional(),
  role: z.enum(roles).optional(),
  active: z.enum(['true', 'false']).transform((value) => value === 'true').optional(),
});
const updateSchema = z.strictObject({ role: z.enum(roles).optional(), active: z.boolean().optional() })
  .refine((changes) => Object.keys(changes).length > 0);
const idSchema = z.string().regex(/^[a-f0-9]{24}$/i).toLowerCase();

function fail(type) {
  throw Object.assign(new Error(), { type });
}

function parse(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) fail('auth.input.invalid');
  return result.data;
}

function managedUser({ _id, name, email, role, active, createdAt, updatedAt }) {
  return { id: _id, name, email, role, active, createdAt, updatedAt };
}

export function createUserManagementService(repository = userManagementRepository) {
  return {
    async list(query) {
      const { search, role, active, page, limit } = parse(listSchema, query);
      const filter = {};
      if (role) filter.role = role;
      if (active !== undefined) filter.active = active;
      if (search) {
        const literal = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        filter.$or = [{ name: literal }, { email: literal }];
      }
      const { items, total } = await repository.listManaged(filter, { skip: (page - 1) * limit, limit });
      return { items: items.map(managedUser), total, page, limit };
    },
    async engineers() {
      const engineers = await repository.listActiveEngineers();
      return { items: engineers.map(({ _id, name }) => ({ id: _id, name })) };
    },
    async update(principal, id, body) {
      id = parse(idSchema, id);
      const changes = parse(updateSchema, body);
      if (id === principal.userId && (changes.active === false || (changes.role && changes.role !== 'Admin'))) {
        fail('admin.user.self.protected');
      }
      const user = await repository.updateManaged(principal, id, changes);
      if (!user) fail('admin.user.not.found');
      return managedUser(user);
    },
  };
}

import { describe, expect, test, vi } from 'vitest'
import { parsePUML } from 'src/commands/generate/shared/parsePUML'
import * as entityParser from 'src/commands/generate/shared/parseEntity'
import * as enumParser from 'src/commands/generate/shared/parseEnum'

describe('parsePUML', () => {
	test('tables are loaded in order', async () => {
		const parsed = await parsePUML('tests/assets/test.puml')
		expect(parsed).toHaveLength(4)
		expect(parsed[0]?.tableName).toBe('settings')
		expect(parsed[1]?.tableName).toBe('users')
		expect(parsed[2]?.tableName).toBe('organizations')
		expect(parsed[3]?.tableName).toBe('organization_user')
	})


	test('Columns are all loaded with snake_case names with correct type', async () => {
		const parsed = await parsePUML('tests/assets/test.puml')
		const usersTable = parsed[1]
		expect(usersTable?.tableName).toBe('users')
		expect(Object.keys(usersTable!.columns).length).toBe(9)
		for (const colName of ['id', 'name', 'password', 'email', 'role', 'hat_color', 'super_power', 'created_at', 'updated_at']) {
			expect(usersTable?.columns[colName]).toBeDefined()
		}
		expect(usersTable?.columns.id?.type).toBe('UUID')
		expect(usersTable?.columns.name?.type).toBe('TEXT')
		expect(usersTable?.columns.password?.type).toBe('TEXT')
		expect(usersTable?.columns.email?.type).toBe('TEXT')
		expect(usersTable?.columns.role?.type).toBe('INTEGER')
		expect(usersTable?.columns.hat_color?.type).toBe('hat_color_enum')
		expect(usersTable?.columns.super_power?.type).toBe('super_power_enum')
		expect(usersTable?.columns.created_at?.type).toBe('TIMESTAMPTZ')
		expect(usersTable?.columns.updated_at?.type).toBe('TIMESTAMPTZ')
	})

	test('Nullable status is detected', async () => {
		const parsed = await parsePUML('tests/assets/test.puml')
		const usersTable = parsed[1]
		expect(usersTable?.tableName).toBe('users')
		expect(usersTable?.columns.id?.nullable, 'Primary key must not be nullable').toBeFalsy()
		expect(usersTable?.columns.name?.nullable, 'Column marked NOT NULL must not be nullable').toBeFalsy()
		expect(usersTable?.columns.email?.nullable, 'Column without NOT NULL must be nullable').toBe(true)
	})

	test('parseEntity is given correct enitities', async () => {
		const spy = vi.spyOn(entityParser, 'parseEntity')
		const parsed = await parsePUML('tests/assets/test.puml')
		expect(spy).toHaveBeenNthCalledWith(1,
			`entity "settings" as settings {
    + id : TEXT [PK]
    + value : TEXT
}`, expect.anything())
		expect(spy).toHaveBeenNthCalledWith(2,
			`entity "users" as users {
    + id: UUID [PK]
	+ name: TEXT NOT NULL
    + password: TEXT NOT NULL
    + email: TEXT
    + role: INTEGER NOT NULL DEFAULT 0
    + hat_color: hat_color_enum
    + super_power: super_power_enum NOT NULL
    + created_at : TIMESTAMPTZ NOT NULL
    + updated_at : TIMESTAMPTZ NOT NULL
}`, expect.anything())
		expect(spy).toHaveBeenNthCalledWith(3,
			`entity "organizations" as organizations {
    + id: UUID [PK]
    + name: TEXT NOT NULL
    + created_at : TIMESTAMPTZ NOT NULL
    + updated_at : TIMESTAMPTZ NOT NULL
}`, expect.anything())
		expect(spy).toHaveBeenNthCalledWith(4,
			`entity "organization_user" as organization_user {
    + organization_id: UUID INDEX FK(organization) [PK]
    + user_id: UUID INDEX FK(users) [PK]
    + created_at : TIMESTAMPTZ NOT NULL
    + updated_at : TIMESTAMPTZ NOT NULL
}`, expect.anything())
	})

	test('returns empty array on invalid filepath', async () => {
		expect(await parsePUML('tests/assets/empty.puml')).toEqual([])
		expect(await parsePUML('tests/assets/invalid.puml')).toEqual([])
		expect(await parsePUML('does not exist.puml')).toEqual([])
	})

})

describe('parseEnum', () => {

	test('parseEnum is given correct enums', async () => {
		const spy = vi.spyOn(enumParser, 'parseEnums')
		const parsed = await parsePUML('tests/assets/test.puml')
		// expect(spy).toHaveBeenCalledTimes(2)
		expect(spy).toHaveBeenNthCalledWith(1,
			[`enum "hat_color_enum" as hat_color_enum {
    red
    green
    blue
}`,
				`enum "super_power_enum" as super_power_enum {
    nothing,
    strenght,
    speed
}`])
	})

})

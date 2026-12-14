import { parseEntity } from "src/commands/generate/shared/parseEntity"
import { describe, test, expect } from "vitest"

    describe('parseEntity', () => {

		test('Table name is correctly extracted', async () => {
            const parsed = parseEntity(
                'entity "SuperSettings" as DifferentName {\n' +
                '    + id : TEXT [PK]\n' +
                '}', {}
            )
            expect(parsed.tableName).toEqual('super_settings')
        })
        test('All columns are ordered and correctly detected', async () => {
            const parsed = parseEntity(
                'entity "settings" as settings {\n' +
                '    + id : TEXT [PK]\n' +
                '    + value : TEXT\n' +
                '    + hello : TEXT\n' +
                '    + world : TEXT\n' +
                '    + bonjour : TEXT\n' +
                '}', {}
            )
            expect(Object.keys(parsed.columns)).toEqual(['id', 'value', 'hello', 'world', 'bonjour'])
        })
        test('value type is correctly detected', async () => {
            const parsed = parseEntity(
                'entity "settings" as settings {\n' +
                '    + id : UUID [PK]\n' +
                '    + value : TEXT\n' +
                '    + hello : INTEGER\n' +
                '    + world : some_random_string\n' +
                '    + bonjour : TIMESTAMPTZ\n' +
                '    + mond : INTEGER[]\n' +
                '}', {}
            )
            expect(Object.values(parsed.columns).map(({type}) => type)).toEqual(['UUID', 'TEXT', 'INTEGER', 'some_random_string', 'TIMESTAMPTZ', 'INTEGER[]'])
        })
		test('Primary keys are indexed, unique and not nullable', async () => {
            const parsed = parseEntity(
                'entity "settings" as settings {\n' +
                '    + id : INTEGER [PK]\n' +
                '}', {}
            )
            expect(parsed.columns.id).toEqual({ type: 'INTEGER', auto: false, primary: true, index: true, unique: true })
        })
		test('Indexed values are detected', async () => {
            const parsed = parseEntity(
                'entity "settings" as settings {\n' +
                '    + id : UUID [PK]\n' +
                '    + a : TEXT INDEX\n' +
                '    + b : TEXT\n' +
                '    + c : TEXT INDEX\n' +
                '}', {}
            )
            expect(parsed.columns.id!.index).toBeTruthy()
            expect(parsed.columns.a!.index).toBeTruthy()
            expect(parsed.columns.b!.index).toBeFalsy()
            expect(parsed.columns.c!.index).toBeTruthy()
        })
		test('Primary keys are detected, even when composite', async () => {
            const parsed = parseEntity(
                'entity "settings" as settings {\n' +
                '    + a_id : UUID [PK]\n' +
                '    + b_id : UUID [PK]\n' +
                '    + c : TEXT\n' +
                '    + d_id : UUID [PK]\n' +
                '}', {}
            )
            expect(parsed.primaryKeys).toEqual(['a_id', 'b_id', 'd_id'])
        })
		test('Default values are detected', async () => {
            const parsed = parseEntity(
                'entity "settings" as settings {\n' +
                '    + id : UUID AUTO [PK]\n' +
                '    + a : TIMESTAMPTZ DEFAULT NOW()\n' +
                '    + b : INTEGER DEFAULT 42\n' +
                '    + c : TEXT\n' +
                '    + created_at : TIMESTAMPTZ AUTO NOT NULL\n' +
                '    + updated_at : TIMESTAMPTZ AUTO NOT NULL\n' +
                '}', {}
            )
            expect(parsed.columns.id!.default, 'Despite the AUTO keyword, no default value must be set').toBeFalsy()
            expect(parsed.columns.a!.default).toEqual('NOW()')
            expect(parsed.columns.b!.default).toEqual('42')
            expect(parsed.columns.c!.default).toBeFalsy()
            expect(parsed.columns.created_at!.default, 'Despite the AUTO keyword, no default value must be set').toBeFalsy()
            expect(parsed.columns.updated_at!.default, 'Despite the AUTO keyword, no default value must be set').toBeFalsy()
        })
		test('Generated values are detected', async () => {
            const parsed = parseEntity(
                'entity "settings" as settings {\n' +
                '    + id : BIGINT AUTO [PK]\n' +
                '    + a : INTEGER\n' +
                '    + b : INTEGER GENERATED ALWAYS AS (a * b) STORED\n' +
                '}', {}
            )
            expect(parsed.columns.id!.generated, 'Despite the auto keyword, the generated value should not be defined').toBeUndefined()
            expect(parsed.columns.b!.generated).toEqual('(a * b)')
        })
		test('Nullable status is detected', async () => {
            const parsed = parseEntity(
                'entity "settings" as settings {\n' +
                '    + id : TEXT [PK]\n' +
                '    + a : TEXT\n' +
                '    + b : TEXT NOT NULL\n' +
                '    + c : TEXT\n' +
                '}', {}
            )
            expect(parsed.columns.id!.nullable).toBeFalsy()
            expect(parsed.columns.a!.nullable).toBeTruthy()
            expect(parsed.columns.b!.nullable).toBeFalsy()
            expect(parsed.columns.c!.nullable).toBeTruthy()
        })
		test('Enum type are detected', async () => {
			const parsed_enums = {my_en: ['wrong option a'], my_enum: ['option a', 'option b']}
            const parsed = parseEntity(
                'entity "settings" as settings {\n' +
                '    + a : my_enum\n' +
                '    + b : my_en\n' +
                '    + c : no_enum\n' +
                '}', parsed_enums
            )
            expect(parsed.columns.a!.enum).toEqual(parsed_enums.my_enum)
            expect(parsed.columns.b!.enum).toEqual(parsed_enums.my_en)
            expect(parsed.columns.c!.enum).toBeUndefined()
        })
        test('Single foreign key is detected', async () => {
            const parsed = parseEntity(
                'entity "settings" as settings {\n' +
                '    + id : TEXT FK(other_table)\n' +
                '    + value : TEXT\n' +
                '}', {}
            )
			expect(parsed.columns.id!.references).toEqual({
				table: 'other_table',
				column: 'id'
			})
        })
        test('Multiple foreign key are detected as separate', async () => {
            const parsed = parseEntity(
                'entity "settings" as settings {\n' +
                '    + a : TEXT FK(other_table)\n' +
                '    + b : TEXT FK(other_table)\n' +
                '    + c : TEXT\n' +
                '    + d : TEXT FK(yet_another_table)\n' +
                '}', {}
            )
			expect(parsed.columns.a!.references).toEqual({
				table: 'other_table',
				column: 'id'
			})
			expect(parsed.columns.b!.references).toEqual({
				table: 'other_table',
				column: 'id'
			})
			expect(parsed.columns.c!.references).toBeUndefined()
			expect(parsed.columns.d!.references).toEqual({
				table: 'yet_another_table',
				column: 'id'
			})
        })
    })

import type { Command } from 'commantor'
import fs from 'fs/promises'
import fs_sync from 'fs'
import path from 'path'
import { parsePUML } from './shared/parsePUML'
import type { ParsedEntity } from './shared/types'
import { camelCaseToSnake } from './shared/utils'

// eslint-disable-next-line complexity
export function optionsToSQL(columnName: string, colOptions: ParsedEntity['columns']['columnName']) {
	if (colOptions.auto) {
		if (colOptions.primary) {
			switch (colOptions.type.toUpperCase()) {
				case 'UUID':
					colOptions.default = 'gen_random_uuid()'
					break
				case 'INTEGER':
				case 'BIGINT':
				case 'INT':
				case 'SMALLINT':
					colOptions.generated = 'BY DEFAULT AS IDENTITY'
					break
				case 'SERIAL':
				default:
					break
			}
		} else if (['created', 'created_at', 'updated', 'updated_at'].includes(columnName)) {
			colOptions.default = 'NOW()'
		}
	}
	return [
		colOptions.generated ? ` GENERATED ${colOptions.generated}` : '',
		colOptions.primary ? ' PRIMARY KEY' : '',
		(colOptions.unique && !colOptions.primary) ? ' UNIQUE' : '',
		(!colOptions.nullable && !colOptions.primary) ? ' NOT NULL' : '',
		(colOptions.default !== undefined) ? ` DEFAULT ${colOptions.default}` : '',
		colOptions.references ? ` REFERENCES ${camelCaseToSnake(colOptions.references.table)}(${camelCaseToSnake(colOptions.references.column)})` : ''
	].join('')
}

export function tableInfoToSQL(tableInfo: ParsedEntity): [string, string, string] {
	const firstQueries: Array<string> = []
	const queries: Array<string> = []
	const lastQueries: Array<string> = []

	/* First queries */
	// Instatiating enums
	const enums = Object.fromEntries(Object.values(tableInfo.columns).filter((column) => column.enum !== undefined).map((column) => [column.type, column.enum!]))
	for (const [enumName, enumOptions] of Object.entries(enums)) {
		firstQueries.push(/* sql */`CREATE TYPE ${enumName} as ENUM (${enumOptions.map((str) => `'${str}'`).join(', ')});`)
	}

	/* Table creation query */
	queries.push(/* sql */`CREATE TABLE IF NOT EXISTS "${tableInfo.tableName}" (`)
	const primaryKeys = Object.entries(tableInfo.columns).filter(([_, value]) => value.primary).map(([name, _]) => name)
	const hasCompositePK = primaryKeys.length > 1
	const tableQueries = []
	for (const [columnName, columnInfo] of Object.entries(tableInfo.columns)) {
		if (hasCompositePK) { // composite primary keys are defined after
			columnInfo.primary = false
		}
		tableQueries.push(/* sql */`\t${columnName} ${columnInfo.type}${optionsToSQL(columnName, columnInfo)}`)
	}
	queries.push(tableQueries.join(',\n'))
	if (hasCompositePK) {
		// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
		queries[queries.length - 1] = queries[queries.length - 1]! + ',\n'
		queries.push(/* sql */`\tPRIMARY KEY (${primaryKeys.map((colName) => `"${colName}"`).join(', ')})`)
	}
	queries.push(');')

	/* Last queries */
	// Add trigger to automatically update the updated_at column
	if (tableInfo.columns.updated_at?.auto) {
		lastQueries.push(/* sql */`
CREATE TRIGGER set_${tableInfo.tableName}_updated_at
BEFORE UPDATE ON "${tableInfo.tableName}"
FOR EACH ROW
EXECUTE FUNCTION update_updated_at();`)
	}
	// Add indexes
	const indexedColumns = Object.entries(tableInfo.columns).filter(([_, value]) => value.index).map(([name, _]) => name)
	for (const columnName of indexedColumns) {
		lastQueries.push(/* sql */`
CREATE INDEX idx_${tableInfo.tableName}_${columnName}
ON ${tableInfo.tableName}(${columnName});`)
	}

	return [firstQueries.join('\n'), queries.join('\n'), lastQueries.join('\n')]
}


const command: Command = {
	name: 'generate:migration',
	description: 'Create schema models from a .puml MPD',
	// eslint-disable-next-line @typescript-eslint/no-shadow
	async run({args, logger, command}) {
		if (args.length !== 1) {
			logger.error(`Usage cmd.ts ${command} [.PUML file]`)
			return {
				code: 1,
			}
		}
		const [puml] = args
		if (!puml || !puml.endsWith('.puml') || !fs_sync.existsSync(puml)) {
			logger.error('Invalid .puml file')
			logger.error(`Usage cmd.ts ${command} [.puml file]`)
			return {
				code: 1,
			}
		}
		const parsed = await parsePUML(puml)
		const firstQueries = []
		const middleQueries = []
		const lastQueries = []
		for (const table of parsed) {
			const [firsts, middle, lasts] = tableInfoToSQL(table)
			firstQueries.push(firsts)
			middleQueries.push(middle)
			lastQueries.push(lasts)
		}

		const now = new Date()
		const file = `import type Migration from './Migration'
import Client from 'models/adapters/Client'
import logger from 'config/logger'

export default {
	date: Date.UTC(${now.getUTCFullYear()}, ${now.getUTCMonth() + 1} - 1, ${now.getUTCDate()}, ${now.getUTCHours()}, ${now.getUTCMinutes()}, ${now.getUTCSeconds()}),
	async up(client: Client): Promise<boolean> {

		const queries: Array<string> = [
			/* sql */\`
${[
	...firstQueries,
	...middleQueries,
	...lastQueries,
].filter((line) => line.trim()).join('\n\n')}\`
		]

		for (const query of queries) {
			logger.info(query)
			await client.execute(query)
		}

		return true
	},

	async down(client: Client) {
		const queries: Array<string> = [
			// Add the invert of your queries below

		]

		for (const query of queries) {
			await client.execute(query)
		}
		return true
	},
} as Migration
`
		const filename = `Migration${
			(now.getUTCFullYear()).toString().padStart(4, '0')
		}-${
			(now.getUTCMonth() + 1).toString().padStart(2, '0')
		}-${
			(now.getUTCDate()).toString().padStart(2, '0')
		}T${
			(now.getUTCHours()).toString().padStart(2, '0')
		}-${
			(now.getUTCMinutes()).toString().padStart(2, '0')
		}-${
			(now.getUTCSeconds()).toString().padStart(2, '0')
		}.ts`
		const migrationsDir = './src/models/migrations/'
		await fs.mkdir(migrationsDir, { recursive: true })
		await fs.writeFile(path.join(migrationsDir, filename), file)
		logger.warn('note: Currntly the content of the migration must be written manually')
		logger.info('Migration made at ./src/models/Migrations/' + filename)
		return {
			code: 0
		}
	},
}
export default command

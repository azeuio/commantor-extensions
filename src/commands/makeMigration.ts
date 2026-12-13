// import type { Command } from 'commantor'
// import logger from 'config/logger'
// import fs from 'node:fs/promises'
// import path from 'node:path'
// import { SchemaItem, type SchemaArray, type SchemaDefault, type SchemaEnum, type SchemaNullable, type SchemaObject } from '@dzeio/schema'
// import { camelCaseToSnake } from 'utils'
// import { fileURLToPath } from 'node:url'
// import { objectLoop } from '@dzeio/object-util'



// interface SQLTableInfo {
// 	requiresAutoUpdate?: boolean
// 	name: string
// 	enums: {
// 		[name: string]: Array<string>
// 	}
// 	columns: {
// 		[columnName: string]: Partial<{
// 			type: string
// 			isArray: boolean
// 			primary: boolean
// 			nullable: boolean
// 			unique: boolean
// 			default: string
// 			references: string
// 			uuid: boolean
// 			index: boolean
// 			auto: boolean
// 			generated: string
// 		}>
// 	}
// }
// function optionsToSQL(colOptions: SQLTableInfo['columns']['columnName']) {
// 	if (colOptions.auto && colOptions.primary) {
// 		switch (colOptions.type?.toUpperCase()) {
// 			case 'UUID':
// 				colOptions.default = 'gen_random_uuid()'
// 				break
// 			case 'NUMERIC':
// 			case 'INTEGER':
// 			case 'BIGINT':
// 				colOptions.generated = 'BY DEFAULT AS IDENTITY'
// 				break
// 			case 'SERIAL':
// 			default:
// 				break
// 		}
// 		colOptions.auto = false
// 	}
// 	return [
// 		colOptions.isArray ? '[]' : '',
// 		colOptions.generated ? ` GENERATED ${colOptions.generated}` : '',
// 		colOptions.primary ? ' PRIMARY KEY' : '',
// 		(colOptions.unique && !colOptions.primary) ? ' UNIQUE' : '',
// 		(!colOptions.nullable && !colOptions.primary) ? ' NOT NULL' : '',
// 		(colOptions.default !== undefined) ? ` DEFAULT ${colOptions.default}` : '',
// 		colOptions.references ? ` REFERENCES ${colOptions.references}` : ''
// 	].join('')
// }

// function parseSchemaItem(tableName: string, columnName: string, item: SchemaItem, tableInfo: SQLTableInfo) {
// 	if (!tableInfo.columns[columnName]) {
// 		tableInfo.columns[columnName] = {}
// 	}
// 	tableInfo.columns[columnName].unique = item.attributes.includes('db:unique')
// 	tableInfo.columns[columnName].index = item.attributes.includes('db:index')
// 	tableInfo.columns[columnName].primary = item.attributes.includes('db:primary')
// 	tableInfo.columns[columnName].auto = item.attributes.includes('db:auto')
// 	tableInfo.columns[columnName].uuid = item.attributes.includes('db:uuid')
// 	const foreignIdx = item.attributes.findIndex((val) => val === 'db:foreign')
// 	if (foreignIdx >= 0) {
// 		tableInfo.columns[columnName].references = item.attributes[foreignIdx + 1] ?? ''
// 	}
// 	switch (item.id) {
// 		case 'date':
// 			if (item.attributes.includes('db:created')) {
// 				tableInfo.columns[columnName].default = 'NOW()'
// 			}
// 			if (item.attributes.includes('db:updated')) {
// 				tableInfo.columns[columnName].default = 'NOW()'
// 				tableInfo.requiresAutoUpdate = true
// 			}
// 			tableInfo.columns[columnName].type = 'TIMESTAMPTZ'
// 			break
// 		case 'enum': {
// 			const enumName = `${columnName}_enum`
// 			tableInfo.columns[columnName].type = enumName
// 			const enumItem = item as SchemaEnum<any>
// 			const templateEnum = enumItem.templateEnum as Record<string, string>
// 			tableInfo.enums[enumName] = Object.values(templateEnum)
// 			break
// 		}
// 		case 'string':
// 			tableInfo.columns[columnName].type = (tableInfo.columns[columnName].uuid ? 'UUID' : 'TEXT')
// 			break
// 		case 'nullable': {
// 			const nullable = item as SchemaNullable<SchemaItem>
// 			const child = nullable.unwrap()
// 			tableInfo.columns[columnName].nullable = true
// 			return parseSchemaItem(tableName, columnName, child, tableInfo)
// 		}
// 		case 'default': {
// 			const defaultItem = item as SchemaDefault<SchemaItem>
// 			const child = defaultItem.unwrap()
// 			tableInfo.columns[columnName].default = defaultItem.defaultVal
// 			return parseSchemaItem(tableName, columnName, child, tableInfo)
// 		}
// 		case 'number':
// 			tableInfo.columns[columnName].type = 'INTEGER'
// 			break

// 		case 'array': {
// 			const defaultItem = item as SchemaArray<SchemaItem>
// 			const child = defaultItem.unwrap()
// 			tableInfo.columns[columnName].isArray = true
// 			return parseSchemaItem(tableName, columnName, child, tableInfo)
// 		}

// 		default:
// 			tableInfo.columns[columnName].type = item.id
// 			break
// 	}
// 	return tableInfo
// }

// function tableInfoToSQL(tableInfo: SQLTableInfo): [string, string, string] {
// 	const firstQueries: Array<string> = []
// 	const queries: Array<string> = []
// 	const lastQueries: Array<string> = []

// 	/* First queries */
// 	// Instatiating enums 
// 	for (const [enumName, enumOptions] of Object.entries(tableInfo.enums)) {
// 		firstQueries.push(/* sql */`CREATE TYPE ${enumName} as ENUM (${enumOptions.map((str) => `'${str}'`).join(', ')});`)
// 	}

// 	/* Table creation query */
// 	queries.push(/* sql */`CREATE TABLE IF NOT EXISTS "${tableInfo.name}" (`)
// 	const primaryKeys = Object.entries(tableInfo.columns).filter(([_, value]) => value.primary).map(([name, _]) => name)
// 	const hasCompositePK = primaryKeys.length > 1
// 	const tableQueries = []
// 	for (const [columnName, columnInfo] of Object.entries(tableInfo.columns)) {
// 		if (hasCompositePK) { // composite primary keys are defined after
// 			columnInfo.primary = false
// 		}
// 		tableQueries.push(/* sql */`\t${columnName} ${columnInfo.type}${optionsToSQL(columnInfo)}`)
// 	}
// 	queries.push(tableQueries.join(',\n'))
// 	if (hasCompositePK) {
// 		queries.push(/* sql */`\tPRIMARY KEY (${primaryKeys.map((colName) => `"${colName}"`).join(', ')})`)
// 	}
// 	queries.push(');')

// 	/* Last queries */
// 	// Add trigger to automatically update the updated_at column
// 	if (tableInfo.requiresAutoUpdate) {
// 		lastQueries.push(/* sql */`
// CREATE TRIGGER set_${tableInfo.name}_updated_at
// BEFORE UPDATE ON "${tableInfo.name}"
// FOR EACH ROW
// EXECUTE FUNCTION update_updated_at();`)
// 	}
// 	// Add indexes
// 	const indexedColumns = Object.entries(tableInfo.columns).filter(([_, value]) => value.index).map(([name, _]) => name)
// 	for (const columnName of indexedColumns) {
// 		lastQueries.push(/* sql */`
// CREATE INDEX idx_${tableInfo.name}_${columnName}
// ON ${tableInfo.name}(${columnName});`)
// 	}

// 	return [firstQueries.join('\n'), queries.join('\n'), lastQueries.join('\n')]
// }

// function schemaToSQL(file: string, schema: SchemaDefault): [string, string, string] {
// 	const tableName = camelCaseToSnake(file)
// 	let tableInfo: SQLTableInfo = {
// 		name: tableName,
// 		enums: {},
// 		columns: {}
// 	}
// 	objectLoop(schema.model, (columnSchema: SchemaItem, columnName: string) => {
// 		tableInfo = parseSchemaItem(tableName, camelCaseToSnake(columnName), columnSchema, tableInfo)
// 	})
// 	return tableInfoToSQL(tableInfo)
// }

// /* eslint-disable max-depth */
// async function generateQueriesFromDirectories(args: Array<string>) {
// 	const firstQueries: Array<string> = []
// 	const queries: Array<string> = []
// 	const lastQueries: Array<string> = []
// 	for (const dir of args) {
// 		const entries = await fs.readdir(dir, { withFileTypes: true, recursive: true })
// 		for (const entry of entries) {
// 			if (entry.parentPath.includes('/adapters')) { continue }
// 			if (entry.parentPath.includes('/migrations')) { continue }
// 			const fullPath = path.join(entry.parentPath, entry.name)
// 			if (entry.isFile()) {
// 				if (entry.name !== 'index.ts') { continue }
// 				logger.info(`- ${entry.parentPath}, ${fullPath}`)
// 				const importPath = path.relative(path.dirname(fileURLToPath(import.meta.url)), (fullPath))
// 				const {default: schema} = await import(importPath) as SchemaObject
// 				const [firsts, middle, last] = schemaToSQL(camelCaseToSnake(path.basename(entry.parentPath)), schema)
// 				firstQueries.push(firsts)
// 				queries.push(middle)
// 				lastQueries.push(last)
// 			}
// 		}
// 	}
// 	return [
// 		...firstQueries.filter((query) => query.trim()),
// 		'',
// 		...queries,
// 		'',
// 		...lastQueries.filter((query) => query.trim())
// 	]
// }
// /* eslint-enable max-depth */

// const command: Command = {
// 	name: 'make:migration',
// 	description: 'create a new migration',
// 	async run({args}) {

// 		const queries = await generateQueriesFromDirectories(args)

// 		const now = new Date()
// 		const file = `import type Migration from './Migration'
// import Client from 'models/adapters/Client'
// import logger from 'config/logger'

// export default {
// 	date: Date.UTC(${now.getUTCFullYear()}, ${now.getUTCMonth() + 1} - 1, ${now.getUTCDate()}, ${now.getUTCHours()}, ${now.getUTCMinutes()}, ${now.getUTCSeconds()}),
// 	async up(client: Client): Promise<boolean> {

// 		const queries: Array<string> = [
// 			/* sql */\`
// ${queries.join('\n')}\`
// 		]

// 		for (const query of queries) {
// 			logger.info(query)
// 			await client.execute(query)
// 		}

// 		return true
// 	},

// 	async down(client: Client) {
// 		const queries: Array<string> = [
// 			// Add the invert of your queries below

// 		]

// 		for (const query of queries) {
// 			await client.execute(query)
// 		}
// 		return true
// 	},
// } as Migration
// `
// 		const filename = `Migration${
// 			(now.getUTCFullYear()).toString().padStart(4, '0')
// 		}-${
// 			(now.getUTCMonth() + 1).toString().padStart(2, '0')
// 		}-${
// 			(now.getUTCDate()).toString().padStart(2, '0')
// 		}T${
// 			(now.getUTCHours()).toString().padStart(2, '0')
// 		}-${
// 			(now.getUTCMinutes()).toString().padStart(2, '0')
// 		}-${
// 			(now.getUTCSeconds()).toString().padStart(2, '0')
// 		}.ts`
// 		const migrationsDir = './src/models/migrations/'
// 		await fs.mkdir(migrationsDir, { recursive: true })
// 		await fs.writeFile(path.join(migrationsDir, filename), file)
// 		logger.warn('note: Currntly the content of the migration must be written manually')
// 		logger.info('Migration made at ./src/models/Migrations/' + filename)
// 		return {
// 			code: 0
// 		}
// 	},
// }
// export default command
import type { Command } from 'commantor'

const command: Command = {
	name: 'no:no',
	description: 'unsupported',
	async run() {
		return {
			code: 1
		}
	},
}
export default command
import type { Command, Context } from 'commantor'
import fs from 'fs/promises'
import fs_sync from 'fs'
import { camelCaseToSnake, snakeToCamelCase, snakeToPascalCase } from './shared/utils'
import path from 'path'
import { ExtractedEntity, ParsedEntity, ParsedEnums } from './shared/types'
import { parseEntity } from './shared/parseEntity'

// function extractEntityData(entityStr: string): ExtractedEntity {
// 	const lines = entityStr.split('\n')
// 	return {
// 		$tableName: camelCaseToSnake(lines[0]?.match(/(?<=entity ["']?)[^"']+/i)?.[0] ?? ''),

// 		...Object.fromEntries( // Add every columns
// 			lines
// 				.filter((line) => line.trim().startsWith('+')) // ex: '   + id: UUID [PK]'
// 				.map((line) => line
// 					.replace(/\s*\+\s+/, '')  // remove the '  + ' prefix
// 					.split(':')               // split to ['id', ' UUID [PK]']
// 					.map((val) => val.trim()) // remove excess spaces ['id', 'UUID [PK]']
// 				)
// 		)
// 	}
// }
// export function parseEntity(entityStr: string, enums: ParsedEnums): ParsedEntity {
// 	const extracted = extractEntityData(entityStr)
// 	const parsed: ParsedEntity = {
// 		tableName: extracted.$tableName,
// 		columns: {},
// 		primaryKeys: [],
// 		foreignKeys: []
// 	}

// 	for (const [columnNameRaw, options] of Object.entries(extracted)) {
// 		if (columnNameRaw.startsWith('$')) { continue } // ignore $table_name as it isn't a column
// 		const columnName = camelCaseToSnake(columnNameRaw)

// 		parsed.columns[columnName] = {
// 			type: options.match(/^\w+/)?.[0] ?? '', // matches the first word
// 			primary: options.includes('[PK]'),
// 			index: options.includes('[PK]') || options.includes('INDEX'),
// 			unique: options.includes('UNIQUE') || options.includes('[PK]'),
// 		}
// 		if (parsed.columns[columnName].primary) {
// 			parsed.primaryKeys.push(columnName)
// 		}
// 		if (!parsed.columns[columnName].primary && !options.includes('NOT NULL')) {
// 			parsed.columns[columnName].nullable = true
// 		}
// 		if (options.includes('DEFAULT')) {
// 			parsed.columns[columnName].default = options.match(/(?<=DEFAULT )\w+/)?.[0] ?? ''
// 		}
// 		if (parsed.columns[columnName].type in enums) {
// 			parsed.columns[columnName].enum = enums[parsed.columns[columnName].type] ?? []
// 		}
// 		if (options.includes('FK(') || options.includes('References(')) {
// 			const table = options.match(/(?<=(FK|References)\()[^)]+/)?.[0]
// 			if (table) {
// 				parsed.columns[columnName].references = {
// 					table,
// 					column: 'id',
// 					foreignKey: options.includes('FK(')
// 				}
// 			}
// 		}
// 	}

// 	return parsed
// }
function parseEnums(enums: RegExpMatchArray | null): ParsedEnums {
	return Object.fromEntries(enums?.map((enumStr) => {
		return [
			camelCaseToSnake(enumStr.match(/(?<=enum ["']?)\w+[^"']/)?.[0] ?? ''), // name of the enum
			enumStr.match(/(?<={).+(?=})/gs)?.toString()
				.split('\n') // transform the match into an array with one enum option per item
				.map((option) => option
					.trim() // remove whitespaces
					.replace(/,\s*$/, '') // remove trailing commas
				)
				.filter((str) => str.length) // remove empty strings
			?? []
		]
	}) ?? [])
}
export async function parsePUML(filePath: string) {
	const content = (await fs.readFile(filePath))
		.toString().replace(/\n\s*'.*/g, '') // remove comments
	const entities = content.match(/(?<!' )(?<=\W)entity[^}]+}/g)
	const enums = content.match(/(?<=\W)enum[^}]+}/g)
	const parsedEnums = parseEnums(enums)
	return entities?.map((entity) => parseEntity(entity, parsedEnums)) ?? []
}

function columnContentToSchema(name: string, column: ParsedEntity['columns']['column'], options: {
	autoPrimaries: boolean
	logger: Context['logger']
}) {
	let schema = 's'
	switch (column.type.toUpperCase()) {
		case 'INTERVAL':
		case 'UUID':
		case 'TEXT':
			schema = schema + '.string()'
			break
		case 'TIMESTAMP':
		case 'TIMESTAMPTZ':
		case 'DATE':
		case 'TIME':
			schema = schema + '.date()'
			break
		case 'SMALLINT':
		case 'INTEGER':
		case 'BIGINT':
			schema = schema + '.number()'
			break

		default:
			if (column.enum) {
				schema = schema + `.enum({${column.enum.map((option) => `${option}: '${option}'`).join(', ')}})`
				break
			}
			options.logger.warn(`Unsupported column type '${column.type}' in column ${name}. Casting it as string`)
			schema = schema + '.string()'
			break
	}
	if (column.nullable) {
		schema = schema + '.nullable()'
	}
	if (column.default) {
		schema = schema + `.default(${column.default}, true)`
	}

	const attributes = []
	if (column.index) {
		attributes.push('db:index')
	}
	if (column.type.toUpperCase() === 'UUID') {
		attributes.push('db:uuid')
	}
	if (column.references) {
		attributes.push('db:foreign', `${column.references.table}(${column.references.column})`)
	}
	if (column.unique) {
		attributes.push('db:unique')
	}
	if (['created', 'createdat', 'created_at'].includes(name)) {
		attributes.push('db:created')
	}
	if (['updated', 'updatedat', 'updated_at'].includes(name)) {
		attributes.push('db:updated')
	}
	if (column.primary) {
		attributes.push('db:primary')
		if (options.autoPrimaries) {
			attributes.push('db:auto')
		}
	}
	if (attributes.length > 0) {
		schema = schema + `.attr(${attributes.map((attr) => `'${attr}'`).join(', ')})`
	}
	return schema

}

const command: Command = {
	name: 'generate:models',
	description: 'Create schema models from a .puml MPD',
	async run({args, logger}) {
		if (args.length !== 2) {
			logger.error('Usage cmd.ts models:from <MPD.puml file> <output-directory>')
			return {
				code: 1,
			}
		}
		const [puml, outputDir] = args
		if (!puml || ! outputDir || !puml.endsWith('.puml') || !fs_sync.existsSync(puml)) {
			logger.error('Usage cmd.ts models:from <MPD.puml file> <output-directory>')
			return {
				code: 1,
			}
		}
		const parsed = await parsePUML(puml)

		for (const table of parsed) {
			const pascalName = snakeToPascalCase(table.tableName)
			logger.info(`Creating model ${pascalName}`)
			await fs.mkdir(path.join(outputDir, pascalName), {recursive: true})
			const fileName = path.join(outputDir, pascalName, 'index.ts')
			await fs.writeFile(fileName, `import { s, type SchemaInfer } from '@dzeio/schema'

const schema = s.object({
${Object.entries(table.columns).map(([colName, colContent]) => (
	`\t${snakeToCamelCase(colName)}: ${columnContentToSchema(colName, colContent, {
		autoPrimaries: table.primaryKeys.length <= 1,
		logger
	})}`
)).join(',\n')}
})

export default schema

export type ${pascalName}Obj = SchemaInfer<typeof schema>
`)
			logger.info(`-- model created at ${fileName}`)
		}
		return {
			code: 0
		}
	},
}
export default command

import type { Command, Context } from 'commantor'
import fs from 'fs/promises'
import fs_sync from 'fs'
import { snakeToCamelCase, snakeToPascalCase } from './shared/utils'
import path from 'path'
import type { ParsedEntity } from './shared/types'
import { parsePUML } from './shared/parsePUML'

function columnContentToSchema(name: string, column: ParsedEntity['columns']['column'], options: {
	autoPrimaries: boolean
	logger: Context['logger']
}) {
	let schema = 's'
	const isArray = column.type.endsWith('[]')
	switch (column.type.toUpperCase().replace(/\[\]$/, '')) {
		case 'INTERVAL':
		case 'UUID':
		case 'TEXT':
		case 'JSON':
			schema = schema + '.string()'
			break
		case 'TIMESTAMP':
		case 'TIMESTAMPTZ':
		case 'DATE':
		case 'TIME':
			schema = schema + '.date()'
			break
		case 'BOOLEAN':
			schema = schema + '.boolean()'
			break
		case 'NUMERIC':
		case 'INT':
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
		let colDefault = column.default
		if (!(/^\d+$/.exec(colDefault))) { // must be inserted as a string when the value isn't a number
			colDefault = `'${colDefault}'`
		}
		schema = schema + `.default(${colDefault}, true)`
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
	}
	if (column.auto) {
		attributes.push('db:auto')
	}
	if (attributes.length > 0) {
		schema = schema + `.attr(${attributes.map((attr) => `'${attr}'`).join(', ')})`
	}
	if (isArray) {
		const schemaType = /s\.[^)]+\)/.exec(schema)![0]
		const remainder = schema.slice(schemaType.length)
		return `s.array(${schema.slice(0, schemaType.length)})${remainder}`
	}
	return schema

}

const command: Command = {
	name: 'generate:models',
	description: 'Create schema models from a .puml MPD',
	// eslint-disable-next-line @typescript-eslint/no-shadow
	async run({args, logger, command}) {
		if (args.length !== 2) {
			logger.error(`Usage cmd.ts ${command} <MPD.puml file> <output-directory>`)
			return {
				code: 1,
			}
		}
		const [puml, outputDir] = args
		if (!puml || ! outputDir || !puml.endsWith('.puml') || !fs_sync.existsSync(puml)) {
			logger.error(`Usage cmd.ts ${command} <MPD.puml file> <output-directory>`)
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

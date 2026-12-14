import { ExtractedEntity, ParsedEntity, ParsedEnums } from "./types"
import { camelCaseToSnake } from "./utils"

function extractEntityData(entityStr: string): ExtractedEntity {
    const lines = entityStr.split('\n')
    return {
        $tableName: camelCaseToSnake(lines[0]?.match(/(?<=entity ["']?)[^"']+/i)?.[0] ?? ''),

        ...Object.fromEntries( // Add every columns
            lines
                .filter((line) => line.trim().startsWith('+')) // ex: '   + id: UUID [PK]'
                .map((line) => line
                    .replace(/\s*\+\s+/, '')  // remove the '  + ' prefix
                    .split(':')               // split to ['id', ' UUID [PK]']
                    .map((val) => val.trim()) // remove excess spaces ['id', 'UUID [PK]']
                )
        )
    }
}

export function parseEntity(entityStr: string, enums: ParsedEnums): ParsedEntity {
    const extracted = extractEntityData(entityStr)
    const parsed: ParsedEntity = {
        tableName: extracted.$tableName,
        columns: {},
        primaryKeys: []
    }

    for (const [columnNameRaw, options] of Object.entries(extracted)) {
        if (columnNameRaw.startsWith('$')) { continue } // ignore $table_name as it isn't a column
        const columnName = camelCaseToSnake(columnNameRaw)

        parsed.columns[columnName] = {
            type: options.match(/^\S+/)?.[0]!, // matches the first word
            primary: options.includes('[PK]'),
            index: options.includes('[PK]') || options.includes('INDEX'),
            unique: options.includes('UNIQUE') || options.includes('[PK]'),
			auto: options.includes('AUTO'),
        }
		if (options.includes('GENERATED') && options.includes('STORED')) {
			parsed.columns[columnName].generated = options.match(/(?<=GENERATED ALWAYS AS ).+(?= STORED)/)![0]
		}
        if (parsed.columns[columnName].primary) {
            parsed.primaryKeys.push(columnName)
        }
        if (!parsed.columns[columnName].primary && !options.includes('NOT NULL')) {
            parsed.columns[columnName].nullable = true
        }
        if (options.includes('DEFAULT')) {
            parsed.columns[columnName].default = options.match(/(?<=DEFAULT )[^\s]+/)?.[0]!
        }
        if (parsed.columns[columnName].type in enums) {
            parsed.columns[columnName].enum = enums[parsed.columns[columnName].type]!
        }
        if (options.includes('FK(')) {
            const table = options.match(/(?<=FK\()[^)]+/)?.[0]
            if (table) {
                parsed.columns[columnName].references = {
                    table,
                    column: 'id'
                }
            }
        }
    }

    return parsed
}

export default {} // to avoid commantor errors

import type { ParsedEnums } from './types'
import { camelCaseToSnake } from './utils'

export function parseEnums(enums: RegExpMatchArray | null): ParsedEnums {
	return Object.fromEntries(enums?.map((enumStr) => [
		camelCaseToSnake((/(?<=enum ["']?)\w+[^"']/.exec(enumStr))?.[0] ?? ''), // name of the enum
		enumStr.match(/(?<={).+(?=})/gs)?.toString()
			.split('\n') // transform the match into an array with one enum option per item
			.map((option) => option
				.trim() // remove whitespaces
				.replace(/,\s*$/, '') // remove trailing commas
			)
			.filter((str) => str.length) // remove empty strings
			?? []
	]) ?? [])
}

export default {} // to avoid commantor errors

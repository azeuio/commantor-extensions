import fs from 'fs/promises'
import { parseEnums } from './parseEnum'
import { parseEntity } from './parseEntity'

export async function parsePUML(filePath: string) {
	const content = (await fs.readFile(filePath))
		.toString().replace(/\n\s*'.*/g, '') // remove comments
	const entities = content.match(/(?<!' )(?<=\W)entity[^}]+}/g)
	const enums = content.match(/(?<=\W)enum[^}]+}/g)
	const parsedEnums = parseEnums(enums)
	return entities?.map((entity) => parseEntity(entity, parsedEnums)) ?? []
}

export default {} // to avoid commantor errors

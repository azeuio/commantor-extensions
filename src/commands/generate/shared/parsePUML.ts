import fs from 'fs/promises'
import fs_sync from 'fs'
import { parseEnums } from './parseEnum'
import { parseEntity } from './parseEntity'

export async function parsePUML(filePath: string) {
	if (!fs_sync.existsSync(filePath)) {
		return []
	}
	const content = (await fs.readFile(filePath))
		.toString().replace(/\n\s*'.*/g, '') // remove comments
	const entities = content.match(/(?<!' )(?<=\W)entity[^}]+}/g)
		?.map((val) => val // remove lines we do not use
			.split('\n')
			.filter((line) => line.startsWith('entity ') || line === '}' || line.trim().startsWith('+'))
			.join('\n')
		)
	const enums = content.match(/(?<=\W)enum[^}]+}/g)
	const parsedEnums = parseEnums(enums)
	return entities?.map((entity) => parseEntity(entity, parsedEnums)) ?? []
}

export default {} // to avoid commantor errors


export function snakeToCamelCase(snake: string) {
	return (
		snake
            .toLowerCase()
			.replaceAll(/_\w/g, (substring) => substring[1]!.toUpperCase())
	)
}

export function snakeToPascalCase(snake: string) {
    return snakeToCamelCase(snake).replace(/^./, (substring) => substring.toUpperCase())
}

export function camelCaseToSnake(camel: string) {
	return (
		camel
			.replaceAll(/[a-z][A-Z]/g, (substring) => substring[0] + '_' + substring[1]?.toLowerCase())
			.toLowerCase()
	)
}

export default {} // to avoid commantor errors

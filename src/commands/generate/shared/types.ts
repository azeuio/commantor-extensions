
export type ParsedEnums = Record<string, Array<string>>
export interface ExtractedEntity {
	[column: string]: string
	$tableName: string
}
export interface ParsedEntity {
	tableName: string
	/** List of composite primary keys */
	primaryKeys: Array<string>
	columns: Record<string, {
		/** Postgres value type (ex: UUID, TEXT, INTEGER) */
		type: string
	} & Partial<{
		/** Is it a primary key */
		primary: boolean
		/** Is the column nullable (false by default) */
		nullable: boolean
		/** Default value */
		default: string
		/** Which table does this column references */
		references: {
			table: string
			column: string
		}
		/** Possible options */
		enum: Array<string>
		/** Should it be a unique value in the table */
		unique: boolean
		index: boolean
		auto: boolean
		generated: string
	}>>
}

export default {} // to avoid commantor errors

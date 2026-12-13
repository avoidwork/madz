/**
 * Shared utilities for XLSX zip-content handling.
 * @module tools/xlsx/zipUtil
 */

/**
 * Find the sheet XML file by sheet ID.
 * @param {Map<string, string>} zipContent - Map of internal path → content
 * @param {string} sheetId - Sheet ID
 * @returns {string | null} Sheet XML content or null
 */
export function findSheetXml(zipContent, sheetId) {
	const pattern = `xl/worksheets/sheet${sheetId}.xml`;

	if (zipContent.has(pattern)) {
		return zipContent.get(pattern);
	}

	return null;
}

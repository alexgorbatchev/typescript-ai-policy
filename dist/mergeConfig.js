//#region src/shared/mergeConfig.ts
function isPlainObject(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function mergeValue(userValue, defaultValue) {
	if (Array.isArray(userValue) && Array.isArray(defaultValue)) return [...userValue, ...defaultValue];
	if (isPlainObject(userValue) && isPlainObject(defaultValue)) {
		const mergedValue = structuredClone(userValue);
		for (const [key, value] of Object.entries(defaultValue)) {
			if (Object.hasOwn(mergedValue, key)) {
				mergedValue[key] = mergeValue(mergedValue[key], value);
				continue;
			}
			mergedValue[key] = structuredClone(value);
		}
		return mergedValue;
	}
	return structuredClone(defaultValue);
}
function mergeConfig(userConfig, defaultConfig) {
	return mergeValue(structuredClone(userConfig), defaultConfig);
}
//#endregion
export { mergeConfig as t };

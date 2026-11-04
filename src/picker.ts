/*
 * What a searchable picker (components/Picker, C16) chooses from: options in
 * groups, each with an id, a code shown before its name (null for none, as a
 * contact has) and its name. AccountPicker and ContactPicker build them.
 */

export interface PickerOption {
  id: number;
  code: string | null;
  name: string;
}

export interface PickerGroup {
  key: string;
  label: string;
  options: readonly PickerOption[];
}

// How a picker shows an option: "1010 · GCB current account", or just the name.
export function optionLabel(option: PickerOption) {
  return option.code ? `${option.code} · ${option.name}` : option.name;
}

// The type guard for Picker's groups prop (C12): it checks what's passed, and types the prop without a cast.
export function isPickerGroup(value: unknown): value is PickerGroup {
  return typeof value == "object" && value != null
    && "key" in value && typeof value.key == "string"
    && "label" in value && typeof value.label == "string"
    && "options" in value && Array.isArray(value.options) && value.options.every(isPickerOption);
}

function isPickerOption(value: unknown): value is PickerOption {
  return typeof value == "object" && value != null
    && "id" in value && typeof value.id == "number"
    && "code" in value && (value.code === null || typeof value.code == "string")
    && "name" in value && typeof value.name == "string";
}

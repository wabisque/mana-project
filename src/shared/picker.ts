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

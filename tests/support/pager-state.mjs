// What the pager's host shows (`list`) and what it was asked to turn to (`turned`): reactive, so a suite changes the list and the page follows.
import { reactive } from "@mana-js/mana";

export const state = reactive({ list: null, turned: [] });

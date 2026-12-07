export const priorities=['low','normal','high','urgent'] as const;
export type Priority=typeof priorities[number];
export function stepPriority(value:Priority,direction:-1|1):Priority{const index=priorities.indexOf(value);const next=Math.max(0,Math.min(priorities.length-1,index+direction));return priorities[next]}

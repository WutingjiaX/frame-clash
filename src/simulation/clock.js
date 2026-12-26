// Part of the input tape and room protocol. The render clock can vary
// independently. Changing this frequency would require a replay migration.
export const tickRate = 120;
export const tickSeconds = 1 / tickRate;
export const tickMilliseconds = 1000 / tickRate;

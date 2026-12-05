import type { Block, NoteType } from '../src/model';

export interface ReadNote {
  id: string;
  title: string;
  type: NoteType;
  servings: number | null;
  updatedAt: string;
  blocks: Block[];
}
export function spaceCode(text: unknown): string | null;
export function fromValue(v: unknown): unknown;
export function fromFields(fields: unknown): Record<string, unknown>;
export function buildNotes(metas: Map<string, Record<string, unknown>>, blocks: Map<string, Record<string, unknown>>): ReadNote[];
export function toMarkdown(note: ReadNote): string;

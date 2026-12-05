import type { Block, NoteType } from '../src/model';

type Plain = Block extends infer B ? (B extends Block ? Omit<B, 'id'> : never) : never;
export interface ParsedNote {
  id: string | null;
  title: string;
  type: NoteType;
  servings: number | null;
  blocks: Plain[];
}
export function parseNote(markdown: string): ParsedNote;
export function plan(
  current: { blocks: Block[] },
  next: { blocks: Plain[] },
): { blocks: Block[]; write: Block[]; remove: string[] };

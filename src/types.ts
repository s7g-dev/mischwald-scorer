export type Point = { x: number; y: number };
export type Quad = [Point, Point, Point, Point]; // clockwise from top-left, frame pixels
export type CardMatch = { name: string; slug: string; score: number };
export type LineBox = { text: string; x0: number; y0: number; x1: number; y1: number };
export type OcrResult = { text: string; lines: string[]; boxes: LineBox[] };

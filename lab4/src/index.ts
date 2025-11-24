import { parseExpr } from "./parser";
import { printExpr } from "./printExpr";

export * from "./printExpr";
export * from "./ast";
export * from "./parser";
// приняла строка - строит дерево и печатает строку со скобками
export const parseAndPrint = (source: string): string => printExpr(parseExpr(source));
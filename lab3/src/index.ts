import {  MatchResult } from "ohm-js"; // рез парсинга
import grammar  from "./arith.ohm-bundle";
import { arithSemantics } from "./calculate"; 


export const arithGrammar = grammar;
export {ArithmeticActionDict, ArithmeticSemantics} from './arith.ohm-bundle';

/*
@param
content строка с выражением 
params значения переменных

*/
export function evaluate(content: string, params?: {[name:string]:number}): number
{
    return calculate(parse(content), params ?? {}); // парсим строку, если params не переданы то пустой объект
}
export class SyntaxError extends Error
{
}

//принимает строку, возвращает дерево 
export function parse(content: string): MatchResult {
    const res = grammar.match(content);
    if (res.failed()) throw new SyntaxError();

    return res;
}

//expression то что вернул parse
//params объект значений переменных 
//подключает семантикии выызывает операцию calculate
function calculate(expression: MatchResult, params: {[name:string]: number}): number {
    return arithSemantics(expression).calculate(params);
    
}
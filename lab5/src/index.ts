import { Expr, parseExpr } from "../../lab04";
import { buildFunction, getVariables } from "./compiler";
import { Fn } from "./emitHelper";

//expression: string - исход строка выражения 
// ...args: number[] - значения переменных
export async function parseCompileAndExecute(expression: string, ...args: number[]): Promise<number> {
    let expr = parseExpr(expression); // парсим строку 
    let variables = getVariables(expr); // собираем сет переменных
    return await compileAndExecute(expr, variables, ...args); //возвращаенм рез вычислений 
}
export async function compileAndExecute(expr: Expr, variables: string[], ...args: number[]): Promise<number>
{
//     expr: Expr — наше дерево узлы
// variables: string[] — порядок аргументов, например ["a","b"].
// ...args: number[] — конкретные значения переменных в том же порядке.
    let wasmFunc = await compile(expr, variables);
    //Вызываем compile и получает функцию, которая под капотом — скомпилированный Wasm.
    return wasmFunc(...args);
}

export const compile = async (expr: Expr, variables: string[]) => checked(await buildFunction(expr, variables));
// buildFunction(expr, variables) — компилирует дерево в модуль Wasm и возвращает функцию (экспорт из Wasm),
// которую можно вызывать
// Ждём результат await (создание модуля асинхронное)
// Оборачиваем в checked

export const checked = <R>(func: Fn<R>): Fn<R> => function(...args: number[]): R
    {
        if(args.length != func.length)
            throw new WebAssembly.RuntimeError(`Signature mismatch: passed ${args.length}, expected ${func.length}.`);
        return func(...args);
    };

// Сравниваем, сколько аргументов  передали 
// с тем, сколько функция реально ожидает 
// Если не совпало — кидает искл

export { buildFunction, getVariables } from "./compiler";

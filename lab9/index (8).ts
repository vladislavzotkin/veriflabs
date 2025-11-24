import { parseFunny} from "../../lab08";

import { compileModule as compileModule } from "./compiler";

//Берёт текст программы  , парсит , компилирует в WebAssembly , отдаёт готовые функции, которые можно вызывать 
export class ExportWrapper implements Record<string, Function>
{
    #exports: WebAssembly.Exports; // то что возвращает wasm 
    constructor(exports: WebAssembly.Exports)
//     В конструктор приходит exports — оригинальные функции из wasm.
// Мы сохраняем их в this.#exports.
    {
        this.#exports = exports;
        return new Proxy(this, {
            get(target, p: string): Function | undefined
// после компиляции появляется такой объект
// {
//   main: [Function],
//   sum:  [Function],
// }
// Это функции из wasm.
            {
// ищем реальную wasm-функцию по имени ,
// возвращаем обёрнутую функцию, которая:
// проверяет, что передали правильное число аргументов,
// если всё ок вызывает настоящую функцию

                if(p == "then")
                    return undefined; // fail the Promise test

                const f = target.#exports[p];
                if (typeof f !== "function")
                    return undefined;

                return (...a: any[])=>
                {
                    if(a.length != f.length)
                        throw new Error(`Argument count mistmatch. Expected: ${f.length}, passed: ${a.length}.`);
                    return f(...a);
                }
            }

// То есть:

// const api = new ExportWrapper(exports);
// api.main(1, 2); // вызовет wasm main(1,2)
// api.main(1);    // кинет ошибку про количество аргументов
        })
    }
    [x: string]: Function;
}

export async function parseAndCompile(name: string, source: string): Promise<Record<string, Function>>
{
    const ast = parseFunny(source);
    const mod = await compileModule(ast, name);
    return new ExportWrapper(mod);
}
//  parseFunny(source)
// из текста делаем дерево .

// compileModule(ast, name)
// из AST делаем wasm-модуль
// получаем его exports (функции).

// new ExportWrapper(mod)
// оборачиваем экспорт, чтобы было удобно вызывать

export * from './compiler';

import { c as C, Op, I32 } from "../../wasm";
import { Expr } from "../../lab04"; // типы узлы num и тд
import { buildOneFunctionModule, Fn } from "./emitHelper"; // функция обертка упакует инструкции в wasm-
const { i32, get_local} = C;
/*
i32 — набор фабрик для инструкций целого 32-битного типа:
i32.const(n) — положить константу n на стек
i32.add(a, b) — сложить два значения
i32.sub(a, b) — вычесть
i32.mul(a, b) — умножить
i32.div_s(a, b) — деление 

get_local(i32, idx) чтобы достать параметр функции с номером idx и положить на стек
*/
// Берём все имена переменных из дерева. Удаляем повторы.
// выражение:   a + h * a
// переменные:  ["a", "h"]  
// индексы:      a 0,  h 1

//concat возвращает новый массив 

export function getVariables(e: Expr): string[] {
    // на вход передаем узел дерева, на выход массив строк
    let allVars: string[] = []; // временный список (могут быть дубликаты)
    switch (e.kind) {
        case "bin": //смотрим какой тип 
            allVars = allVars.concat(getVariables(e.left)); //собираем имена из левого и правого поддерева
            allVars = allVars.concat(getVariables(e.right));
            break;

        case "neg": // унарный не дает переменных заходим во внутрь и берем переменные из выражения 
// Выражение -x
// Обход neg(var("x")) и изнутри берём ["x"] и рез ["x"]
            allVars = allVars.concat(getVariables(e.expr));
            break;

        case "var":
            allVars.push(e.name); // если просто перемен то добавляем ее

            break;
    }

    return Array.from(new Set(allVars));
}

//buildFunction упаковщик из дерева в готовую функцию
export async function buildFunction(e: Expr, variables: string[]): Promise<Fn<number>>
{
    let expr = wasm(e, variables) //Компиляция из дерева строит тело функции в виде инструкций (expr).
    return await buildOneFunctionModule("test", variables.length, [expr]);
   // делает модуль Wasm с одной функцией,
//задаёт её сигнатуру: variables.length аргументов типа i32, результат i32,
//кладёт внутрь тело [expr],
//экспортирует под именем test
}

function wasm(e: Expr, args: string[]): Op<I32> {
    switch (e.kind) {
        case "bin":
            const left = wasm(e.left, args); //рекурсивно компилируем подвыражения слева и справа
            const right = wasm(e.right, args);
// для 2 + 3*4
// left положит на стек 2
// right — положит на стек результат 3*4.
            const op = e.op; //сам оператор
            switch (op) {
                case "+":
                    return i32.add(left, right);

                case "-":
                    return i32.sub(left, right);

                case "*":
                    return i32.mul(left, right);

                case "/":
                    return i32.div_s(left, right);
            }

        case "neg":
            //Унарный минус делаем как 0 - X для i32 В i32 инструкций нет отдельной neg
            const cur = wasm(e.expr, args); //компилируем то, что стоит после минуса

            return i32.sub(i32.const(0), cur);

        case "var":
// a + 3, args = ["a"]
// var("a")  indexOf("a") = 0  get_local(i32, 0) кладёт a.
            const varIdx = args.indexOf(e.name); //Ищем индекс переменной в списке параметров args
            if (varIdx === -1) {
                throw new WebAssembly.RuntimeError();
            }

            return get_local(i32, varIdx); //Генерируем инструкцию загрузить аргумент функции по индексу

        case "num":
            return i32.const(e.value); // если число то при выполнении эта инструкция кладет на стек число
    }
}

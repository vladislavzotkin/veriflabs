import { Expr } from "../../lab04";
import { NegativeExpr, OperationExpr } from "@tvm/lab04";
import { cost } from "./cost";

// e: Expr  — выражение-дерево, которое хотим упростить
// identities: [Expr, Expr][] — список тождеств (правил).
// каждое правило: [pattern, replacement]
// pattern  — шаблон, что ищем
// replacement — на что меняем
export function simplify(e: Expr, identities: [Expr, Expr][]): Expr {

    if (e.kind == "bin") { // Если бинарная операция

        // Сначала упрощаем левую, правую часть 
        const left = simplify(e.left, identities);
        const right = simplify(e.right, identities);

        // Если после упрощения обе части числа, то можем сразу посчитать
        if (left.kind === "num" && right.kind === "num") {
            switch (e.op) { // тип операции, возвращаем выражение 
                case "+": 
                    return { kind: "num", value: left.value + right.value };

                case "-": 
                    return { kind: "num", value: left.value - right.value };

                case "*": 
                    return { kind: "num", value: left.value * right.value };

                case "/": 
                    return { kind: "num", value: left.value / right.value };
            }
        }

        // Если хотя бы одна часть не число (x * y)
        // то пересобираем узел e с уже упрощёнными left и right
        e = { kind: "bin", op: e.op, left, right };
    }

    if (e.kind == "neg") { // Если унарный 

        // Сначала упрощаем под минусом , e.expr - подвыражение
        const curr = simplify(e.expr, identities);

        // Пересобираем текущий узел с упрощенным
        e = { kind: "neg", expr: curr };
    }


    // minCostExpr — текущее выражение.
    // Сначала лучшим считаем само e, до любых замен
    let minCostExpr = e;

    // удалось ли хоть раз улучшить выражение
    let flag = false;

    // identities — массив правил, каждое: [pattern, replacement]
    // pattern — шаблон (что ищем)
    // replacement — результат (на что меняем)
    for (const [pattern, replacement] of identities) { // цикл по всем тождествам
        // правило слева направо
    
        //  pattern: a + 0
        //  e:       x + 0
        //  -> envs1: a -> x
        const envs1 = match(pattern, e, new Map());

        if (envs1) { // если сопоставление удалось 
            // substitute(replacement, envs1) строит новое выражение
            // берёт правую часть правила (replacement)
            // и подставляет вместо переменных то, что хранится в envs1.
            //
            //  правило: a + 0 -> a
            //  e: x + 0
            //  envs1: a  -> x
            //  replacement = a
            //  -> substitute(replacement, envs1) = x
            const simplified = substitute(replacement, envs1);

            // Сравниваем кол во нового выражения и текущего лучшего
            if (cost(simplified) <= cost(minCostExpr)) {
                flag = true;               // помечаем, что он лучший
                minCostExpr = simplified;  // обновляем 
            }
        }

        //справа налево

        // Теперь пробуем сопоставить e не с pattern, а с replacement.
        // Это нужно для двусторонних тождеств, типа
        //   a * (b + c) <-> a*b + a*c
        //
        // Тогда можно:
        //   a*(b+c) -> a*b + a*c   (pattern <-> replacement)
        //   a*b + a*c -> a*(b+c)   (replacement <-> pattern)
        const envs2 = match(replacement, e, new Map());

        if (envs2) { // если e совпало с правой частью
            // Теперь строим выражение по левой части pattern,
            //  правило: a + 0 <-> a
            //  e: x
            //  replacement = a
            //  envs2: a <-> x
            //  substitute(pattern, envs2) = x + 0
            const simplified = substitute(pattern, envs2);


            if (cost(simplified) <= cost(minCostExpr)) {
                flag = true;
                minCostExpr = simplified;
            }
        }
    }

   
    // Если flag false, ни одно правило не дало лучшего варианта
    return flag ? simplify(minCostExpr, identities) : e;
}

// match пробует проверить подходит ли expr под шаблон pattern
//  env сюда записываем имя переменной -> выражение
//
// Если шаблон подходит, возвращаем env 
// иначе null.
function match(pattern: Expr, expr: Expr, env: Map<string, Expr>): Map<string, Expr> | null {
    switch (pattern.kind) {
        case "bin":
            // Если в шаблоне бинарная операция, то и expr тоже должен быть бинарной операцией
            if (pattern.kind != expr.kind) {
                return null;
            }

            // Оператор должен совпадать
            if (pattern.op != expr.op) {
                return null;
            }

            // Рекурсивно сопоставляем левую и правую части
            const left = match(pattern.left, expr.left, env);
            const right = match(pattern.right, expr.right, env);

            // Если хотя бы одна сторона не совпала 
            if (!left || !right) {
                return null;
            }

            // Если обе стороны совпали
            return env;

        case "neg":
            // В шаблоне унарный минус и expr тоже должен быть унарным
            if (pattern.kind != expr.kind) {
                return null;
            }

            // Сопоставляем то, что стоит под минусом
            const curr = match(pattern.expr, expr.expr, env);
            if (!curr) {
                return null;
            }

            return env;

            case "var":
            // Когда в шаблоне стоит переменная
            // env — это мапа: какая переменная из шаблона чему соответствует

            if (env.has(pattern.name)) {
                // Если эта переменная уже встречалась в шаблоне,
                // нужно проверить, что мы сейчас видим то же выражение, что и раньше.

                const prev = env.get(pattern.name)!; // то, с чем pattern.name уже сопоставили

                // expr — текущий узел из реального выражения
                // prev — выражение, с которым эта переменная уже была связана

                // Если expr и prev не одинаковы по структуре шаблон ломается
                // пример:
                //  шаблон: a + a
                //  выражение: x + y
                //  первая a -> x, вторая a -> y -> exprEquals(y, x) == false -> return null
                if (!exprEquals(expr, prev)) {
                    return null;
                }
            } else {
                // Если переменная встречается впервые 
                // записываем в мапу, с каким выражением она сопоставлена
                //
                // пример:
                //  шаблон: a + 0
                //  выражение: (x*2) + 0
                //  при матче левой части: env.set("a", (x*2))
                env.set(pattern.name, expr);
            }
            return env;

        case "num":
            // В шаблоне число и expr тоже должно быть числом
            if (pattern.kind != expr.kind) {
                return null;
            }

            // Значение числа должно совпадать
            if (pattern.value != expr.value) {
                return null;
            }
            return env;
    }
}

// exprEquals(e1, e2):
//  проверяет, одинаковые ли два выражения по структуре
function exprEquals(e1: Expr, e2: Expr): boolean {
    switch (e1.kind) {
        case "bin":
            // Оба должны быть бин операциями и с одинаковым оператором
            if (e1.kind != e2.kind || e1.op != e2.op) {
                return false;
            }

            // Рекурсивно сравниваем левую и правую части
            const left = exprEquals(e1.left, e2.left);
            const right = exprEquals(e1.right, e2.right);

            // Равны только если совпали обе стороны
            return left && right;

        case "neg":
            // Оба унарными
            if (e1.kind != e2.kind) {
                return false;
            }

            // Сравниваем выражения под минусом
            return exprEquals(e1.expr, e2.expr);

        case "var":
            // Оба var
            if (e1.kind != e2.kind) {
                return false;
            }

            // Имена должны совпадать
            return e1.name === e2.name;

        case "num":
            // Оба num
            if (e1.kind != e2.kind) {
                return false;
            }

            // Значения чисел должны совпадать
            return e1.value === e2.value;
    }
}

// substitute(pattern, env):
//  строит новое выражение по шаблону pattern,
//  подставляя вместо переменных то, что записано в env.
//
// пример:
//   правило: a + 0 -> a
//   replacement = a
//   env: a -> x
//   substitute(a, env) → x
function substitute(pattern: Expr, env: Map<string, Expr>) : Expr {
    switch (pattern.kind) {
        case "bin":
            // Если бинарная, пересобираем её,
            // рекурсивно подставляя значения в левую и правую части
            return {
                kind: "bin",
                op: pattern.op,
                left: substitute(pattern.left, env),
                right: substitute(pattern.right, env)
            };

        case "neg":
            // Если унарный минус, оставляем минус, подставляем внутрь
            return {
                kind: "neg",
                expr: substitute(pattern.expr, env)
            };

        case "num":
            // Константы не зависят от env
            return pattern;

        case "var":
            // Если в env есть подстановка для переменной 
            // возвращаем то выражение, которое ей сопоставили
            //
            //  env: a -> (x * 2)
            //  pattern: var("a")
            //  substitute вернёт (x * 2)
            if (env.has(pattern.name)) {
                return env.get(pattern.name)!;
            } else {
                // Если этой переменной нет в мапе,
                // оставляем её как есть
                return pattern;
            }
    }
}
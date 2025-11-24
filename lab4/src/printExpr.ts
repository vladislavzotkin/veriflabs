import { Expr } from "./ast";

//берёт наше дерево и возвращает строку выражения 
export function printExpr(e: Expr): string {
    switch (e.kind) {
        case "num": // печатаем число
            return e.value.toString();

        case "var": //имя 
            return e.name;

        case "neg":
            return "-" + printExpr(e.expr);

        case "bin": 
            const left = e.left; // левый и правый потомок
            //если left тоже бинарный и его оператор слабее то оборачиваем в скобки

          
            // (2 + 3) * 4  слева + слабее *  скобки нужны.
            const right = e.right;
            const op = e.op; //знак операции в текущем узле
            const p = priority(op);

            let leftChildren = printExpr(left); //Печатаем левое поддерево

            //если left это bin("+", num(2), num(3)), то leftChildren будет 2 + 3
            if (left.kind == "bin") { // если левый узел бинарный
                const leftP = priority(left.op); 
                if (leftP < p) { // Сравниваем приоритет левого с текущим узла 
                    leftChildren = "(" + leftChildren + ")";
                }
            }

            let rightChildren = printExpr(right);
            if (right.kind == "bin") {
                const rightP = priority(right.op);
                if (rightP < p || ((rightP === p) && (op === "-" || op === "/"))) { // чтобы отличать 1 - ( ) и ( ) - 1
                    rightChildren = "(" + rightChildren + ")";
                }
            }

            return `${leftChildren} ${op} ${rightChildren}`; // сама строка
    }
}

function priority(op: string): number {
    return (op === "+" || op === "-") ? 1 : 2;
}